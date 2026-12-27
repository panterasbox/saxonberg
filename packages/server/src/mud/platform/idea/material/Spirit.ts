/**
 * Spirit — a drink that burns. ⚠ Not a `LiquidFood`, though it is composed of all
 * that one is but `Fusion`: at forty parts in a hundred it does not freeze in any
 * cold the realm has.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Combustion`, `Solution`, `Volatility`. Consumers never narrow on a material
 * class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Food from "./Food";
import { CombustionMixin } from "../../../lib/material/Combustion";
import { SolutionMixin } from "../../../lib/material/Solution";
import { VolatilityMixin } from "../../../lib/material/Volatility";

export default class Spirit extends VolatilityMixin(
  SolutionMixin(CombustionMixin(Food)),
) {}
