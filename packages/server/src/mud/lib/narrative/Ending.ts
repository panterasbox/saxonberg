/**
 * Ending — one way a trope comes out (*You keep it.*). A {@link DetectedEnding}
 * is one the game can see: a cast of roles, a plot of beats (the last one
 * CLOSES it), what it writes when it closes (trait, regard, renown) and how it
 * is told (a chronicle line). One the game cannot see is its name and nothing
 * else, because it can still be told.
 *
 * ⭐ Endings are what `NarrativeLogic` matches. The story they are endings of is
 * the {@link Trope}, and each detected one knows it.
 *
 * ⭐⭐ An ending is cited by its `key` — by the law that pays it and by every
 * ledger it writes to — so a trope can be filed somewhere else, or an ending
 * moved to another trope, and what was written still names it.
 */
import { DETECTED_BEATS, type BeatParam } from './Beat';
import type { Trope } from './Trope';
import { Seeded } from '../Seeded';

/** Which way an ending leans, as an author marked it. Nothing reads it yet. */
export type EndingMark = 'owes' | 'leans to the rule' | 'leans to the person';

const ENDING_MARKS: readonly EndingMark[] = ['owes', 'leans to the rule', 'leans to the person'];

/** What may fill a cast role (D15 step 4) — a closed list in build 1. */
export interface TropeCastRole {
  /** `person`, `animal` or `institution`; absent = anyone. */
  readonly is?: 'person' | 'animal' | 'institution';
  /** The filler holds no recognition of the one filling this other role. */
  readonly strangerTo?: string;
}

/** One step of the plot: a beat, which cast role fills each of its roles, and what must hold. */
export interface TropeStep {
  readonly beat: string;
  /** The beat's role → the cast role. */
  readonly roles: Readonly<Record<string, string>>;
  /**
   * What the occurrence's params must be. A value ending in `+` is *this or
   * anything above it* in the parameter's own ordered vocabulary
   * (`hard+`, `success+`); a `|` lists alternatives (`goods|money`).
   */
  readonly where: Readonly<Record<string, BeatParam>>;
  /** Params an EARLIER step must share with the closing occurrence (`definition`, `contractId`, `sessionId`). */
  readonly same: readonly string[];
  /** An earlier step must fall within this many game seconds before the close. */
  readonly within: number | null;
  /** A `never` step blocks the ending when it HAS happened. */
  readonly never: boolean;
}

/** One write an ending makes when it closes. */
export type TropeWrite =
  | { readonly kind: 'trait'; readonly to: string; readonly trait: string; readonly valence: number }
  | { readonly kind: 'regard'; readonly to: string; readonly regard: number; readonly of: string }
  | { readonly kind: 'renown'; readonly to: string; readonly renown: string; readonly from: string };

/** How an ending is told (D19). */
export interface TropeTelling {
  /** Liquid over the cast's role names. Never a number or a position. */
  readonly text: string;
  readonly keep: 'every' | 'once' | 'once-per-other';
}

/** Repetition diminishes (D17): `falloff ^ n` over the ending's own trait rows in `window`. */
export interface TropeRepeat {
  readonly window: number;
  readonly falloff: number;
  /** Count only the firings toward the one filling this role. */
  readonly per?: string;
}

/** The special role a regard write may name: everyone the closing beat's row says saw it. */
export const WITNESSES_ROLE = 'witnesses';

/** Beats a plot may LOOK BACK at — each has a ledger query (D16). */
const LOOK_BACK_BEATS: ReadonlySet<string> = new Set(['attempt', 'aid', 'promise', 'harm', 'yield']);

const CAST_KINDS = ['person', 'animal', 'institution'] as const;

const TOLD_KEYS: readonly string[] = ['name', 'mark'];
const DETECTED_KEYS: readonly string[] = [...TOLD_KEYS, 'key', 'title', 'reference', 'cast', 'plot', 'writes', 'telling', 'repeat'];

export class Ending {
  /** What happens, in a sentence (*You keep it.*). */
  readonly name: string;
  readonly mark: EndingMark | null;

  /** ⚠ Built only by {@link Trope}, which says where it is `at`; a trope that is manners lends its own name (`fallback`). */
  constructor(data: Record<string, unknown>, at: string, fallback: string | null = null) {
    const name = data.name ?? fallback;
    if (typeof name !== 'string' || name.trim() === '') throw new TypeError(`${at}: name must be words`);
    if (data.mark !== undefined && !ENDING_MARKS.includes(data.mark as EndingMark)) {
      throw new TypeError(`${at}: mark '${String(data.mark)}' is not one of ${ENDING_MARKS.join(', ')}`);
    }
    // One with a `key` is a DetectedEnding; without one it may say nothing the game would have to act on.
    const allowed = data.key === undefined ? TOLD_KEYS : DETECTED_KEYS;
    for (const field of Object.keys(data)) {
      if (allowed.includes(field)) continue;
      throw new TypeError(
        `${at}: ${DETECTED_KEYS.includes(field) ? `it has a ${field} and no key: an ending the game can see needs one` : `unknown key '${field}' (${DETECTED_KEYS.join(', ')})`}`,
      );
    }
    this.name = name.trim();
    this.mark = (data.mark as EndingMark | undefined) ?? null;
  }
}

