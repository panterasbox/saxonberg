/**
 * Fauna — an animal body of any kind: it perceives, sleeps, runs a
 * physiology on a schedule, and fights with its body.
 *
 * A species CLASS node (species build, plan D3), abstract by placement (it
 * lives in `lib/`, so no row names it — `lint:instanceable`).
 * Composes `Senses`, `Sleep`, `Physiology`, `Phenology`, `NaturalWeapons`,
 * `Gait`. Consumers never
 * narrow on a species class — they ask for a capability
 * (`MixinApi.has<Capability>`).
 */
import Species from "./Species";
import { SensesMixin } from "./Senses";
import { SleepMixin } from "./Sleep";
import { PhysiologyMixin } from "./Physiology";
import { PhenologyMixin } from "./Phenology";
import { NaturalWeaponsMixin } from "./NaturalWeapons";
import { GaitMixin } from "./Gait";

export default class Fauna extends SleepMixin(
  SensesMixin(
    PhysiologyMixin(
      PhenologyMixin(
        NaturalWeaponsMixin(
          GaitMixin(Species),
        ),
      ),
    ),
  ),
) {}
