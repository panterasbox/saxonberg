/**
 * Mold — the instanceable twin of {@link MoldMixin}: a made, wearing
 * vessel that decides the shape of what sets in it and keeps it until it
 * is taken out (dairy D9). An ingot mold, an ice pan — rows over this
 * class, each authoring its `castTemplate`.
 *
 * ⭐ No `Placing` (a weight is a DRAIN mold's fact — the cheese hoop
 * composes it itself), no `Contaminable` (an ingot mold is not food
 * equipment). `Crafted` so a mold can be washed and carries a maker;
 * `Durable` so a reusable mold wears per cast and cracks.
 *
 * ⭐ `Assembled` (ceramics D23): a mold of TWO HALVES is a row with a
 * `bill` — an assembly, worn and mended at its joint like any other — and
 * only it takes an impression of a shape with an undercut. No bill is one
 * piece, which every shipped mold row is, and its look says so.
 */
import Good from '../../lib/stuff/Good';
import { BulkableMixin } from '../../lib/bulk/Bulkable';
import { ContainerMixin } from '../../lib/spatial/Container';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';
import { AssembledMixin } from '../../lib/craft/Assembled';
import { MoldMixin } from '../../lib/mold/Mold';

// mixin-order: diverges -- the declared directions put Assembled outside
// Mold (Assembled > Placing > Mold would otherwise close a cycle); this
// mold keeps Mold outside, as written, so its own composition rule reports
// first and its line reads before the assembly's (markupAugmenters).
const MoldBase = MoldMixin(
  AssembledMixin(
    DurableMixin(CraftedMixin(ThermalMixin(BulkableMixin(ContainerMixin(Good))))),
  ),
);

export default class Mold extends MoldBase {}
