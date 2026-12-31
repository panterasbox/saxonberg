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
 * ⭐⭐ **Everything here scales with mass.** Nutrients are authored per
 * kilogram, so an amount is `mg/kg × fraction × hostKg`. A **dose** is
 * authored per serving (ceramics re-plan R1-D1): a part's servings are
 * `part.servingsOf(fraction × hostKg)`. Both take the HOST's mass: the whole glass, the whole loaf. A full
 * martini is gin 19 + vermouth 1.4; a half-drunk one is half that, and a
 * half poured off is half that in each glass, where an absolute servings
 * record copied the whole dose into both.
 *
 * ⭐ **The precedent is spoilage, which already worked this way.**
 * `MaterialApi.withSpoilageDose` folds the ptomaine dose *at the read and never
 * stores it*, with the reason written down: a stored dose would let "a
 * refrigerated pot keep a dose it no longer deserves". Exactly the same
 * argument applies to the other four, and they were stored anyway.
 *
 * ⭐⭐ **Who speaks: the parts, and the substance for the share they leave**
 * ({@link BlendLabel.parts}). An authored substance made of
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
import type { RawNotes } from '../material/Kinetics';
import type { CompositionEntry } from '../material/Mixture';
import type { Piecewise } from '../Trajectory';
import { KernelSensations, type SensationTag } from '../perception/Sensation';
import { MaterialApi } from '../../api/material';
import { MixinApi } from '../../api/mixin';
import { TemplatePaths } from '../paths';
// The payload's `pH` is declared there: a water knows its own.
import '../supply/WaterChemistry';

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
     *
     * ⭐ `amount` is mg in one PORTION of this matter ({@link
     * FORMED_PORTION_KG}), so a pour carries it unchanged, a bite carries its
     * share, and the bites of a loaf add up to the loaf.
     */
    formedToxins?: ToxinTag[];
  }
}

/** The portion a formed toxin's amount is in, kg: what one `eat` takes of a stew. */
const FORMED_PORTION_KG = 0.4;

/** The smallest uncovered share worth hearing the substance itself at. */
const UNCOVERED_EPSILON = 1e-6;

/** How burnt it is before the eye has it too, g/kg: what the tongue calls *faintly*, which is a quarter charred already. */
const BURNT_SHOWS_G_PER_KG = 3;

/** Below this (K) no food changes in flavor by heat, however long you wait: hot to the hand. */
const FLAVOR_FLOOR_K = 323;

/** What nothing acid or alkaline is. */
const NEUTRAL_PH = 7;
/** How hard water and dry salt hold a pH, where flesh is 1: hardly at all. */
const WATER_HOLDS = 0.02;
/** …and what each g/kg of acid adds. A 5 % vinegar holds its pH about nine times as hard as flesh does. */
const ACID_HOLDS = 1 / 6;

/** One voice in a food: a material, and its share of the mass. */
export interface FoodPart {
  material: Material;
  fraction: number;
  /** What heat has done to it, by change (`CompositionEntry.changes`). */
  changes?: Readonly<Record<string, number>>;
}

/** What one part of a food does to a mouth and a nose, and its share of the mass. */
export interface FoodNotes extends RawNotes {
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
   * ⭐⭐ **The one list every sense and every label reads**: what went in,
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
      if (material) out.push({ material, fraction: part.fraction, changes: part.changes });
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

  /**
   * ⭐⭐ What each part tastes, smells and feels of NOW: its row's own notes, moved by
   * what heat has done to it (`Kinetics.flavorOf`). The tongue and the nose
   * both read this, so a note cannot reach one and miss the other.
   */
  public notes(): FoodNotes[] {
    return this.parts().map(({ material, fraction, changes }) => {
      const raw = {
        tastes: MixinApi.hasEdibility(material) ? material.getTastes() : [],
        smells: MixinApi.hasOdor(material) ? material.getSmells() : [],
        sensations: this.feltIn(material),
      };
      const kinetics = MixinApi.hasKinetic(material) ? material.getKinetics() : null;
      return { fraction, ...(kinetics?.parts().flavorOf(raw, changes) ?? raw) };
    });
  }

  /**
   * ⭐⭐ **What heat does to a food's flavor is one rule**:
   * each part it records changes at its own material's rates
   * (`Kinetics`, a change with a `flavor:`) over `trajectory`, and the same list
   * comes back when nothing in it did. The craft asks once for the working; a
   * body asks for every hot stretch after. `ceilingK` is the most the parts can
   * reach: a pot with water in it stops at the boil.
   */
  public partsAfter(trajectory: Piecewise, ceilingK = Number.POSITIVE_INFINITY): CompositionEntry[] {
    const entries = this.payload?.makeup ?? [];
    if (!this.couldChangeOver(trajectory, ceilingK)) return entries;
    let moved = false;
    const next = entries.map((e) => {
      const m = MaterialApi.materials().peek(e.materialPath);
      const kinetics = m !== null && MixinApi.hasKinetic(m) ? m.getKinetics() : null;
      const changes = kinetics?.parts().advancePart(e.changes, trajectory, ceilingK) ?? e.changes;
      if (changes === e.changes) return e;
      moved = true;
      return { ...e, changes };
    });
    return moved ? next : entries;
  }

