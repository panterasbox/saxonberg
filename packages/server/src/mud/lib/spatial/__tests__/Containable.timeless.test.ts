/**
 * ⭐⭐ Out of the story is out of time (cast-in-winter W4, D7). A body moved
 * to nowhere and back after twelve game hours reads exactly as it left —
 * no hungrier, no colder — while its twin left in an empty room has spent
 * the hours (an empty room is IN the story). Its wakes are held while it is
 * away and move with it; what it was doing ends with `left-story`.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Location from '../../place/Location';
import { Creature } from '../../creature/Creature';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { ContainmentApi } from '../../../api/containment';
import { AppApi } from '../../../api/app';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { standShippedConditions } from '../../vitals/__tests__/conditions';

const HOUR = 3600;
let clock: ReturnType<typeof vi.spyOn>;
let base = 0;
const at = (h: number): void => {
  clock.mockReturnValue(Quantity.of(base + h * HOUR, 's'));
};

beforeEach(async () => {
  await standShippedConditions();
  installV1QuantityMarshallers();
  makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
  base = WorldClockApi.getNow().rawValue() + 1000;
  clock = vi.spyOn(WorldClockApi, 'getNow');
  at(0);
  vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

function body(): Creature {
  const c = makeStuff(() => new Creature());
  c.setMass(Quantity.of(70, 'kg'));
  c.setLifecycleState('alive');
  return c;
}
const sat = (c: Creature): number => c.reserves['satiation']?.currentValue ?? NaN;

describe('⭐⭐ out of the story is out of time (D7)', () => {
  it('a body sent to nowhere comes back as it left; its twin in an empty room has spent the hours', () => {
    const room = makeStuff(() => new Location());
    const away = body();
    const stayed = body();
    ContainmentApi.move(away as never, room as never);
    ContainmentApi.move(stayed as never, room as never);
    away.reconcileMetabolism();
    stayed.reconcileMetabolism();
    const before = sat(away);

    ContainmentApi.move(away as never, null as never);
    expect(away.isOutOfStory()).toBe(true);
    expect(away.getOutOfStorySinceS()).toBe(base);
    expect(stayed.isOutOfStory()).toBe(false);

    at(12);
    ContainmentApi.move(away as never, room as never);
    expect(away.getOutOfStorySinceS()).toBe(0);
    away.reconcileMetabolism();
    stayed.reconcileMetabolism();
    expect(sat(away)).toBeCloseTo(before, 6);
    expect(sat(stayed)).toBeLessThan(before - 5);
  });

  it('⚠ a body READ while it is nowhere is not billed for it (the drive’s clerk)', () => {
    const room = makeStuff(() => new Location());
    const away = body();
    ContainmentApi.move(away as never, room as never);
    away.reconcileMetabolism();
    const before = sat(away);
    ContainmentApi.move(away as never, null as never);
    at(6);
    away.reconcileMetabolism(); // somebody reads it while it is away
    at(12);
    ContainmentApi.move(away as never, room as never);
    away.reconcileMetabolism();
    expect(sat(away)).toBeCloseTo(before, 6);
  });

  it('what a thing carries comes back unaged with it', () => {
    const room = makeStuff(() => new Location());
    const carrier = body();
    const kept = body(); // anything with a declared clock
    ContainmentApi.move(carrier as never, room as never);
    ContainmentApi.move(kept as never, carrier as never);
    kept.reconcileMetabolism();
    const before = sat(kept);
    ContainmentApi.move(carrier as never, null as never);
    at(12);
    ContainmentApi.move(carrier as never, room as never);
    kept.reconcileMetabolism();
    expect(sat(kept)).toBeCloseTo(before, 6);
  });

  it('a wake that comes due while its host is nowhere is held, then moved by the absence', async () => {
    const reg = await StuffApi.create(() => new EventRegistry());
    stampTemplatePathForTest(reg, '/platform/idea/registry/EventRegistry');
    const room = makeStuff(() => new Location());
    const c = body();
    ContainmentApi.move(c as never, room as never);
    const fired: number[] = [];
    const handle = WorldClockApi.at(Quantity.of(base + 2 * HOUR, 's'), () => fired.push(1), { host: c as never });
    ContainmentApi.move(c as never, null as never);
    at(6);
    ContainmentApi.move(c as never, room as never);
    expect(handle.nextFireAt?.rawValue()).toBe(base + 8 * HOUR);
  });
});
