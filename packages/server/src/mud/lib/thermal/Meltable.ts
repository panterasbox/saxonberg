/**
 * MeltableMixin — the **phase-change capability** on a solid object: heat
 * driven past its material's `meltingPoint` flows its mass to a `Bulkable`
 * liquid, with a **latent-heat plateau** at the transition (temperature holds
 * at the melting point while `latentHeatOfFusion` is absorbed — the
 * reserve-clamp). Homed in `lib/thermal/` because *heat* drives it — a hearth,
 * the sun, or a fire; not fire-specific.
 *
 * **Reads its material, not authored coefficients** (the `Combustible`
 * precedent): a Meltable iron ingot melts at iron's `1811 K`, wax at `~330 K`.
 * The reverse (a molten bulk solidifying below its melting point → a cast) and
 * the onward boil (a liquid past its boiling point → gas) are driven on the
 * `Bulkable` holder by the same the host's `reconcilePhase` pass, so
 * ice → water → steam falls out of the shipped water material for free.
 *
 * **Composed OUTSIDE `ThermalMixin`.** The latent plateau is enforced by
 * the host's `reconcilePhase` clamping the temperature back to the melting
 * point while it absorbs the overshoot heat into `latentAbsorbedJ`; when that
 * reaches `mass × latentHeatOfFusion` the solid melts. The gated `ThermalLogic`
 * is the single writer of the phase state + the latent accumulator (the
 * `Combustible`/`Burning` precedent — `ApiOnly` mutators).
 *
 * See docs/subsystems/thermal.md.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type Material from '../material/Material';
import type { BulkPayload } from '../bulk/Bulkable';
import { BulkableApi } from '../../api/bulk';
import { MixinApi } from '../../api/mixin';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** The phase a Meltable object is in. `gas` is transient (it boils away). */
export type MeltPhase = 'solid' | 'liquid' | 'gas';

/**
 * The phase-change capability surface. The reads are the contract; the phase
 * + latent accumulator are written only by the gated `ThermalLogic`.
 */
export interface Meltable {
  /** The object's current phase (`solid` until it melts). */
  getMeltPhase(): MeltPhase;
  /** Latent heat (J) absorbed toward the current transition (the plateau). */
  getLatentAbsorbedJ(): number;
  /** The melting point (K) from the object's material; 0 = does not melt. */
  getMeltingPointK(): number;
  /** Total latent heat (J) to complete the melt: `mass × latentHeatOfFusion`. */
  getLatentHeatToMeltJ(): number;

  /**
   * @hook It has just set out of a pour of `material`, at `atK`, and stands nowhere
   * yet: whatever it keeps of that pour, beside what it is made of. Default: nothing.
   */
  setFrom(material: Material, pour: Readonly<BulkPayload> | null, atK: number): void;
  /**
   * @hook It melts, `litres` of it, into a pool of `heldL` that says `held`: what the
   * pool says after. Default: the two makeups folded, as any pour's are.
   */
  meltedInto(held: BulkPayload | null, heldL: number, litres: number): BulkPayload;

  // Gated (`ThermalLogic`-only) phase-state writers.
  _setMeltPhase(phase: MeltPhase): void;
  _absorbLatent(deltaJ: number): void;
  _resetLatent(): void;
}

export function MeltableMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  class MeltableMixin extends Base implements Meltable {
    static _mixinName = 'MeltableMixin';

    static fieldMeta: FieldMeta = {
      meltPhase: { persistent: true, runtimeState: true },
      latentAbsorbedJ: { persistent: true, runtimeState: true },
    };

    /**
     * The object's phase.
     *
     * Written by the gated `ThermalLogic`.
     */
    public meltPhase: MeltPhase = 'solid';

    /**
     * Latent heat (J) absorbed toward the pending transition — the plateau
     * accumulator (`0 …  mass × latentHeatOfFusion`).
     */
    public latentAbsorbedJ = 0;

    public getMeltPhase(): MeltPhase {
      return this.meltPhase;
    }

    public getLatentAbsorbedJ(): number {
      return this.latentAbsorbedJ;
    }

    public getMeltingPointK(): number {
      const self = this as unknown as Stuff;
      const mat = MixinApi.isTangible(self) ? self.getMaterial() : null;
      if (!mat || !MixinApi.hasFusion(mat)) return 0;
      // ⭐ Salt in it lowers it: a block with a handful thrown on is colder.
      return mat.meltsAtK(MixinApi.isComposition(self) ? self.effectiveMakeup() : []);
    }

    public getLatentHeatToMeltJ(): number {
      const self = this as unknown as Stuff & { getMass(): { rawValue(): number } };
      const mat = MixinApi.isTangible(self) ? self.getMaterial() : null;
      if (!mat || !MixinApi.hasFusion(mat)) return 0;
      const lhf = mat.getLatentHeatOfFusion().rawValue();
      const massKg = self.getMass().rawValue();
      return lhf * massKg;
    }

    public setFrom(_material: Material, _pour: Readonly<BulkPayload> | null, _atK: number): void {}

    public meltedInto(held: BulkPayload | null, heldL: number, litres: number): BulkPayload {
      const self = this as unknown as Stuff;
      const makeup = MixinApi.isComposition(self) ? [...self.getMakeup()] : [];
      return BulkableApi.blendPayloads(makeup.length > 0 ? { makeup } : null, litres, held, heldL);
    }

    // AnyOf(ApiOnly, SelfOnly): since the OO sweep the phase engine
    // runs inside the host's own `reconcilePhase()` frame, so the
    // legitimate writer is the melting object itself.
    @CallSecurity(SecurityPolicies.AnyOf(SecurityPolicies.ApiOnly, SecurityPolicies.SelfOnly))
    @Final
    @Unshadowable
    public _setMeltPhase(phase: MeltPhase): void {
      this.meltPhase = phase;
    }

    @CallSecurity(SecurityPolicies.AnyOf(SecurityPolicies.ApiOnly, SecurityPolicies.SelfOnly))
    @Final
    @Unshadowable
    public _absorbLatent(deltaJ: number): void {
      if (!Number.isFinite(deltaJ) || deltaJ <= 0) return;
      this.latentAbsorbedJ += deltaJ;
    }

    @CallSecurity(SecurityPolicies.ApiOnly)
    @Final
    @Unshadowable
    public _resetLatent(): void {
      this.latentAbsorbedJ = 0;
    }
  }

  return MeltableMixin;
}
