/**
 * LiquidFood — a food that is poured, drunk or not.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Solution`, `Volatility`. Consumers never narrow on a material class — they
 * ask for a capability (`MixinApi.has<Capability>`).
 */
import Food from "./Food";
import { SolutionMixin } from "../../../lib/material/Solution";
import { VolatilityMixin } from "../../../lib/material/Volatility";

export default class LiquidFood extends SolutionMixin(VolatilityMixin(Food)) {}
