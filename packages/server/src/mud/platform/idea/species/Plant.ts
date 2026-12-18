/**
 * Plant — a rooted body that photosynthesizes: every crop, tree, herb and
 * houseplant.
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes the base and no capability: a plant perceives nothing, does not
 * sleep, has no mind and no vitals of its kind. Consumers never narrow on a
 * species class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Species from "../../../lib/species/Species";

export default class Plant extends Species {}
