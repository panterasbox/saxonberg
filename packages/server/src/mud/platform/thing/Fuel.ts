/**
 * Fuel — something you burn: a log, a turf, a heap of bagasse, a basket of
 * charcoal, a length of cordwood, a bundle of brash. The concrete
 * {@link CombustibleMixin} content object a fire is fed with and any
 * authored scene stocks. Its ignition point and fuel value come from its
 * authored `Material` (oak, peat, carbon); `charMaterialPath` (if authored)
 * is what it becomes when it burns out.
 *
 * Composition (thing-rows D12):
 *
 *  - **`MoistureMixin`** — ⭐ every fuel carries its own water, which is
 *    what decides whether it catches: a turf comes out of the bog nearly
 *    all water and refuses the flame until the weather has dried it, and
 *    cane fiber off the rollers likewise. `Combustible.wetPenaltyK()` reads
 *    the surface wetness (`Wet`, from `Thing`) and the matter's own water
 *    as two terms of one formula. ⚠ The sparse default is *as harvested*
 *    (wet): a fuel that arrives dry says so with a `dryness` seed on its
 *    row (applier phase 3) — a seasoned log, a basket of charcoal out of a
 *    three-day fire. A row that seeds nothing is as cut.
 *  - **`GradedMixin`** — a fuel has a grade (a good burn from a rushed
 *    one). ⚠ NOT `CraftedMixin`: the recipe gather refuses a `Crafted`
 *    non-food that neither melts nor seasons as an input, which would take
 *    every log and lump of coal out of every recipe (thing-rows X8).
 *  - `Combustible + Thermal + Reserved(fuel)` over a `Good`, as before.
 *
 * ⚠ No `FreshnessMixin`: fuel does not rot. Charcoal and cordwood were a
 * `Provision` and a `Crop` and carried a spoilage clock they had no use
 * for; as `Fuel` they burn and do not spoil.
 *
 * Retires the quarrying `Turf` and sugar `Bagasse` classes, which were
 * exactly `MoistureMixin(Fuel)`.
 */

import Good from '../../lib/stuff/Good';
import { ReservedMixin } from '../../lib/reserve/Reserved';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CombustibleMixin } from '../../lib/fire/Combustible';
import { MoistureMixin } from '../../lib/material/Moisture';
import { GradedMixin } from '../../lib/craft/Graded';

// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Moisture, Thermal rather than Thermal, Moisture. The tree
// has no one order for those lines yet; choosing one is the owner's.
const FuelBase = GradedMixin(MoistureMixin(CombustibleMixin(ThermalMixin(ReservedMixin(Good)))));

export default class Fuel extends FuelBase {}
