/**
 * Encumbrance consequences at the LocomotionApi self-powered seam:
 *
 *   - the load-aware veto (alongside the capability check) suppresses
 *     climb/swim/fly for an overloaded body, never walk;
 *   - the loaded-traversal endurance drain fires in `engageAround` after
 *     a successful self-powered traverse — universal across triggers
 *     (this test calls it directly, as an NPC brain / automation would),
 *     gentle for light loads, and absent from raw `Mobile.traverse`.
 */

import "../../../test-bootstrap";
import { carry } from '../../lib/slot/__tests__/carrying-fixture';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { LocomotionApi } from '../locomotion';
import { ExecutionContextApi } from '../execution-context';
import { LocomotionLogic } from '../../platform/idea/api/LocomotionLogic';
import { LocomotionMode } from '../../platform/idea/LocomotionMode';
import { ClimbableMixin } from '../../lib/locomotion/Climbable';
import { SwimmableMixin } from '../../lib/locomotion/Swimmable';
import Place from '../../lib/stuff/Place';
import Location from '../../lib/place/Location';
import Exit from '../../lib/boundary/Exit';
import { MobileMixin } from '../../lib/spatial/Mobile';
import { PropertiedMixin } from '../../lib/stuff/Propertied';
import { Creature } from '../../lib/creature/Creature';
import { CarryingMixin } from '../../lib/slot/Carrying';
import { ContainmentApi } from '../containment';
import { StuffApi } from '../stuff';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { Quantity } from '../../lib/quantity';
import Metal from '../../lib/material/Metal';
import { buildMode } from '../../lib/locomotion/__tests__/test-helpers';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import {
  bearerOf,
  massThing,
} from '../../lib/encumbrance/__tests__/encumbrance-fixtures';

const ClimbLoc = ClimbableMixin(Place);
class ClimbLocation extends ClimbLoc {}
class SwimLocation extends SwimmableMixin(Place) {}

// A Mobile + Propertied load-bearer (Character-shaped: can traverse and
// engage modes; capability props for the climb difficulty check).
class MobileBearerBase extends PropertiedMixin(MobileMixin(CarryingMixin(Creature))) {}
class MobileBearer extends MobileBearerBase {
  static _mixinName = 'MobileBearer';
}

/** Push the bearer's load ratio above 1.0 with a heavy worn-free load. */
function overload(bearer: Creature): void {
  // capacity = 70 * 0.5 = 35 kg; 100 kg held (seated in a hand — the
  // seat asks no weight; the flip, W7) → ratio well over 1.
  bearer.seatInSlot(massThing(100), 'hand:left');
}

