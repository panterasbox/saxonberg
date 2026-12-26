/**
 * Condiment — a poured thing a dish is seasoned with: vinegar.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Pinch`. Consumers never narrow on a material class — they ask for
 * a capability (`MixinApi.has<Capability>`).
 */
import LiquidFood from "./LiquidFood";
import { PinchMixin } from "../../../lib/material/Pinch";

export default class Condiment extends PinchMixin(LiquidFood) {}
