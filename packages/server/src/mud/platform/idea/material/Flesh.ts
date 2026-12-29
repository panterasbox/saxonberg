/**
 * Flesh — animal flesh — food that spoils, a mixture of lean, fat and water.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Edibility`, `Perishability`, `Solidity`, `Porosity`, `Mixture`,
 * and `Kinetic` (heat cooks and browns it, food-and-drink W4).
 * Consumers never narrow on a material class — they ask for a capability
 * (`MixinApi.has<Capability>`).
 */
import Animal from "../../../lib/material/Animal";
import { EdibilityMixin } from "../../../lib/material/Edibility";
import { PerishabilityMixin } from "../../../lib/material/Perishability";
import { SolidityMixin } from "../../../lib/material/Solidity";
import { PorosityMixin } from "../../../lib/material/Porosity";
import { KineticMixin } from "../../../lib/material/Kinetic";
import { MixtureMixin } from "../../../lib/material/Mixture";

export default class Flesh extends SolidityMixin(
  PorosityMixin(
    PerishabilityMixin(
      MixtureMixin(
        KineticMixin(EdibilityMixin(Animal)),
      ),
    ),
  ),
) {}
