/**
 * Churn — a plunger churn: cream goes in, and working it at the right
 * warmth breaks it into butter and buttermilk (dairy D5).
 *
 * ⭐ Butter is an ACT, cheese is a CLOCK: the churn's judgment is the
 * thermometer. Cream churned between about 10 and 18 °C comes; too cold
 * and it slops and will not come; too warm and it comes greasy. The break
 * is a material swap the churn performs on itself — cream becomes
 * churned cream — and the `churning` schedule then separates it: the
 * buttermilk draws off (`pour churn into jug`) and stops, and the butter
 * is the residue, poured out as bulk to a crock.
 *
 * ⚠⚠ Not a build vessel (`ManualBuildMixin`), and the reason is a measured
 * one: a `pour` into a build vessel BANKS the matter as a recipe
 * contribution and drains the source, so cream poured into a build-vessel
 * churn would vanish. The churn is HAND-WORKED instead (the kernel's
 * `HandWorkedMixin`), and `churn` — this pack's verb — works it
 * (controller-liquidity W18: churning is its own act, not a `stir`).
 */
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { BulkableMixin } from '@saxonberg/server/mud/lib/bulk/Bulkable';
import { ThermalMixin } from '@saxonberg/server/mud/lib/thermal/Thermal';
import { CraftedMixin } from '@saxonberg/server/mud/lib/craft/Crafted';
import { ContaminableMixin } from '@saxonberg/server/mud/lib/material/Contaminable';
import { FractionatingMixin } from '@saxonberg/server/mud/lib/fractionation/Fractionating';
import { HandWorkedMixin, type HandWorkFacts } from '@saxonberg/server/mud/lib/craft/HandWorked';
import { SoilableMixin } from '@saxonberg/server/mud/lib/cleanliness/Soilable';
import type { ActOutcome } from '@saxonberg/server/mud/lib/craft/ActPlan';
import type Material from '@saxonberg/server/mud/lib/material/Material';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { Grade } from '@saxonberg/server/mud/lib/craft/Grade';
import { MaterialApi } from '@saxonberg/server/mud/api/material';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { CommandContributions } from '@saxonberg/server/mud/api/command';

/** What a worked charge of cream becomes — the churning schedule's input. */

/** Below this (K) the cream will not come. */
const COMES_ABOVE_K = 283;
/** Above this (K) it comes greasy — butter, but poor. */
const GREASY_ABOVE_K = 291;

/** ⭐ The churn's verb — this pack's own view (controller-liquidity W18). */
const CHURNING = ['trade/dairying/cmd/crafting/churn.yaml'];

// ⭐ Soilable outermost (`Vat`'s place for it): a churn is a working vessel
// that gets dirty and is WASHED — and the wash is what spends the cream its
// oak wall has learned (matter-model-overlaps D11). Found by the drive:
// `wash churn` was refused, "not something you can wash".
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Bulkable, Fractionating, Thermal, Soilable rather than
// Bulkable, Thermal, Fractionating, Soilable. The tree has no one order for
// those lines yet; choosing one is the owner's.
const ChurnBase = SoilableMixin(
  HandWorkedMixin(
    FractionatingMixin(ContaminableMixin(CraftedMixin(ThermalMixin(BulkableMixin(Good))))),
  ),
);

export default class Churn extends ChurnBase {
  static fieldMeta: FieldMeta = {
    // What cream comes to in the churn. Authored on the row, loaded with it (load-on-use W8:
    // a class's material is content, not a constant).
    churnsTo: { persistent: true, authorable: true, ref: 'identity:constituent' },
  };
  /** What cream comes to in the churn. */
  protected churnsTo = '';
  public setChurnsTo(value: string): void {
    this.churnsTo = typeof value === 'string' ? value : '';
  }



  /**
   * ⭐ `churn` — afforded by the churn itself: an affordance is a static on
   * a class (a row's `commandContributions:` is dead silently). Found by
   * the dairy drive: *"I don't understand 'churn'"* with a churn in the
   * room — and now it is the word.
   */
  static commandContributions: CommandContributions = {
    environment: CHURNING,
    peers: CHURNING,
  };

  /**
   * Work the charge. The churn reads ITS OWN temperature — which is the
   * cream's — and the cream either breaks or it does not. Nothing is
   * minted: the matter in the churn becomes something else.
   */
  public override workByHand(): ActOutcome<HandWorkFacts> | null {
    const amount = this.getBulkAmount('interior').rawValue();
    const material = this.getBulkMaterial('interior');
    if (!(amount > 0) || material === null) return null;
    if (material.getTemplatePath() === this.churnsTo) {
      return this.worked('already-come');
    }
    if (!material.hasTag('cream')) {
      return this.worked('not-cream');
    }
    const tempK = this.getTemperature().rawValue();
    if (tempK < COMES_ABOVE_K) {
      return this.worked('too-cold');
    }
    const churned = MaterialApi.materials().need(this.churnsTo);
    if (!churned) return null;
    this.setBulkMaterial('interior', churned);
    if (tempK > GREASY_ABOVE_K) {
      // ⭐ Greasy butter is the BUTTER's fault — its payload's grade (D2),
      // never the churn's making; ungraded cream comes greasy at `fair`.
      const payload = this.getBulkPayload('interior') ?? {};
      const was = payload.grade !== undefined && Grade.isBand(payload.grade) ? Grade.of(payload.grade) : Grade.of('fair');
      this.setBulkPayload('interior', { ...payload, grade: was.min(Grade.of('fair')).getBand() });
      return this.worked('came-greasy');
    }
    return this.worked('came');
  }

  /** What working the charge came to — facts; the `churn` controller words them. */
  private worked(result: HandWorkFacts['result']): ActOutcome<HandWorkFacts> {
    return { ok: true, facts: { result } };
  }
}
