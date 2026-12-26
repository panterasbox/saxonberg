/**
 * FrozenFood — a food that is eaten set: it freezes, by how much sugar is in
 * it, and melts. A sweetened cream; a sherbet.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Fusion`. Consumers never narrow on a material class — they ask for
 * a capability (`MixinApi.has<Capability>`).
 */
import Food from "./Food";
import { FusionMixin } from "../../../lib/material/Fusion";

export default class FrozenFood extends FusionMixin(Food) {}
