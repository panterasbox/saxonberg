/**
 * Flask — a vacuum-insulated fluid holder: the thermos, the ice bin.
 *
 * `WaterDrawable(Thermal(Sealable(Bulkable(Good))))`. A {@link Receptacle}
 * (a thermal fluid holder whose heat capacity is its contents) plus the
 * binary open/closed barrier that makes a vacuum flask real
 * thermodynamics:
 *
 *   - **Shut** (`!isOpen()`) — {@link Flask.mediumConductivity} resolves
 *     the barrier to `vacuum`, so τ = R·C runs to *hours*: coffee stays
 *     hot, and the outside reads ~room.
 *   - **Open** — the barrier falls back to whatever `ThermalMixin` reads
 *     (the authored `barrier`, else air), τ to *minutes*: it cools like an
 *     open mug.
 *
 * ⭐ **Only a flask is vacuum-insulated.** Being shut is not insulation:
 * a corked bottle, a lidded cask or a tied sack exchanges heat through
 * air exactly as it would open. The vacuum is this class's fact, not
 * `Sealable`'s (thermal.md).
 *
 * The seal verbs (`open`/`close`/`setOpen`) re-stamp on toggle so the
 * fluid freezes-and-continues at the moment the regime changes — opening
 * begins fast cooling from the now-current temperature; closing resumes
 * the slow drift at the now-cooler temperature (no heat recovered).
 *
 * A Flask defaults *closed* (SealableMixin's default) — a thermos you
 * pour into is sealed until you open it. Per-flask construction
 * (capacity, closure) is authored in the seed's `data:` block.
 */

import Good from '../../lib/stuff/Good';
import { BulkableMixin } from '../../lib/bulk/Bulkable';
import { SealableMixin } from '../../lib/spatial/Sealable';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { WaterDrawableMixin } from '../../lib/bulk/WaterDrawable';
import { BiomeApi } from '../../api/biome';

const FlaskBase = WaterDrawableMixin(ThermalMixin(SealableMixin(BulkableMixin(Good))));

export default class Flask extends FlaskBase {
  /** Shut, the jacket's vacuum is the barrier; open, what any vessel reads. */
  protected override mediumConductivity(): number {
    if (!this.isOpen()) return BiomeApi.conductivityOf('vacuum').rawValue();
    return super.mediumConductivity();
  }

  /**
   * Re-stamp on every seal toggle so the regime change (vacuum ↔ air
   * barrier) takes effect from the current temperature. Fire-and-forget
   * — the seal verbs are sync; `restamp` is async.
   */
  override setOpen(value: boolean): void {
    super.setOpen(value);
    void this.restamp();
  }
  override open(): void {
    super.open();
    void this.restamp();
  }
  override close(): void {
    super.close();
    void this.restamp();
  }
}
