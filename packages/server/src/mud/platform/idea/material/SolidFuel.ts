/**
 * SolidFuel — what a fire is fed (coal, charcoal, peat, ash).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Combustion`, `Porosity`, `Solidity`, `Mixture`, `Kinetic`.
 * Consumers never narrow on a material class — they ask for a capability
 * (`MixinApi.has<Capability>`).
 */
import Organic from "../../../lib/material/Organic";
import { CombustionMixin } from "../../../lib/material/Combustion";
import { PorosityMixin } from "../../../lib/material/Porosity";
import { SolidityMixin } from "../../../lib/material/Solidity";
import { MixtureMixin } from "../../../lib/material/Mixture";
import { KineticMixin } from "../../../lib/material/Kinetic";

export default class SolidFuel extends SolidityMixin(
  PorosityMixin(
    MixtureMixin(
      KineticMixin(
        CombustionMixin(Organic),
      ),
    ),
  ),
) {}
