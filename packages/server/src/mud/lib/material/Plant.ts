/**
 * Plant — organic matter from a plant; it carries the species and tissue it
 * came from.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Tissue`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Organic from "./Organic";
import { TissueMixin } from "./Tissue";

export default abstract class Plant extends TissueMixin(Organic) {}
