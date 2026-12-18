/**
 * Person — a people: the human, the elf, the dwarf, the troll, every homo
 * row.
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes `Animal` + `Personhood`. Consumers never narrow on a species
 * class — they ask for a capability (`MixinApi.has<Capability>`), and a body
 * answers `isPerson()`. ⛔ Not a moral grade: the kernel holds no moral
 * opinion.
 */
import Animal from "./Animal";
import { PersonhoodMixin } from "../../../lib/species/Personhood";

export default class Person extends PersonhoodMixin(Animal) {}
