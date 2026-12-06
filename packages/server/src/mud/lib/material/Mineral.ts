/**
 * Mineral — what was never alive: metal, stone, salt, alkali, water, gas.
 *
 * A material CLASS (material decomposition): what the substance is. Adds
 * no capability of its own. Consumers never narrow on a material class — they ask for
 * a capability (`MixinApi.has<Capability>`).
 */
import Material from "./Material";

export default abstract class Mineral extends Material {}
