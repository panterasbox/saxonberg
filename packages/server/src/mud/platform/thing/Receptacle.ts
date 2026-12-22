/**
 * Receptacle — an open bulk holder: a bowl, a pan, a bin.
 * `BulkableMixin(Good)`, with no lid and no grade of its own.
 *
 * ⭐ What it is NOT (thing-rows W4): a sack, a stoppered flask or a jar of
 * stock is a `Package` — shut, counted and graded on the holder. A
 * receptacle is the bucket, the pail, the mill's toll bin.
 *
 * `Thing` already contributes Visible (description), Perceptible
 * (keywords, so `fill thermos` resolves it by name), Tangible (wall
 * material), and Containable (it can be carried and set down).
 * `BulkableMixin` adds the interior bulk slot — the liquid it holds.
 *
 * ⚠⚠ **Named `Receptacle`, not `Vessel`, DEFENSIVELY** — *"to stay
 * clear of the existing `lib/stuff/Vessel`"* — which is a name chosen
 * to dodge a collision rather than chosen. ⭐ Classically a *vessel* is
 * a liquid container and a *receptacle* is the general one, so the two
 * are arguably swapped; re-seating them is a three-way rename across
 * the bulk subsystem and is filed, not done.
 *
 * ⚠ The sentence that used to be here described `Vessel` as *"an
 * enterable, portable-by-shape container — a boat / wagon"*. That is
 * `ExitableVessel`, and has been since the coach got its own class.
 *
 * **Where this sits in the container taxonomy: outside it.** The chain
 * is `Location` → `Holder` → `Vessel` → `ExitableVessel`, and every
 * rung of it holds DISCRETE things. A `Receptacle` holds **bulk** —
 * what it holds is poured, not put — which is why it composes
 * `Bulkable` and no `Container` at all.
 *
 * Deliberately NOT a discrete `Container`: the demo receptacles hold
 * only liquid (no pen-in-the-thermos). The combined Container +
 * Bulkable case (an ice cube floating in water) is a documented future
 * content choice, not built here. Per-receptacle construction —
 * capacity, the `closure` retention level, and the unbounded-source
 * dial — is authored in each seed's `data:` block, not subclassed.
 *
 * This one class backs every demo holder (coffee urn, thermos, mug,
 * open colander); they differ only in authored data.
 */

import Good from '../../lib/stuff/Good';
import { BulkableMixin } from '../../lib/bulk/Bulkable';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { DurableMixin } from '../../lib/material/Durable';
import { AssembledMixin } from '../../lib/craft/Assembled';
import { WaterDrawableMixin } from '../../lib/bulk/WaterDrawable';

// ThermalMixin outer of Bulkable: a fluid holder's Thermal capacity
// derives from its contents (more liquid → larger C → slower cooling),
// so the coffee in any receptacle has a real, drifting temperature. An
// open holder (a mug) has no sealing barrier → it cools in minutes; the
// sealable Flask switches to a vacuum barrier when closed (τ in hours).
//
// ⭐ Durable and Assembled (repair D4, D5): a pail wears and is mended,
// and is one piece unless its row has a bill.
//
// Not Crafted: no recipe mints a plain receptacle, and a mend reads its
// trade off the row (`recipeFor`). ⭐ On a bulk holder `Crafted` is the
// VESSEL's own making, never the batch's — a batch's grade, maker and
// recipe ride its payload (matter-model-overlaps D2), and a draw for
// washing refuses a crafted PRODUCT by that payload, not by the holder.
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Bulkable, Durable, Assembled, Thermal rather than
// Bulkable, Thermal, Durable, Assembled. The tree has no one order for those
// lines yet; choosing one is the owner's.
const ReceptacleBase = WaterDrawableMixin(AssembledMixin(
  DurableMixin(ThermalMixin(BulkableMixin(Good))),
));

export default class Receptacle extends ReceptacleBase {
  public override interiorBulk = true;
}
