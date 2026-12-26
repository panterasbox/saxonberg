/**
 * BlendLabel — ⭐ **what a blend feeds you and what it poisons you with,
 * derived from what went into it.**
 *
 * `nutrients`, `nutrientAmounts`, `edible` and `toxicity` used to be four
 * arrays on `BulkPayload`, computed once by the craft's blend step and
 * read back forever. They are functions of the ingredients, and the
 * payload now carries the ingredients (`makeup`, mass fractions by
 * Material path) — so they are computed here, on read, in the subsystem
 * whose vocabulary they are.
 *
 * ⭐⭐ **Servings derive here, from mass (ceramics re-plan R1-D1).** A
 * part's mass is `fraction × hostKg` and its servings are
 * `MaterialApi.servingsOf(part, mass)` — so every reader that scales by
 * servings takes the HOST's mass: the whole glass, the whole loaf. A full
 * martini is gin 19 + vermouth 7; a half-drunk one is half that, and a
 * half poured off is half that in each glass, where an absolute servings
 * record copied the whole dose into both.
 *
 * ⭐ **The precedent is spoilage, which already worked this way.**
 * `Freshness.withDose` folds the ptomaine dose *at the read and never
 * stores it*, with the reason written down: a stored dose would let "a
 * refrigerated pot keep a dose it no longer deserves". Exactly the same
 * argument applies to the other four, and they were stored anyway.
 *
 * ⭐⭐ **Who speaks: the parts, and the substance for the share they leave**
 * ({@link BlendLabel.parts}, food-and-drink D5). An authored substance made of
 * several things (dough, bread, a syrup) supplies its physics and says
 * nothing else: what it tastes of, smells of, feeds and poisons with is what
 * went in. Its own figures are read at the share the makeup does not cover,
 * all of it when nothing was recorded. Taste and smell read the same list.
 *
 * ## What cannot be derived, and is carried instead
 *
 * Two facts about a blend are HISTORY, not composition, and no amount of
 * looking at the ingredients recovers them:
 *
 * - **`cookedAtK`** — the temperature the working actually reached. The
 *   heat-labile kill depends on it (a toxin the author marked labile is
 *   destroyed once the working got that hot), and it is a fact about an
 *   event. ⚠⚠ It used to be applied at blend time and thrown away, which
 *   was safe only because the answer was frozen with it. Deriving the
 *   toxins without carrying the heat would bring a cooked-off dose back
 *   from the dead.
 * - **`formedToxins`** — toxins that AROSE, rather than arriving in an
 *   ingredient: the ptomaine a spoiled batch grew. Nothing in the
 *   composition implies them. ⚠ Heat does not touch these: heat stops
 *   growth, it does not un-poison what the growth already produced.
 */

import type { BulkPayload } from '../bulk/Bulkable';
import type { ToxinTag } from './Metabolic';
import type Material from '../material/Material';
import { MaterialApi } from '../../api/material';
import { MixinApi } from '../../api/mixin';
import { TemplatePaths } from '../paths';

/**
 * ⭐ **Metabolism's own field on the blend payload, declared here.** A
 * `BulkPayload` is a value object, so it cannot compose a mixin — this is
 * the equivalent move: the subsystem that owns the concept declares the
 * field from its own folder, and `lib/bulk` never learns the word
 * "toxin". Same technique `Engaged`, `CombatSession` and `AbortReason`
 * already use, and that `Bulkable` itself uses on the MQL types.
 */
declare module '../bulk/Bulkable' {
  interface BulkPayload {
    /**
     * Toxins that AROSE rather than arriving in an ingredient — the
     * ptomaine a spoiled batch grew. Nothing in the composition implies
     * them, so they cannot derive. ⚠ Heat does not touch these: it stops
     * growth, it does not un-poison what the growth produced.
     */
    formedToxins?: ToxinTag[];
  }
}

/** The smallest uncovered share worth hearing the substance itself at. */
const UNCOVERED_EPSILON = 1e-6;

/** One voice in a food: a material, and its share of the mass. */
export interface FoodPart {
  material: Material;
  fraction: number;
}

/** What one payload over one held material feeds you and poisons you with. */
export class BlendLabel {
  /**
   * @param payload The record of what went in; `null` for matter that has none.
   * @param substance The material that holds it: a bottle's gin, a loaf's bread.
   */
  constructor(
    private readonly payload: BulkPayload | null,
    private readonly substance: Material | null,
  ) {}

