/**
 * Fungus — a body that feeds on what it grows through: the yeasts, the
 * mushroom.
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes the base and no capability. Consumers never narrow on a species
 * class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Species from "../../../lib/species/Species";

export default class Fungus extends Species {}
