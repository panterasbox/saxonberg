/**
 * PinchMeasure — one seasoning's worth of a thing: which word a hand has for
 * it, and how much that is. Matter states it on its material row
 * (`EdibilityMixin.pinch`), a made dish on its recipe (`Recipe.getPinch`).
 */

/** The three measures a hand gives. Closed: a hand has no fourth. */
export const PINCH_WORDS = ['pinch', 'spoonful', 'splash'] as const;
export type PinchWord = (typeof PINCH_WORDS)[number];
/** The same words as somebody types them, one or many: `3 pinches of salt`. */
export const HAND_MEASURES: ReadonlySet<string> = new Set(['pinch', 'pinches', 'spoonful', 'spoonfuls', 'splash', 'splashes']);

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
