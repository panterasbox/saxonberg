/**
 * Metal — a metal — it has a mechanical response, melts and boils. Substrate:
 * it names no row, so it is only inherited (`ElementalMetal`, `Alloy`).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Degradation`, `Solidity`, `Fusion`, `Volatility`. Consumers never narrow on a material
 * class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Mineral from "./Mineral";
import { SolidityMixin } from "./Solidity";
import { FusionMixin } from "./Fusion";
import { VolatilityMixin } from "./Volatility";
import { DegradationMixin } from "./Degradation";

export default class Metal extends DegradationMixin(
  SolidityMixin(FusionMixin(VolatilityMixin(Mineral))),
) {}
