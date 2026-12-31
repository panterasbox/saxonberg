/**
 * LiquidFood — a food that is poured, drunk or not. It is mostly water, so it
 * freezes, by how much sugar and alcohol is in that water, and thaws as it was.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Solution`, `Volatility`, `Fusion`. Consumers never narrow on a material
 * class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Food from "./Food";
import { SolutionMixin } from "../../../lib/material/Solution";
import { VolatilityMixin } from "../../../lib/material/Volatility";
import { FusionMixin } from "../../../lib/material/Fusion";

export default class LiquidFood extends VolatilityMixin(
  SolutionMixin(FusionMixin(Food)),
) {}
