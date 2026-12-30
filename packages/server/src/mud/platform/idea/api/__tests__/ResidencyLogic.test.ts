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
import { asModule, makeStuff } from '../../../../lib/security/__tests__/test-setup';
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
