/**
 * MetalCasting — a re-meltable lump of METAL: a pool run into a plain
 * crucible, an off-spec worked piece, salvage's metal yield. The generic
 * {@link Casting} plus a temper, because heat treatment is a fact about
 * metal and only metal (storage-and-ice D17).
 *
 * ⭐ It composes {@link AlloyedMixin} for the reason `Ingot` does, and it
 * is why the off-spec mint does not silently lose work: a carburized bar
 * quenched at the wrong heat mints one of these, and the carbon somebody
 * spent three smelts putting into it comes with it.
 */

import Good from '../../lib/stuff/Good';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { MeltableMixin } from '../../lib/thermal/Meltable';
import { AlloyedMixin } from '../../lib/material/Alloyed';
import { MarkedMixin } from '../../lib/description/Marked';
// ⭐ A casting is MADE (B95): a maker, a grade, and what it was cast from.
import { CraftedMixin } from '../../lib/craft/Crafted';

// A casting may bear a founder's stamped device, as an ingot may (`MarkedMixin`).
// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Marked, Thermal rather than Thermal, Marked. The tree has
// no one order for those lines yet; choosing one is the owner's.
const MetalCastingBase = MarkedMixin(CraftedMixin(AlloyedMixin(MeltableMixin(ThermalMixin(Good)))));

export default class MetalCasting extends MetalCastingBase {}
