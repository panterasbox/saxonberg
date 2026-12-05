/**
 * Ore — a lump of ground with metal in it, and ⭐ **the one new field
 * this whole build adds to matter: `grade`.**
 *
 * `Material.composition` fixes what a KIND of ore is — malachite is
 * 57.48 % copper by mass, and that is chemistry, not a dial. But
 * `Material` is singleton-by-templatePath, so the thing that varies lump
 * to lump cannot live there. It lives here: a fraction, persistent,
 * authorable, and explicitly **not** `GradedMixin` (that is the
 * `poor…masterful` quality band, a different axis entirely).
 *
 * ## Pooling, and why the lie moves
 *
 * Ore is `Stackable`, and it keeps the shipped `canMergeWith` default —
 * **two lumps of one ore row pool regardless of grade**, which is
 * literally what happens in a cart. {@link Ore.onMerged} mass-weights the
 * average.
 *
 * ⚠ The formula is the **delta** form, and the shipped merge order is
 * why: `StackableLogic.merge` runs
 * `setQuantity(total)` → `destruct(absorbed)` → `onMerged(absorbed)`, so
 * by the time the hook fires the survivor's quantity is ALREADY the
 * total. With `Q` the new total and `a` the absorbed count:
 *
 *     grade = (grade × (Q − a) + absorbedGrade × a) / Q
 *
 * ⭐ This sharpens *"true weight, true grade"* rather than weakening it:
 * **the lie moves from physics to declaration.** Ore that pools cannot be
 * audited lump by lump, so high-grading — pocketing the rich pieces
 * before the lot is weighed — is a real theft that works *because* ore
 * pools. Stage A ships the pooling and the honest assay; high-grading as
 * an OFFENCE wants an adjudicator, and that is Stage B.
 */

import Lump from '@saxonberg/server/mud/platform/thing/Lump';
import { SampledMixin } from '@saxonberg/server/mud/lib/instrument/Sampled';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import type Material from '@saxonberg/server/mud/lib/material/Material';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { CommandContributions } from '@saxonberg/server/mud/api/command';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';

// ⭐ Ore IS a lump (thing-rows W6): `Lump` is `Thermal(Stackable(Good))` —
// `Good` carries Tangible (the material) and Chattel (the per-instance
// owner a cut lump needs from the face to the scale), and `Thermal` gives
// ore the temperature a smelt reads. `Sampled` stays HERE and not on
// `Lump`: field stone and bone are not assayed.
// ⭐ `SampledMixin` OUTSIDE the lump's `StackableMixin`, so the provenance
// hooks sit between Ore's own split/merge and the stack substrate's: Ore
// carries the grade across, this carries the stamp, and the stack does the
// arithmetic. Inside, the stamp would be copied before the grade and the
// merge's null-on-disagreement would fire against a half-built lot.
const OreBase = SampledMixin(Lump);

export default class Ore extends OreBase {
  /**
   * ⭐⭐ **A lump of ore in your hands lets you TYPE `assay`.**
   *
   * Not so it works there — it will not; there is no furnace in a
   * gallery — but so that the refusal can NAME the bench. Without this
   * the field answer is *"I don't understand 'assay'"*, which teaches a
   * prospector nothing at all, and the whole refusal doctrine of this
   * build is that a missing route has to be sayable.
   *
   * ⚠ Found by driving H19 exactly as the plan predicted it would be.
   */
  static commandContributions: CommandContributions = {
    // ⚠⚠ `environment`, not `inventory`. The `inventory` bucket grants
    // INWARD — a container to the things it swallowed — and what is
    // wanted is the outward push to whoever is holding the lump. The ten
    // shipped platform instruments used this pair under a doc comment
    // that said "inventory", which is how the plan inherited the
    // mistake. Found by driving H19.
    self: [],
    environment: ['trade/mining/cmd/mining/assay.yaml'],
    peers: ['trade/mining/cmd/mining/assay.yaml'],
  };

  static fieldMeta: FieldMeta = {
    // ⭐ Level-1 spoiler: the grade is what an assay EARNS. A wiki page
    // should not hand out the number the scale is for.
    grade: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
    gangueMaterialPath: { persistent: true, authorable: true },
  };

  /** Ore fraction by mass, 0–1. What the smelt's yield is arithmetic on. */
  protected grade: number = 0;

  /** What comes up with it and is worth nothing. */
  protected gangueMaterialPath: string | null = null;

  public getGrade(): number { return this.grade; }
  public setGrade(value: number): void {
    this.grade = value < 0 ? 0 : value > 1 ? 1 : value;
  }

  public getGangueMaterialPath(): string | null { return this.gangueMaterialPath; }
  public setGangueMaterialPath(value: string | null): void {
    this.gangueMaterialPath = value ?? null;
  }

  /**
   * The metal fraction of this lump by mass — ⭐ **chemistry times
   * grade**, and nothing else. The ore mineral's own `composition` says
   * what fraction of the mineral is metal (two Cu in a 221.114 g/mol
   * formula unit is 0.5748); the lump's grade says what fraction of the
   * lump is that mineral. Nobody authors "how much copper comes out".
   *
   * Returns `0` when the material is not resident or names no metal —
   * an honest zero, and a smelt of it fails visibly rather than
   * inventing metal.
   */
  public metalFractionOf(metalPath: string): number {
    const material = this.getMaterial() as Material | null;
    if (!material) return 0;
    if (!MixinApi.hasMixture(material)) return 0;
    const entry = material
      .getComposition()
      .find((c) => c.materialPath === metalPath);
    return (entry?.fraction ?? 0) * this.grade;
  }

  /**
   * Mass-weight the grade as two lots pool, reading the absorbed lot BEFORE
   * it is destructed (the Stackable seam — it used to be a `canMergeWith`
   * stash read back in `onMerged`). The quantities are already summed when
   * this fires. See the class docstring for why this is the delta form and
   * not the textbook one.
   */
  public override takeFromAbsorbed(absorbed: Stuff): void {
    // ⭐ Only a lot of ore carries an ore grade (a metal fraction — NOT
    // `GradedMixin`'s quality band, so `isGraded` is the wrong question).
    if (!(absorbed instanceof Ore)) return;
    const lot = absorbed;
    const theirs = lot.getQuantity();
    const total = this.getQuantity();
    if (total > 0 && theirs > 0 && theirs <= total) {
      this.setGrade((this.grade * (total - theirs) + lot.getGrade() * theirs) / total);
    }
    super.takeFromAbsorbed(absorbed);
  }

  /**
   * ⭐ **A sample off a pooled lot assays as the lot.** The split-off is
   * a fresh clone of the ore ROW, so it starts at the row's authored
   * grade — which is zero — and would silently make cutting a sample a
   * way to destroy value. Carrying the grade across is what makes
   * *"assay is per-lot"* mean anything: you can take a sample to the
   * scale and learn about the pile it came from.
   */
  public override onSplit(splitoff: Stuff): void {
    if (splitoff instanceof Ore) {
      splitoff.setGrade(this.grade);
      splitoff.setGangueMaterialPath(this.gangueMaterialPath);
    }
    super.onSplit(splitoff);
  }
}
