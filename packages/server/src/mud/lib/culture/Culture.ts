/**
 * Culture — what a people learned together from living under shared
 * conditions: the value read from a `culture` document
 * (`/culture/ninefold-hold/cultures/ninefold-hold`).
 *
 * ⭐⭐ **A culture is a set of keyed claims** (culture-slate § A culture is
 * a set of claims): `conditions` (the biome, what is scarce, what is
 * abundant, what lies above — each a need, a material, a biome or an
 * anthrome), `ethos` (the poles a people prizes, any of them *fiercely*),
 * `seed` (the fading starting disposition, each line citing the claim it
 * comes from), `foodways` (what its children eat, each citing why), `naming`,
 * `language`, `script`, `holidays`, `relations` and the `homeland` locality. Everything a culture shapes cites one of these
 * claims by key ({@link hasClaim}); `lint:cultures` checks the citations,
 * the vocabulary and the ethos's rules at build time.
 *
 * ⛔ It never has a degree (the no-degree rule): nothing here measures how
 * much of a culture anyone has, and nothing reads a person's culture past
 * the defaults given at creation.
 *
 * Every part is optional except a name. Constructed by
 * `CultureCatalogue.parse` (no statics); a malformed shape throws here.
 */

import { Holiday } from './Holiday';

/** Where a people lives: what is there and what is not. */
export interface CultureConditions {
  biome: string | null;
  scarce: string[];
  abundant: string[];
  /** What lies above the homeland (`{ biome: alpine, anthrome: rangeland }`). */
  above: { biome: string | null; anthrome: string | null };
}

/** One ethos pole a people takes; `fiercely` counts it twice. */
export interface EthosPoint {
  pole: string;
  fiercely: boolean;
}

/** One line of the culture's starting seed. */
export interface CultureSeed {
  disposition: string;
  valence: number;
  /** The claim this line comes from (required — a seed with no citation is refused). */
  expresses: string;
}

/** One food a people's children grow up on. */
export interface Foodway {
  /** The food, by path: a material's or a recipe's. */
  food: string;
  /** The claim that explains why it is on the table (required). */
  expresses: string;
}

export class Culture {
  public readonly path: string;
  public readonly name: string;
  public readonly homeland: string | null;
  public readonly conditions: CultureConditions;
  public readonly ethos: readonly EthosPoint[];
  public readonly seed: readonly CultureSeed[];
  /** What a childhood there is fed on. */
  public readonly foodways: readonly Foodway[];
  /** The naming claims, as authored (`pattern`, `halls`, `bank`, `tone`, `ekenames`). */
  public readonly naming: Readonly<Record<string, unknown>>;
  /** The culture's name bank (`naming.bank`) — where a suggested name is drawn from. */
  public readonly nameBank: string | null;
  public readonly language: string | null;
  public readonly script: string | null;
  public readonly relations: readonly unknown[];
  private readonly _holidays: readonly Holiday[];
  private readonly _claims: ReadonlySet<string>;

  constructor(data: Record<string, unknown>, path: string) {
    const bad = (why: string): never => {
      throw new Error(`culture '${path}': ${why}`);
    };
    this.path = path;
    if (typeof data.name !== 'string' || data.name.trim() === '') bad("'name' is required");
    this.name = String(data.name).trim();
    this.homeland = pathOrNull(data.homeland, 'homeland', bad);
    this.conditions = readConditions(data.conditions, bad);
    this.ethos = listOf(data.ethos, 'ethos', bad).map((e, i) => readEthos(e, i, bad));
    this.seed = listOf(data.seed, 'seed', bad).map((s, i) => readSeed(s, i, bad));
    this.foodways = listOf(data.foodways, 'foodways', bad).map((f, i) => readFoodway(f, i, bad));
    if (data.naming !== undefined && (typeof data.naming !== 'object' || data.naming === null || Array.isArray(data.naming))) {
      bad("'naming' must be a map");
    }
    this.naming = { ...((data.naming as Record<string, unknown> | undefined) ?? {}) };
    this.nameBank = pathOrNull(this.naming.bank, 'naming.bank', bad);
    this.language = pathOrNull(data.language, 'language', bad);
    this.script = pathOrNull(data.script, 'script', bad);
    this.relations = listOf(data.relations, 'relations', bad);
    this._holidays = listOf(data.holidays, 'holidays', bad).map((h) => new Holiday(h, path, this.name));
    this._claims = claimKeys(this);
  }

  /**
   * ⭐ Whether the culture makes the claim `key` — the path a citation
   * (`expresses:`) names: `conditions.biome.<b>`, `conditions.scarce.<w>`,
   * `conditions.abundant.<w>`, `conditions.above.<w>`, `ethos.<pole>`,
   * `seed.<disposition>`, `naming.<field>`, `language`, `script`,
   * `holidays.<name>`, and every prefix of one (`conditions.scarce`).
   */
  public hasClaim(key: string): boolean {
    return this._claims.has(key);
  }

  /** Every claim key the culture makes, sorted (what a citation may name). */
  public claims(): string[] {
    return [...this._claims].sort();
  }

