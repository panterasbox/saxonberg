/**
 * Boat — ⭐ a small craft is a THING in a water room (river D19–D24, D38):
 * not positioned, not voyaging, its zone null for life; driven by what it
 * carries; swamped by water rougher than its freeboard; righted by a pull.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { effectiveRows } from '@saxonberg/server/pack-roots';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import Boat from '../thing/Boat';
import Propulsion from '../thing/Propulsion';

beforeEach(() => StuffApi.clearAll());
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('Boat (river D19, D38)', () => {
  it('is a thing you sit in: not positioned, not voyaging — its position is its container’s', () => {
    const boat = makeStuff(() => new Boat());
    expect(MixinApi.isPositioned(boat)).toBe(false);
    expect(MixinApi.isVoyaging(boat)).toBe(false);
    expect(MixinApi.isPullable(boat)).toBe(true);
  });

  it('⭐⭐ every Boat row in every pack is a transport KIND row — so its zone is null for life', () => {
    const offenders: string[] = [];
    // ⭐ Through the one reader (#213): a boat that extends a boat kind
    // states no class, and a raw `class` match would skip her silently.
    const boats = effectiveRows(undefined, { includeAbstract: true }).filter((r) => r.class === '/system/transport/thing/Boat');
    expect(boats).not.toHaveLength(0);
    for (const r of boats) if (!r.path.startsWith('/system/transport/thing/')) offenders.push(r.path);
    expect(offenders, 'a boat row under a venue would be zoned, and stuck at its first landing').toEqual([]);
  });

  it('is driven by the crew-powered part it carries', () => {
    const boat = makeStuff(() => new Boat());
    expect(boat.propulsion()).toBeNull();
    const paddle = makeStuff(() => new Propulsion());
    vi.spyOn(boat, 'getContents').mockReturnValue([paddle as never]);
    expect(boat.propulsion()).toBe(paddle);
    paddle.crewPowered = false;
    expect(boat.propulsion()).toBeNull();
  });

  it('⭐ freeboard falls with what she carries', () => {
    const boat = makeStuff(() => new Boat());
    boat.setHull({ lengthM: 5, beamM: 0.9, freeboardM: 0.3 });
    const empty = boat.freeboardNowM();
    vi.spyOn(boat, 'getContents').mockReturnValue([
      { getMass: () => ({ rawValue: () => 160 }), isTangible: () => true } as never,
    ]);
    vi.spyOn(MixinApi, 'isTangible').mockReturnValue(true);
    expect(boat.freeboardNowM()).toBeLessThan(empty);
  });

  it('upside down, a pull rights her and holds you up; the right way up there is nothing to pull', async () => {
    const boat = makeStuff(() => new Boat());
    const puller = makeStuff(() => new Boat());
    const no = await boat.pullBy(puller as never, null);
    expect(no.ok).toBe(false);
    (boat as unknown as { _capsized: boolean })._capsized = true;
    const yes = await boat.pullBy(puller as never, null);
    expect(yes.ok).toBe(true);
    expect(boat.isCapsized()).toBe(false);
  });
});

describe('Boat — launch, recover, anchor answer for themselves (controller-liquidity W8)', () => {
  it('⭐ launch asks each Launchable water and refuses with no water beside, from a direct call', async () => {
    const boat = makeStuff(() => new Boat());
    expect(await boat.launch()).toEqual({ ok: false, reason: 'no-water', facts: { ashore: false } });
    const bank = { stuffId: 'bank' };
    vi.spyOn(boat, 'getContainer').mockReturnValue(bank as never);
    const notWater = vi.spyOn(MixinApi, 'isWaterPlace').mockReturnValue(false);
    const asked: string[] = [];
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) => {
      asked.push(path);
      return { stuffId: path } as never;
    }) as never);
    vi.spyOn(MixinApi, 'isLaunchable').mockReturnValue(false);
    expect(await boat.launch()).toEqual({ ok: false, reason: 'no-water', facts: { ashore: true } });
    expect(asked).toEqual(['/system/water/idea/ReachWarren', '/system/water/idea/SeaWarren']);
    notWater.mockRestore();
  });

  it('⭐ recover refuses a boat that is not afloat', async () => {
    const boat = makeStuff(() => new Boat());
    expect(await boat.recover()).toEqual({ ok: false, reason: 'not-afloat' });
  });

  it('⭐ a boat with no killick has no anchor to let go', async () => {
    const boat = makeStuff(() => new Boat());
    expect(MixinApi.isAnchoring(boat)).toBe(true);
    expect(await boat.anchorPlanFor(boat)).toBeNull();
  });
});