/** An ending the game can see: the matcher's unit. */
export class DetectedEnding extends Ending {
  /** The story it is an ending of. */
  readonly trope: Trope;
  /** What the law and every ledger cite it by; one ending's alone. */
  readonly key: string;
  /** What it is called (*The Word Kept*); the trope's own name when it states none. */
  readonly title: string;
  readonly cast: Readonly<Record<string, TropeCastRole>>;
  readonly plot: readonly TropeStep[];
  readonly writes: readonly TropeWrite[];
  readonly telling: TropeTelling | null;
  readonly repeat: TropeRepeat | null;
  /** Where the reading comes from (`ours`, a work cited). */
  readonly reference: string;

  /** ⚠ Built only by {@link Trope}. Throws naming the ending and what is wrong with it. */
  constructor(data: Record<string, unknown>, trope: Trope, at: string, fallback: string | null = null) {
    super(data, at, fallback);
    const fail = (why: string): never => {
      throw new TypeError(`${at}: ${why}`);
    };
    const obj = (v: unknown, field: string): Record<string, unknown> => {
      if (!v || typeof v !== 'object' || Array.isArray(v)) fail(`${field} must be a map`);
      return v as Record<string, unknown>;
    };
    if (typeof data.key !== 'string' || data.key === '') fail('key must be a word');
    this.trope = trope;
    this.key = data.key as string;
    this.title = typeof data.title === 'string' && data.title ? data.title : trope.name;
    this.reference = typeof data.reference === 'string' ? data.reference : '';
    // The cast.
    const cast: Record<string, TropeCastRole> = {};
    for (const [role, raw] of Object.entries(obj(data.cast, 'cast'))) {
      const r = (raw ?? {}) as { is?: unknown; strangerTo?: unknown; 'stranger-to'?: unknown };
      if (r.is !== undefined && !CAST_KINDS.includes(r.is as never)) {
        fail(`cast '${role}': is '${String(r.is)}' is not one of ${CAST_KINDS.join(', ')}`);
      }
      const strangerTo = r.strangerTo ?? r['stranger-to'];
      cast[role] = Object.freeze({
        ...(r.is !== undefined ? { is: r.is as TropeCastRole['is'] } : {}),
        ...(typeof strangerTo === 'string' ? { strangerTo } : {}),
      });
    }
    const castRole = (role: unknown, where: string): string => {
      if (typeof role !== 'string' || !Object.prototype.hasOwnProperty.call(cast, role)) fail(`${where} names '${String(role)}', which is not in the cast`);
      return role as string;
    };

    // The plot.
    if (!Array.isArray(data.plot) || data.plot.length === 0) fail('plot must list at least one step');
    const plot: TropeStep[] = (data.plot as unknown[]).map((raw, i) => {
      const s = obj(raw, `plot[${i}]`);
      const beat = s.beat;
      if (typeof beat !== 'string' || !beat) fail(`plot[${i}] names no beat`);
      const roles: Record<string, string> = {};
      for (const [beatRole, c] of Object.entries(obj(s.roles ?? {}, `plot[${i}].roles`))) {
        const shape = (DETECTED_BEATS as Record<string, { roles: readonly string[] }>)[beat as string];
        if (shape && !shape.roles.includes(beatRole)) {
          fail(`plot[${i}]: '${beat as string}' has no role '${beatRole}' (it has ${shape.roles.join(', ')})`);
        }
        roles[beatRole] = castRole(c, `plot[${i}].roles.${beatRole}`);
      }
      const where: Record<string, BeatParam> = {};
      for (const [k, v] of Object.entries(obj(s.where ?? {}, `plot[${i}].where`))) {
        if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') {
          fail(`plot[${i}].where.${k} must be a word, a number or true/false`);
        }
        where[k] = v as BeatParam;
      }
      const same = Array.isArray(s.same) ? (s.same as unknown[]).map(String) : [];
      const within = typeof s.within === 'number' && s.within > 0 ? s.within : null;
      return Object.freeze({
        beat: beat as string,
        roles: Object.freeze(roles),
        where: Object.freeze(where),
        same: Object.freeze(same),
        within,
        never: s.never === true,
      });
    });
    const closingIndex = (() => {
      for (let i = plot.length - 1; i >= 0; i--) if (!plot[i]!.never) return i;
      return -1;
    })();
    if (closingIndex < 0) fail('every step is a `never` — nothing closes it');
    // ⭐ D14: an earlier step must be a beat a ledger keeps AND can be asked for.
    plot.forEach((step, i) => {
      if (i === closingIndex) return;
      const shape = (DETECTED_BEATS as Record<string, { durable: boolean }>)[step.beat];
      if (!shape) fail(`plot[${i}]: '${step.beat}' is an asserted beat — an ending may only close on one (no ledger keeps it)`);
      if (!shape!.durable) fail(`plot[${i}]: '${step.beat}' is not durable — an ending may only close on it (D14)`);
      if (!LOOK_BACK_BEATS.has(step.beat)) {
        fail(`plot[${i}]: an ending cannot look back at '${step.beat}' (it can look back at ${[...LOOK_BACK_BEATS].join(', ')})`);
      }
    });

