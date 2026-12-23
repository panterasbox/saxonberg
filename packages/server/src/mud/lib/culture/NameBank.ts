/**
 * NameBank — a culture's tiered pool of given names and surnames: the
 * value read from a `name-bank` document
 * (`/culture/terminus/name-banks/terminus`), and the name suggester.
 *
 * ⭐⭐ **Names follow culture, never species** (culture-language D2,
 * requirements ruling 9). A bank belongs to one culture (`culture:`, which
 * every bank states) and that culture names it back (`naming.bank`); char-gen
 * reads the bank of the upbringing its config names, whatever species the
 * player picks, and the guest login reads the same bank's common surnames.
 *
 * The shape:
 *
 * ```yaml
 * culture: /culture/terminus/cultures/terminus
 * weights: { common: 80, uncommon: 17, rare: 3 }
 * given:   { common: [...], uncommon: [...], rare: [Tolla, { name: Brennik, loan: a hold name }] }
 * surname: { common: [...], uncommon: [...], rare: [...] }
 * ```
 *
 * A tier entry is a string, or `{ name, homage | loan: <reason> }` — an
 * entry excused its culture's sounds (a borrowed name, an homage), allowed
 * at the `rare` tier only. `lint:cultures` checks every entry against the
 * culture's naming pattern and its language's sounds; this class checks
 * the shape (the installer's and a save's check), throwing naming the entry.
 *
 * A draw is always *given + surname*: a tier picked by weight (an empty
 * tier falls to the next), then a name in it — {@link suggest} preferring
 * one that shares the player's real name's first letter (the riff that
 * makes a suggestion feel theirs), {@link reroll} without it.
 *
 * Constructed by `NameBankCatalogue.parse` (no statics, D11).
 */

/** A bank's three tiers, most common first. */
export type NameTier = 'common' | 'uncommon' | 'rare';

/** The tiers in draw-fallback order. */
export const NAME_TIERS: readonly NameTier[] = ['common', 'uncommon', 'rare'];

/** Which half of a name. */
export type NamePart = 'given' | 'surname';

/** One name in a tier; `homage`/`loan` excuse it its culture's sounds (rare tier only). */
export interface NameEntry {
  name: string;
  homage: string | null;
  loan: string | null;
}

/** A suggested name, as the char-gen draft carries it. */
export interface SuggestedName {
  name: string;
  surname?: string;
}

/** A draw in `[0, 1)` — `Math.random` in play; a seeded sequence in a test. */
export type NameDraw = () => number;

export class NameBank {
  /** The document's path (`/culture/terminus/name-banks/terminus`). */
  public readonly path: string;

  /** The culture this bank is (`/culture/terminus/cultures/terminus`). */
  public readonly culture: string;

  /** How often each tier is drawn, relative to the others. */
  public readonly weights: Readonly<Record<NameTier, number>>;

  /** Optional free-text style hint (descriptive only). */
  public readonly style: string | null;

  private readonly _given: Readonly<Record<NameTier, readonly NameEntry[]>>;
  private readonly _surname: Readonly<Record<NameTier, readonly NameEntry[]>>;

  constructor(data: Record<string, unknown>, path: string) {
    const bad = (why: string): never => {
      throw new Error(`name-bank '${path}': ${why}`);
    };
    this.path = path;
    if (typeof data.culture !== 'string' || !data.culture.startsWith('/')) {
      bad("'culture' is required: a bank is one culture's names (the culture's path)");
    }
    this.culture = String(data.culture);
    this.weights = readWeights(data.weights, bad);
    this.style = typeof data.style === 'string' ? data.style : null;
    this._given = readTiers(data.given, 'given', bad);
    this._surname = readTiers(data.surname, 'surname', bad);
  }

  /** The entries of one tier of one half of a name. */
  public tier(part: NamePart, tier: NameTier): readonly NameEntry[] {
    return (part === 'given' ? this._given : this._surname)[tier];
  }

  /** Every entry, with where it sits — what `lint:cultures` checks. */
  public entries(): Array<{ part: NamePart; tier: NameTier; entry: NameEntry }> {
    const out: Array<{ part: NamePart; tier: NameTier; entry: NameEntry }> = [];
    for (const part of ['given', 'surname'] as const) {
      for (const tier of NAME_TIERS) for (const entry of this.tier(part, tier)) out.push({ part, tier, entry });
    }
    return out;
  }

  /**
   * ⭐ A suggestion for a new person: a given name and a surname, each from
   * a tier drawn by weight, the given name preferring one that shares
   * `realName`'s first letter. Always a given name (intake is never
   * blocked): an empty bank answers `realName`, else *Newcomer*.
   */
  public suggest(realName?: string, draw: NameDraw = Math.random): SuggestedName {
    return this.draw(realName, draw);
  }

  /** Another suggestion, with no bias toward the real name (the player asked for another). */
  public reroll(draw: NameDraw = Math.random): SuggestedName {
    return this.draw(undefined, draw);
  }

  /** One name from one half, its tier drawn by weight; `undefined` when every tier is empty. */
  public pick(part: NamePart, draw: NameDraw = Math.random, initial?: string): string | undefined {
    const pool = this.tierPool(part, draw);
    if (pool.length === 0) return undefined;
    if (initial) {
      const same = pool.filter((n) => n[0]?.toLowerCase() === initial);
      if (same.length > 0) return choose(same, draw);
    }
    return choose(pool, draw);
  }