  /**
   * ⭐⭐ **The one list every sense and every label reads** (D5): what went in,
   * at its share of the mass, then the substance itself at the share nothing
   * covers. The two generic bases (`blend`, `cooked`) name no substance, so a
   * drink thinned by its ice is weaker and never a little more "blend".
   */
  public parts(): FoodPart[] {
    const out: FoodPart[] = [];
    let covered = 0;
    for (const part of this.payload?.makeup ?? []) {
      covered += part.fraction;
      const material = MaterialApi.materials().peek(part.materialPath);
      if (material) out.push({ material, fraction: part.fraction });
    }
    const own = this.substance;
    if (own === null) return out;
    if (out.length === 0) return [{ material: own, fraction: 1 }];
    const path = own.getTemplatePath();
    const generic = path === TemplatePaths.genericBlend || path === TemplatePaths.genericCooked;
    if (!generic && 1 - covered > UNCOVERED_EPSILON) {
      out.push({ material: own, fraction: 1 - covered });
    }
    return out;
  }

  /** Whether anything went in that the record names. */
  private isRecorded(): boolean {
    return (this.payload?.makeup ?? []).length > 0;
  }

  /** The nutrient routing tags — the union of the parts'. */
  public nutrients(): readonly string[] {
    const out: string[] = [];
    for (const { material } of this.parts()) {
      for (const tag of MixinApi.hasEdibility(material) ? material.getNutrients() : []) {
        if (!out.includes(tag)) out.push(tag);
      }
    }
    return out;
  }

  /**
   * Label amounts (tag → mg) for `hostKg` of this blend, each part's
   * per-serving amounts scaled by its **servings** in that mass — which is
   * why the makeup carries shares and not just an ordered list. A blend that
   * is nine parts water and one part stock is not a bowl of stock. With
   * nothing recorded it is the substance's own label, one serving's.
   */
  public amounts(hostKg: number): Record<string, number> {
    const own = this.substance;
    if (!this.isRecorded()) {
      return { ...(own && MixinApi.hasEdibility(own) ? own.getNutrientAmounts() : {}) };
    }
    const out: Record<string, number> = {};
    for (const { material: m, fraction } of this.parts()) {
      if (!MixinApi.hasEdibility(m)) continue;
      const servings = MaterialApi.servingsOf(m, fraction * hostKg);
      for (const [tag, mg] of Object.entries(m.getNutrientAmounts())) {
        out[tag] = (out[tag] ?? 0) + mg * servings;
      }
    }
    return out;
  }

  /**
   * The blend's Material tags — the union of the parts'. What a blend *is
   * made of* rides with it: a soda-water input makes the drink `carbonated`,
   * and the vessel's prose reads that.
   */
  public tags(): readonly string[] {
    const out: string[] = [];
    for (const { material } of this.parts()) {
      for (const tag of material.getTags()) if (!out.includes(tag)) out.push(tag);
    }
    return out;
  }

  /** Edible iff anything that went in was. */
  public isEdible(): boolean {
    return this.parts().some(({ material }) => MixinApi.hasEdibility(material));
  }

  /**
   * The per-ingest toxin doses for `hostKg` of this blend: the parts' own,
   * scaled by their servings in that mass and filtered by the heat the
   * working reached, PLUS whatever the making or the keeping formed (those
   * are per ingest, unscaled).
   *
   * ⭐ The **selective** kill, preserved verbatim from the blend step: a
   * dose the author marked heat-labile is destroyed once the working
   * actually reached its temperature. Alcohol marks none and rides into
   * the pot honestly; so does a formed ptomaine, which is not an
   * ingredient's dose at all.
   */
  public toxicity(hostKg: number): readonly ToxinTag[] {
    const heatK = this.payload?.cookedAtK ?? 0;
    const out = new Map<string, ToxinTag>();
    const add = (tox: ToxinTag, servings: number): void => {
      if (tox.amount <= 0) return;
      const existing = out.get(tox.type);
      if (existing) existing.amount += tox.amount * servings;
      else out.set(tox.type, { ...tox, amount: tox.amount * servings });
    };
    const recorded = this.isRecorded();
    for (const { material: m, fraction } of this.parts()) {
      if (!MixinApi.hasToxicity(m)) continue;
      const servings = recorded ? MaterialApi.servingsOf(m, fraction * hostKg) : 1;
      for (const tox of m.getToxicity()) {
        if (recorded && tox.labileAtK !== undefined && tox.labileAtK <= heatK) continue;
        add(tox, servings);
      }
    }
    // ⚠ Formed toxins ride past the heat filter **by default**: heat stops
    // growth, it does not un-poison what the growth already produced. That
    // is the ptomaine rule and it is unchanged — the spoilage dose authors
    // no `labileAtK`, so it survives the pot exactly as before.
    //
    // ⭐ But a formed toxin that DOES author one means it, and the roster
    // needs both: *Staph aureus* makes a heat-stable poison (kill the
    // population, keep the poison — boiling does not save you) and
    // *C. botulinum* makes a heat-labile one (boiling does). That
    // distinction is the whole of requirement D10, and flattening it would
    // make every toxin behave like ptomaine.
    for (const tox of this.payload?.formedToxins ?? []) {
      if (tox.labileAtK !== undefined && tox.labileAtK <= heatK) continue;
      add(tox, 1);
    }
    return [...out.values()];
  }
}
