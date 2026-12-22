/**
 * Metal — a metal — it has a mechanical response, melts and boils. Substrate:
 * it names no row, so it is only inherited (`ElementalMetal`, `Alloy`).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Degradation`, `Solidity`, `Fusion`, `Volatility`, `Toxicity`,
 * `Extraction` — whether a metal poisons or leaches is its figure (lead and
 * pewter author theirs; copper may), never a class of its own. Consumers never narrow on a material
 * class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Mineral from "./Mineral";
import { SolidityMixin } from "./Solidity";
import { FusionMixin } from "./Fusion";
import { VolatilityMixin } from "./Volatility";
import { DegradationMixin } from "./Degradation";
import { ToxicityMixin } from "./Toxicity";
import { ExtractionMixin } from "./Extraction";

export default class Metal extends VolatilityMixin(
  ToxicityMixin(
    SolidityMixin(
      FusionMixin(
        ExtractionMixin(
          DegradationMixin(Mineral),
        ),
      ),
    ),
  ),
) {}