    // The writes.
    const writes: TropeWrite[] = (Array.isArray(data.writes) ? data.writes : []).map((raw, i) => {
      const w = obj(raw, `writes[${i}]`);
      const to = w.to === WITNESSES_ROLE ? WITNESSES_ROLE : castRole(w.to, `writes[${i}].to`);
      if (typeof w.trait === 'string') {
        if (to === WITNESSES_ROLE) fail(`writes[${i}]: a trait is written to one cast member, not the witnesses`);
        if (typeof w.valence !== 'number' || !Number.isFinite(w.valence)) fail(`writes[${i}]: a trait write needs a numeric valence`);
        return Object.freeze({ kind: 'trait' as const, to, trait: w.trait, valence: w.valence as number });
      }
      if (typeof w.regard === 'number') {
        return Object.freeze({ kind: 'regard' as const, to, regard: w.regard, of: castRole(w.of, `writes[${i}].of`) });
      }
      if (typeof w.renown === 'string') {
        if (to === WITNESSES_ROLE) fail(`writes[${i}]: renown is written to one cast member`);
        return Object.freeze({ kind: 'renown' as const, to, renown: w.renown, from: castRole(w.from, `writes[${i}].from`) });
      }
      return fail(`writes[${i}] names no trait, regard or renown`);
    });

    // The telling.
    let telling: TropeTelling | null = null;
    if (data.telling !== undefined && data.telling !== null) {
      const t = obj(data.telling, 'telling');
      if (typeof t.text !== 'string' || !t.text) fail('telling needs text');
      if (/\d/.test(t.text as string)) fail('telling may not carry a number (D19 rule 1)');
      const keep = t.keep ?? 'every';
      if (keep !== 'every' && keep !== 'once' && keep !== 'once-per-other') {
        fail(`telling.keep '${String(keep)}' is not every, once or once-per-other`);
      }
      telling = Object.freeze({ text: t.text as string, keep: keep as TropeTelling['keep'] });
    }

    // Repetition.
    let repeat: TropeRepeat | null = null;
    if (data.repeat !== undefined && data.repeat !== null) {
      const r = obj(data.repeat, 'repeat');
      if (typeof r.window !== 'number' || r.window <= 0) fail('repeat.window must be positive game seconds');
      if (typeof r.falloff !== 'number' || r.falloff <= 0 || r.falloff > 1) fail('repeat.falloff must be in (0, 1]');
      const per = r.per === undefined ? undefined : castRole(r.per, 'repeat.per');
      repeat = Object.freeze({ window: r.window as number, falloff: r.falloff as number, ...(per ? { per } : {}) });
    }
    this.cast = Object.freeze(cast);
    this.plot = Object.freeze(plot);
    this.writes = Object.freeze(writes);
    this.telling = telling;
    this.repeat = repeat;
    // D17: only an ending that writes a trait can diminish (regard cannot cite).
    if (repeat && !this.writesTrait()) fail('repeat needs a trait write — regard cannot count its own past');
    Object.freeze(this);
  }

  /** The step whose beat closes the ending — the last one that is not a `never`. */
  closingStep(): TropeStep {
    for (let i = this.plot.length - 1; i >= 0; i--) {
      if (!this.plot[i]!.never) return this.plot[i]!;
    }
    return this.plot[this.plot.length - 1]!;
  }

  /** The steps before the close — looked back at (and the `never`s). */
  earlierSteps(): readonly TropeStep[] {
    const closing = this.closingStep();
    return this.plot.filter((s) => s !== closing);
  }

  /**
   * ⭐ The ending's VERSION as the law adopts it (standing plan N13): a digest
   * of what decides whether it matches and how often it pays — its cast,
   * its plot and its repetition — never its writes or its telling. A
   * Schedule C entry pins it (`version:`); an edit that changes the digest
   * pays nothing until the floor adopts the new one. Derived, never stored:
   * the same row always reads the same digest, on any server.
   */
  digest(): string {
    const text = canonical({ cast: this.cast, plot: this.plot, repeat: this.repeat });
    const a = Seeded.ofString(text);
    const b = Seeded.mix(a, text.length);
    return `${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
  }

  /** Does it write a trait? (Only a trait-writing ending can diminish — D17.) */
  writesTrait(): boolean {
    return this.writes.some((w) => w.kind === 'trait');
  }
}

/** A value as JSON with every map's keys sorted — the same text however a row orders its keys. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}
