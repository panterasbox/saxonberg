/**
 * RecipeSlot — one thing a recipe asks for, and the decision whether a given
 * thing answers it.
 *
 * ⭐ A slot is asked for in one of four ways (food-and-drink D20):
 *
 *   - `category` — it must be filled, with that;
 *   - `oneOf: [fat, suet]` — it must be filled, with any one of these; the
 *     first listed is what the plain dish uses;
 *   - `optional: true` — it may be left out, and the plain dish leaves it out;
 *   - `upTo: 3` — nothing, or as many as three things of the category (a
 *     pizza's toppings).
 *
 * The last two, and a `oneOf`, are the cook's to choose. `measureL`, `count` or
 * `massKg` is the amount of EACH thing that fills the slot: a pour, so many
 * pieces, or as much as weighs that: two apples, thirty cherries, a cup out of a sack of rice.
 *
 * A slot's name is a singular noun: a refusal counts it (*up to three toppings*).
 *
 * A category is a Material tag, or `recipe:<word>`: the making of that recipe
 * (a sauce, a broth, a loaf).
 */

import { ContentError } from '../errors';
import { Grade, GRADE_BANDS } from './Grade';
import type { SlotMatter } from './Ingredient';

/** A slot as a row writes it. */
export interface RecipeInputSlot {
  slot: string;
  category?: string;
  /** Any one of these fills it, instead of `category`. */
  oneOf?: string[];
  minGrade: string;
  /** Poured (`bulk`, the default) or carried (`item`). */
  kind?: 'bulk' | 'item';
  /** Consumed volume in litres — bulk slots only. */
  measureL?: number;
  /** Units consumed — item slots only (default 1). */
  count?: number;
  /** As many pieces as come to this weight, or this much off a big one, instead of a `count` — item slots only. */
  massKg?: number;
  /** May be left out. */
  optional?: boolean;
  /** Nothing, or up to this many things of the category. */
  upTo?: number;
  /** The share of a poured measure that is not in the dish: fat goes back in its crock, and boiling water is tipped out. */
  returns?: number;
}

/** Every key a slot may state. */
const SLOT_KEYS: readonly string[] = [
  'slot', 'category', 'oneOf', 'minGrade', 'kind', 'measureL', 'count', 'massKg', 'optional', 'upTo', 'returns',
];

/** A category that names a recipe rather than a tag. */
export const RECIPE_PREFIX = 'recipe:';

export class RecipeSlot {
  public readonly slot: string;
  /** What it asks for, the plain dish's first; one entry unless it is a `oneOf`. */
  public readonly asks: readonly string[];
  public readonly minGrade: string;
  public readonly kind: 'bulk' | 'item' | undefined;
  public readonly measureL: number | undefined;
  public readonly count: number | undefined;
  public readonly massKg: number | undefined;
  public readonly returns: number;
  private readonly authored: Readonly<RecipeInputSlot>;

