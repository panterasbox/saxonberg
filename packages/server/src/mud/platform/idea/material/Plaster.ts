/**
 * Plaster — a set mixture of gypsum and water.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Mixture`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Stone from "./Stone";
import { MixtureMixin } from "../../../lib/material/Mixture";

export default class Plaster extends MixtureMixin(Stone) {}
