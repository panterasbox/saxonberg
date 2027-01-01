/**
 * ⭐⭐ People warm the room they share (cast-in-winter W2, D5): a body
 * answers the room-heat protocol with the conductance its budget loses heat
 * through, anchored at its core — so a cold room with six people in it
 * settles warmer than the same room empty, and falls back when they leave.
 * An arrival and a departure are breakpoints: the room is brought current
 * with the occupants it had during the gap.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Location from '../../place/Location';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import Material from '../../material/Material';
import Biome from '../../biome/Biome';
import { Creature } from '../../creature/Creature';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { ContainmentApi } from '../../../api/containment';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { TemplatePaths } from '../../paths';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { standRootBiome } from '../../biome/__tests__/root-biome';
import { standShippedConditions } from '../../vitals/__tests__/conditions';

const BRICK = '/nature/idea/material/_rh/brick';
const INDOOR = '/nature/idea/biome/_rh/indoor';
let clockS = 0;
const advance = (gameSec: number): void => {
  clockS += gameSec;
};

type Env = Location & { reconcileEnvelope(): void; envelopeTemperatureK: number | null };
const env = (r: Location): Env => r as unknown as Env;

/** A 6 m brick hall, shut, its outside at `outsideK`. */
function hall(outsideK: number): Location {
  const zone = makeStuff(() => new CartesianZone());
  zone.setCellSize(6);
  const r = makeStuff(() => new Location());
  zone.addLocation(r, 0, 0, 0);
  (r as unknown as Record<string, unknown>)._biomePath = INDOOR;
  (r as unknown as { setEnclosure(f: unknown): void }).setEnclosure({ material: BRICK, thicknessM: 0.3 });
  (r as unknown as { envelopeOutsideK: number }).envelopeOutsideK = outsideK;
  (r as unknown as { envelopeTemperatureK: number }).envelopeTemperatureK = outsideK;
  return r;
}

function person(): Creature {
  return makeStuff(() => {
    const c = new Creature();
    c.setMass(Quantity.of(70, 'kg'));
    return c;
  }) as unknown as Creature;
}

/** Settle a room over `hours`, reading it every ten minutes. */
function settle(r: Location, hours: number): number {
  env(r).reconcileEnvelope();
  for (let m = 0; m < hours * 60; m += 10) {
    advance(600);
    env(r).reconcileEnvelope();
  }
  return env(r).envelopeTemperatureK!;
}

beforeEach(async () => {
  await standShippedConditions();
  installV1QuantityMarshallers();
  WorldClockApi._resetForTesting();
  clockS = 1_200;
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
  }
  makeStuffAtPath(() => new Biome(), INDOOR);
  makeStuffAtPath(() => {
    const m = new Material();
    m.setName('brick');
    m.setThermalConductivity(Quantity.of(0.7, 'W/(m·K)'));
    m.setDensity(Quantity.of(1800, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(840, 'J/(kg·K)'));
    return m;
  }, BRICK);
  standRootBiome(BRICK);
});
afterEach(() => {
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('⭐⭐ people warm the room they share (D5)', () => {
  it('a body answers the protocol: its conductance, anchored at its core', () => {
    const p = person();
    const x = (p as unknown as { roomHeatExchange(): { fixedW: number; conductanceWperK: number; anchorK: number } }).roomHeatExchange();
    expect(x.fixedW).toBe(0);
    expect(x.conductanceWperK).toBeGreaterThan(1);
    expect(x.anchorK).toBeCloseTo(310, 0);
  });

  it('⭐ six people in a cold hall settle it warmer than empty; it falls when they leave', () => {
    const empty = settle(hall(268), 6);
    const r = hall(268);
    const crowd = Array.from({ length: 6 }, () => person());
    for (const p of crowd) ContainmentApi.move(p as never, r as never);
    const full = settle(r, 6);
    expect(full).toBeGreaterThan(empty + 1);
    // A crowd cannot heat a room past skin.
    expect(full).toBeLessThan(307);
    // …and the room can say so (`analyze rooms` words it).
    expect((r as unknown as { occupantWarmingK(): number }).occupantWarmingK()).toBeGreaterThan(1);

    for (const p of crowd) ContainmentApi.move(p as never, null as never);
    const after = settle(r, 12);
    expect(after).toBeLessThan(full);
  });
});
