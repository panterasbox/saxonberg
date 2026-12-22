/**
 * Oven — a baking / roasting furnace: a {@link Hob} (a flued fire you set a
 * pot on) that also ENCLOSES — a chamber you put bread in. A gentle cooking
 * heat (far below smelting), a low held temperature + no bellows (authored
 * per seed). Lit with `light`. A sealed gas vessel set on it is its fuel
 * (`Hob.fuelSlot()`).
 */

import Hob from '../../lib/fire/Hob';
import { ContainerMixin } from '../../lib/spatial/Container';
import { AssembledMixin } from '../../lib/craft/Assembled';
import { DurableMixin } from '../../lib/material/Durable';

// ⭐ `ContainerMixin` over the hob: an oven is a chamber you put
// bread in (the kiln row is an `Oven` too: ware goes in it). A forge — a
// `Firebox` — is deliberately NOT a container: it is a fire you bring a
// workpiece to, and its radiant `heatContents`
// path (the room-sibling walk) is a different mechanism.
//
// ⭐ And the hob's `PlacingMixin` under it: a range is BOTH — a firebox you put a
// loaf in and a hot plate you stand a pot on. The shipped kitchen-range row
// already says so in its prose ("a flat plate on top worn silver where pots
// have stood"), and prose that promises an affordance the object does not
// have is the crossroads-`south` bug. Both limbs feed the same couple
// (`ThermalMixin.heatSourceK` reads container AND support).
// ⭐ A firebox that ENCLOSES what it heats — that is the whole
// difference between an oven and a forge, and it is two mixins.
// ⭐ A flue (cleanliness D18, the hob's): an oven's smoke goes up a chimney
// that soots.
// ⭐⭐ And made of PARTS (ceramics D19): a chamber furnace has a lining, a
// part line of firebrick that wears with every firing and is relined with
// `fit lining to <oven>`. A row with no `bill` is one piece and wears
// nothing — a lamp and a campfire are fireboxes, not ovens.
// mixin-order: diverges -- a subclass cannot reorder its base: Hob already
// composes Placing, so this stack's Container outside Placing (placementFor)
// stands until the base takes the mixin itself.
const OvenBase = AssembledMixin(DurableMixin(ContainerMixin(Hob)));

export default class Oven extends OvenBase {}
