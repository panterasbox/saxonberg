/**
 * Wood — wood — it burns, seasons and shrinks, and changes in the fire.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Degradation`, `Solidity`, `Porosity`, `Combustion`, `Shrinkage`, `Kinetic`,
 * `Extraction` (a wooden wall gives what it holds its own aromas).
 * Consumers never narrow on a material class — they ask for a capability
 * (`MixinApi.has<Capability>`).
 */
import Plant from "../../../lib/material/Plant";
import { SolidityMixin } from "../../../lib/material/Solidity";
import { PorosityMixin } from "../../../lib/material/Porosity";
import { CombustionMixin } from "../../../lib/material/Combustion";
import { ShrinkageMixin } from "../../../lib/material/Shrinkage";
import { KineticMixin } from "../../../lib/material/Kinetic";
import { ExtractionMixin } from "../../../lib/material/Extraction";
import { DegradationMixin } from "../../../lib/material/Degradation";

export default class Wood extends SolidityMixin(
  ShrinkageMixin(
    PorosityMixin(
      KineticMixin(
        ExtractionMixin(
          DegradationMixin(
            CombustionMixin(Plant),
          ),
        ),
      ),
    ),
  ),
) {}
