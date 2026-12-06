/**
 * Glass — a stone that light passes through.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Optics`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Stone from "./Stone";
import { OpticsMixin } from "../../../lib/material/Optics";

export default class Glass extends OpticsMixin(Stone) {}
