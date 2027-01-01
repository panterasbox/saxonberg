/**
 * ⭐ A sleep change settles the heat before the metabolism (organism-sleep's
 * slow clock jumps). Every slice of the metabolic settle reads the core for
 * its Q10 factor; with the heat's stamp behind, each read projected the core
 * from that stamp to now — one thermal solve per game-minute of the gap, and
 * a day's jump spent minutes waking and bedding the cast. Brought current
 * first, the core is stored and the settle solves once.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Avatar from '../../../platform/agent/PrimaryAvatar';
import Species from '../../species/Species';
import Fauna from '../../species/Fauna';
import Condition from '../../../platform/idea/Condition';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import { TemplatePaths } from '../../paths';
import { Postures } from '../../slot/Postured';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { standShippedConditions } from './conditions';

const HOUR = 3600;
let now = 0;
let seq = 0;

/** The heat's private solve and stamps, reached as the test's seam. */
interface Heat {
  thermalRegStamp: number;
  metabolicClockStamp: number;
  setEffectiveAmbientK(k: number): void;
  setCachedHumidity(v: number): void;
}
const heat = (a: Avatar): Heat => a as unknown as Heat;

/** The prototype that declares `name` (a mixin's private member). */
function declaring(from: object, name: string): object {
  let proto: object | null = from;
  while (proto && !Object.prototype.hasOwnProperty.call(proto, name)) proto = Object.getPrototypeOf(proto);
  if (!proto) throw new Error(`no prototype declares ${name}`);
  return proto;
}

/** A person in cold air, asleep, its heat and metabolism left a night behind. */
function sleeperANightBehind(): Avatar {
  const a = makeStuff(() => new Avatar());
  (a as unknown as { playerId: string }).playerId = `settle-${seq}`;
  const species = makeStuff(() => new Fauna());
  stampTemplatePathForTest(species, `/nature/idea/species/test/settle-${seq++}`);
  a.setSpecies(species);
  a.setLifecycleState('alive');
  heat(a).setEffectiveAmbientK(268);
  heat(a).setCachedHumidity(30);
  a.reconcileMetabolism(); // first touch seeds the stamps
  a.reconcileThermalRegulation();
  a.setPosture(Postures.Lie);
  expect(a.fallAsleep().ok).toBe(true);
  now += 8 * HOUR;
  return a;
}

describe('a sleep change settles the heat first', () => {
  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    if (!StuffApi.findByTemplatePath(TemplatePaths.dormancyAsleep)) {
      const c = makeStuff(() => new Condition());
      c.setSignature([{ kind: 'sleep' }] as never);
      stampTemplatePathForTest(c, TemplatePaths.dormancyAsleep);
    }
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    now = Math.ceil(WorldClockApi.getNow().rawValue() / 86_400) * 86_400 + 22 * HOUR;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
    vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
    // A signed-in body: a linkdead one keeps no clock at all.
    vi.spyOn(declaring(Avatar.prototype, 'isLinkdead') as never, 'isLinkdead' as never).mockReturnValue(false as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('waking after a night unwatched solves the heat once, not once per slice', () => {
    const a = sleeperANightBehind();
    const solve = vi.spyOn(declaring(Object.getPrototypeOf(a), 'regSolve') as never, 'regSolve' as never);
    expect(a.wake('self').ok).toBe(true);
    // 480 game-minutes settled; before the fix, 480 solves.
    expect(solve.mock.calls.length).toBeLessThanOrEqual(1);
    expect(heat(a).thermalRegStamp).toBe(now);
    expect(heat(a).metabolicClockStamp).toBe(now);
  });

  it('the night is still billed asleep: the core the settle reads is the core the heat stores', () => {
    const a = sleeperANightBehind();
    const projected = a.getVitalSign('coreTemperature').rawValue();
    expect(a.wake('self').ok).toBe(true);
    expect(a.getVitalSign('coreTemperature').rawValue()).toBeCloseTo(projected, 6);
    expect(a.isSleeping()).toBe(false);
  });
});
