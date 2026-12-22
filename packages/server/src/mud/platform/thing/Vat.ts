/**
 * Vat — the fermenting vessel (fermentation P5): the ONE concrete every
 * trade's ferment rows name. `MaturingMixin` over
 * `Crafted + Sealable + Thermal + Bulkable + Detailed + Thing` — a
 * bulk holder that ferments what its interior holds, drifts toward its
 * room's temperature (the cold cellar is a place), keeps or turns by
 * its seal (D3), and carries the batch's grade + maker's mark on its
 * Crafted face so the W0 transfer seam stamps every bottle racked from
 * it.
 *
 * Sizes and shapes are authored DATA: a carboy is a small vat row, a
 * conditioning bottle/cask is a row over this same class with a
 * `sealedOnly` profile (sparkling wine, real ale — P5/P9). No second
 * mechanism, no mixin on `Package`.
 *
 * The seal verbs are the shipped `open`/`close` (Sealable — the vat's
 * bung); racking is `pour`; bottling is `fill`. Zero new verbs (P4):
 * fermenting itself is passive on the vat, and the craft is timing and
 * conditions.
 *
 * ## Parts or one piece (repair D4, D6)
 *
 * A cask is a vat raised from staves, heads and hoops by a cooper; a
 * carboy, a culture jar and a crock are vats of one piece. One class: the
 * family is `Durable` and `Assembled`, and every assembly behaviour here is
 * total — a sprung stave or a slack hoop and a cask weeps (`getClosure`),
 * left standing empty it dries out and its hoops ride loose
 * (`reconcileDrying`); a vat with no joints does neither. (`Cask` folded
 * in 2026-10-17.)
 */

import Good from '../../lib/stuff/Good';
import { BulkableMixin } from '../../lib/bulk/Bulkable';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { SealableMixin } from '../../lib/spatial/Sealable';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { MaturingMixin } from '../../lib/maturation/Maturing';
import { Quantity } from '../../lib/quantity';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Container } from '../../lib/spatial/Container';
import { VesselKindMixin } from '../../lib/bulk/VesselKind';
import type { BulkAffordance, ClosureLevel } from '../../lib/bulk/Bulkable';
import type { FieldMeta } from '../../lib/mixin';
import { WorldClockApi } from '../../api/worldclock';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../../lib/config/AppSettings';
import { DurableMixin } from '../../lib/material/Durable';
import { AssembledMixin, type JointState } from '../../lib/craft/Assembled';
import { SoilableMixin } from '../../lib/cleanliness/Soilable';
import { PlacingMixin } from '../../lib/spatial/Placing';
import type { MarkupAugmenter } from '../../api/mml';
import { MixinApi } from '../../api/mixin';

/**
 * ⭐ The cask's OWN maker's mark (matter-model-overlaps requirement 6: `look`
 * on the cask names its maker as the cooper) — the bottle's precedent
 * (`GradedReceptacle`): a vat somebody made says so, band word and maker,
 * beside the batch verdict of what is IN it (the holder's
 * `batchVerdictAugmenter`). An unmarked vat says nothing. Found by the drive:
 * no line anywhere named a cask's cooper.
 */
function makersMarkAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isCrafted(host) || host.getMaker() === '') return text;
  const verdict = host.renderVerdict(viewer);
  return text && text.length > 0 ? `${text}\n\n${verdict}` : verdict;
}

/** How far an empty cask's hoops ride loose when it dries out. */
const DRY_OUT_SLACK = 0.6;

