/**
 * TasteModality — the gustatory (contact) singleton: what is in a mouthful.
 *
 * The contact-sense twin of `SmellModality.emissionOf`. A blend works out from
 * what actually went in, a loaf no differently from a martini: each taste's amount is its parts' amounts by mass
 * fraction, so a pinch of salt in a pot reads barely, brine overpoweringly, and
 * a little quinine reads clearly through a lot of sugar with no rule written
 * for it.
 *
 * What a mouth feels adds up the same way (a drop of chili oil through a pot),
 * and one thing more is read off the food itself: how hot it is, of a dish
 * that is served hot.
 */

import { Modality } from '../../../lib/perception/Modality';
import { Smell, type SmellSourceRef } from '../../../lib/perception/Smell';
import { TASTE_THRESHOLDS, type Flavor, type TasteNote } from '../../../lib/perception/Flavor';
import { KernelSensations } from '../../../lib/perception/Sensation';
import type Material from '../../../lib/material/Material';
import { DissolvedAromatics } from '../../../lib/metabolism/DissolvedAromatics';
import { Freshness } from '../../../lib/material/Freshness';
import { BlendLabel } from '../../../lib/metabolism/BlendLabel';
import type RecipeCatalogue from '../catalogue/RecipeCatalogue';
import type { BulkPayload } from '../../../lib/bulk/Bulkable';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { PerceptionApi } from '../../../api/perception';
import { MaterialApi } from '../../../api/material';
import { CraftingApi } from '../../../api/crafting';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { TemplatePaths } from '../../../lib/paths';
import { CURE_SALT_G_PER_KG } from '../../../lib/material/Moisture';

/**
 * How strongly a dish at the edge of scalding, or of stone cold, reads: well
 * clear of what a dull tongue misses, and a kelvin more for each past it.
 */
const TEMPERATURE_OU = 30;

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

export class TasteModality extends Modality {
  /** What a mouthful of `thing` holds; empty for what is not in reach of a tongue. */
  public flavorOf(thing: Stuff): Flavor {
    let payload: BulkPayload | null = null;
    let material: Material | null = null;
    const aromas: SmellSourceRef[] = [];
    const add = (aroma: string, ou: number): void => {
      if (ou > 0) aromas.push({ stuffId: thing.stuffId, aroma, ou, hops: 0 });
    };

    // ⭐ One record, whichever carries it: a pool stores it, a solid answers it.
    if (
      MixinApi.isBulkable(thing) &&
      thing.hasInteriorBulk() &&
      !thing.isBulkEmpty('interior')
    ) {
      // The rot first: reading it brings the vessel's own heat up to now, and
      // what that heat did to the parts is in the record read after it.
      const rot = new Freshness(thing.getBulk('interior')).rotNote();
      if (rot) add(rot.aroma, rot.ou);
      payload = thing.getBulkPayload('interior');
      material = thing.getBulkMaterial('interior');
    } else if (MixinApi.isTangible(thing)) {
      material = thing.getMaterial();
      if (MixinApi.isFresh(thing)) {
        payload = thing.ingestPayload();
        const rot = thing.rotNote();
        if (rot) add(rot.aroma, rot.ou);
      }
    }
    for (const part of payload?.makeup ?? []) {
      if (!MaterialApi.materials().peek(part.materialPath)) {
        PerceptionApi.aromas().loadRow(part.materialPath);
      }
    }

    const { tastes, feelings } = this.blended(payload, material, add);
    const temperature = this.temperatureNote(thing, payload, material);
    if (temperature && PerceptionApi.sensations().resolve(temperature.type)) feelings.push(temperature);
    feelings.sort((a, b) => b.ou - a.ou);
    return { tastes, sensations: feelings, aromas: Smell.of(aromas) };
  }

  /**
   * ⭐ What a food is like that is not in front of anybody: named by a material's
   * path or a recipe's, as a childhood remembers it. A recipe answers with the
   * substance it names and what the working itself puts in, the smoke and the
   * salt; it does not cook the dish. `null` for a path nothing answers to.
   */
  public async flavorOfFood(path: string): Promise<{ dish: string; flavor: Flavor } | null> {
    const catalogue = await StuffApi.singleton<RecipeCatalogue>(TemplatePaths.recipeCatalogue);
    const recipe = catalogue.getRecipeAt(path);
    const materialPath = recipe ? recipe.getOutputMaterial() : path;
    const material = materialPath === '' ? null : await MaterialApi.materials().ensure(materialPath);
    if (!recipe && !material) return null;
    const aromas: SmellSourceRef[] = [];
    const add = (aroma: string, ou: number): void => {
      if (ou > 0) aromas.push({ stuffId: '', aroma, ou, hops: 0 });
    };
    const imparts = (recipe?.getImparts() ?? []).map(({ type, amount }) => ({ type, amount }));
    const solute = recipe?.getCure()?.solute ?? 0;
    const { tastes, feelings } = this.blended({ dissolvedAromatics: imparts, water: { moisture: 1, solute } }, material, add);
    return { dish: recipe?.getRecipeId() ?? path, flavor: { tastes, sensations: feelings, aromas: Smell.of(aromas) } };
  }

