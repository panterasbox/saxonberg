/**
 * Fat — a fat a body eats, which turns rancid.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Edibility`, `Perishability`. Consumers never narrow on a material class —
 * they ask for a capability (`MixinApi.has<Capability>`).
 */
import Lipid from "./Lipid";
import { EdibilityMixin } from "../../../lib/material/Edibility";
import { PerishabilityMixin } from "../../../lib/material/Perishability";
import { PinchMixin } from "../../../lib/material/Pinch";

export default class Fat extends PinchMixin(PerishabilityMixin(EdibilityMixin(Lipid))) {}
