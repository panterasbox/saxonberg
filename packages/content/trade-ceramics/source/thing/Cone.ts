/**
 * Cone — ⭐ a potter's mold (ceramics D17): the earthenware sugar cone a
 * refiner sets loaf sugar in, the potter's first big customer (*"sugar is
 * pottery's first"*). A kernel `Mold` thrown green and fired, so a potter
 * can make one; sugar's own cone row names this class when sugar is on
 * master.
 */

import Mold from '@saxonberg/server/mud/platform/thing/Mold';
import { GreenwareMixin } from '@saxonberg/server/mud/lib/material/Greenware';
import { MoistureMixin } from '@saxonberg/server/mud/lib/material/Moisture';

const ConeBase = GreenwareMixin(MoistureMixin(Mold));

export default class Cone extends ConeBase {}
