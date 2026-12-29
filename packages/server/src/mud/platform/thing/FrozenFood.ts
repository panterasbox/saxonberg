/**
 * FrozenFood — ⭐ **a poured food that set**: a batch of ice cream, a block of
 * frozen milk. It is eaten as any food is, and out of the cold it runs back into
 * what it stands in.
 *
 * `MeltableMixin` over `Provision`. What it is made of is the liquid's own
 * material. ⭐⭐ **A food that sets is the same food** (food-and-drink D37): its
 * cook, its grade, what lives in it and what was in it that no ingredient names
 * all go with it, both ways, or a freezer would be a way to clean a bad cream.
 * Heat decides WHEN it sets and melts (`Thermal`); what it keeps is said here.
 *
 * A material whose frozen form is a thing of its own names that row
 * (`castTemplate`: ice cream); every other drink sets as the one generic row,
 * called by what it is made of.
 */

import Provision from './Provision';
import { MeltableMixin } from '../../lib/thermal/Meltable';
import { BulkableApi } from '../../api/bulk';
import { MaterialApi } from '../../api/material';
import { Contamination } from '../../lib/material/Contaminable';
import { Freshness } from '../../lib/material/Freshness';
import { Grade } from '../../lib/craft/Grade';
import type Material from '../../lib/material/Material';
import type { BulkPayload } from '../../lib/bulk/Bulkable';

export default class FrozenFood extends MeltableMixin(Provision) {
  /**
   * It comes out as cold as it set. What a piece has no word for it keeps by, for
   * the melt; and what was somebody's is still theirs.
   *
   * ⭐ A food meant to be frozen has a row of its own, and the GRAIN of one is the
   * hand's: worked while it was setting (`nucleated`) it is fine; left alone it
   * grows a few long crystals and comes out a band poorer. Milk that froze in its
   * pail is only milk that froze.
   */
  public override setFrom(material: Material, pour: Readonly<BulkPayload> | null, atK: number): void {
    const meantFrozen = this.getMaterial() !== null;
    if (!meantFrozen) {
      const name = material.getName();
      this.setShortDescription(`block of frozen ${name}`);
      this.setKeywords(['block', 'frozen', ...name.split(/\s+/)]);
      this.setMaterial(material);
    }
    this.setContentsTemperature(atK);
    if (pour === null) return;
    const { latentRemovedJ: _j, nucleated: _n, contentsOwner, ...rest } = pour;
    this.setImparted(pour, rest);
    if (pour.freshness) this.setMicrobialLoad(pour.freshness.load);
    if (pour.pathogens) this.setPathogenLoads({ ...pour.pathogens });
    const made = Grade.of(pour.grade ?? 'fair');
    this.setGrade(pour.nucleated || !meantFrozen ? made : Grade.fromOrdinal(made.getOrdinal() - 1));
    if (contentsOwner !== undefined) this.recordMadeBy(contentsOwner);
    if (pour.maker) this.setMaker(pour.maker);
    if (pour.craftedAt !== undefined) this.setCraftedAt(pour.craftedAt);
    if (pour.recipeId) this.setRecipe(pour.recipeId);
  }

  /** …and melted it is still that food: all of it in an empty vessel, its share in one that holds some. */
  public override meltedInto(held: BulkPayload | null, heldL: number, litres: number): BulkPayload {
    const mine = this.asPour();
    const makeup = this.getMakeup();
    const pool = BulkableApi.blendPayloads(makeup.length > 0 ? { ...mine, makeup: [...makeup] } : mine, litres, held, heldL);
    if (heldL <= 0) return { ...mine, ...pool };
    const load = MaterialApi.blendSpoilageLoads(mine.freshness?.load ?? 0, litres, held?.freshness?.load ?? 0, heldL);
    if (load > 0) pool.freshness = { load, stamp: mine.freshness?.stamp ?? held?.freshness?.stamp ?? 0 };
    const pathogens = Contamination.blend(mine.pathogens ?? {}, litres, held?.pathogens ?? {}, heldL);
    if (!Contamination.isClean(pathogens)) {
      pool.pathogens = pathogens;
      pool.pathogenStamp = mine.pathogenStamp ?? held?.pathogenStamp;
    }
    return pool;
  }

  /** What it says as a pour again: what it was as one, and over that whatever has changed since. */
  private asPour(): BulkPayload {
    const { freshness: _f, pathogens: _p, pathogenStamp: _s, makeup: _m, ...poured } = this.getPoured() ?? {};
    const load = this.getMicrobialLoad();
    const pathogens = this.getPathogenLoads();
    const stamp = Freshness.nowSeconds() ?? 0;
    const owner = this.stampedOwner();
    return {
      ...poured,
      ...(owner !== null ? { contentsOwner: owner } : {}),
      ...this.getImparted(),
      ...(load > 0 ? { freshness: { load, stamp } } : {}),
      ...(Contamination.isClean(pathogens) ? {} : { pathogens, pathogenStamp: stamp }),
      grade: this.getGrade().getBand(),
      ...(this.getMaker() ? { maker: this.getMaker() } : {}),
      ...(this.getRecipe() ? { recipeId: this.getRecipe() } : {}),
    };
  }
}
