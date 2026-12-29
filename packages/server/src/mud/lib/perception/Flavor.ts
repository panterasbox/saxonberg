/**
 * Flavor and Savor — taste, at zero distance.
 *
 * {@link Flavor} is the signal: what is on the tongue, at the strength it is
 * there, and what reaches the nose from the back of the mouth. {@link Savor} is
 * what a mouth made of it: only what this person detected, and how they like
 * it. The two are kept apart for the reason `Smell` and `Scent` are.
 *
 * A taste's strength is its amount as a multiple of that taste's threshold, as
 * a smell's is, but the ladder is its own and much less compressive: taste
 * perception runs close to linear (Stevens exponent near 1), where smell is
 * strongly compressive, so a pinch and a handful are far apart on the tongue.
 *
 * ⭐ The tongue's own closed list lives here, with where each taste is first
 * noticed and how it is taken: physiology, and no material's.
 *
 * What a mouth FEELS (heat, cool, dryness, fizz, burn, richness, a food's own
 * temperature) rides beside the tastes, on the same scale and in the row's own
 * words (`Sensation`).
 */

import type { HedonicCurve } from './Aroma';
import type { Scent, Smell } from './Smell';

/**
 * The five basic tastes — the physiology's own closed list, and the whole
 * authored flavour vocabulary. Everything a player reads about how a dish
 * tastes is DERIVED from these plus what went into it; nothing anywhere
 * authors a per-dish flavour string.
 */
export const BASIC_TASTES: readonly string[] = [
  'sweet',
  'salty',
  'sour',
  'bitter',
  'umami',
];

/** A taste a substance carries: `amount` in g/kg of the substance. */
export interface TasteTag {
  type: string;
  amount: number;
}

/**
 * Detection thresholds, g/kg: order-of-magnitude literature figures. They are
 * why a little bitter cuts through a lot of sugar. Physiology, closed with the
 * list they extend. ⭐ `burnt` is the one word a tongue has that no substance
 * may author: only heat puts it there (a `charring` change's gain, D15).
 */
export const TASTE_THRESHOLDS: Readonly<Record<string, number>> = {
  sweet: 5,
  salty: 1,
  sour: 0.5,
  bitter: 0.005,
  umami: 0.3,
  burnt: 1,
};

/**
 * How a human tongue takes each taste, in log10 of its multiple of threshold.
 * Past its peak a pleasant taste turns: too salty reads badly to nearly
 * everyone. Bitter has no peak; it only gets worse. A species may override
 * any of them (`Species.palate`), which is the grain and not the law.
 */
export const TASTE_HEDONICS: Readonly<Record<string, HedonicCurve>> = {
  sweet: { peak: 1.5, width: 1.5, valence: 1 },
  salty: { peak: 0.8, width: 1, valence: 1, spoils: true },
  sour: { peak: 0.6, width: 1, valence: 1 },
  umami: { peak: 1.2, width: 1.5, valence: 1 },
  bitter: { peak: 0, width: 3, valence: -1 },
  burnt: { peak: 0, width: 2, valence: -1 },
};

/** One of the five tastes and how far past its threshold it stands. */
export interface TasteNote {
  readonly type: string;
  readonly ou: number;
}

/** What is in a mouthful, before anybody's tongue. */
export interface Flavor {
  readonly tastes: readonly TasteNote[];
  /** What it does to a mouth, by `sensation` path. */
  readonly sensations: readonly TasteNote[];
  /** The aromas at zero distance, for the nose at the back of the mouth. */
  readonly aromas: Smell;
}

/** How someone took to a thing: a signed score and its word. No digit renders. */
export interface Liking {
  /** −1 (revolting) to 1 (delicious). */
  readonly score: number;
  readonly word: 'revolting' | 'unpleasant' | 'indifferent' | 'good' | 'delicious';
}

const TASTE_LADDER: readonly { readonly atMultiple: number; readonly word: string }[] = [
  { atMultiple: 100, word: 'overpoweringly' },
  { atMultiple: 30, word: 'strongly' },
  { atMultiple: 10, word: 'clearly' },
  { atMultiple: 3, word: 'faintly' },
  { atMultiple: 1, word: 'barely' },
];

/** One thing a mouth felt, and what it is called at that strength (`''` unsaid). */
export interface FeltNote extends TasteNote {
  readonly phrase: string;
}

/** The most a mouth names of one mouthful, tastes and sensations together. */
const NAMED_AT_ONCE = 4;
/** Under this much of its threshold a thing is a trace… */
const TRACE_OU = 3;
/** …and a trace goes unsaid beside this many plainer things. */
const PLAIN_ENOUGH = 3;

/** What a trained palate can also tell about the making of a thing. */
export interface PalateDetails {
  /** The ingredients a competent palate picks out. */
  readonly parts: readonly string[];
  /** How the making reads to a proficient one, or `null`. */
  readonly gradeBand: string | null;
  /** Game-days in the wood, to a proficient one; `0` when it cannot tell. */
  readonly maturedDays: number;
}

/** What a mouth made of a {@link Flavor}. */
export class Savor {
  public constructor(
    public readonly tastes: readonly TasteNote[],
    public readonly scent: Scent,
    public readonly liking: Liking,
    public readonly details: PalateDetails = { parts: [], gradeBand: null, maturedDays: 0 },
    public readonly felt: readonly FeltNote[] = [],
    /** A sore tongue made nothing of it. */
    public readonly sore: boolean = false,
  ) {}

  /** Everything the mouth detected, tastes and sensations: what it learns from. */
  public detected(): readonly TasteNote[] {
    return [...this.tastes, ...this.felt];
  }

  /**
   * `clearly sweet`, `fizzy`: the tastes and then the sensations, each
   * strongest first. ⭐ A mouth names the four strongest and no more, and does
   * not mention a trace (under three times its threshold) beside three plainer
   * things, so a tall drink never reads as a list of everything in it.
   */
  public tastePhrases(): string[] {
    const tastes = this.tastes.map((t) => ({ ou: t.ou, phrase: `${this.intensityOf(t.ou)} ${t.type}` }));
    const felt = this.felt.filter((f) => f.phrase !== '');
    const strongest = [...tastes, ...felt].sort((a, b) => b.ou - a.ou).slice(0, NAMED_AT_ONCE);
    const plain = strongest.filter((n) => n.ou >= TRACE_OU);
    const named = new Set<unknown>(plain.length >= PLAIN_ENOUGH ? plain : strongest);
    return [...tastes, ...felt].filter((n) => named.has(n)).map((n) => n.phrase);
  }

  /** Whether this palate can tell the time it had in the wood at all. */
  public hasAged(): boolean {
    return this.details.maturedDays > 0;
  }

  /** The time in the wood as a person says it; never a figure. */
  public ageInWords(): string {
    const days = this.details.maturedDays;
    if (days < 7) return 'a few days';
    if (days < 21) return 'a week or two';
    if (days < 45) return 'a month or so';
    if (days < 100) return 'the better part of a season';
    if (days < 200) return 'a season and more';
    if (days < 400) return 'the better part of a year';
    return 'years';
  }

  private intensityOf(ou: number): string {
    for (const step of TASTE_LADDER) {
      if (ou >= step.atMultiple) return step.word;
    }
    return 'barely';
  }
}
