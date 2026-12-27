/**
 * EdibleSalt — a salt you season food with (halite, salt).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Edibility` — and not `Perishability`: a dry salt does not
 * spoil (its water activity is under any microbe's floor). Consumers never narrow on a material class —
 * they ask for a capability (`MixinApi.has<Capability>`).
 */
import Salt from "./Salt";
import { EdibilityMixin } from "../../../lib/material/Edibility";

export default class EdibleSalt extends EdibilityMixin(Salt) {}
