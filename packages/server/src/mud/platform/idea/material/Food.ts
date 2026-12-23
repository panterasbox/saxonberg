/**
 * Food — what a body eats: it spoils, may poison, has a pH.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Edibility`, `Perishability`, `Toxicity`, `Acidity`, `Tissue`.
 * Consumers never narrow on a material class — they ask for a capability
 * (`MixinApi.has<Capability>`).
 */
import Organic from "../../../lib/material/Organic";
import { EdibilityMixin } from "../../../lib/material/Edibility";
import { PerishabilityMixin } from "../../../lib/material/Perishability";
import { ToxicityMixin } from "../../../lib/material/Toxicity";
import { AcidityMixin } from "../../../lib/material/Acidity";
import { TissueMixin } from "../../../lib/material/Tissue";

export default class Food extends ToxicityMixin(
  TissueMixin(
    PerishabilityMixin(
      EdibilityMixin(
        AcidityMixin(Organic),
      ),
    ),
  ),
) {}
