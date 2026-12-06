/**
 * Spirit — a drink that burns.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Combustion`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import LiquidFood from "./LiquidFood";
import { CombustionMixin } from "../../../lib/material/Combustion";

export default class Spirit extends CombustionMixin(LiquidFood) {}
