/**
 * StructuralTissue — the hard and fibrous parts of an animal (leather, bone, wool,
 * silk).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Degradation`, `Solidity`, `Porosity`. Consumers never narrow on a material class — they
 * ask for a capability (`MixinApi.has<Capability>`).
 */
import Animal from "../../../lib/material/Animal";
import { SolidityMixin } from "../../../lib/material/Solidity";
import { PorosityMixin } from "../../../lib/material/Porosity";
import { DegradationMixin } from "../../../lib/material/Degradation";

export default class StructuralTissue extends SolidityMixin(
  PorosityMixin(
    DegradationMixin(Animal),
  ),
) {}
