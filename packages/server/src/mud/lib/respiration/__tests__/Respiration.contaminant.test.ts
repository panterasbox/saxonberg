/**
 * RespirationMixin — the inhaled-contaminant fold (the fire driver's first
 * consumer of the biome `contaminant` seam). A body breathing a contaminated
 * medium (smoke → carbon monoxide) takes on the toxin as a metabolism burden
 * each reassess — an enclosed fire poisons as well as smothers. Clean air
 * carries none. Harness mirrors Respiration.tank.test.
 */

import "../../../../test-bootstrap";
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import { BiomeApi } from '../../../api/biome';
import { Character } from '../../character/Character';
import Place from '../../stuff/Place';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import Species from '../../species/Species';
import Material from '../../material/Material';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { SchedulerApi } from '../../../api/scheduler';
import { ContainmentApi } from '../../../api/containment';
import { EventApi } from '../../../api/event';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { Stuff } from '../../stuff/Stuff';
import { StuffApi } from '../../../api/stuff';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

class TestLocation extends Place {}
class TestCharacter extends Character {}

const SPECIES_PATH = '/test/respiration/co-species';
const BODYPLAN_PATH = '/test/respiration/co-bodyplan';
const AIR_MATERIAL_PATH = '/nature/idea/material/gas/air';

function room(atmosphere: string): TestLocation {
  const r = makeStuff(() => new TestLocation());
  r.setAtmosphere(atmosphere);
  return r;
}

function makeBody(): Character {
  const sp = StuffApi.findByTemplatePath<Species>(SPECIES_PATH)!;
  const c = makeStuff(() => new TestCharacter());
  c.setSpecies(sp);
  return c;
}

function coBurden(c: Character): number {
  return (
    (c as unknown as { toxinBurdens: Record<string, number> }).toxinBurdens[
      'carbonMonoxide'
    ] ?? 0
  );
}

describe('RespirationMixin — the smoke contaminant fold', () => {
  beforeAll(async () => {
    WorldClockApi._resetForTesting();
    EventApi._clearAllForTesting();
    const reg = await StuffApi.create(() => {
      const r = new EventRegistry();
      Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
      return r;
    });
    StuffApi.unregister(reg);
    StuffApi.register(reg);
    EventApi._setRegistryForTesting(reg);

    const air = makeStuffAtPath(() => new Material(), AIR_MATERIAL_PATH);
    air.setName('air');
    const bp = makeStuffAtPath(() => new BodyPlan(), BODYPLAN_PATH);
    bp.setSlots([{ name: 'torso', accepts: 'WearableMixin' }]);
    const sp = makeStuffAtPath(() => new Species(), SPECIES_PATH);
    sp.setBodyPlan(bp);
  });

  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    WorldClockApi.setScale(1);
    SchedulerApi._clearAllForTesting();
  });
  afterEach(() => {
    SchedulerApi._clearAllForTesting();
    WorldClockApi._resetForTesting();
  });

  it('a body breathing smoke takes on a carbon-monoxide burden', async () => {
    const body = makeBody();
    ContainmentApi.move(body, room('smoke'));

    expect(coBurden(body)).toBe(0);
    await body.reassess(); // one breath of smoke
    expect(coBurden(body)).toBeGreaterThan(0); // CO absorbed — poisoning begins
    const afterOne = coBurden(body);
    await body.reassess(); // it accumulates
    expect(coBurden(body)).toBeGreaterThan(afterOne);
  });

  it('a body breathing clean air takes on no contaminant', async () => {
    const body = makeBody();
    ContainmentApi.move(body, room('air'));
    await body.reassess();
    expect(coBurden(body)).toBe(0);
  });

  it('⭐⭐ the air changing tells whoever breathes it — smoke filling a room poisons with no move (D17)', async () => {
    const r = room('air');
    const body = makeBody();
    ContainmentApi.move(body, r);
    await body.reassess();
    expect(coBurden(body)).toBe(0);
    r.setAtmosphere('smoke'); // the room fills — nobody moved, nobody read
    await new Promise((res) => setTimeout(res, 0)); // the fire-and-forget breath lands
    expect(coBurden(body)).toBeGreaterThan(0);
  });

  it('the same air set again tells nobody — a room whose air never changes costs nothing', async () => {
    const r = room('smoke');
    const body = makeBody();
    ContainmentApi.move(body, r);
    await new Promise((res) => setTimeout(res, 0)); // the fire-and-forget breath lands
    const before = coBurden(body);
    r.setAtmosphere('smoke');
    await new Promise((res) => setTimeout(res, 0)); // the fire-and-forget breath lands
    expect(coBurden(body)).toBe(before);
  });

  it('⭐ #357: asks that pile up while one runs are ONE more run — dosed for every breath they stand for', async () => {
    const body = makeBody();
    ContainmentApi.move(body, room('smoke'));
    await new Promise((res) => setTimeout(res, 0)); // the move's breath lands
    const before = coBurden(body);
    await body.reassess();
    const perBreath = coBurden(body) - before;
    expect(perBreath).toBeGreaterThan(0);
    const reads = vi.spyOn(BiomeApi, 'contaminantOf');
    try {
      // A jump replays a day of breath beats with nothing awaited between
      // them: every ask is made before the first can run.
      const asks = Array.from({ length: 50 }, () => body.reassess());
      await Promise.all(asks);
      expect(reads.mock.calls.length).toBeLessThanOrEqual(2);
      expect(coBurden(body) - before - perBreath).toBeCloseTo(50 * perBreath, 6);
    } finally {
      reads.mockRestore();
    }
  });
});
