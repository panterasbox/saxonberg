/**
 * ConstructedPerson — a person who was made: the constructed people (the
 * tutor-bot among them).
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes the base + `Personhood`, `Sentience`, `Mind`, `Senses`, `Gait` — and not
 * `Sleep`, `Physiology`, `Phenology` or `NaturalWeapons`: it does not sleep,
 * its body runs on no vitals of its own kind, and it keeps no season.
 * Its mind has no body
 * to feed it (the `Mind` default). Consumers never narrow on a species
 * class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Species from "../../../lib/species/Species";
import { PersonhoodMixin } from "../../../lib/species/Personhood";
import { SentienceMixin } from "../../../lib/species/Sentience";
import { MindMixin } from "../../../lib/species/Mind";
import { SensesMixin } from "../../../lib/species/Senses";
import { GaitMixin } from "../../../lib/species/Gait";

export default class ConstructedPerson extends SentienceMixin(
  SensesMixin(
    PersonhoodMixin(
      MindMixin(
        GaitMixin(Species),
      ),
    ),
  ),
) {}
