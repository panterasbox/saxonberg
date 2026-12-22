/**
 * Soap — a salt of a fat — it cures by drying.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Kinetic`, `Fusion`, `Volatility`, `Acidity`, `Solidity`,
 * `Porosity`, `Shrinkage`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Organic from "../../../lib/material/Organic";
import { KineticMixin } from "../../../lib/material/Kinetic";
import { FusionMixin } from "../../../lib/material/Fusion";
import { VolatilityMixin } from "../../../lib/material/Volatility";
import { AcidityMixin } from "../../../lib/material/Acidity";
import { SolidityMixin } from "../../../lib/material/Solidity";
import { PorosityMixin } from "../../../lib/material/Porosity";
import { ShrinkageMixin } from "../../../lib/material/Shrinkage";

export default class Soap extends VolatilityMixin(
  SolidityMixin(
    ShrinkageMixin(
      PorosityMixin(
        KineticMixin(
          FusionMixin(
            AcidityMixin(Organic),
          ),
        ),
      ),
    ),
  ),
) {}
