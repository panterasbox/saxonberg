/**
 * CulinaryHerb — an herb or a spice a cook seasons with: basil, cumin, juniper.
 * It goes in by the pinch, and heat changes what it smells of.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Pinch` and `Kinetic` on an herb a mouth takes. Consumers never narrow on a
 * material class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import EdibleHerb from "./EdibleHerb";
import { KineticMixin } from "../../../lib/material/Kinetic";
import { PinchMixin } from "../../../lib/material/Pinch";

export default class CulinaryHerb extends PinchMixin(KineticMixin(EdibleHerb)) {}
