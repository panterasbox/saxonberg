/**
 * Alloy — a metal that is a mixture of metals (bronze, steel).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Mixture`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Metal from "../../../lib/material/Metal";
import { MixtureMixin } from "../../../lib/material/Mixture";

export default class Alloy extends MixtureMixin(Metal) {}
