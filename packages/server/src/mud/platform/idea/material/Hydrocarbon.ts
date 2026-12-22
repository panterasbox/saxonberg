/**
 * Hydrocarbon — petroleum, coal tar, asphalt, turpentine — they burn, boil and poison.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Combustion`, `Fusion`, `Volatility`, `Solidity` (asphalt and
 * paraffin wax are hard), `Toxicity`. Consumers never
 * narrow on a material class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Organic from "../../../lib/material/Organic";
import { CombustionMixin } from "../../../lib/material/Combustion";
import { FusionMixin } from "../../../lib/material/Fusion";
import { VolatilityMixin } from "../../../lib/material/Volatility";
import { ToxicityMixin } from "../../../lib/material/Toxicity";
import { SolidityMixin } from "../../../lib/material/Solidity";

export default class Hydrocarbon extends VolatilityMixin(
  ToxicityMixin(
    SolidityMixin(
      FusionMixin(
        CombustionMixin(Organic),
      ),
    ),
  ),
) {}
