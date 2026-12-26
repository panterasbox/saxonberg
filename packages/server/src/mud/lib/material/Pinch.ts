/**
 * PinchMixin — *it is added by the pinch*: salt, sugar, vinegar, oil, honey.
 * What a hand takes of it to season a dish: which word, and how much.
 *
 * A capability of a material (material-decomposition D1), and not a field on
 * `EdibilityMixin`, for `MouthfeelMixin`'s reason: hardly any food is a
 * seasoning, and a blank on every loaf and root would be a gap on each. A
 * class that composes it is matter somebody seasons with, and *is this a
 * seasoning* is `MixinApi.hasPinch(m)` with a pinch authored.
 *
 * ⭐ A made dish (a tomato sauce) has no material of its own, so its RECIPE
 * states the same thing under the same key (`Recipe.getPinch`).
 */

import type { FieldMeta, MixinConstructor } from '../mixin';

/** The three measures a hand gives. Closed: a hand has no fourth. */
export const PINCH_WORDS = ['pinch', 'spoonful', 'splash'] as const;
export type PinchWord = (typeof PINCH_WORDS)[number];

/** One seasoning's worth: *a pinch*, two grams of it. */
export class PinchMeasure {
  public readonly word: PinchWord;
  public readonly grams: number;

  /** ⛔ Throws on a word no hand gives and on an amount of nothing. */
  public constructor(value: { word: string; grams: number }) {
    const word = PINCH_WORDS.find((w) => w === value?.word);
    if (word === undefined || !(value.grams > 0) || !Number.isFinite(value.grams)) {
      throw new RangeError(
        `a pinch is { word: ${PINCH_WORDS.join(' | ')}, grams: more than nothing }, got ${JSON.stringify(value)}`,
      );
    }
    this.word = word;
    this.grams = value.grams;
  }

  public kilograms(): number {
    return this.grams / 1000;
  }
}

export interface Pinch {
  /** What a hand adds of it at a time; `null` when its row does not say. */
  getPinch(): PinchMeasure | null;
  setPinch(value: { word: string; grams: number }): void;
}

export function PinchMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class PinchMixin extends Base implements Pinch {
    static _mixinName = 'PinchMixin';

    static fieldMeta: FieldMeta = {
      pinch: { persistent: true, authorable: true },
    };

    public pinch: PinchMeasure | null = null;

    public getPinch(): PinchMeasure | null {
      return this.pinch;
    }

    public setPinch(value: { word: string; grams: number }): void {
      this.pinch = new PinchMeasure(value);
    }
  };
}
