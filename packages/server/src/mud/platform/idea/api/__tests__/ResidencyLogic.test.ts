/**
 * Phase 5 — the residency sweep. Observe-first (culls nothing), enforce
 * culls the idle non-vetoing cold tail via StuffApi.destruct, recently
 * touched objects are skipped, and vetoing objects survive.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Good from '../../../../lib/stuff/Good';
import Place from '../../../../lib/stuff/Place';
import { ResidencyApi } from '../../../../api/residency';
import { StuffApi } from '../../../../api/stuff';
import { ShadowApi } from '../../../../api/shadow';
import { ContainmentApi } from '../../../../api/containment';
import { ConnectionApi } from '../../../../api/connection';
import { AppSettings, AppSettingKeys } from '../../../../lib/config/AppSettings';
import { asModule, makeStuff, makeStuffAtPath, seedKernelContentStore } from '../../../../lib/security/__tests__/test-setup';
import { attachGraph } from '../../../../lib/place/__tests__/attachments-fixture';
import { installV1QuantityMarshallers, installV1QuantityTagTables } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { VisionModality } from '../../modalities/VisionModality';
import { ScheduleApi } from '../../../../api/schedule';
import PrimaryAvatar from '../../../agent/PrimaryAvatar';
import Interactive from '../../Interactive';
import type { ResidencyLogic } from '../ResidencyLogic';

function setSetting(key: string, value: string): void {
  AppSettings.getCached().setValue(key, value);
}

describe('residency sweep', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    // Warm an empty settings cache without Mongo (test seam).
    (AppSettings as unknown as { _cached: AppSettings | null })._cached =
      new AppSettings();
    setSetting(AppSettingKeys.residencyEvictionIdleThresholdMs, '100');
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
  });

  afterEach(() => {
    vi.useRealTimers();
    setSetting(AppSettingKeys.residencyEvictionMode, 'observe');
  });

  it('observe mode culls nothing', () => {
    setSetting(AppSettingKeys.residencyEvictionMode, 'observe');
    const thing = makeStuff(() => new Good());
    const id = thing.stuffId;
    vi.setSystemTime(50_000); // idle 49s >> 100ms threshold
    ResidencyApi.evictNow();
    expect(StuffApi.findById(id)).toBeDefined();
  });

  it('enforce mode culls an idle, non-vetoing object', () => {
    setSetting(AppSettingKeys.residencyEvictionMode, 'enforce');
    const thing = makeStuff(() => new Good());
    const id = thing.stuffId;
    vi.setSystemTime(50_000); // idle 49s >> 100ms threshold
    ResidencyApi.evictNow();
    expect(StuffApi.findById(id)).toBeUndefined();
  });

  it('enforce mode skips a recently touched object', () => {
    setSetting(AppSettingKeys.residencyEvictionMode, 'enforce');
    const thing = makeStuff(() => new Good());
    const id = thing.stuffId;
    vi.setSystemTime(50_000);
    thing.touch(); // fresh again → within grace
    ResidencyApi.evictNow();
    expect(StuffApi.findById(id)).toBeDefined();
  });

  it('enforce mode spares a vetoing object (a non-empty room)', () => {
    setSetting(AppSettingKeys.residencyEvictionMode, 'enforce');
    const room = makeStuff(() => new Place());
    const item = makeStuff(() => new Good());
    ContainmentApi.move(item, room);
    const id = room.stuffId;
    vi.setSystemTime(50_000);
    ResidencyApi.evictNow();
    expect(StuffApi.findById(id)).toBeDefined(); // non-empty → Container veto
  });

  it('presence keeps an occupied room’s contents warm', () => {
    setSetting(AppSettingKeys.residencyEvictionMode, 'enforce');
    const room = makeStuff(() => new Place());
    const holder = makeStuff(() => new Good()); // stand-in avatar
    const item = makeStuff(() => new Good());
    ContainmentApi.move(holder, room);
    ContainmentApi.move(item, room);
    const itemId = item.stuffId;
    // A player is in the room (the tracked answer is `player.online.test.ts`').
    const spy = vi
      .spyOn(ConnectionApi, 'occupiedPlaces')
      .mockReturnValue([room]);
    vi.setSystemTime(50_000); // idle by recency...
    ResidencyApi.evictNow(); // ...but the presence walk refreshes it
    expect(StuffApi.findById(itemId)).toBeDefined();
    spy.mockRestore();
  });

  it('without presence, an idle item in a room is culled', () => {
    setSetting(AppSettingKeys.residencyEvictionMode, 'enforce');
    const room = makeStuff(() => new Place());
    const item = makeStuff(() => new Good());
    ContainmentApi.move(item, room);
    const itemId = item.stuffId;
    const spy = vi
      .spyOn(ConnectionApi, 'occupiedPlaces')
      .mockReturnValue([]);
    vi.setSystemTime(50_000);
    ResidencyApi.evictNow();
    expect(StuffApi.findById(itemId)).toBeUndefined();
    spy.mockRestore();
  });

  it('⭐ the SCHEDULED sweep keeps the room a player is in — asked for real, from the timer', async () => {
    vi.useRealTimers();
    setSetting(AppSettingKeys.residencyEvictionMode, 'enforce');
    // Long enough that a loaded box cannot idle the room out between its keep-alive and its turn.
    setSetting(AppSettingKeys.residencyEvictionIdleThresholdMs, '300');
    const fires: Array<() => void> = [];
    vi.spyOn(ScheduleApi, 'recurring').mockImplementation(((_ms: number, fn: () => void) => {
      fires.push(fn);
      return { id: 'sweep' };
    }) as never);
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    ResidencyApi.evictNow(); // stands the logic up
    const logic = StuffApi.findByTemplatePath<ResidencyLogic>('/platform/idea/api/residency')!;
    asModule('/api/residency#ResidencyApi', () => logic.installEvictionSweep());
    const [watched, empty] = [makeStuff(() => new Place()), makeStuff(() => new Place())];
    const player = makeStuff(() => new PrimaryAvatar());
    ContainmentApi.move(player, watched);
    makeStuff(() => new Interactive('s', 's', { _id: 'u' } as never)).transferTo(player);
    const [kept, cold] = [makeStuff(() => new Good()), makeStuff(() => new Good())];
    ContainmentApi.move(kept, watched);
    ContainmentApi.move(cold, empty);
    const [keptId, coldId] = [kept.stuffId, cold.stuffId];
    await new Promise((r) => setTimeout(r, 500));
    // The timer's own frame: nobody's logic.
    fires.at(-1)!();
    await new Promise((r) => setTimeout(r, 20));
    expect(warned.mock.calls.map((c) => String(c[0])).filter((l) => l.includes('presence walk failed'))).toEqual([]);
    expect(StuffApi.findById(coldId) === undefined).toBe(true);
    expect(StuffApi.findById(keptId) === undefined).toBe(false);
    vi.restoreAllMocks();
  });
});

/** What the sweep keeps of an occupied room's light, and one place let go by name. */
describe('residency, over places that lead to one another', () => {
  const ZONE = '/test/_residency';
  const at = (leaf: string): string => `${ZONE}/${leaf}`;
  const stands = (leaf: string): boolean => StuffApi.findByIdentityPath(at(leaf)).length > 0;
  const place = (leaf: string, x: number, y: number, data: Record<string, unknown> = {}): Record<string, unknown> => ({
    path: at(leaf),
    class: '/platform/place/Location',
    data: { shortDescription: leaf, coords: { x, y, z: 0 }, ...data },
  });
  const lit = { ambientIntensity: 900 };
  const ways = {
    exits: {
      north: { destination: at('street') },
      east: { destination: at('cellar'), door: at('shutter') },
    },
  };

  async function town(shop: Record<string, unknown>): Promise<void> {
    installV1QuantityMarshallers();
    installV1QuantityTagTables();
    attachGraph();
    makeStuffAtPath(() => new VisionModality(), '/platform/idea/modalities/vision');
    seedKernelContentStore([
      { path: ZONE, class: '/platform/idea/zone/CartesianZone', data: {} },
      place('shop', 0, 0, shop),
      place('street', 0, 1, { ...lit, exits: { north: { destination: at('far-street') } } }),
      place('far-street', 0, 2, lit),
      place('cellar', 1, 0),
      { path: at('shutter'), class: '/platform/thing/Door', data: { shortDescription: 'shutter' } },
      { path: at('lamp-post'), class: '/platform/thing/Thing', data: { shortDescription: 'lamp post' } },
    ]);
    await AppSettings.warm();
    setSetting(AppSettingKeys.residencyEvictionMode, 'enforce');
    for (const leaf of ['street', 'far-street', 'cellar', 'shop']) await StuffApi.singleton(at(leaf));
    for (const leaf of ['street', 'cellar']) {
      ContainmentApi.move(await StuffApi.clone(at('lamp-post')), StuffApi.findByTemplatePath<Place>(at(leaf))!);
    }
  }
  /** How much is left in a place that stands. */
  const left = (leaf: string): number => StuffApi.findByTemplatePath<Place>(at(leaf))?.getContents().length ?? 0;

  /** One sweep an hour on, with somebody standing in `occupied`. */
  async function anHourOn(occupied: string[]): Promise<void> {
    vi.spyOn(ConnectionApi, 'occupiedPlaces').mockReturnValue(occupied.map((l) => StuffApi.findByTemplatePath<Place>(at(l))!));
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 3_600_000);
    await ResidencyApi.evictNow();
    vi.restoreAllMocks();
  }

  beforeEach(() => StuffApi.clearAll());
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
    AppSettings._resetForTesting();
  });

  it('⭐⭐ an unlit room somebody is in keeps the place it is lit from, its lamps with it; one way out, and not what is behind a shut door', async () => {
    await town(ways);
    const clone = vi.spyOn(StuffApi, 'clone');
    await anHourOn(['shop']);
    expect(clone).not.toHaveBeenCalled();
    expect(['shop', 'street', 'far-street'].filter(stands)).toEqual(['shop', 'street']);
    expect([left('street'), left('cellar')]).toEqual([1, 0]);
  });

  it('⭐ a room with only a faint light of its own keeps the place the rest comes in from', async () => {
    await town({ ...ways, ambientIntensity: 90 });
    await anHourOn(['shop']);
    expect([left('street'), left('cellar')]).toEqual([1, 0]);
  });

  it('a room with light enough of its own keeps itself and no more', async () => {
    await town({ ...ways, ...lit });
    await anHourOn(['shop']);
    expect(stands('shop')).toBe(true);
    expect([left('street'), left('cellar')]).toEqual([0, 0]);
    expect(stands('far-street')).toBe(false);
  });

  it('⭐ a place named is let go at once, what is in it first', async () => {
    await town(ways);
    expect(await ResidencyApi.evictNow(at('street'))).toEqual({ culled: 2, held: null });
    expect(stands('street')).toBe(false);
    expect(stands('shop')).toBe(true);
  });

  it('⭐ a veto that holds it is told, in its own words, and it stands', async () => {
    await town(ways);
    vi.spyOn(StuffApi.findByTemplatePath<Place>(at('street'))!, 'canEvict').mockReturnValue({ ok: false, reason: 'its zone keeps it standing' });
    const answer = await ResidencyApi.evictNow(at('street'));
    expect(answer.held).toBe(`${at('street')}: its zone keeps it standing`);
    expect(stands('street')).toBe(true);
  });

  it('⭐ a place somebody is in is not let go, nor anything in it', async () => {
    await town(ways);
    vi.spyOn(ConnectionApi, 'occupiedPlaces').mockReturnValue([StuffApi.findByTemplatePath<Place>(at('street'))!]);
    expect(await ResidencyApi.evictNow(at('street'))).toEqual({ culled: 0, held: `${at('street')}: somebody is in it` });
    expect(left('street')).toBe(1);
  });

  it('nothing standing at a path is an error, not an eviction', async () => {
    await town(ways);
    await expect(ResidencyApi.evictNow(at('nowhere'))).rejects.toThrow(/nothing stands at/);
  });
});
