/**
 * Bite — ⭐ **how much of a food one mouthful, or one sitting's portion, is**
 * (food-and-drink D8): its mass, and the room it takes in the stomach.
 *
 * One arithmetic for every mouth: `eat` (`EatingMixin`), a fed animal
 * (`BondedMixin`) and `taste` (`PalateMixin`) all ask here, so a farm dog and
 * its owner take the same share off a ham, and what is swallowed is what the
 * ham loses.
 *
 * A **portion** stops at `eating.portionKg` or at the room it takes
 * (`EAT_PORTION_LITRES`), whichever comes first: 0.4 kg of roast, and a tenth
 * of a kilo of bread, which is mostly air. Never more than there is: an egg is
 * an egg. ⭐ A last scrap under a tenth of the bite goes with it, so nothing
 * is left behind as a crumb with no weight.
 */

import type Material from "../material/Material";
import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../config/AppSettings";
import { METABOLIC_DEFAULTS } from "./Metabolic";

/** The share of a bite a remainder must reach to be worth leaving. */
const SCRAP_SHARE = 0.1;

/** Water's, for a row or a fixture that states no density. */
const WATER_KG_PER_M3 = 1000;

/** Numeric AppSetting read, falling back to the seeded literal. */
function dial(key: string, fallback: number): number {
  try {
    const n = Number.parseFloat(AppApi.setting(key));
    return n > 0 ? n : fallback;
  } catch {
    // @quiet no settings store (a unit fixture): the seeded literal stands
    return fallback;
  }
}

export class Bite {
  /** What it weighs. */
  public readonly kg: number;
  /** The room it takes in a stomach. */
  public readonly litres: number;

  /**
   * @param heldKg What there is of the food.
   * @param material What it is made of; its density turns weight to room.
   * @param size `portion` is what one `eat` takes; `taste` is a mouthful.
   */
  constructor(heldKg: number, material: Material, size: "portion" | "taste") {
    const density = material.getDensity().rawValue() || WATER_KG_PER_M3;
    const most =
      size === "taste"
        ? dial(AppSettingKeys.eatingTasteKg, 0.01)
        : Math.min(
            dial(AppSettingKeys.eatingPortionKg, 0.4),
            (METABOLIC_DEFAULTS.EAT_PORTION_LITRES * density) / 1000,
          );
    this.kg = heldKg - most < most * SCRAP_SHARE ? heldKg : most;
    this.litres = (this.kg / density) * 1000;
  }
}
