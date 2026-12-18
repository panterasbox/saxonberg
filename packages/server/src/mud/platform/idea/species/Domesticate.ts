/**
 * Domesticate — an animal people keep, handle, ask and feed: the cat, the
 * dog, the horses, the cattle, the goat, the sheep, the hen, the hog, the
 * canary.
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes `Animal` + `Tractability`. Consumers never narrow on a species
 * class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Animal from "./Animal";
import { TractabilityMixin } from "../../../lib/species/Tractability";

export default class Domesticate extends TractabilityMixin(Animal) {}
