/**
 * Hob — ⭐ **a flued fire you set a pot on.** The shared rung under
 * {@link Oven} and {@link Hearth} (thing-rows D7).
 *
 * Both wrote the same composition before this class existed —
 * `Flued(Placing(Firebox))`: a fire in a box, a chimney its smoke goes up,
 * and a top a pot stands ON. What tells them apart is composed outside
 * it: an oven ENCLOSES (`Container`, the chamber you put bread in), a
 * hearth WARMS THE ROOM (`SpaceHeating`). A brazier is the flueless one and
 * does not sit here.
 *
 * ⭐⭐ It also owns the one rule about *a pot set on a fire*: a sealed
 * vessel of something that burns, standing on the hob, is its fuel (the
 * `fuelSlot()` override below). It was `Oven`'s; a hearth is a hob too, so
 * the quarrying brine hearth keeps burning the bore's gas when it becomes a
 * `Hearth`.
 *
 * Substrate only: never a row's class (`lint:instanceable` — nothing
 * instances `/lib/`).
 */

import Firebox from './Firebox';
import { FluedMixin } from './Flued';
import { PlacingMixin } from '../spatial/Placing';
import { MixinApi } from '../../api/mixin';
import { BulkableApi } from '../../api/bulk';
import type { BulkSlot } from '../bulk/Bulkable';
import type { Stuff } from '../stuff/Stuff';
import { Placements } from '../spatial/Placement';

const HobBase = FluedMixin(PlacingMixin(Firebox));

export default class Hob extends HobBase {
  /**
   * ⭐⭐⭐ **A hob can be fed by a sealed gas vessel set on it**, and
   * that one override is the whole of *the hearth runs on the bore's gas
   * and the cordwood stays unbought.*
   *
   * The hook is the `Lamp`'s, read one rung out: a lantern's own
   * interior is its tank, and a hob's tank is **whatever is standing
   * on it** — a bladder, a cylinder, a gasometer's offtake. Everything
   * else follows from the substrate with no further code: `fuelRemaining`
   * reads the slot's litres against the material's density,
   * `fuelEnergyJ` reads its heat of combustion, `consumeFuel` debits the
   * litres, and `stoke` refuses `'no-bed'` while a tank is coupled —
   * *the fire is on the pipe; take the bladder off to burn wood.*
   *
   * ## ⚠⚠ Why `Hob` and not `Firebox`
   *
   * A `Retort` is a Firebox that is also a `Placing` host, and what is
   * placed on a retort is its **product** path — the condenser, the
   * gasometer the volatiles run into. On `Firebox` this hook would need
   * a guard to tell a fuel vessel from a product vessel, and **a guard
   * that re-narrows the host set is the tell that the host is wrong.**
   * On `Hob` it needs none: a vessel of something flammable standing on
   * a cooking fire is fuel, which is true of every oven and hearth and
   * surprising on none.
   *
   * ## The three conditions, and each is doing work
   *
   * Bulkable (it holds something), `isGasRetained` (it is sealed and
   * shut — ⚠ an open pail of water on a range is not fuel and must not
   * read as empty fuel either), and a material that actually burns. A
   * vessel failing any of them is not a tank, and the bed is the fuel as
   * before — which is what makes this change invisible to every shipped
   * hob in the realm.
   */
  protected override fuelSlot(): BulkSlot | null {
    const self = this as unknown as Stuff;
    if (!MixinApi.isPlacing(self)) return null;
    for (const item of self.getPlaced(Placements.ON)) {
      if (!MixinApi.isBulkable(item)) continue;
      // ⚠ The closure FIRST: a fuel bottle is sealed, and the closure is a
      // field. Reading a pan's contents reconciles the pan, and a pan on
      // this fire reads this fire's heat, which reads this slot — a salt
      // pan on the brine hearth ran that loop on every light read, and
      // `fire` never answered (ceramics drive D 32).
      if (BulkableApi.compareClosure(item.getClosure(), 'sealed') < 0) continue;
      if (!item.isGasRetained('interior')) continue;
      const material = item.getBulkMaterial('interior');
      if (!material) continue;
      if (BulkableApi.requiredClosureFor(material) !== 'sealed') continue;
      if (!MixinApi.hasCombustion(material)) continue;
      if (!(material.getHeatOfCombustion().rawValue() > 0)) continue;
      return item.getBulk('interior');
    }
    return null;
  }
}