describe('LocomotionApi — load-aware veto', () => {
  let climb: LocomotionMode;
  let walk: LocomotionMode;
  beforeEach(() => {
    installV1QuantityMarshallers();
    climb = buildMode('climb');
    walk = buildMode('walk');
  });
  afterEach(() => StuffApi.clearAll());

  it('refuses climb for an overloaded body with the encumbrance gate', () => {
    const loc = makeStuff(() => new ClimbLocation());
    loc.setAxes(['up']);
    const bearer = bearerOf(() => new MobileBearer());
    ContainmentApi.move(bearer, loc);
    overload(bearer);

    const guard = LocomotionApi.checkEnablement(bearer, climb, 'up');
    expect(guard.ok).toBe(false);
    expect(guard.gate).toBe('encumbrance');
    expect(guard.mode).toBe('climb');
  });

  it('⭐ in the water weight never refuses DOWN — it is the way up it refuses (underwater walk)', () => {
    const swim = buildMode('swim');
    const water = makeStuff(() => new SwimLocation());
    water.setAxes(['up', 'down']);
    const bearer = bearerOf(() => new MobileBearer());
    ContainmentApi.move(bearer, water);
    // Lead, so the water does not hold it up: 100 kg is still ~91 kg wet.
    const lead = massThing(100);
    lead.setMaterial(makeStuffAtPath(() => {
      const m = new Metal();
      m.setName('test-lead');
      m.setDensity(Quantity.of(11340, 'kg/m³'));
      return m;
    }, '/nature/idea/material/_test/test-lead') as unknown as Metal);
    bearer.seatInSlot(lead, 'hand:left');

    expect(LocomotionApi.checkEnablement(bearer, swim, 'down')).toMatchObject({ ok: true });
    // In off the quay in the hard-hat suit: in, and sinking, not refused.
    water.setAxes(['up', 'down', 'river']);
    expect(LocomotionApi.checkEnablement(bearer, swim, 'river')).toMatchObject({ ok: true });
    expect(LocomotionApi.checkEnablement(bearer, swim, 'up').gate).toBe('encumbrance');
  });

  it('lets an unloaded body climb', () => {
    const loc = makeStuff(() => new ClimbLocation());
    loc.setAxes(['up']);
    const bearer = bearerOf(() => new MobileBearer());
    ContainmentApi.move(bearer, loc);

    expect(LocomotionApi.checkEnablement(bearer, climb, 'up')).toMatchObject({ ok: true });
  });

  it('never gates walk on load (walk has no enablement mixin)', () => {
    const loc = makeStuff(() => new Place());
    const bearer = bearerOf(() => new MobileBearer());
    ContainmentApi.move(bearer, loc);
    overload(bearer);

    // walk → no enablementMixin → checkEnablement is { ok: true } regardless.
    expect(LocomotionApi.checkEnablement(bearer, walk, 'north')).toMatchObject({ ok: true });
  });
});

describe('LocomotionApi — loaded-traversal drain (engageAround)', () => {
  let walk: LocomotionMode;
  beforeEach(() => {
    installV1QuantityMarshallers();
    walk = buildMode('walk');
  });
  afterEach(() => StuffApi.clearAll());

  function exitBetween(from: Place, to: Place): Exit {
    return makeStuff(
      () => new Exit({ direction: 'north', source: from, destination: to }),
    );
  }

  function endurance(bearer: Creature): number {
    return bearer.getReserve('endurance')!.current.rawValue();
  }

  it('a loaded self-powered traverse draws down endurance', async () => {
    const here = makeStuff(() => new Place());
    const there = makeStuff(() => new Place());
    const bearer = bearerOf(() => new MobileBearer());
    ContainmentApi.move(bearer, here);
    overload(bearer);
    const before = endurance(bearer);

    await LocomotionApi.engageAround(bearer, walk, exitBetween(here, there), async () => ({ ok: true }));

    expect(endurance(bearer)).toBeLessThan(before);
  });

  it('a light load costs no endurance', async () => {
    const here = makeStuff(() => new Place());
    const there = makeStuff(() => new Place());
    const bearer = bearerOf(() => new MobileBearer());
    ContainmentApi.move(bearer, here);
    carry(bearer, massThing(1)); // ratio well under the floor
    const before = endurance(bearer);

    await LocomotionApi.engageAround(bearer, walk, exitBetween(here, there), async () => ({ ok: true }));

    expect(endurance(bearer)).toBe(before);
  });

  it('a CARRIED traverse (a rider moved by its mount) drains nothing', async () => {
    const here = makeStuff(() => new Location());
    const there = makeStuff(() => new Location());
    const bearer = bearerOf(() => new MobileBearer());
    ContainmentApi.move(bearer, here);
    overload(bearer);
    const before = endurance(bearer);

    // ⭐ The act (`LocomotionApi.go`) is the self-powered crossing and
    // exerts; the bare `traverse` (the conveyance ripple's, #375) never
    // engages — the walked-vs-rode exclusion is structural.
    // (Run as a legitimate carrier — the bare crossing is a participant contract.)
    await ExecutionContextApi.run(null, LocomotionLogic, 'carry', undefined, () =>
      bearer.traverse(exitBetween(here, there), 'walk', { silent: true }),
    );

    expect(endurance(bearer)).toBe(before);
  });
});
