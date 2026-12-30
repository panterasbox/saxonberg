/**
 * Provision — a graded, MARKED discrete ingredient: a `Thing` (Tangible,
 * so it carries its food Material) composing {@link CraftedMixin} — the
 * discrete sibling of the bar's `GradedReceptacle`, now carrying the full
 * maker's mark a `Crop` always had. A harvested lime says who grew it
 * through the same stamp a knife off a bench gets; the grade is what lets
 * a recipe's `minGrade` spread bite on solid stock — a *fine* cut makes
 * the fine roast; an ungraded scrap derives at `fair`.
 *
 * The mark does NOT make it capital: crafting's gather admits a Crafted
 * discrete whose material is edible (`isEdibleMatter` — matter, not mark),
 * so a marked lime still feeds the press while a marked knife never does.
 */

import Good from '../../lib/stuff/Good';
import { StuffApi } from '../../api/stuff';
import { TemplatePaths } from '../../lib/paths';
import type { TasteModality } from '../idea/modalities/TasteModality';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { FieldMeta } from '../../lib/mixin';
import type { AugmentOpts, MarkupAugmenter } from '../../api/mml';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { ThermalDoseMixin } from '../../lib/thermal/ThermalDose';
import { FreshnessMixin } from '../../lib/material/Freshness';
import { MoistureMixin } from '../../lib/material/Moisture';
import { ContaminableMixin, type PathogenLoads } from '../../lib/material/Contaminable';
import { SampledMixin } from '../../lib/instrument/Sampled';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { CompositionMixin } from '../../lib/material/Composition';
import type { CompositionEntry } from '../../lib/material/Mixture';
import type { BulkPayload } from '../../lib/bulk/Bulkable';
import type { Piecewise } from '../../lib/Trajectory';
import { BlendLabel } from '../../lib/metabolism/BlendLabel';
import { MaterialApi } from '../../api/material';
import { MixinApi } from '../../api/mixin';
import type { Crafted } from '../../lib/craft/Crafted';

// Thermal AND Freshness, because a Provision IS food by construction —
// the one class in the library of which that is true by name. The gauge
// reads its host's temperature, which is why the two travel together.
// Neither is on `Thing`: see `lib/stuff/Thing.ts` for why, and
// `lint:perishable` for what makes the narrowing safe.
// ⭐ Contaminable and Moisture beside Freshness, NOT folded into it. Three
// different facts about one cut of meat: what is growing in it on its own
// (Freshness), how much water it has to grow in (Moisture), and what somebody
// PUT in it (Contaminable — an event, never a clock).
// ⭐ Moisture beside Freshness, NOT folded into it. The spoilage gauge
// carries a population living in the matter; the water gauge carries the
// matter's own water state, and only one of them is true of a hide or a
// plank. They coincide on `Provision` today and the split is what lets a
// tannery dry a skin without claiming it ferments.
// ⭐ ThermalDose OUTSIDE Thermal and INSIDE Crafted, and the ordering is
// the claim: the gauge reads its host's temperature (so Thermal must be
// beneath it) and reads the working it was made by to know what "done"
// would even mean (so Crafted must be above it). **Every food can be
// cooked** — true of this class by name, which is the whole reason the
// gauge is here and not on `Thing`.
// ⭐ And Composition: **every food can be made of parts** — a loaf, a
// sausage, a cutlet in batter. A chain that ends in something you HOLD
// used to lose everything a chain ending in something you POUR keeps,
// because only a bulk payload carried a composition. One record by mass
// fraction (`makeup`) since ceramics re-plan R1, the same one a bar of
// steel carries its carbon in. An empty list is the default and costs
// nothing.
// ⭐ `SampledMixin` outermost: three inert fields saying where this
// portion was taken from, so a piece of food can be carried to a bench
// and read. It is the ONE widening this build makes to a shipped host,
// and it needs no guard — a `Provision` that is not a sample simply has
// an empty stamp, and nothing narrows on it except `assay`, whose
// `requires:` IS the host set.
//
// ⚠ Not stackable, so nothing splits: a provision is stamped in place.
// What the stamp buys here is the SPOILED SAMPLE — `sampledOn` against
// the shipped `FreshnessMixin` clock is how a competent assayer says
// *what this says now is about the journey, not the batch*, with no
// second clock anywhere.
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Freshness, Moisture, ThermalDose, Thermal rather than
// Thermal, Freshness, ThermalDose, Moisture. The tree has no one order for
// those lines yet; choosing one is the owner's.
const ProvisionBase = SampledMixin(
  CraftedMixin(
    CompositionMixin(
      ContaminableMixin(
        MoistureMixin(
          ThermalDoseMixin(FreshnessMixin(ThermalMixin(Good))),
        ),
      ),
    ),
  ),
);

