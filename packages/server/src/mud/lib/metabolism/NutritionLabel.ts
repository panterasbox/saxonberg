/**
 * NutritionLabelMixin — a consumable's inspectable nutrition label.
 *
 * The education-by-reference surface: a `Material` carries the real
 * nutrient amounts + toxin doses as DATA; this mixin is the *packaging*
 * that renders them. Composed (opt-in) onto a consumable Stuff that
 * should show its label — a ration, a labelled bottle. It contributes a
 * `markupAugmenter` that appends the profile to the host's long
 * description, so the label shows wherever the long description renders
 * (`look`, the inspection card, …) via the same augmenter seam the bulk
 * substrate and detail-keys use — NOT a `look`-controller special case.
 *
 * What this is NOT:
 * - NOT on every Visible Stuff — only things that actually carry a
 *   nutrition label (you read packaging, not a bare apple's soul).
 * - NOT body-state. It reads the consumable's `Material` data; it never
 *   touches a reader's reserves or any per-viewer state (viewer-blind).
 * - NOT the digestion model. That's `MetabolicMixin` on the eater; this
 *   is descriptive data on the food.
 */

import type { MixinConstructor } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type { MarkupAugmenter } from "../../api/mml";
import { MixinApi } from "../../api/mixin";
import { BlendLabel } from './BlendLabel';
import type { ToxinTag } from './Metabolic';
import { MaterialApi } from '../../api/material';
import { StuffApi } from '../../api/stuff';
import { TemplatePathPrefixes } from '../paths';
import type Condition from '../../platform/idea/Condition';

/**
 * Render the nutrition label lines from the given face (a Material's
 * fields or a blend payload's — one renderer), or `null` when there's
 * nothing to show. Pure data + display.
 */
function renderNutritionLines(
  edible: boolean,
  amounts: Record<string, number>,
  toxicity: readonly ToxinTag[],
): string | null {
  if (!edible) return null;
  const lines: string[] = [];
  const nutrientKeys = Object.keys(amounts);
  if (nutrientKeys.length > 0) {
    lines.push(
      "Nutrition: " +
        nutrientKeys.map((k) => `${k} ${mg(amounts[k] ?? 0)}mg`).join(", "),
    );
  }
  const warned = toxicity.filter((t) => t.silent !== true && t.amount >= harmlessUnder(t.type));
  if (warned.length > 0) {
    lines.push(
      "Contains: " + warned.map((t) => `${t.type} ${mg(t.amount)}mg`).join(", "),
    );
  }
  return lines.length > 0 ? lines.join("\n") : null;
}

/** The dose of `type` a label does not trouble anybody with (its condition row's). */
function harmlessUnder(type: string): number {
  const condition = StuffApi.findByTemplatePath<Condition>(TemplatePathPrefixes.metabolismCondition + type);
  return condition?.getToxinBehavior()?.harmlessUnder ?? 0;
}

/**
 * A label figure without float noise: an amount is a row's mg per kilogram
 * times a fraction times a mass, and the arithmetic leaves
 * `86000.00000000001`. Whole milligrams past a hundred of them, so half a loaf
 * reads as plainly as a whole one.
 */
function mg(amount: number): number {
  return amount >= 100 ? Math.round(amount) : Number(amount.toPrecision(3));
}

/**
 * `MarkupAugmenter` for the nutrition label — appends the label to the
 * host's long description. Narrows the host to Tangible (it reads the
 * bulk Material); a host with no edible material contributes nothing.
 */
function nutritionLabelAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
): string {
  const face = labelFaceOf(host);
  if (!face) return text;
  const label = renderNutritionLines(
    face.edible,
    face.nutrientAmounts,
    face.toxicity,
  );
  return label ? `${text}\n${label}` : text;
}

/** The label's inputs, whichever face supplies them. */
interface LabelFace {
  edible: boolean;
  nutrientAmounts: Record<string, number>;
  toxicity: readonly ToxinTag[];
}

/**
 * What a host's label describes: a served vessel labels what it *holds*
 * — the bulk slot's **blend payload** when present (the derived meal),
 * else the held Material (the labelled bottle) — falling back to the
 * host's own Tangible material (the bare ration).
 */
function labelFaceOf(host: Stuff): LabelFace | null {
  if (MixinApi.isBulkable(host)) {
    const aff = host.hasInteriorBulk() ? 'interior' : 'surface';
    // ⭐ One derivation, both cases. `BlendLabel` reads the makeup when
    // there is one and falls back to the held Material when there is not,
    // so the two arms this used to have — "the blend's own figures" and
    // "the bare material's" — are the same call.
    const payload = host.getBulkPayload(aff);
    const held = host.getBulkMaterial(aff);
    if (MaterialApi.blendEdibility(payload, held)) {
      // ⭐ The label is for what the vessel HOLDS: its parts' servings are
      // their fractions of this mass (ceramics re-plan R1-D1).
      const hostKg = held
        ? (host.getBulkAmount(aff).rawValue() * held.getDensity().rawValue()) / 1000
        : 0;
      return {
        edible: true,
        nutrientAmounts: new BlendLabel(payload, held).amounts(hostKg),
        toxicity: MaterialApi.blendToxicity(payload, held, hostKg),
      };
    }
  }
  if (!MixinApi.isTangible(host)) return null;
  const own = host.getMaterial();
  if (!own) return null;
  // ⭐ A discrete food that knows what it is MADE OF reads its label off those
  // parts, over the piece's own mass — else a wholemeal loaf and a white one
  // are both "bread" and read alike. An empty makeup is the material's own.
  const makeup = MixinApi.isComposition(host) ? host.getMakeup() : [];
  const record = { ...(MixinApi.isFresh(host) ? host.getImparted() : {}), makeup: [...makeup] };
  const kg = host.getMass().rawValue();
  const edible = MixinApi.hasEdibility(own);
  return {
    edible,
    nutrientAmounts: new BlendLabel(record, own).amounts(kg),
    // A food's poisons are its parts' too: beer bread is a little drunk.
    toxicity:
      edible && makeup.length > 0
        ? MaterialApi.blendToxicity(record, own, kg)
        : MixinApi.hasToxicity(own) ? own.getToxicity() : [],
  };
}

/** Marker surface — the mixin adds no methods, only the augmenter. */
export type NutritionLabel = object;

export function NutritionLabelMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  return class NutritionLabelMixin extends Base {
    static _mixinName = "NutritionLabelMixin";
    static markupAugmenters: MarkupAugmenter[] = [nutritionLabelAugmenter];
  };
}
