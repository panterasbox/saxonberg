/**
 * IceCream — a food that melts (food-and-drink D37): what a sweetened cream sets
 * as, off the kernel's own freeze, and what runs back into the bowl when it is
 * left out.
 */
import Provision from '@saxonberg/server/mud/platform/thing/Provision';
import { MeltableMixin } from '@saxonberg/server/mud/lib/thermal/Meltable';

export default class IceCream extends MeltableMixin(Provision) {}
