/**
 * Hide — raw skin, which spoils until it is tanned.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Perishability`. Consumers never narrow on a material class — they ask for
 * a capability (`MixinApi.has<Capability>`).
 */
import StructuralTissue from "./StructuralTissue";
import { PerishabilityMixin } from "../../../lib/material/Perishability";

export default class Hide extends PerishabilityMixin(StructuralTissue) {}
