/**
 * EdibleHerb — an herb a mouth takes (hay, a silkworm's mulberry leaf).
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Edibility`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Herb from "./Herb";
import { EdibilityMixin } from "../../../lib/material/Edibility";

export default class EdibleHerb extends EdibilityMixin(Herb) {}
