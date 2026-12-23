/**
 * Lipid — fat, oil and wax — they melt, boil and burn.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Combustion`, `Fusion`, `Volatility`, `Solidity`. Consumers never
 * narrow on a material class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Organic from "../../../lib/material/Organic";
import { CombustionMixin } from "../../../lib/material/Combustion";
import { FusionMixin } from "../../../lib/material/Fusion";
import { VolatilityMixin } from "../../../lib/material/Volatility";
import { SolidityMixin } from "../../../lib/material/Solidity";

export default class Lipid extends VolatilityMixin(
  SolidityMixin(
    FusionMixin(
      CombustionMixin(Organic),
    ),
  ),
) {}
