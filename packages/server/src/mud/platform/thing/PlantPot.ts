/**
 * PlantPot — **cultivable ground you can carry**: soil plus one plant slot,
 * over a `Thing`.
 *
 * Everything about holding a plant lives in {@link CultivableMixin}, which
 * `GardenBed` composes too. This class is the *portable* half of the pair
 * and nothing else: composing over `Thing` makes it `Containable`, so a pot
 * can be picked up, carried and put on a desk. A bed cannot. That is the
 * one real structural difference between them.
 *
 * A pot is a bed at **N = 1** — the farming slate's bed is *"a `Slotted`
 * fixture with N slots; each plant is a `Slottable`"*, and this is that with
 * one slot. A fused pot-and-plant object would have been thrown away at
 * phase 2.
 *
 * Deliberately **not** a persistence host: the pot's Slotted/Bulkable state
 * nests inside whatever holds it, and the plant it holds is a `{ref, key}`
 * entry that persists itself. So a pot in a dorm room restores as room →
 * pot (nested state) → plant (its own record); a pot in a transient room is
 * culled with it and the plant is abandoned, the documented rule uniformly
 * applied.
 *
 * The slot and the soil capacity are authored template DATA
 * (`staticSlots` / `interiorBulk` / `interiorCapacity`) — the shipped sizes
 * differ only in their numbers, not their class.
 *
 * See [docs/subsystems/husbandry.md].
 */

import Good from "../../lib/stuff/Good";
import { BulkableMixin } from "../../lib/bulk/Bulkable";
import { SlottedMixin } from "../../lib/slot/Slotted";
import { ContainerMixin } from "../../lib/spatial/Container";
import { StagedMixin } from "../../lib/stuff/Staged";
import { ReservedMixin } from "../../lib/reserve/Reserved";
import { CultivableMixin } from "../../lib/husbandry/Cultivable";
import { SoilMixin } from "../../lib/husbandry/Soil";
import type { FieldMeta } from "../../lib/mixin";

export { PLANT_SLOT } from "../../lib/husbandry/Cultivable";

// The GROUND half — soil's own two checkpoints — is composed first and
// separately: its host constraint is `Stuff & Reserved` alone, which is
// what lets a FIELD have soil without having a plant slot. Naming the
// intermediate stack is not cosmetic: inference through this many nested
// generic mixin factories in one expression collapses to `never`.
const PlantPotGround = StagedMixin(
  SoilMixin(
    ContainerMixin(
      SlottedMixin(
        ReservedMixin(
          BulkableMixin(Good),
        ),
      ),
    ),
  ),
);

// Container as well as Slotted + Bulkable: a slotted plant must live in
// the pot's CONTENTS as well as its slot, because the Slotted capture
// slice names its occupants by index into the container slice.
const PlantPotBase = CultivableMixin(PlantPotGround);

export default class PlantPot extends PlantPotBase {
  public override interiorBulk = true;

  /**
   * ⭐ Does it have a drainage hole? (water-supply D16) Every shipped pot
   * does: what the soil cannot take runs out of the bottom. An undrained
   * pot (a glazed jar) holds the excess, and the roots stand in it.
   */
  protected drained = true;

  public isDrained(): boolean {
    return this.drained;
  }
  public setDrained(value: boolean): void {
    this.drained = value !== false;
  }

  /** A drained pot lets the excess out of its hole; an undrained one holds it. */
  public override soilAcceptsPonding(): boolean {
    return !this.drained;
  }

  static fieldMeta: FieldMeta = {
    drained: { persistent: true, authorable: true },
  };
}
