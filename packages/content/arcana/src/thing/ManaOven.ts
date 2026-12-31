/**
 * ManaOven — **an oven with no fire in it**: mana goes in
 * and heat comes out.
 *
 * The kernel's `Oven` on `ManaPoweredMixin`, with the lamp's battery bay. It is
 * a `Burner` because that is what a craft asks of a heat, and what is put in
 * the chamber or stood on the plate heats as it would in any oven. There is no
 * fuel bed to stoke and no flame: it draws no air, gives off no smoke, and will
 * not set off a gas. It holds its `burnTemperatureK` while its supply answers.
 *
 * ⭐ When the supply stops, so does the oven, and it says why in the supply's
 * own six words. It lights itself again when the supply comes back: it was
 * never put out.
 *
 * `standbyWatts` is what holding the heat costs, and it is drawn from the cell
 * or the line whenever anything reads the oven. No clock of its own.
 */

import Oven from '@saxonberg/server/mud/platform/thing/Oven';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import type { FuelSource } from '@saxonberg/server/mud/lib/fire/Burner';
import { ReservedMixin } from '@saxonberg/server/mud/lib/reserve/Reserved';
import { ChargedMixin } from '@saxonberg/server/mud/lib/magic/Charged';
import { SlottedMixin } from '@saxonberg/server/mud/lib/slot/Slotted';
import { SUPPLY_STATE_GLOSS } from '@saxonberg/server/mud/lib/supply/SupplyState';
import { BATTERY_SLOT, ManaPoweredMixin } from '../lib/ManaPowered';

// mixin-order: diverges -- a subclass cannot reorder its base: Oven already
// composes Durable, so this stack's Slotted outside Durable (captureSlice)
// stands until the base takes the mixin itself.
const ManaOvenBase = ManaPoweredMixin(SlottedMixin(ReservedMixin(ChargedMixin(Oven))));

export default class ManaOven extends ManaOvenBase {
  /** No flame, so nothing for a gas to find. */
  public override flameEnclosed = true;

  /** Whether it had its supply when it was last read: the change is what its contents feel. */
  private _hadSupply: boolean | null = null;

  constructor() {
    super();
    this.setDrawMode('binding');
    // An empty one holds nothing up: under a thaum, it is dark.
    this.setArmingFloorTau(1);
    this.setStaticSlots([
      // `ManaCell.fitsSlot` narrows from the candidate's side (`ManaLamp`).
      { name: BATTERY_SLOT, accepts: 'ChargedMixin', capacity: 1, userFacingDetail: 'bay' },
    ]);
  }

  /** Keeping hot is what costs: put out, it owes nothing, and a read that may not change the world bills nothing. */
  public override reconcileStandby(): void {
    if (ExecutionContextApi.worldHeldStill) return;
    if (this.lit) super.reconcileStandby();
    else this.standbyClockStamp = 0;
  }

  /** ⭐ Has it something to run on now? A cell in the bay answers for itself, whatever the line is doing. */
  private isSupplied(): boolean {
    if (this.getSupplyMode() !== 'cell') {
      const line = this.supplyState();
      if (line === 'cut' || line === 'off') return false;
    }
    return this.getStoredTau() + (this.resolveSupply()?.availableTau() ?? 0) >= this.getArmingFloorTau();
  }

  public override isLit(): boolean {
    return super.isLit() && this.isSupplied();
  }

  protected override fuelSource(): FuelSource {
    return { kind: 'worked' };
  }

  /** There is no fuel to run out of; with no supply there is none at all. */
  public override fuelRemaining(): number {
    return this.isSupplied() ? Infinity : 0;
  }

  public override drawsAir(): boolean {
    return false;
  }

  /** Nothing burns, so no air is wanted and no draught changes it. */
  public override completeness(): number {
    return 1;
  }

  public override exhaustTick(_dtS: number): void {
    // Nothing is burning: the room's air is as it was.
  }

  public override reconcileBurnerFuel(): void {
    super.reconcileBurnerFuel();
    if (ExecutionContextApi.worldHeldStill) return;
    this.reconcileStandby();
    const short = this.getCapacityTau() - this.getStoredTau();
    // The charge moves before `feed` first waits.
    if (short > 0) {
      this.resolveSupply()?.feed(this, short).catch((err: unknown) => console.error('ManaOven: the draw failed', err));
    }
    const has = this.isSupplied();
    if (this._hadSupply === has) return;
    const first = this._hadSupply === null;
    this._hadSupply = has;
    if (first) return;
    if (!has) this.setContentsTemperature(this.getHeldTemperatureK());
    this.restampHeated();
  }

  public override fireLook(): string {
    if (this.isLit()) return 'There is no fire in it, only heat.';
    const why = this.isSupplied() ? null : this.supplyState();
    return why ? `It is dark — ${SUPPLY_STATE_GLOSS[why]}.` : 'It is dark, and cold.';
  }
}
