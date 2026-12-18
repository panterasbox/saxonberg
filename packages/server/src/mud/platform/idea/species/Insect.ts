/**
 * Insect — a body with no mind to speak of, kept and handled: the honeybee,
 * the silkworm.
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes `Fauna` + `Tractability` — and not `Mind` or `Sentience`: a bee's
 * colony and a silkworm's tray are worked, never frightened or wronged.
 * Consumers never narrow on a species class — they ask for a capability
 * (`MixinApi.has<Capability>`).
 */
import Fauna from "../../../lib/species/Fauna";
import { TractabilityMixin } from "../../../lib/species/Tractability";

export default class Insect extends TractabilityMixin(Fauna) {}
