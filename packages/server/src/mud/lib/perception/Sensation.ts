/**
 * Sensation — one thing a mouth FEELS that is neither a taste nor a smell: a
 * `sensation` document, in a list any pack extends.
 *
 * The five tastes are the tongue's own closed list. What a chili, a mint leaf,
 * a strong tea or a glass of soda does to a mouth is felt by other nerves, and
 * a new one is a row: `/base-library/sensations/heat`. ⭐ Named by its PATH,
 * a document's only identity, as an aroma is.
 *
 * A row states its `threshold` (g/kg at which a mouth first notices), the
 * hedonic curve the tastes and smells use, the words it is said in, and
 * whether a mouth grows used to it. A material states which it brings and how
 * much (`EdibilityMixin.sensations`); two are worked out from what a row already says
 * ({@link KernelSensations}), and two are the food's own temperature.
 */

import type { HedonicCurve } from './Aroma';

/** A sensation (by path) a substance brings, in g/kg of the substance. */
export interface SensationTag {
  type: string;
  amount: number;
}

/** A sensation's path: a pack root, then `/sensations/`, then its word. */
export const SENSATION_PATH_SHAPE = /^(\/[a-z0-9][a-z0-9._-]*)+\/sensations\/[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** The ones the kernel puts in a mouthful itself, because no row should say them twice. */
export const KernelSensations = {
  /** Alcohol's, worked out from the dose. */
  BURN: '/base-library/sensations/burn',
  /** Fat's, worked out from the nutrient amounts. */
  RICH: '/base-library/sensations/rich',
  SCALDING: '/base-library/sensations/scalding',
  STONE_COLD: '/base-library/sensations/stone-cold',
} as const;

/** What a `sensation` document says. */
export interface SensationData {
  threshold: number;
  liking: HedonicCurve;
  /** `[multiple of threshold, what it is called]`, rising. */
  words: readonly (readonly [number, string])[];
  habituates?: boolean;
}

/** How much one past helping dulls a sensation a mouth grows used to. */
const DULLED_PER_HELPING = 0.05;

export class Sensation {
  constructor(
    private readonly path: string,
    private readonly data: SensationData,
  ) {}

  /** Its path's last segment. */
  public word(): string {
    return this.path.slice(this.path.lastIndexOf('/') + 1);
  }

  /** The key a palate remembers it by. */
  public memoryKey(): string {
    return `sensation:${this.word()}`;
  }

  /** `amount` g/kg as a multiple of what a mouth first notices. */
  public strengthOf(amount: number): number {
    return amount / this.data.threshold;
  }

  /** How strong it seems to somebody who has had it `helpings` times. */
  public feltAfter(strength: number, helpings: number): number {
    return this.data.habituates === true ? strength / (1 + DULLED_PER_HELPING * helpings) : strength;
  }

  /** What it is called at this strength; `''` where it goes unsaid. */
  public phraseAt(strength: number): string {
    let said = '';
    for (const [at, phrase] of this.data.words) if (strength >= at) said = phrase;
    return said;
  }

  public getLiking(): HedonicCurve {
    return this.data.liking;
  }
}