/** Numeric AppSetting read with the seeded fallback. */
function caskDial(key: string, fallback: number): number {
  try {
    const n = Number.parseFloat(AppApi.setting(key));
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

// Merge of two independent changes: master wrapped the vat in
// `VesselKindMixin`; this branch renamed `FermentingMixin` to
// `MaturingMixin` (bleaching is a photochemical maturation, not a
// ferment — see maturation.md). Both apply.
// Durable beneath Assembled (assembly D8): an assembly's wear has to have
// somewhere to go, and `repair <cask>` gates on `DurableMixin`.
// ⭐ Soilable outside the vessel (matter-model-overlaps D11): a working
// vessel gets dirty and is washed — and `wash <cask>` binds, which is how a
// cask's wall gives up what it has soaked up.
// ⭐ Placing (thing-rows W4): every vat has a top a thing can be
// set on — a sugar cone point-down on a curing pot, a salt pan on its
// bittern tub. The curing pot and the tub were `PlacingMixin(Vat)` classes
// of their own for that alone. It sits just inside Assembled (the canonical
// mixin order, cms D18): when both composition rules fail, the assembly's
// is the one reported.
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Bulkable, Durable, Maturing, Assembled, Sealable,
// Thermal, Soilable rather than Bulkable, Thermal, Sealable, Maturing,
// Durable, Assembled, Soilable. The tree has no one order for those lines
// yet; choosing one is the owner's.
const VatBase = SoilableMixin(
  AssembledMixin(
    PlacingMixin(
      DurableMixin(
        VesselKindMixin(
          MaturingMixin(
            CraftedMixin(
              SealableMixin(
                ThermalMixin(
                  BulkableMixin(Good),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
);

export default class Vat extends VatBase {
  static markupAugmenters: MarkupAugmenter[] = [makersMarkAugmenter];

  /** Game-seconds it was first read empty; 0 = wet (or never read empty). */
  public emptySince = 0;

  static fieldMeta: FieldMeta = {
    emptySince: { persistent: true, runtimeState: true, clock: 's' },
  };

  public override interiorBulk = true;
  public override category = 'vat'; // the vessel KIND; rows depart (carboy, cask)

  constructor() {
    super();
    // Host-internal writes (the constructor IS the class body — the
    // Package precedent). A row's `data:` overrides any of these through
    // the hydrator: a carboy authors a smaller capacity, a conditioning
    // cask its own closure.
    this.setInteriorCapacity(Quantity.of(100, 'L'));
    this.setClosure('liquidTight');
    this.setKeywords(['vat']);
    this.setPrimaryKeyword('vat');
  }

  // Seal toggles and moves are WINDOW EVENTS (P1): reconcile the batch
  // under the OLD conditions first, then flip, then re-anchor the
  // thermal drift (the Flask precedent). This is what makes "credit
  // the closed window at its conditions" honest — the open time past
  // finished and the cellar move are each credited exactly.

  /**
   * ⭐ Emptied is an ended batch NOW, not at the next read: a cask filled,
   * spilled and filled again with nothing reading it between kept its
   * batch, so the second fill was not a fill and spent none of the
   * cask's character (the assembly drive, drive 17).
   */
  public override debitBulk(affordance: BulkAffordance, litres: number): void {
    super.debitBulk(affordance, litres);
    if (affordance === 'interior' && this.isBulkEmpty('interior')) {
      this.reconcileFerment();
    }
  }

  public override setOpen(value: boolean): void {
    this.reconcileFerment();
    super.setOpen(value);
    void this.restamp();
  }

  public override open(): void {
    this.reconcileFerment();
    super.open();
    void this.restamp();
  }

  public override close(): void {
    this.reconcileFerment();
    super.close();
    void this.restamp();
  }

  public override onMoved(
    from: (Stuff & Container) | null,
    to: (Stuff & Container) | null,
  ): void {
    this.reconcileFerment();
    super.onMoved(from, to);
  }

  /**
   * ⭐ A cask left empty dries out before anything asks whether it holds
   * (assembly AC 6): the drying is reconciled first, then the one leak read
   * (`Bulkable.getClosure` → `isLiquidTight`, matter-model-overlaps D4)
   * decides — a sprung stave or a slack hoop and it weeps, whatever the row
   * says.
   */
  public override getClosure(): ClosureLevel {
    this.reconcileDrying();
    return super.getClosure();
  }

  /** Re-entry guard: `reconcileDrying` reads the joints it may slacken. */
  private drying = false;

  /**
   * ⚠ The joints are read by `look` (the slack line) before anything asks
   * the closure, so the drying reconciles here too — a cask left empty
   * read "tight-hooped" until something tried to fill it (the drive).
   */
  public override getJoints(): JointState[] {
    if (!this.drying) this.reconcileDrying();
    return super.getJoints();
  }

  /**
   * ⭐⭐ **A cask left standing EMPTY dries out, and its hoops slip**
   * (assembly AC 6, drive 8) — why a cooper keeps a cask wet, and why an
   * empty one weeps the first time it is filled again. The staves shrink
   * as they dry and the hoops ride loose with every stave still sound: a
   * joint failing with every part undamaged, and the repair (drive the
   * hoops back down) consumes nothing.
   *
   * Reconciled on read: the first read that finds it empty starts the
   * clock; a read that finds it full stops it. After `cask.dryOutDays`
   * empty, every joint slackens once. A vat with no joints returns at once.
   */
  public reconcileDrying(): void {
    if (this.drying) return;
    this.drying = true;
    try {
      this.reconcileDryingOnce();
    } finally {
      this.drying = false;
    }
  }

  private reconcileDryingOnce(): void {
    if (this.getJoints().length === 0) return;
    const now = WorldClockApi.getNow().rawValue();
    if (!this.isBulkEmpty('interior')) {
      this.emptySince = 0;
      return;
    }
    if (this.emptySince === 0) {
      this.emptySince = now;
      return;
    }
    const days = caskDial(AppSettingKeys.caskDryOutDays, 7);
    if (now - this.emptySince < days * 86_400) return;
    // Once per drying-out: restart the clock so it does not slacken again
    // until it has been wetted and left empty again.
    this.emptySince = Number.MAX_SAFE_INTEGER;
    for (const j of this.getJoints()) this.slackenJoint(j.key, DRY_OUT_SLACK);
  }
}
