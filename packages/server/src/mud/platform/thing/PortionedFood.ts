/**
 * PortionedFood — ⭐ **a food made to be divided**: a pizza, a pie, a cake, a
 * roast, a batch of cookies, and one portion of any of them carried away.
 *
 * `PortionedMixin` over `Provision`. The row (or the recipe that made it) says how
 * many portions it is and what one is called. A trade's own whole that is more
 * than that composes the mixin itself: baking's `Loaf`, the dairy's `Wheel`.
 */

import Provision from './Provision';
import { CuttableMixin } from '../../lib/craft/Cuttable';
import { PortionedMixin } from '../../lib/craft/Portioned';

export default class PortionedFood extends PortionedMixin(CuttableMixin(Provision)) {}
