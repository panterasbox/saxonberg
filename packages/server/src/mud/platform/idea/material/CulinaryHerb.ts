/**
 * CulinaryHerb — an herb or a spice a cook uses: basil, cumin, juniper. Heat
 * changes what it smells of.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Kinetic` on an herb a mouth takes. Consumers never narrow on a
 * material class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import EdibleHerb from "./EdibleHerb";
import { KineticMixin } from "../../../lib/material/Kinetic";

export default class CulinaryHerb extends KineticMixin(EdibleHerb) {}
