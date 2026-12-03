/**
 * Bagasse — the crushed cane fibre off the mill, and the boiling house's
 * fuel (sugar D17). Wet off the rollers it will not catch; a day spread on
 * the ground and it burns. Turf's twin: a `Fuel` that knows how wet it
 * is (no dependency on the quarrying pack).
 */

import Fuel from '@saxonberg/server/mud/platform/thing/Fuel';
import { MoistureMixin } from '@saxonberg/server/mud/lib/material/Moisture';

export default class Bagasse extends MoistureMixin(Fuel) {}
