/**
 * CoatingOil — a coat that burns (pitch, tar, linseed oil).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Combustion`, `Volatility`. Consumers never narrow on a material class —
 * they ask for a capability (`MixinApi.has<Capability>`).
 */
import Finish from "./Finish";
import { CombustionMixin } from "../../../lib/material/Combustion";
import { VolatilityMixin } from "../../../lib/material/Volatility";

export default class CoatingOil extends CombustionMixin(
  VolatilityMixin(Finish),
) {}
