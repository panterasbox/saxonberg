/**
 * BlendIdentity — ⭐ **what a blend IS, read back off the recipe that
 * made it.**
 *
 * `name`, `appearance`, `keywords` and `discipline` were four fields on
 * `BulkPayload`, copied in by the craft at the blend step. Unlike the
 * label and the palate they are **not** functions of the ingredients —
 * you cannot get *"hearty stew"* out of root-vegetable plus stew-meat.
 *
 * ⚠⚠ **And they are not the Material's either, which is the thing that
 * makes this wave different from the ones around it.** The craft sets a
 * blend slot's material to `GENERIC_MIXED_MATERIAL` — a generic base —
 * and passes the name, the appearance and the keywords in from the
 * RECIPE. **A blend has no Material of its own.** So there was nothing
 * to derive them from, and the payload copied all four.
 *
 * ⭐ There is one thing to derive them from: the recipe itself.
 * `recipeId` is canonical and unique-indexed, and
 * `RecipeCatalogue.getRecipe` is SYNCHRONOUS off a warmed catalogue — so
 * one carried id replaces four carried strings, and every reader asks
 * the recipe the same question the craft asked it.
 *
 * ⚠ Every reader falls back to the Material, because most bulk is not a
 * blend at all: water in a butt, a puddle on a floor, a discrete
 * ration's shadow. Those have a Material and no recipe, and they read
 * exactly as they did.
 */

import type { BulkPayload } from '../bulk/Bulkable';
import type Material from '../material/Material';
import { Recipe } from './Recipe';
import { CraftingApi } from '../../api/crafting';

declare module '../bulk/Bulkable' {
  interface BulkPayload {
    /**
     * ⭐ What the cook chose to put in it, in words, in the order it went in
     * (`olives`, `mushrooms`): the part of a dish's name its recipe cannot say.
     * Absent on the plain dish.
     */
    choices?: string[];
  }
}

export class BlendIdentity {
  /** The recipe that made this blend, or `null` — most bulk has none. */
  private static recipeOf(payload: BulkPayload | null): Recipe | null {
    const id = payload?.recipeId;
    if (!id) return null;
    // ⭐ Resident by construction: the payload's setter loaded the
    // dictionary at restore, and a craft wrote it holding the recipe. A
    // miss throws (`DocumentNotResidentError`) — never a quiet fallback.
    return CraftingApi.recipes().getRecipe(id);
  }

  /**
   * Display name — the recipe's, else the Material's.
   *
   * @internal the callable door is `CraftingApi.blendName` — the body
   * stays here beside the module-private `recipeOf` walk it shares with
   * the other three.
   *
   * ⚠⚠ **`BulkableMixin.getHeldKeywords` calls THIS, not the Api, and
   * must keep doing so** (it is the scope-walk's read of a holder). `api/mql/**` is imported by nearly everything low in the graph;
   * an edge from there into `CraftingApi` pulls `CraftingLogic`'s whole
   * import graph in behind it and closes a load-time cycle back onto the
   * mixin factories — `TypeError: ContainableMixin is not a function`,
   * at import, in four validator suites. Found by bisection, 2026-09-14.
   */
  public static nameOf(
    payload: BulkPayload | null,
    material: Material | null,
  ): string {
    const recipe = BlendIdentity.recipeOf(payload);
    return recipe?.calledWith(recipe.getName(), payload?.choices) ?? material?.getName() ?? '';
  }

  /**
   * Appearance prose — the recipe's, else the Material's.
   *
   * @internal the callable door is `CraftingApi.blendAppearance`.
   */
  public static appearanceOf(
    payload: BulkPayload | null,
    material: Material | null,
  ): string {
    // ⚠ The carried string first: it is what the substrate renders, so
    // reading the recipe here instead could disagree with the vessel's
    // own prose after a recipe edit.
    return (
      payload?.appearance ||
      BlendIdentity.recipeOf(payload)?.getOutputAppearance() ||
      material?.getAppearance() ||
      ''
    );
  }

  /** Resolution keywords (`look stew`) — the recipe's, else the Material's. */
  /**
   * @internal its only caller is `BulkableMixin.getHeldKeywords` (what MQL reads); inlining would have to export `BlendIdentity.recipeOf` with it, trading one static for a wider surface — not author surface.
   */
  public static keywordsOf(
    payload: BulkPayload | null,
    material: Material | null,
  ): readonly string[] {
    // ⚠ Carried first — these are how the blend is FOUND, and a lookup
    // that misses does not degrade the reading, it removes the object.
    if (payload?.keywords?.length) return payload.keywords;
    const recipe = BlendIdentity.recipeOf(payload);
    if (recipe) return recipe.getKeywords();
    return material?.getKeywords() ?? [];
  }

  /**
   * ⭐⭐ The Discipline whose recipe made this — the skill a taster's
   * palate is read through. A blend nobody's recipe made records none and
   * reads at the floor, which is honest: an off-spec lump of food teaches
   * you nothing about its making.
   */
  /** @internal the callable door is `CraftingApi.blendDiscipline`. */
  public static disciplineOf(payload: BulkPayload | null): string {
    return BlendIdentity.recipeOf(payload)?.getDiscipline() ?? '';
  }
}