  /** One name from one named tier (the guest's surname is the common tier's). */
  public pickFrom(part: NamePart, tier: NameTier, draw: NameDraw = Math.random): string | undefined {
    const pool = this.tier(part, tier).map((e) => e.name);
    return pool.length === 0 ? undefined : choose(pool, draw);
  }

  /**
   * The tier a draw lands in, by weight — before an empty tier falls to the
   * next. Exposed for the frequency test; a caller wants {@link pick}.
   */
  public tierFor(draw: NameDraw = Math.random): NameTier {
    const total = NAME_TIERS.reduce((sum, t) => sum + this.weights[t], 0);
    if (total <= 0) return 'common';
    let at = draw() * total;
    for (const t of NAME_TIERS) {
      at -= this.weights[t];
      if (at < 0) return t;
    }
    return 'rare';
  }

  private draw(realName: string | undefined, draw: NameDraw): SuggestedName {
    const initial = realName?.trim()?.[0]?.toLowerCase();
    const given = this.pick('given', draw, initial) ?? (realName?.trim() || 'Newcomer');
    const surname = this.pick('surname', draw);
    return surname ? { name: given, surname } : { name: given };
  }

  /** The names of the drawn tier, or of the next non-empty one (common → uncommon → rare, wrapping). */
  private tierPool(part: NamePart, draw: NameDraw): string[] {
    const start = NAME_TIERS.indexOf(this.tierFor(draw));
    for (let i = 0; i < NAME_TIERS.length; i++) {
      const entries = this.tier(part, NAME_TIERS[(start + i) % NAME_TIERS.length]!);
      if (entries.length > 0) return entries.map((e) => e.name);
    }
    return [];
  }
}

function choose(pool: readonly string[], draw: NameDraw): string {
  return pool[Math.min(pool.length - 1, Math.floor(draw() * pool.length))]!;
}

function readWeights(v: unknown, bad: (why: string) => never): Record<NameTier, number> {
  if (v === undefined || v === null) return { common: 80, uncommon: 17, rare: 3 };
  if (typeof v !== 'object' || Array.isArray(v)) return bad("'weights' must be { common, uncommon, rare }");
  const w = v as Record<string, unknown>;
  for (const k of Object.keys(w)) if (!(NAME_TIERS as readonly string[]).includes(k)) bad(`'weights.${k}' is not a tier (${NAME_TIERS.join(', ')})`);
  const out = { common: 0, uncommon: 0, rare: 0 };
  for (const t of NAME_TIERS) {
    const n = w[t] ?? 0;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return bad(`'weights.${t}' must be a number, zero or more`);
    out[t] = n;
  }
  return out;
}

function readTiers(v: unknown, part: NamePart, bad: (why: string) => never): Record<NameTier, NameEntry[]> {
  const out: Record<NameTier, NameEntry[]> = { common: [], uncommon: [], rare: [] };
  if (v === undefined || v === null) return out;
  if (typeof v !== 'object' || Array.isArray(v)) return bad(`'${part}' must be tiers: { common, uncommon, rare }`);
  const tiers = v as Record<string, unknown>;
  for (const k of Object.keys(tiers)) if (!(NAME_TIERS as readonly string[]).includes(k)) bad(`'${part}.${k}' is not a tier (${NAME_TIERS.join(', ')})`);
  for (const tier of NAME_TIERS) {
    const list = tiers[tier];
    if (list === undefined || list === null) continue;
    if (!Array.isArray(list)) return bad(`'${part}.${tier}' must be a list of names`);
    out[tier] = list.map((e, i) => readEntry(e, `${part}.${tier}[${i}]`, tier, bad));
  }
  return out;
}

function readEntry(v: unknown, where: string, tier: NameTier, bad: (why: string) => never): NameEntry {
  if (typeof v === 'string') {
    if (v.trim() === '') return bad(`${where} is empty`);
    return { name: v.trim(), homage: null, loan: null };
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(`${where} must be a name or { name, homage | loan }`);
  const e = v as Record<string, unknown>;
  if (typeof e.name !== 'string' || e.name.trim() === '') return bad(`${where} needs a 'name'`);
  const name = e.name.trim();
  for (const k of Object.keys(e)) if (k !== 'name' && k !== 'homage' && k !== 'loan') bad(`${where} ('${name}'): '${k}' is not a mark (homage, loan)`);
  const reason = (k: 'homage' | 'loan'): string | null => {
    const r = e[k];
    if (r === undefined || r === null) return null;
    if (typeof r !== 'string' || r.trim() === '') return bad(`${where} ('${name}'): '${k}' needs its reason`);
    return r.trim();
  };
  const homage = reason('homage');
  const loan = reason('loan');
  if (homage === null && loan === null) return bad(`${where} ('${name}'): a marked name says why ('homage: <reason>' or 'loan: <reason>')`);
  if (homage !== null && loan !== null) return bad(`${where} ('${name}'): one mark, homage or loan`);
  if (tier !== 'rare') return bad(`${where} ('${name}'): a name marked homage or loan belongs in the rare tier`);
  return { name, homage, loan };
}
