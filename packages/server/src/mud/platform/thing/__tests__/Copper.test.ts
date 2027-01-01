/**
 * ⭐ The laundry copper's fire burns fuel (thing-rows D13, G4).
 *
 * It was a `WaterFixture` with a `copperLit` boolean that held its water at
 * `heatsToK` for ever — a fire that never went out and was never fed. It
 * composes the fire mixins now: a lit copper heats its water while its bed
 * lasts; out of fuel it goes out and the water cools toward the room;
 * stoked and lit it heats again.
 *
 * The figures are the commons copper row's own (`/stuff/thing/fixture/
 * copper`), read off the YAML: it ships fueled and lit at the old wash-hot
 * 330 K.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import Copper from '../Copper';
import Location from '../../../lib/place/Location';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { WorldClockApi } from '../../../api/worldclock';
import WorldClockRegistry from '../../idea/registry/WorldClockRegistry';
import { TemplatePaths } from '../../../lib/paths';
import { chargeWood } from '../../../lib/fire/__tests__/burner-fuel';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { Burner } from '../../../lib/fire/Burner';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Containable } from '../../../lib/spatial/Containable';

const ROW = fileURLToPath(
  new URL('../../../../../../content/generic-objects/elsewhere/stuff/content/thing/fixture/water-fixture/copper.yaml', import.meta.url),
);
const row = (): Record<string, unknown> =>
  (YAML.parse(readFileSync(ROW, 'utf8')) as { data: Record<string, unknown> }).data;

let clockS = 0;
const advance = (gameSec: number): void => {
  clockS += gameSec;
};

beforeEach(() => {
  installV1QuantityMarshallers();
  WorldClockApi._resetForTesting();
  clockS = 1_200;
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
  }
});
afterEach(() => {
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

/** A copper as its row ships: its burn figures, a full bed of wood, lit, in a room. */
function copper(): Copper {
  const d = row();
  const room = makeStuff(() => new Location());
  const c = makeStuff(() => new Copper());
  ContainmentApi.move(c as unknown as Stuff & Containable, room);
  c.setBurnTemperatureK(Number(d.burnTemperatureK));
  c.setMaxBurnPowerW(Number(d.maxBurnPowerW));
  c.setFuelCapacityKg(Number(d.fuelCapacityKg));
  const bedKg = Object.values(d.fuelBed as Record<string, number>).reduce((a, b) => a + b, 0);
  chargeWood(c as unknown as Stuff & Burner, bedKg);
  expect(d.lit).toBe(true);
  c.ignite();
  return c;
}

describe('the laundry copper burns fuel', () => {
  it('is a plumbed fixture with a fire under it', () => {
    const c = makeStuff(() => new Copper());
    expect(MixinApi.isBurner(c)).toBe(true);
    expect(MixinApi.isFlued(c)).toBe(true);
    expect(MixinApi.isSpaceHeating(c)).toBe(true);
    expect(MixinApi.isBulkable(c)).toBe(true);
  });

  it('⭐⭐ a lit copper heats its water; out of fuel it cools; stoked and lit it heats again', () => {
    const c = copper();
    c.reconcileBurnerFuel(); // seed the clock stamp
    // Lit and fueled: wash-hot, the 330 K `heatsToK` gave.
    expect(c.isLit()).toBe(true);
    expect(c.getTemperature().rawValue()).toBeCloseTo(330, 0);

    // Burn it out, a game hour at a time (a longer gap is a logout).
    let hours = 0;
    while (c.isLit() && hours < 24 * 14) {
      advance(3600);
      c.reconcileBurnerFuel();
      hours++;
    }
    expect(c.isLit()).toBe(false);
    expect(c.fuelRemaining()).toBe(0);
    // It ran for a working stretch, not a moment.
    expect(hours).toBeGreaterThan(8);

    // Out: the water cools toward the room.
    for (let h = 0; h < 4; h++) advance(3600);
    expect(c.getTemperature().rawValue()).toBeLessThan(330);

    // Stoked and lit, it heats again.
    chargeWood(c as unknown as Stuff & Burner, 20);
    c.ignite();
    expect(c.isLit()).toBe(true);
    expect(c.getTemperature().rawValue()).toBeCloseTo(330, 0);
  });
});