/** `look` shows the bite, the one thing tasting leaves that anyone can see. */
function biteAugmenter(text: string, host: Stuff, _viewer: Stuff, opts?: AugmentOpts): string {
  if (opts?.filter && !opts.filter.includes('vision')) return text;
  const bites = host instanceof Provision ? host.getBites() : 0;
  if (bites <= 0) return text;
  const line = bites === 1 ? 'Someone has taken a bite of it.' : 'Someone has taken a few bites of it.';
  return text ? `${text}\n\n${line}` : line;
}

/** …and its heat, when that matters to whoever would eat it (`TasteModality.heatLine`). */
function heatAugmenter(text: string, host: Stuff, _viewer: Stuff, opts?: AugmentOpts): string {
  if (opts?.filter && !opts.filter.includes('vision')) return text;
  const line = StuffApi.findByTemplatePath<TasteModality>(TemplatePaths.tasteModality)?.heatLine(host);
  if (!line) return text;
  return text ? `${text}\n\n${line}` : line;
}

/**
 * ⚠ TS drops an inner mixin's surface through a nested generic mixin:
 * `CraftedMixin` composes `GradedMixin` internally, and swapping the base
 * loses `setGradeBand` *statically* (the hearthworks fine-roast spec
 * calls it) though it is present at runtime. The class/interface
 * declaration MERGE restores the full `Crafted extends Graded` surface
 * on the class type — same runtime, honest statics.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- deliberate: the interface half only restates surface the runtime class already has (Crafted ⊃ Graded, present via the inner mixin); nothing is declared that isn't there.
interface Provision extends Crafted {}
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- the class half of the same merge
class Provision extends ProvisionBase {
  static fieldMeta: FieldMeta = {
    bites: { persistent: true, runtimeState: true },
  };

  /** A bite that was tasted shows on it. */
  static markupAugmenters: MarkupAugmenter[] = [biteAugmenter, heatAugmenter];

  /** How many times somebody has tasted this. */
  public bites = 0;

  public getBites(): number {
    return this.bites;
  }

  /** ⭐ Its doneness counts from its first reading. Begun at the first LOOK, a loaf nobody checked for six hours in the oven read *raw*. */
  protected override startCounting(): void {
    this.reconcileDose();
  }

  /** ⭐ What is hot goes on cooking (food-and-drink D13), each part of it at its own rate. */
  protected override heatOwnParts(curve: () => Piecewise): void {
    const material = this.getMaterial();
    if (material === null || !MixinApi.hasEdibility(material)) return;
    const parts = MaterialApi.makeupOf(material, this.effectiveMakeup());
    const next = new BlendLabel({ makeup: parts }, material).partsAfter(curve());
    if (next !== parts) this.setMakeup(next);
  }

  protected override ownMakeup(): readonly CompositionEntry[] {
    return this.effectiveMakeup();
  }

  protected override doseRecord(): BulkPayload['dose'] {
    if (!(this.getDoseSeconds() > 0 || this.getScorchSeconds() > 0)) return undefined;
    return {
      doseS: this.getDoseSeconds(),
      scorchS: this.getScorchSeconds(),
      stamp: this.doseClockStamp,
      tempK: this.doseSampleK,
    };
  }

  protected override caughtLoads(): PathogenLoads {
    return this.getPathogenLoads();
  }

  /** ⭐ Acid slows what it caught as it slows what grows in it. */
  protected override surfacePh(): number {
    return this.getPh();
  }

  public override async takeBite(kg: number): Promise<void> {
    this.bites += 1;
    this.setImparted({ ...this.getImparted(), startedOn: true });
    await super.takeBite(kg);
  }
}

export default Provision;
