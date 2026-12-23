/**
 * AquaticAnimal — an animal that lives in a water: the fish, the shore crab,
 * the sperm whale, the bullfrog (whose tadpole breathes the pond).
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes `Animal` + `Habitat` + `Tractability`. Consumers never narrow on
 * a species class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Animal from "./Animal";
import { HabitatMixin } from "../../../lib/species/Habitat";
import { TractabilityMixin } from "../../../lib/species/Tractability";

export default class AquaticAnimal extends TractabilityMixin(
  HabitatMixin(Animal),
) {}
