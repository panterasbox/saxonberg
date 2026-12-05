/**
 * ElementalMetal — a metal that is one element (iron, copper, gold).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Element`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Metal from "../../../lib/material/Metal";
import { ElementMixin } from "../../../lib/material/Element";

export default class ElementalMetal extends ElementMixin(Metal) {}
