/**
 * ⭐⭐ **A trope** — a reading of what people did (tropes D13–D19): a cast of
 * roles, a plot of beats (the last one CLOSES it), what it writes when it
 * closes (trait, regard, renown) and how it is told (a chronicle line).
 *
 * A document, not an Idea (P10): nothing writes a trope at runtime. Parsed
 * and validated by `TropeCatalogue.parse`; matched by `NarrativeLogic`.
 * ⛔ The kernel ships none — every trope is a pack's reading
 * (`morality-commons`), so a world with no roster characterizes nobody.
 */
import type { BeatParam } from './Beat';
import { Seeded } from '../Seeded';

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
  /** The beat's role → the trope's cast role. */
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
  /** A `never` step blocks the trope when it HAS happened. */
  readonly never: boolean;
}

/** One write the trope makes when it closes. */
export type TropeWrite =
  | { readonly kind: 'trait'; readonly to: string; readonly trait: string; readonly valence: number }
  | { readonly kind: 'regard'; readonly to: string; readonly regard: number; readonly of: string }
  | { readonly kind: 'renown'; readonly to: string; readonly renown: string; readonly from: string };

/** How the trope is told (D19). */
export interface TropeTelling {
  /** Liquid over the cast's role names. Never a number or a position. */
  readonly text: string;
  readonly keep: 'every' | 'once' | 'once-per-other';
}

/** Repetition diminishes (D17): `falloff ^ n` over the trope's own trait rows in `window`. */
export interface TropeRepeat {
  readonly window: number;
  readonly falloff: number;
  /** Count only the firings toward the one filling this role. */
  readonly per?: string;
}

/** The special role a regard write may name: everyone the closing beat's row says saw it. */
export const WITNESSES_ROLE = 'witnesses';

export class Trope {
  /** The document it was read from. */
  readonly path: string;
  readonly key: string;
  readonly title: string;
  readonly cast: Readonly<Record<string, TropeCastRole>>;
  readonly plot: readonly TropeStep[];
  readonly writes: readonly TropeWrite[];
  readonly telling: TropeTelling | null;
  readonly repeat: TropeRepeat | null;
  /** Where the reading comes from (`ours`, a work cited). */
  readonly reference: string;
  /**
   * Its author says it is manners: something the game notices with nothing at
   * stake and no choice in it, so it is no ending of any `situation`. Matched
   * and paid as every trope is; not part of its version ({@link digest}).
   */
  readonly manners: boolean;

  /** ⚠ Built only by `TropeCatalogue.parse`, which validates every field. */
  constructor(fields: {
    path: string;
    key: string;
    title: string;
    cast: Record<string, TropeCastRole>;
    plot: TropeStep[];
    writes: TropeWrite[];
    telling: TropeTelling | null;
    repeat: TropeRepeat | null;
    reference: string;
    manners: boolean;
  }) {
    this.path = fields.path;
    this.key = fields.key;
    this.title = fields.title;
    this.cast = Object.freeze({ ...fields.cast });
    this.plot = Object.freeze([...fields.plot]);
    this.writes = Object.freeze([...fields.writes]);
    this.telling = fields.telling;
    this.repeat = fields.repeat;
    this.reference = fields.reference;
    this.manners = fields.manners;
    Object.freeze(this);
  }

  /** The step whose beat closes the trope — the last one that is not a `never`. */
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
   * ⭐ The trope's VERSION as the law adopts it (standing plan N13): a digest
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

  /** Does the trope write a trait? (Only a trait-writing trope can diminish — D17.) */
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
