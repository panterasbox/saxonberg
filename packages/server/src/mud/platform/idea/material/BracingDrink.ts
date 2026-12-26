/**
 * BracingDrink — a drink that is felt as well as tasted: its bubbles, or the
 * tannin that leaves the mouth dry.
 *
 * A material CLASS (material decomposition): what the substance is.
 * Composes `Mouthfeel`. Consumers never narrow on a material class — they ask
 * for a capability (`MixinApi.has<Capability>`).
 */
import LiquidFood from "./LiquidFood";
import { MouthfeelMixin } from "../../../lib/material/Mouthfeel";

export default class BracingDrink extends MouthfeelMixin(LiquidFood) {}
