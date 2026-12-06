/**
 * Horn — horn, which a lantern pane is pressed from because light passes
 * through it.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Optics`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import StructuralTissue from "./StructuralTissue";
import { OpticsMixin } from "../../../lib/material/Optics";

export default class Horn extends OpticsMixin(StructuralTissue) {}
