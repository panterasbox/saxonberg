/**
 * Shared fixtures for the encumbrance suite — a load-bearing Creature
 * with a minimal test body plan (a worn `torso` slot and a held
 * `hand:left` slot, plus an authored `baseMass`) and small item builders
 * that carry real mass through the real mixin surfaces.
 */

import { Creature } from '../../creature/Creature';
import { CarryingMixin } from '../../slot/Carrying';
import Species from '../../species/Species';
import Fauna from '../../species/Fauna';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import Good from '../../stuff/Good';
import { Vessel } from '../../stuff/Vessel';
import { WearableMixin } from '../../slot/Wearable';
import { WieldableMixin } from '../../slot/Wieldable';
import { SlottableMixin } from '../../slot/Slottable';
import { SensorMixin } from '../../message/Sensor';
import { Quantity } from '../../quantity';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../security/__tests__/test-setup';
import { setFlatParts } from '../../species/__tests__/flat-body';

/**
 * A load-bearing Creature that is also a Sensor — needed wherever a
 * driver emits a scene to the bearer (the `get` lift-gate decline).
 * Concrete subclass so `makeStuff` can construct it.
 */
class SensingCreatureBase extends SensorMixin(CarryingMixin(Creature)) {}
export class SensingCreature extends SensingCreatureBase {
  static _mixinName = 'SensingCreature';
}

/** A wearable, mass-bearing item (claims a worn slot). */
const WearThingBase = WearableMixin(SlottableMixin(Good));
export class WearThing extends WearThingBase {}

/** A wieldable, mass-bearing item (claims a held slot). */
const WieldThingBase = WieldableMixin(SlottableMixin(Good));
export class WieldThing extends WieldThingBase {}

let planSeq = 0;

/**
 * A Creature whose species body plan authors `baseMass` and a small slot
 * universe: `torso` (Wearable → worn-floor coupling) and `hand:left`
 * (Wieldable → held surcharge). Each call gets a uniquely-pathed plan +
 * species so registrations don't collide within a suite.
 */
/** A body that carries (size and carrying W8: the capability is not every Creature's). */
export class CarryingCreature extends CarryingMixin(Creature) {}

export function bearerCreature(baseMass = 70): CarryingCreature {
  return bearerOf(() => new CarryingCreature(), baseMass);
}

/** As {@link bearerCreature}, but a Sensor too (for scene-emitting drivers). */
export function sensingBearer(baseMass = 70): SensingCreature {
  return bearerOf(() => new SensingCreature(), baseMass);
}

/**
 * Build any Creature subclass as a load-bearer wired to a fresh test
 * species + body plan (slots: worn `torso` + held `hand:left`) authoring
 * `baseMass`. Lets a caller layer extra mixins (Mobile, Propertied) onto
 * the bearer for driver tests.
 */
export function bearerOf<T extends Creature>(
  factory: () => T,
  baseMass = 70,
  /** The bearer's kind — an animal body by default (species W1). */
  kind: () => Species = () => new Fauna(),
): T {
  const n = planSeq++;
  const plan = makeStuff(() => new BodyPlan());
  plan.setName(`test-bearer-${n}`);
  plan.setBaseMass(baseMass);
  setFlatParts(plan, [
    {
      key: 'body.torso',
      parent: null,
      tissues: [{ tissuePath: '/nature/idea/material/tissue/bone', share: 0.701754 }],
    },
    {
      key: 'body.arm.left',
      parent: 'body.torso',
      tissues: [{ tissuePath: '/nature/idea/material/tissue/muscle', share: 0.263158 }],
    },
    {
      key: 'body.arm.left.hand',
      parent: 'body.arm.left',
      tissues: [{ tissuePath: '/nature/idea/material/tissue/bone', share: 0.017544 }],
      // A hand (size and carrying D9): the part serves manipulation.
      serves: ['manipulation'],
    },
    {
      key: 'body.arm.right.hand',
      parent: 'body.torso',
      tissues: [{ tissuePath: '/nature/idea/material/tissue/bone', share: 0.017544 }],
      serves: ['manipulation'],
    },
  ]);
  plan.setSlots([
    { name: 'torso', accepts: 'WearableMixin', covers: ['body.torso'] },
    { name: 'hand:left', accepts: 'WieldableMixin', bodyPart: 'body.arm.left.hand' },
    // The second hand (size and carrying W7): a carried thing is HELD now.
    { name: 'hand:right', accepts: 'WieldableMixin', bodyPart: 'body.arm.right.hand' },
  ]);
  stampTemplatePathForTest(plan, `/nature/idea/species/BodyPlan/test-bearer-${n}`);

  const species = makeStuff(kind);
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/nature/idea/species/test/bearer-${n}`);

  const creature = makeStuff(factory);
  creature.setSpecies(species);
  return creature;
}

/** A plain mass-bearing `Thing` (loose-carry / nested cargo). */
export function massThing(kg: number): Good {
  const t = makeStuff(() => new Good());
  t.setMass(Quantity.of(kg, 'kg'));
  return t;
}

/** A wearable mass-bearing item. */
export function wornThing(kg: number): WearThing {
  const t = makeStuff(() => new WearThing());
  t.setMass(Quantity.of(kg, 'kg'));
  return t;
}

/** A wieldable mass-bearing item. */
export function heldThing(kg: number): WieldThing {
  const t = makeStuff(() => new WieldThing());
  t.setMass(Quantity.of(kg, 'kg'));
  return t;
}

/**
 * Claim `slot` on `host`'s body plan for `item` and occupy it — the
 * worn/wielded equivalent of dropping into general contents. `fitsSlot`
 * requires the item to declare a slot claim keyed by the host's body-plan
 * path, so wire that up before occupying.
 */
export function equip<T extends WearThing | WieldThing>(
  host: Creature,
  item: T,
  slot: string,
): T {
  const planPath = host.getSpecies()?.getBodyPlanPath();
  if (planPath) item.setSlotClaims({ [planPath]: [slot] });
  host.occupy(item, slot);
  return item;
}

/** A `Vessel` (container-object) with its own mass + transmission factor. */
export function vessel(kg: number, transmissionFactor = 1.0): Vessel {
  const v = makeStuff(() => new Vessel());
  v.setMass(Quantity.of(kg, 'kg'));
  v.setTransmissionFactor(transmissionFactor);
  return v;
}
