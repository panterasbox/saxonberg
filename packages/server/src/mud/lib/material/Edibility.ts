/**
 * EdibilityMixin — *it can be EATEN.*
 *
 * Composing this IS the fact: the authored `edibility` flag is retired
 * (decomposition D9), and "can this be eaten" is `MixinApi.hasEdibility(m)`. Carries the five tastes, the dietary nutrients and their amounts, and
 * what one serving is.
 *
 * A capability of a material, named for the substance's physics, never for
 * a process that reads it (material-decomposition D1). A consumer narrows
 * with `MixinApi.hasEdibility(m)` and never on a material's class.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { BASIC_TASTES, type TasteTag } from '../perception/Flavor';
import type { SensationTag } from '../perception/Sensation';
import { PerceptionApi } from '../../api/perception';
import { PinchMeasure } from './PinchMeasure';

export type { TasteTag } from '../perception/Flavor';

export interface Edibility {
  getNutrients(): readonly string[];
  setNutrients(value: string[]): void;
  getNutrientAmounts(): Readonly<Record<string, number>>;
  setNutrientAmounts(value: Record<string, number>): void;
  getServingKg(): number;
  setServingKg(value: number): void;
  getTastes(): readonly TasteTag[];
  setTastes(value: readonly TasteTag[]): void;
  /** What it does to a mouth besides its taste, g/kg of each; none for most foods. */
  getSensations(): readonly SensationTag[];
  setSensations(value: readonly SensationTag[]): Promise<void>;
  /** What a hand adds of it at a time to season a dish; `null` for what nobody seasons with. */
  getPinch(): PinchMeasure | null;
  setPinch(value: { word: string; grams: number }): void;
}

