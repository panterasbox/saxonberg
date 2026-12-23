/**
 * Finish — what is laid on a surface, and its colors: paint, glaze, ink,
 * varnish, gesso, whitewash, pigments, and the drying oils and tars (linseed
 * oil, pitch, wood tar) — mineral and organic alike, so it sits outside that
 * split. Whether a finish burns is its own figure (`heatOfCombustion`), not
 * its class: one with no heat is not fuel at any fire site.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Coating`, `Odor`, `Kinetic`, `Fusion`, `Solution`, `Solidity`,
 * `Toxicity`, `Acidity`, `Extraction` (a glaze is a wall: lead leaches from
 * it), `Combustion`, `Volatility`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Material from "../../../lib/material/Material";
import { CoatingMixin } from "../../../lib/material/Coating";
import { OdorMixin } from "../../../lib/material/Odor";
import { KineticMixin } from "../../../lib/material/Kinetic";
import { FusionMixin } from "../../../lib/material/Fusion";
import { SolutionMixin } from "../../../lib/material/Solution";
import { SolidityMixin } from "../../../lib/material/Solidity";
import { ToxicityMixin } from "../../../lib/material/Toxicity";
import { AcidityMixin } from "../../../lib/material/Acidity";
import { ExtractionMixin } from "../../../lib/material/Extraction";
import { CombustionMixin } from "../../../lib/material/Combustion";
import { VolatilityMixin } from "../../../lib/material/Volatility";

export default class Finish extends VolatilityMixin(
  ToxicityMixin(
    SolutionMixin(
      SolidityMixin(
        OdorMixin(
          KineticMixin(
            FusionMixin(
              ExtractionMixin(
                CombustionMixin(
                  CoatingMixin(
                    AcidityMixin(Material),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
) {}
