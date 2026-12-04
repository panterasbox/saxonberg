/**
 * Lump — ⭐ **a carryable piece of what came out of the ground, and they
 * pool.**
 *
 * Mining's `Ore` is a lump with a grade and a sample (`SampledMixin(Lump)`,
 * thing-rows W6). Stacks merge by row, so twenty limestone
 * lumps are one entry on a stock sheet and a cartload is one thing to move.
 * What distinguishes one lump row from another is its **material** —
 * limestone, quicklime, clay, spoil — and the material is what every
 * consumer downstream actually reads: the smelt looks for the `flux` tag,
 * the field looks for `liming`, the kiln looks for what its recipe names.
 *
 * ⭐ **And it has a temperature** (ceramics M1): a lump of limestone in a
 * kiln banks heat-work and becomes quicklime by its material's own heat
 * transition — the same lump, lighter, and it says so. Without `Thermal`
 * a lump in a fire had no heat at all to bank.
 *
 * ⭐ Raw matter is STOCK (census 5): a lump is not `Crafted`, so the
 * recipe gather takes field stone, slag, bone and marl as inputs, and it
 * is not `Provision` — nothing here spoils.
 *
 * ⚠ No grade, deliberately. An ore lump carries one because a smelt's yield
 * is grade × metal fraction; a limestone lump does not, because a flux
 * either is limestone or is not. Adding a grade here would invent a number
 * nothing reads.
 */

import Good from '../../lib/stuff/Good';
import { StackableMixin } from '../../lib/stuff/Stackable';
import { ThermalMixin } from '../../lib/thermal/Thermal';

export default class Lump extends ThermalMixin(StackableMixin(Good)) {}