  /** The tastes and the feelings of matter and the record it carries; each smell goes to `add`. */
  private blended(
    payload: BulkPayload | null,
    material: Material | null,
    add: (aroma: string, ou: number) => void,
  ): { tastes: TasteNote[]; feelings: TasteNote[] } {
    const amounts = new Map<string, number>();
    const felt = new Map<string, number>();
    for (const { fraction, tastes, smells, sensations } of new BlendLabel(payload, material).notes()) {
      for (const tag of tastes) {
        amounts.set(tag.type, (amounts.get(tag.type) ?? 0) + tag.amount * fraction);
      }
      for (const tag of smells) add(tag.aroma, tag.strength * fraction);
      for (const tag of sensations) felt.set(tag.type, (felt.get(tag.type) ?? 0) + tag.amount * fraction);
    }
    // ⭐ A cure is tasted: what it took up is salt.
    const solute = payload?.water?.solute ?? 0;
    if (solute > 0) {
      amounts.set('salty', (amounts.get('salty') ?? 0) + solute * CURE_SALT_G_PER_KG);
    }
    // ⭐ What a payload states about itself outranks the row: a well gone
    // salty is read off the water it holds. 1 ppt is 1 g/kg.
    if (typeof payload?.salinityPpt === 'number') {
      amounts.set('salty', payload.salinityPpt);
    }
    for (const tag of payload?.dissolvedAromatics ?? []) {
      const threshold = DissolvedAromatics.thresholdFor(tag.type);
      if (threshold !== null && threshold > 0) add(tag.type, tag.amount / threshold);
    }

    const tastes: TasteNote[] = [...amounts.entries()]
      .map(([type, amount]) => ({ type, ou: amount / (TASTE_THRESHOLDS[type] ?? 1) }))
      .sort((a, b) => b.ou - a.ou);
    const feelings: TasteNote[] = [];
    for (const [type, amount] of felt) {
      const row = PerceptionApi.sensations().resolve(type);
      if (row) feelings.push({ type, ou: row.strengthOf(amount) });
    }
    return { tastes, feelings };
  }

  /** Whether `food` is hot enough to burn a tongue that hurries it. */
  public scalds(food: Stuff): boolean {
    return MixinApi.isThermal(food) && food.getTemperature().rawValue() >= this.scaldingK();
  }

  private scaldingK(): number {
    return dial(AppSettingKeys.eatingScaldingK, 345);
  }

  /**
   * ⭐ What `look` says of a food's heat (food and drink, § The screen): at the line
   * where it burns a tongue, and at the one where a hot dish is stone cold; `''`
   * between, and `''` for a drink, which nobody eats. What is meant to be
   * eaten cold has never gone cold.
   */
  public heatLine(food: Stuff): string {
    const { payload, material } = this.recordOf(food);
    if (material === null || !MaterialApi.blendEdibility(payload, material)) return '';
    const drunk = material.getTemplatePath() === TemplatePaths.genericBlend || MixinApi.hasSolution(material);
    if (!drunk && this.scalds(food)) return 'It is too hot to eat in a hurry.';
    return this.underStoneCold(food) > 0 && this.comesHot(food, payload, material) ? 'It has gone cold.' : '';
  }

  /**
   * ⭐ Scalding, or stone cold: said only of a dish its recipe serves hot (or
   * a cooked one that is nobody's recipe), so an ice is not stone cold and a
   * loaf on the shelf is only a loaf.
   */
  private temperatureNote(food: Stuff, payload: BulkPayload | null, material: Material | null): TasteNote | null {
    if (!MixinApi.isThermal(food) || !this.comesHot(food, payload, material)) return null;
    const over = food.getTemperature().rawValue() - this.scaldingK();
    if (over >= 0) return { type: KernelSensations.SCALDING, ou: TEMPERATURE_OU + over };
    const under = this.underStoneCold(food);
    return under > 0 ? { type: KernelSensations.STONE_COLD, ou: TEMPERATURE_OU + under } : null;
  }

  /** Whether it is a dish that should be hot. A dish's recipe rides what it holds, a pizza's the pizza. */
  private comesHot(food: Stuff, payload: BulkPayload | null, material: Material | null): boolean {
    const recipeId = payload?.recipeId ?? (payload === null && MixinApi.isCrafted(food) ? food.getRecipe() : '');
    return recipeId
      ? CraftingApi.recipes().getRecipe(recipeId)?.isServedHot() === true
      : material?.getTemplatePath() === TemplatePaths.genericCooked;
  }

  /** How far below stone cold it is, K; nothing or less, it is not. */
  private underStoneCold(food: Stuff): number {
    return MixinApi.isThermal(food) ? dial(AppSettingKeys.eatingStoneColdK, 283) - food.getTemperature().rawValue() : 0;
  }

  /** What is in the vessel, or what the piece is; a piece's own mark is on the piece. */
  private recordOf(food: Stuff): { payload: BulkPayload | null; material: Material | null } {
    return MixinApi.isBulkable(food) && food.hasInteriorBulk() && !food.isBulkEmpty('interior')
      ? { payload: food.getBulkPayload('interior'), material: food.getBulkMaterial('interior') }
      : { payload: null, material: MixinApi.isTangible(food) ? food.getMaterial() : null };
  }
}
