/**
 * A brand-new world's clock starts at 0, and 0 is a time like any other: a
 * thing touched then has been touched. Read as *never touched*, its first
 * touch asked the doneness, which asked the temperature, which touched it
 * again, until the stack blew: 493 things at one clean boot.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Provision from '../../../platform/thing/Provision';
import Place from '../../stuff/Place';
import Material from '../../material/Material';
import { Quantity } from '../../quantity';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { ContainmentApi } from '../../../api/containment';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

let clockS = 0;
let loaves = 0;

function loaf(): Provision {
  loaves += 1;
  const mat = makeStuffAtPath(() => {
    const m = new Material();
    m.setName('clock-zero-bread');
    m.setSpecificHeat(Quantity.of(2800, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.3, 'W/(m·K)'));
    return m;
  }, `/nature/idea/material/_clock-zero/bread-${loaves}`) as unknown as Material;
  return makeStuff(() => {
    const p = new Provision();
    p.setMass(Quantity.of(0.4, 'kg'));
    p.setMaterial(mat);
    return p;
  });
}

function room(temperatureK: number): Place {
  return makeStuff(() => {
    const r = new Place();
    r.setTemperature(Quantity.of(temperatureK, 'K'));
    return r;
  });
}

describe('a world whose clock stands at zero', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 0;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  it('a food placed in its first second takes the air of the room, and says nothing of stacks', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const food = loaf();
    expect(WorldClockApi.getNow().rawValue()).toBe(0);
    await ContainmentApi.move(food, room(400));
    await food.restamp();
    expect(errors.mock.calls.flat().map(String).filter((s) => s.includes('restamp'))).toEqual([]);
    expect(food.lastAmbientK).toBeCloseTo(400, 0);
  });

  it('and what it warmed and cooked from then on is counted from then, not from the next look', async () => {
    const food = loaf();
    await ContainmentApi.move(food, room(450));
    await food.restamp();
    clockS = 6 * 3600;
    expect(food.getTemperature().rawValue()).toBeGreaterThan(400);
    expect(food.getDoseSeconds()).toBeGreaterThan(0);
  });
});
