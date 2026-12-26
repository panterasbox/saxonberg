/**
 * Sugar — sucrose in the solid, however brown: a food, and what a dish is
 * sweetened with.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Pinch`. Consumers never narrow on a material class — they ask for
 * a capability (`MixinApi.has<Capability>`).
 */
import SolidFood from "./SolidFood";
import { PinchMixin } from "../../../lib/material/Pinch";

export default class Sugar extends PinchMixin(SolidFood) {}