  /**
   * ⭐ Did it ever stand hot enough, anywhere along `trajectory`, to change the
   * flavor of a food? The least heat that does is the same for all of them, so a
   * body asks this before it reads what it holds.
   */
  public couldChangeOver(trajectory: Piecewise, ceilingK = Number.POSITIVE_INFINITY): boolean {
    const peak = Math.max(...trajectory.stretches.map((s) => Math.max(s.startValue, s.target)));
    return Math.min(peak, ceilingK) > FLAVOR_FLOOR_K;
  }

  /**
   * What a material does to a mouth, g/kg: what its row says, and the two no
   * row may say twice. ⭐ Alcohol burns by the ethanol in its dose, and fat is
   * rich by the fat on its label.
   */
  private feltIn(material: Material): SensationTag[] {
    const felt: SensationTag[] = MixinApi.hasEdibility(material) ? [...material.getSensations()] : [];
    const dose = MixinApi.hasToxicity(material) ? material.getToxicity().find((t) => t.type === 'alcohol') : undefined;
    if (dose && dose.amount > 0) {
      felt.push({ type: KernelSensations.BURN, amount: dose.amount / material.servingKgOf() });
    }
    const fatMg = MixinApi.hasEdibility(material) ? (material.getNutrientAmounts().fat ?? 0) : 0;
    if (fatMg > 0) felt.push({ type: KernelSensations.RICH, amount: fatMg / 1000 });
    return felt;
  }

  /**
   * ⭐⭐ **How acid it is**: the pH the making or the source
   * stated, else the parts' own, each counted by its share of the mass and by
   * how strongly it HOLDS its pH. ⚠ Not the plain hydrogen-ion mean: that is
   * right of acid in water and false of food, whose flesh takes acid up. By it a
   * teaspoon of vinegar would pickle a pot of stew.
   *
   * What holds a pH is living matter, and the acid itself, by the grams of it
   * the tongue already reads (`sour`, g/kg). Water, salt and oil hold almost
   * nothing and go where they are taken: cucumbers under a quarter their
   * weight of vinegar come to about 3.3, the pickler's own figure.
   */
  public ph(): number {
    if (typeof this.payload?.pH === 'number' && Number.isFinite(this.payload.pH)) return this.payload.pH;
    let sum = 0;
    let held = 0;
    for (const { material, fraction } of this.parts()) {
      if (!MixinApi.hasAcidity(material)) continue;
      const alive = MixinApi.hasPerishability(material) && material.getSpoilActivationEnergy().rawValue() > 0;
      const sour = MixinApi.hasEdibility(material)
        ? material.getTastes().find((t) => t.type === 'sour')?.amount ?? 0
        : 0;
      const weight = fraction * ((alive ? 1 : WATER_HOLDS) + sour * ACID_HOLDS);
      sum += material.getPh() * weight;
      held += weight;
    }
    return held > 0 ? sum / held : NEUTRAL_PH;
  }

  /** Whether anything went in that the record names. */
  private isRecorded(): boolean {
    return (this.payload?.makeup ?? []).length > 0;
  }

  /**
   * ⭐ Label amounts (tag → mg) in `hostKg` of this food: each part's own
   * amounts, which its row states per KILOGRAM, at its share of the mass. A
   * blend that is nine parts water and one part stock is not a bowl of
   * stock, and half a loaf holds half of what the loaf did.
   */
  public amounts(hostKg: number): Record<string, number> {
    const out: Record<string, number> = {};
    for (const { material: m, fraction } of this.parts()) {
      if (!MixinApi.hasEdibility(m)) continue;
      for (const [tag, mgPerKg] of Object.entries(m.getNutrientAmounts())) {
        out[tag] = (out[tag] ?? 0) + mgPerKg * fraction * hostKg;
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

  /**
   * ⭐ Black enough to SEE: what the tongue would call *burnt* and mean it, over
   * all of it. The one record both read, so a dish cannot taste burnt and look well.
   */
  public isBurnt(): boolean {
    let burnt = 0;
    for (const { fraction, tastes } of this.notes()) {
      for (const tag of tastes) if (tag.type === 'burnt') burnt += tag.amount * fraction;
    }
    return burnt >= BURNT_SHOWS_G_PER_KG;
  }

  /** Edible iff anything that went in was. */
  public isEdible(): boolean {
    return this.parts().some(({ material }) => MixinApi.hasEdibility(material));
  }

  /**
   * The per-ingest toxin doses for `hostKg` of this blend: the parts' own,
   * scaled by their servings in that mass and filtered by the heat the
   * working reached, PLUS whatever the making or the keeping formed, in the
   * share of it that is `swallowedKg` (the whole of it, for a label).
   *
   * ⭐ The **selective** kill, preserved verbatim from the blend step: a
   * dose the author marked heat-labile is destroyed once the working
   * actually reached its temperature. Alcohol marks none and rides into
   * the pot honestly; so does a formed ptomaine, which is not an
   * ingredient's dose at all.
   */
  public toxicity(hostKg: number, swallowedKg = hostKg): readonly ToxinTag[] {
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
      const servings = recorded ? m.servingsOf(fraction * hostKg) : 1;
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
      add(tox, swallowedKg / FORMED_PORTION_KG);
    }
    return [...out.values()];
  }
}
