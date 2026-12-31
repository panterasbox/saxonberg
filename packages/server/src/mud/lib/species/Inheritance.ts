/**
 * Inheritance — ⭐ **one heritable measure of one body**: a height, a foot,
 * what its mouth makes of salt.
 *
 * Two parents and a life. Each parent gives a standard score (how far from
 * the kind's mean, in the kind's own spread), the rest is the body's own
 * luck, and the weights are the textbook ones:
 *
 *     z = h² · (z₁ + z₂)/2 + √(1 − h⁴/2) · zₑ        value = mean · (1 + spread · z)
 *
 * (or `value = deviation · z` for a measure that is itself how far from ordinary
 * somebody is, an {@link OffsetSpec}: its mean is 0, and a share of nothing is
 * nothing), so the population keeps its spread from one generation to the next, and a
 * child regresses toward the mean by exactly what is not inherited.
 *
 * Parents nobody recorded are IMPLICIT: their scores are drawn from the
 * body's born key, as is its luck — seeded, never rolled, so the same body
 * measures the same on every read and after every restart, and nothing is
 * stored. Known parents ({@link Heritage}) replace the two draws and nothing
 * else. A body with no key (`null`: nothing says which individual it is) has
 * no draw at all, and is its kind's mean.
 *
 * A measure may go WITH another (a foot with a height): the shared part is
 * the other's score, and only what is left over is inherited on its own.
 */

import { Seeded } from '../Seeded';

/** The heritable measures a body is born with. */
export type BodyLocus = 'stature' | 'foot';

/** One measure as the kind has it: what is usual, and how it varies. */
export interface LocusSpec {
  /** The kind's mean, meters. */
  readonly mean: number;
  /** The coefficient of variation: one standard deviation over the mean. */
  readonly spread: number;
  /** The share of the variance parents account for, 0 to 1 (h²). */
  readonly heritability: number;
  /** An {@link OffsetSpec}'s: a size varies by a share of its mean. */
  readonly deviation?: undefined;
}

/**
 * ⭐ A measure whose ordinary value is 0: how far to one side of its kind a body
 * is, in the measure's own units. There is one for every note a mouth knows, so
 * it is keyed by a word and never listed.
 */
export interface OffsetSpec {
  /** One standard deviation, in the measure's own units. */
  readonly deviation: number;
  /** The share of the variance parents account for, 0 to 1 (h²). */
  readonly heritability: number;
}

/** Something said, that stands until whoever said it says otherwise. */
export class Said {
  private retired = false;

  /** It was said otherwise, or whoever said it is gone. */
  public retire(): void {
    this.retired = true;
  }

  public isCurrent(): boolean {
    return !this.retired;
  }
}

/**
 * ⭐ **How one kind's members measure**, as one value its species hands out.
 * Whatever a species is told that would change it retires the value, and the
 * species makes another: a body that keeps what it measured by one asks
 * {@link isCurrent}, and never trusts a kind that has since been restated. A
 * kind that leaves its height to its body plan goes by what the plan has said
 * (`from`), and only for as long as the plan says it.
 */
export class KindMeasures extends Said {
  constructor(
    public readonly stature: LocusSpec,
    /** The foot, and how closely it goes with the height (−1 to 1). */
    public readonly foot: LocusSpec & { readonly withStature: number },
    private readonly from: Said | null = null,
  ) {
    super();
  }

  public override isCurrent(): boolean {
    return super.isCurrent() && (this.from?.isCurrent() ?? true);
  }
}

/** Two parents, each by their own measures (a body's in meters). */
export interface Heritage<L extends string = BodyLocus> {
  readonly parents: readonly [Readonly<Record<L, number>>, Readonly<Record<L, number>>];
}

/**
 * ⭐ What is known of a body's two parents. Their sizes are listed, for there are
 * two; what they were born making of a note is asked by the note, for there is
 * no end of those.
 */
export interface BodyHeritage extends Heritage {
  /** What each was born making of the note `locus` keys, or `null` where nobody recorded it. */
  offsets(locus: string): readonly [number, number] | null;
}

/** The measure this one goes with, and how closely. */
export interface GoesWith<L extends string = BodyLocus> {
  readonly of: Inheritance<L>;
  /** The other measure as this body has it, meters (drawn or stated). */
  readonly value: number;
  /** Their correlation in the kind, −1 to 1. */
  readonly correlation: number;
}

/** A foot's usual share of a body's height, for a kind that states no foot. */
export const FOOT_SHARE = 0.152;

/** No draw is farther out than this many standard deviations. */
const FARTHEST = 3;

export class Inheritance<L extends string = BodyLocus> {
  constructor(
    /** A size, unless the caller says which other kind of measure it is. */
    private readonly locus: NoInfer<L>,
    private readonly spec: LocusSpec | OffsetSpec,
    private readonly bornKey: string | null,
    private readonly heritage: Heritage<L> | null = null,
    private readonly goesWith: GoesWith<L> | null = null,
  ) {}

  /** This body's measure: meters for a size, its own units for an offset. */
  public value(): number {
    if (this.spec.deviation !== undefined) return this.spec.deviation * this.score();
    return this.spec.mean * (1 + this.spec.spread * this.score());
  }

  /** This body's standard score: how far from its kind's mean it was born. */
  public score(): number {
    const own = this.inherited();
    if (this.goesWith === null) return own;
    const { of, value, correlation } = this.goesWith;
    return correlation * of.scoreOf(value) + Math.sqrt(1 - correlation * correlation) * own;
  }

  /** The standard score of a measure in this kind, {@link value} undone; 0 for a kind that does not vary. */
  public scoreOf(value: number): number {
    if (this.spec.deviation !== undefined) return this.spec.deviation > 0 ? value / this.spec.deviation : 0;
    const { mean, spread } = this.spec;
    return mean > 0 && spread > 0 ? (value / mean - 1) / spread : 0;
  }

  /** The part this measure inherits on its own, as a standard score. */
  private inherited(): number {
    if (this.bornKey === null) return 0;
    const seed = Seeded.ofString(this.bornKey);
    const h2 = this.spec.heritability;
    const [first, second] = this.heritage
      ? this.heritage.parents.map((p) => this.parentScore(p))
      : [this.draw(seed, 'parent-1'), this.draw(seed, 'parent-2')];
    return (h2 * (first! + second!)) / 2 + Math.sqrt(1 - (h2 * h2) / 2) * this.draw(seed, 'own');
  }

  /** A known parent's score, less what its other measure already carries. */
  private parentScore(parent: Readonly<Record<L, number>>): number {
    const score = this.scoreOf(parent[this.locus]);
    if (this.goesWith === null) return score;
    const { of, correlation } = this.goesWith;
    const left = Math.sqrt(1 - correlation * correlation);
    return left > 0 ? (score - correlation * of.scoreOf(parent[of.locus])) / left : 0;
  }

  /** A standard normal draw (Box–Muller) for one of the body's sources. */
  private draw(seed: number, source: string): number {
    const u = Math.max(Seeded.unit(seed, Seeded.ofString(`${this.locus}:${source}:r`)), Number.EPSILON);
    const v = Seeded.unit(seed, Seeded.ofString(`${this.locus}:${source}:a`));
    const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    return Math.max(-FARTHEST, Math.min(FARTHEST, z));
  }
}