  /** Reads one authored slot; a malformed one is a content error naming `at`. */
  public constructor(raw: unknown, path: string, at: string) {
    const fail = (key: string, why: string): never => {
      throw new ContentError(path, key ? `${at}.${key}` : at, why);
    };
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) fail('', 'is not a mapping');
    const slot = raw as RecipeInputSlot;
    for (const key of Object.keys(slot)) {
      if (!SLOT_KEYS.includes(key)) fail(key, `a slot has no '${key}' key (${SLOT_KEYS.join(', ')})`);
    }
    if (slot.kind !== undefined && slot.kind !== 'bulk' && slot.kind !== 'item') {
      fail('kind', `'${String(slot.kind)}' is not bulk or item`);
    }
    if (slot.minGrade !== undefined && (slot.minGrade as string) !== '' && !Grade.isBand(slot.minGrade)) {
      fail('minGrade', `'${String(slot.minGrade)}' is not a grade band (${GRADE_BANDS.join(', ')})`);
    }
    // ⭐ An amount in the other shape's key: `count: 1` on a slot with no
    // `kind:` is a bulk slot that wants zero litres of a thing nobody holds as
    // bulk, which is how `steep-barley` shipped a chain that could never start.
    if (slot.kind === 'item' && slot.measureL !== undefined) {
      fail('measureL', 'measures litres on an item slot — give a `count`');
    }
    if (slot.kind !== 'item' && slot.count !== undefined) {
      fail('count', 'counts things on a bulk slot — say `kind: item`, or give a `measureL`');
    }
    if (slot.massKg !== undefined) {
      if (typeof slot.massKg !== 'number' || !(slot.massKg > 0)) fail('massKg', 'is a weight in kilograms');
      if (slot.kind !== 'item') fail('massKg', 'weighs things on a bulk slot — say `kind: item`, or give a `measureL`');
      if (slot.count !== undefined) fail('massKg', 'and `count` both say how much — keep one');
    }
    const word = (v: unknown): boolean => typeof v === 'string' && v !== '' && v !== RECIPE_PREFIX;
    if (slot.oneOf !== undefined) {
      if (!Array.isArray(slot.oneOf) || slot.oneOf.length < 2 || !slot.oneOf.every(word)) {
        fail('oneOf', 'lists two categories or more, the plain one first');
      }
      if (slot.category !== undefined) fail('category', 'and `oneOf` both say what fills the slot — keep one');
    } else if (!word(slot.category)) {
      fail('category', 'says what fills the slot: a material tag, or recipe:<word>');
    }
    if (slot.optional !== undefined && typeof slot.optional !== 'boolean') fail('optional', 'is true or false');
    if (slot.upTo !== undefined) {
      if (!Number.isInteger(slot.upTo) || slot.upTo < 1) fail('upTo', 'is a whole number, one or more');
      if (slot.optional !== undefined || slot.oneOf !== undefined) {
        fail('upTo', 'already means none to that many of one category — drop `optional` and `oneOf`');
      }
    }
    if (slot.returns !== undefined) {
      if (typeof slot.returns !== 'number' || !(slot.returns > 0 && slot.returns < 1)) {
        fail('returns', 'is the share that goes back, between 0 and 1');
      }
      if (slot.kind === 'item') fail('returns', 'gives back a poured measure — an item is used up');
    }
    this.authored = slot;
    this.slot = slot.slot;
    this.asks = slot.oneOf ?? [slot.category!];
    this.minGrade = slot.minGrade;
    this.kind = slot.kind;
    this.measureL = slot.measureL;
    this.count = slot.count;
    this.massKg = slot.massKg;
    this.returns = slot.returns ?? 0;
  }

  /** What the plain dish puts in it. */
  public get category(): string {
    return this.asks[0]!;
  }

  /** A thing you carry, rather than a measure you pour. */
  public isItem(): boolean {
    return this.kind === 'item';
  }

  /** The dish is made without it unless the cook says so. */
  public isOptional(): boolean {
    return this.authored.optional === true || this.authored.upTo !== undefined;
  }

  /** The cook has a say in what fills it. */
  public isChoice(): boolean {
    return this.isOptional() || this.asks.length > 1;
  }

  /** How many things it holds, each at the slot's own count or measure. */
  public capacity(): number {
    return this.authored.upTo ?? 1;
  }

  /** The matter is of the kind asked for, good enough or not. `asks` narrows a `oneOf`. */
  public answers(m: Pick<SlotMatter, 'kind' | 'tags' | 'madeBy'>, asks: readonly string[] = this.asks): boolean {
    if (m.kind !== (this.isItem() ? 'item' : 'bulk')) return false;
    return asks.some((a) =>
      a.startsWith(RECIPE_PREFIX) ? m.madeBy.includes(a.slice(RECIPE_PREFIX.length)) : m.tags.includes(a),
    );
  }

  /** …and good enough. */
  public takes(m: SlotMatter, asks: readonly string[] = this.asks): boolean {
    return this.answers(m, asks) && m.grade.compareTo(Grade.of(this.minGrade)) >= 0;
  }

  /** Whether this many pieces, weighing this, are enough for one filling of it. */
  public isFilledBy(pieces: number, kg: number): boolean {
    return this.massKg !== undefined ? kg >= this.massKg - 1e-9 : pieces >= (this.count ?? 1);
  }

  /**
   * ⭐ How much a slot that asks a weight takes OFF a piece weighing `eachKg`,
   * with `kg` of it filled: what is still wanted, when the piece is more than
   * twice all the slot asks (a cup out of a sack, a knob off a lump of suet);
   * `0` when it goes in whole, as an apple does. Twice, as a mend draws its stock.
   */
  public cutFrom(eachKg: number, kg = 0): number {
    if (this.massKg === undefined || eachKg <= 2 * this.massKg) return 0;
    return Math.max(0, this.massKg - kg);
  }

  /** What it wants, in words, for a refusal (`tomato sauce`). */
  public wants(): string {
    const a = this.category;
    return a.startsWith(RECIPE_PREFIX) ? a.slice(RECIPE_PREFIX.length).replace(/-/g, ' ') : a;
  }

  /** The slot as its row writes it. */
  public toData(): RecipeInputSlot {
    return { ...this.authored };
  }
}
