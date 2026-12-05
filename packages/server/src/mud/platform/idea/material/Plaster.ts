/**
 * Plaster — a mixture that sets: gypsum plaster, lime, concrete (cast, not
 * fired).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Mixture`, `Degradation` (set plaster and concrete spall in damp
 * and frost). Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Stone from "./Stone";
import { MixtureMixin } from "../../../lib/material/Mixture";
import { DegradationMixin } from "../../../lib/material/Degradation";

export default class Plaster extends DegradationMixin(MixtureMixin(Stone)) {}