  /** The days this culture keeps on the game calendar. */
  public holidays(): readonly Holiday[] {
    return this._holidays;
  }
}

/** Every claim key of a culture, prefixes included. */
function claimKeys(c: Culture): Set<string> {
  const out = new Set<string>();
  const add = (key: string): void => {
    const parts = key.split('.');
    for (let i = 1; i <= parts.length; i++) out.add(parts.slice(0, i).join('.'));
  };
  const { conditions } = c;
  if (conditions.biome) add(`conditions.biome.${conditions.biome}`);
  for (const w of conditions.scarce) add(`conditions.scarce.${w}`);
  for (const w of conditions.abundant) add(`conditions.abundant.${w}`);
  if (conditions.above.biome) add(`conditions.above.${conditions.above.biome}`);
  if (conditions.above.anthrome) add(`conditions.above.${conditions.above.anthrome}`);
  for (const e of c.ethos) add(`ethos.${e.pole}`);
  for (const s of c.seed) add(`seed.${s.disposition}`);
  for (const k of Object.keys(c.naming)) add(`naming.${k}`);
  if (c.language) add('language');
  if (c.script) add('script');
  for (const h of c.holidays()) add(`holidays.${h.name.toLowerCase().replace(/\s+/g, '-')}`);
  return out;
}

function pathOrNull(v: unknown, field: string, bad: (why: string) => never): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string' || !v.startsWith('/')) return bad(`'${field}' must be an absolute path`);
  return v;
}

function listOf(v: unknown, field: string, bad: (why: string) => never): unknown[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) return bad(`'${field}' must be a list`);
  return v;
}

function words(v: unknown, field: string, bad: (why: string) => never): string[] {
  const list = listOf(v, field, bad);
  for (const w of list) if (typeof w !== 'string' || w.trim() === '') bad(`'${field}' must list words`);
  return (list as string[]).map((w) => w.trim());
}

function wordOrNull(v: unknown, field: string, bad: (why: string) => never): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string' || v.trim() === '') return bad(`'${field}' must be a word`);
  return v.trim();
}

function readConditions(v: unknown, bad: (why: string) => never): CultureConditions {
  if (v === undefined || v === null) return { biome: null, scarce: [], abundant: [], above: { biome: null, anthrome: null } };
  if (typeof v !== 'object' || Array.isArray(v)) return bad("'conditions' must be a map");
  const c = v as Record<string, unknown>;
  let above: CultureConditions['above'] = { biome: null, anthrome: null };
  if (c.above !== undefined && c.above !== null) {
    if (typeof c.above !== 'object' || Array.isArray(c.above)) return bad("'conditions.above' must be { biome, anthrome }");
    const a = c.above as Record<string, unknown>;
    above = { biome: wordOrNull(a.biome, 'conditions.above.biome', bad), anthrome: wordOrNull(a.anthrome, 'conditions.above.anthrome', bad) };
  }
  return {
    biome: wordOrNull(c.biome, 'conditions.biome', bad),
    scarce: words(c.scarce, 'conditions.scarce', bad),
    abundant: words(c.abundant, 'conditions.abundant', bad),
    above,
  };
}

function readEthos(v: unknown, i: number, bad: (why: string) => never): EthosPoint {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(`ethos[${i}] must be { pole, fiercely? }`);
  const e = v as Record<string, unknown>;
  const pole = wordOrNull(e.pole, `ethos[${i}].pole`, bad);
  if (pole === null) return bad(`ethos[${i}] needs a 'pole'`);
  if (e.fiercely !== undefined && typeof e.fiercely !== 'boolean') bad(`ethos[${i}].fiercely must be true or false`);
  return { pole, fiercely: e.fiercely === true };
}

function readSeed(v: unknown, i: number, bad: (why: string) => never): CultureSeed {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(`seed[${i}] must be { disposition, valence, expresses }`);
  const s = v as Record<string, unknown>;
  const disposition = wordOrNull(s.disposition, `seed[${i}].disposition`, bad);
  if (disposition === null) return bad(`seed[${i}] needs a 'disposition'`);
  if (typeof s.valence !== 'number' || !Number.isFinite(s.valence)) return bad(`seed[${i}] needs a numeric 'valence'`);
  const expresses = wordOrNull(s.expresses, `seed[${i}].expresses`, bad);
  if (expresses === null) return bad(`seed[${i}] (${disposition}) cites no claim: a seed says what it comes from ('expresses')`);
  return { disposition, valence: s.valence, expresses };
}

function readFoodway(v: unknown, i: number, bad: (why: string) => never): Foodway {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(`foodways[${i}] must be { food, expresses }`);
  const f = v as Record<string, unknown>;
  const food = pathOrNull(f.food, `foodways[${i}].food`, bad);
  if (food === null) return bad(`foodways[${i}] needs a 'food'`);
  const expresses = wordOrNull(f.expresses, `foodways[${i}].expresses`, bad);
  if (expresses === null) return bad(`foodways[${i}] (${food}) cites no claim: a food says why it is on the table ('expresses')`);
  return { food, expresses };
}
