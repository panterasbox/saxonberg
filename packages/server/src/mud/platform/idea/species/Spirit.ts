/**
 * Spirit — a person with no body of their own: the shade.
 *
 * A species CLASS (species build, plan D3): what the creature is.
 * Composes the base + `Personhood`, `Sentience`, `Mind`, `Senses` — and not
 * `Sleep`, `Physiology`, `Phenology` or `NaturalWeapons`: a shade does not
 * sleep, has no vitals or blood of its kind, and keeps no season. Its mind
 * has no body to feed it (the `Mind` default). Consumers never narrow on a
 * species class — they ask for a capability (`MixinApi.has<Capability>`).
 */
import Species from "../../../lib/species/Species";
import { PersonhoodMixin } from "../../../lib/species/Personhood";
import { SentienceMixin } from "../../../lib/species/Sentience";
import { MindMixin } from "../../../lib/species/Mind";
import { SensesMixin } from "../../../lib/species/Senses";

export default class Spirit extends SentienceMixin(
  SensesMixin(
    PersonhoodMixin(
      MindMixin(Species),
    ),
  ),
) {}
