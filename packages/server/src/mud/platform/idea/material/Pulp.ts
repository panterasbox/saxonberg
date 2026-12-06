/**
 * Pulp — fiber beaten into water: a slurry that freezes.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Fusion`. Consumers never narrow on a material class — they ask for a
 * capability (`MixinApi.has<Capability>`).
 */
import Fiber from "./Fiber";
import { FusionMixin } from "../../../lib/material/Fusion";

export default class Pulp extends FusionMixin(Fiber) {}