export function EdibilityMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class EdibilityMixin extends Base implements Edibility {
    static _mixinName = 'EdibilityMixin';

    static fieldMeta: FieldMeta = {
      tastes: { persistent: true, spoiler: 1, spoilerName: 0 },
      sensations: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
      pinch: { persistent: true, authorable: true },

      // ── What it does to you. The most worth finding out. ──
      nutrients: { persistent: true, spoiler: 1, spoilerName: 0 },
      nutrientAmounts: { persistent: true, spoiler: 1, spoilerName: 0 },
      // ⭐ What one serving is, kg — the unit of the two rows around it.
      // Collapsed like its siblings: knowing it is knowing the label.
      servingKg: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
    };


    /**
     * Tagged nutrient categories (`'protein'`, `'water'`, `'sugar'`) —
     * what this is a food FOR. How much of each it holds is
     * {@link nutrientAmounts}, and a row states both.
     */
    protected nutrients: string[] = [];

    /**
     * ⭐ How much of each nutrient is in it: tag → **mg in a KILOGRAM** of
     * this material (bread's `carb: 500000` is half of it by weight), so a
     * row's figures never add past 1,000,000. The one unit for every reader:
     * what it feeds (`Metabolic.routeIntake`), the label `look` prints, what
     * is left as waste, the milk that makes curd, the sugar a must ferments.
     * A flat `Record<string, number>` → default-applier round-trip (the
     * `reserves` precedent), no marshaller.
     */
    protected nutrientAmounts: Record<string, number> = {};

    /**
     * ⭐ **What one serving of this material is, in kg** — the unit every
     * dose on this row ({@link toxicity}) is per (ceramics re-plan R1-D1),
     * and what a counted serving of it weighs. `0` = unauthored,
     * and the serving derives as the `nutrition.servingLitres` dial (a
     * quarter litre) at this material's density — read it through
     * `MaterialApi.servingKgOf`, never here, so the default lives in one
     * place.
     *
     * ⭐ A blend stores what went into it as mass FRACTIONS (`makeup`), and
     * a part's servings derive at the read: `fraction × hostKg / servingKg`.
     * So this is what keeps a martini at gin 19 + vermouth 1.4: gin's serving
     * is its bar measure (60 ml × 940 kg/m³), and a recipe that uses gin AT
     * its measure gives exactly one serving of it.
     */
    protected servingKg = 0;

    /**
     * ⭐ **The basic tastes this substance carries** — a closed five-word
     * vocabulary (`sweet` · `salty` · `sour` · `bitter` · `umami`), the
     * physiology's own list and not a flavour-note bank.
     *
     * ⚠ It is deliberately NOT prose. What a dish tastes *like* is derived
     * from what went into it, projected through the taster's own palate:
     * a novice cook gets the dominant tastes, someone competent picks out
     * the ingredients, and an expert reads the grade. Authoring a
     * "flavour string" per dish is the retired per-dish-material
     * anti-pattern wearing a different hat — see
     * [docs/subsystems/spoilage.md] and `crafting.md`.
     *
     * Empty is the honest default: most materials have never been tasted
     * by anybody who wrote them down.
     */
    protected tastes: TasteTag[] = [];

    /**
     * ⭐ **What it is FELT to do in the mouth**, apart from its taste: a soda's
     * fizz, a red wine's tannin, mint's cool, a chili's heat. Any food's row may
     * say so. ⚠ None is a true answer and no gap in the data: most foods do
     * nothing of the kind. ⭐ Two are never authored: alcohol's burn and fat's
     * richness are worked out from the dose and the nutrients the row already
     * states (`BlendLabel.notes`).
     */
    protected sensations: SensationTag[] = [];

    /**
     * ⭐ **What a hand takes of it to season a dish**: a pinch of salt, a spoonful
     * of honey, a splash of vinegar. Stating one is what makes any food a
     * seasoning; `null` is matter nobody seasons with, and no gap in the data.
     * A made dish (a tomato sauce) has no material of its own, so its RECIPE
     * states the same thing under the same key (`Recipe.getPinch`).
     */
    protected pinch: PinchMeasure | null = null;


    public getNutrients(): readonly string[] { return this.nutrients; }
    public setNutrients(value: string[]): void { this.nutrients = value; }

    public getNutrientAmounts(): Readonly<Record<string, number>> {
      return this.nutrientAmounts;
    }
    public setNutrientAmounts(value: Record<string, number>): void {
      if (value === null || typeof value !== 'object') {
        throw new TypeError(
          'Material.setNutrientAmounts: expected a Record<string, number>',
        );
      }
      for (const [k, v] of Object.entries(value)) {
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
          throw new RangeError(
            `Material.setNutrientAmounts['${k}']: expected a finite number >= 0`,
          );
        }
      }
      this.nutrientAmounts = { ...value };
    }

    /** The AUTHORED serving, kg; `0` = unauthored (see `MaterialApi.servingKgOf`). */
    public getServingKg(): number {
      return this.servingKg;
    }
    public setServingKg(value: number): void {
      this.servingKg = Number.isFinite(value) && value > 0 ? value : 0;
    }

    /** The basic tastes this substance carries (may be empty). */
    public getTastes(): readonly TasteTag[] { return this.tastes; }
    /** Set the basic tastes. Unknown words are dropped — the set is closed. */
    /** ⚠ Throws on an unknown taste or a non-positive amount: never a quiet drop. */
    public setTastes(value: readonly TasteTag[]): void {
      if (!Array.isArray(value)) {
        throw new TypeError('Material.setTastes: expected a list of { type, amount }');
      }
      this.tastes = value.map((tag: TasteTag) => {
        if (!(BASIC_TASTES as readonly string[]).includes(tag?.type) || !(tag.amount > 0)) {
          throw new TypeError(
            `Material.setTastes: '${String(tag?.type)}' needs one of ${BASIC_TASTES.join(', ')} and a positive amount (g/kg)`,
          );
        }
        return { type: tag.type, amount: tag.amount };
      });
    }

    public getSensations(): readonly SensationTag[] { return this.sensations; }
    /** ⛔ One with no document fails here, which is also what loads it. */
    public async setSensations(value: readonly SensationTag[]): Promise<void> {
      this.sensations = await PerceptionApi.sensations().resolveTags(value, 'Material.sensations');
    }

    public getPinch(): PinchMeasure | null { return this.pinch; }
    /** ⛔ Throws on a word no hand gives and on an amount of nothing. */
    public setPinch(value: { word: string; grams: number }): void {
      this.pinch = new PinchMeasure(value);
    }
  };
}
