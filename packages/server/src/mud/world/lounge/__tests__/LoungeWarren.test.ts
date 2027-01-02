/**
 * LoungeWarren tests — the concrete policy over real cloned Lounge
 * instances: quiet landing + host fixtures, least-full routing, budding,
 * drain→reap (host never reaped), and singleton identity. Uses the
 * full clone pipeline against an in-memory domain store.
 */

import "../../../../test-bootstrap";
import { withSaveMany } from '../../../lib/persistence/__tests__/pm-fake';
import { KERNEL_CONTENT_ROWS } from '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi  } from 'vitest';
import LoungeWarren from '../idea/LoungeWarren';
import { LOUNGE, SIDE_ROOM } from './lounge-fixtures';
import Lounge from '../place/Lounge';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { HasInteractiveMixin } from '../../../lib/connection/HasInteractive';
import { Idea } from '../../../lib/stuff/Idea';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import {
  PersistenceManager,
  Collections,
} from '../../../../backend/PersistenceManager';
import { makeStuff,
  seedKernelContentStore,
} from '../../../lib/security/__tests__/test-setup';
import { MixinApi } from '../../../api/mixin';
import { LocomotionApi } from '../../../api/locomotion';
import { AppApi } from '../../../api/app';
import { Creature } from '../../../lib/creature/Creature';
import Good from '../../../platform/thing/Good';
import Fitting from '../../../platform/thing/Fitting';

type Doc = Record<string, unknown> & {
  _id?: string;
  path: string;
  class: string;
  data: Record<string, unknown>;
};

const PH = TemplateApplier.templatePath;
/** The restroom's way up, as the pack's kind row names it. */
const UP = '/world/lounge/idea/exits/main-room';

function installLoungeStore(): Doc[] {
  const store: Doc[] = [
    // ⭐ Every exit is a clone of a kind row now.
    ...(KERNEL_CONTENT_ROWS as unknown as Doc[]),
    { path: PH, class: PH, data: {} },
    { path: LoungeWarren.WARREN_PATH, class: '/world/lounge/idea/LoungeWarren', data: { roomKinds: [LOUNGE, SIDE_ROOM] } },
    {
      path: SIDE_ROOM,
      class: '/world/lounge/place/Lounge',
      data: { warren: LoungeWarren.WARREN_PATH, shortDescription: 'the lounge' },
    },
    {
      path: LOUNGE,
      class: '/world/lounge/place/Lounge',
      data: { warren: LoungeWarren.WARREN_PATH, shortDescription: 'the lounge' },
    },
    {
      path: LoungeWarren.BAR_PATH,
      class: '/world/lounge/place/Bar',
      data: { shortDescription: "Dave's Bar" },
    },
    // The restroom the host's stairs lead down to (sanitation D23).
    { path: LoungeWarren.RESTROOM_PATH, class: '/platform/place/Hall', data: { shortDescription: 'restroom', exits: { up: { destination: LOUNGE, kind: UP } } } },
    { path: UP, class: '/world/lounge/idea/MainRoomExit', data: {} },
    // The two modes the bar's way is asked about: a foot pace and a cart's.
    { path: '/platform/idea/LocomotionMode/walk', class: '/platform/idea/LocomotionMode', data: { name: 'walk', medium: 'ground' } },
    { path: '/platform/idea/LocomotionMode/wheeled', class: '/platform/idea/LocomotionMode', data: { name: 'wheeled', medium: 'ground' } },
  ].map((d, i) => ({ _id: String(i + 1), ...d }));

  const save = vi.fn(async (_c: string, doc: Doc) => {
    const copy = { ...doc };
    if (copy._id) {
      const idx = store.findIndex((d) => d._id === copy._id);
      if (idx >= 0) store[idx] = copy;
      else store.push(copy);
      return copy._id!;
    }
    copy._id = String(store.length + 1);
    store.push(copy);
    return copy._id;
  });
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>) => {
      if (collection !== Collections.Content) return [];
      if (typeof query.path === 'string') {
        return store.filter((d) => d.path === query.path);
      }
      return store.slice();
    },
  );
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
  }) as unknown as PersistenceManager);
  return store;
}

// Countable arrival: HasInteractive + Containable.
class TestArrival extends HasInteractiveMixin(ContainableMixin(Idea)) {}
function arrival(): TestArrival {
  return makeStuff(() => new TestArrival());
}
const flush = () => new Promise((r) => setTimeout(r, 40));

type WarrenInternals = LoungeWarren & {
  spawnMember(): Promise<Stuff & Container>;
};

describe('LoungeWarren policy', () => {
  beforeEach(() => {
    seedKernelContentStore();
  });

  beforeEach(() => {
    StuffApi.clearAll();
    installLoungeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ a room that closes loses nothing: what lay in it, and whoever stood in it, are in the first room', async () => {
    const warren = await StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
    const host = await warren.getHost();
    const other = await (warren as WarrenInternals).spawnMember();
    const [scarf, keeper] = [makeStuff(() => new Good()), makeStuff(() => new Creature())];
    const table = makeStuff(() => new Fitting());
    for (const thing of [scarf, keeper, table]) ContainmentApi.move(thing as never, other);
    (warren as unknown as { reapMember(m: unknown): void }).reapMember(other);
    expect(other.isDestroyed()).toBe(true);
    expect(scarf.getContainer()).toBe(host);
    expect(keeper.getContainer()).toBe(host);
    // The room's own table goes with the room.
    expect(host.getContents()).not.toContain(table);
  });

  it('quiet landing: getHost lazily creates the host, wires the Dave’s Bar fixture, carries the description (AC 1, 6)', async () => {
    const warren = await StuffApi.singleton<LoungeWarren>(
      LoungeWarren.WARREN_PATH,
    );
    const host = await warren.getHost();

    expect(host).toBeInstanceOf(Lounge);
    expect(warren.getMembers()).toEqual([host]);
    expect(warren.isCurrentHost(host)).toBe(true);
    // Clone carries the authored description — the fallback when the game
    // has no name; with `game.name` set, the room is named for the game.
    const setting = vi.spyOn(AppApi, 'setting').mockReturnValue('');
    expect((host as unknown as Lounge).getShortDescription()).toBe(
      'the lounge',
    );
    setting.mockReturnValue("Pantera's Box");
    expect((host as unknown as Lounge).getShortDescription()).toBe(
      "The Pantera's Box Lounge",
    );
    expect(setting).toHaveBeenCalledWith('game.name');
    // The host is a root Location (coordinator, not containment tier):
    // a Location is a Container but NOT Containable, so it can't be held
    // by the Warren or anything else (AC 9).
    expect(MixinApi.isContainable(host as Stuff)).toBe(false);

    // Dave's Bar: north ↔ south, walkable both ways. The back-exit
    // (bar→host) holds a live ref since the host is a non-singleton clone.
    const toBar = (host as unknown as Lounge).getExit('north');
    expect(toBar).toBeDefined();
    const bar = await StuffApi.singleton<Lounge>(LoungeWarren.BAR_PATH);
    expect(toBar!.getDestination()).toBe(bar);
    const backFromBar = (bar as unknown as Lounge).getExit('south');
    expect(backFromBar!.getDestination()).toBe(host);

    // ⭐ The stairs: down to the restroom, up back to the host (sanitation D23).
    const down = (host as unknown as Lounge).getExit('down');
    // It waits for somebody to go down, and comes up wherever the main room is.
    expect(StuffApi.findByTemplatePath(LoungeWarren.RESTROOM_PATH)).toBeUndefined();
    const restroom = (await down!.resolveDestination()) as unknown as Lounge;
    expect(restroom.getTemplatePath()).toBe(LoungeWarren.RESTROOM_PATH);
    expect(restroom.getExit('up')!.getDestination()).toBe(host);

    // Nothing else is wired off the host (no campus exit).
    expect((host as unknown as Lounge).getExits().size).toBe(2);
  });

  it('the bar\'s way takes wheels: a hitched hand truck crosses it both ways, and feet still do (eternal-city fix round)', async () => {
    const warren = await StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
    const host = await warren.getHost();
    const bar = await StuffApi.singleton<Lounge>(LoungeWarren.BAR_PATH);
    await LocomotionApi.loadMode('walk');
    await LocomotionApi.loadMode('wheeled');
    for (const way of [(host as unknown as Lounge).getExit('north')!, (bar as unknown as Lounge).getExit('south')!]) {
      // The haulage gate's two questions (LocomotionLogic.checkHaulage).
      expect(way.allowsMode('wheeled')).toBe(true);
      expect(way.isWheelPassable()).toBe(true);
      expect(way.allowsMode('walk')).toBe(true);
    }
  });

  it('singleton identity: singleton resolves the same Warren; a second bare clone throws (AC 4)', async () => {
    const a = await StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
    const b = await StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
    expect(a).toBe(b);
    await expect(StuffApi.clone(LoungeWarren.WARREN_PATH)).rejects.toThrow(
      /SingletonMixin/,
    );
  });

  it('budding: an arrival past N buds a fresh clone, wires a walkable hub exit, and seats the newcomer there (AC 2)', async () => {
    const warren = await StuffApi.singleton<LoungeWarren>(
      LoungeWarren.WARREN_PATH,
    );
    warren.setThresholds({ budThreshold: 2, mergeWatermark: 1, reapGraceMs: 5 });
    const host = await warren.getHost();

    const a = arrival();
    const b = arrival();
    const c = arrival();
    ContainmentApi.move(a as never, host);
    ContainmentApi.move(b as never, host);
    ContainmentApi.move(c as never, host); // 3rd → over N → bud + re-seat
    await flush();

    const members = warren.getMembers();
    expect(members).toHaveLength(2);
    const sat = members.find((m) => m !== host)!;
    // The first kind of room opened first; a side room is the plain one.
    expect([host, sat].map((m) => m.getTemplatePath())).toEqual([LOUNGE, SIDE_ROOM]);
    // Newcomer re-seated to the budded satellite; host back to N.
    expect((sat as unknown as Container).getContents()).toContain(c);
    expect((host as unknown as Container).getContents()).toEqual(
      expect.arrayContaining([a, b]),
    );
    expect((host as unknown as Container).getContents()).not.toContain(c);
    // Walkable hub exit both ways.
    const hostToSat = [...(host as unknown as Lounge).getExits().values()]
      .map((e) => e.peekDestination())
      .filter((d) => d === sat);
    expect(hostToSat.length).toBe(1);
    const satToHost = [...(sat as unknown as Lounge).getExits().values()]
      .map((e) => e.getDestination())
      .filter((d) => d === host);
    expect(satToHost.length).toBe(1);
  });

  it('⭐ the stairs up come out in the main room as it is now, and looking up them makes none', async () => {
    const restroom = await StuffApi.singleton<Lounge>(LoungeWarren.RESTROOM_PATH);
    const up = restroom.getExit('up')!;
    expect(up.peekDestination()).toBeNull();
    expect(StuffApi.findByTemplatePath(LoungeWarren.WARREN_PATH)).toBeUndefined();
    const warren = await StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
    const first = (await up.resolveDestination()) as Stuff;
    expect(first).toBe(await warren.getHost());
    await (warren as unknown as { spawnMember(): Promise<Stuff> }).spawnMember();
    StuffApi.destruct(first);
    const next = (await up.resolveDestination()) as Stuff;
    expect(next).not.toBe(first);
    expect(next).toBe(await warren.getHost());
    expect(up.getDestination()).toBe(next);
  });

  it("⭐ every lounge room answers under the lounge's claim — the bar, the kept restroom, a budded room (sanitation R1, risk 3)", async () => {
    // The restroom is kept (`PersistentHall`) in the shipped row: a keyed
    // room answers by its persistence key, which must stay under the claim.
    const store = installLoungeStore();
    const row = store.find((d) => d.path === LoungeWarren.RESTROOM_PATH)!;
    row.class = '/platform/place/PersistentHall';
    const warren = await StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
    warren.setThresholds({ budThreshold: 1, mergeWatermark: 0, reapGraceMs: 5 });
    const host = await warren.getHost();
    ContainmentApi.move(arrival() as never, host);
    ContainmentApi.move(arrival() as never, host); // over N → a budded room
    await flush();
    const budded = warren.getMembers().find((m) => m !== host)!;
    const bar = await StuffApi.singleton<Lounge>(LoungeWarren.BAR_PATH);
    const restroom = await StuffApi.singleton<Lounge>(LoungeWarren.RESTROOM_PATH);
    const under = (p: string | null): boolean => p !== null && p.startsWith('/world/lounge/');
    for (const room of [host, budded, bar, restroom] as unknown as Lounge[]) {
      expect(under(room.premisesPath()), String(room.premisesPath())).toBe(true);
      expect(under(room.getTemplatePath()), String(room.getTemplatePath())).toBe(true);
    }
    // The two house-rule clauses cover the rooms they name (house-rules/2.4, 3.1).
    expect((bar as unknown as Lounge).premisesPath()).toBe('/world/lounge/place/bar');
    expect([(restroom as unknown as Lounge).premisesPath(), restroom.getTemplatePath()]).toContain('/world/lounge/place/restroom');
  });

  it('least-full routing: admitArrival seats into the emptier eligible satellite (AC 2)', async () => {
    const warren = await StuffApi.singleton<LoungeWarren>(
      LoungeWarren.WARREN_PATH,
    );
    warren.setThresholds({ budThreshold: 5 });
    const host = await warren.getHost();
    const sat1 = await (warren as WarrenInternals).spawnMember();
    const sat2 = await (warren as WarrenInternals).spawnMember();

    ContainmentApi.move(arrival() as never, sat1);
    ContainmentApi.move(arrival() as never, sat1); // sat1: 2 occupants
    // sat2: 0 occupants → least-full eligible.

    const newcomer = arrival();
    await warren.admitArrival(host, newcomer as unknown as Stuff);
    expect((sat2 as unknown as Container).getContents()).toContain(newcomer);
    expect((sat1 as unknown as Container).getContents()).not.toContain(
      newcomer,
    );
  });

  it('drain→reap: a satellite below the merge watermark is reaped after the grace; the host is never reaped (AC 3)', async () => {
    const warren = await StuffApi.singleton<LoungeWarren>(
      LoungeWarren.WARREN_PATH,
    );
    warren.setThresholds({ budThreshold: 2, mergeWatermark: 1, reapGraceMs: 10 });
    const host = await warren.getHost();
    const sat = await (warren as WarrenInternals).spawnMember();
    expect(warren.getMembers()).toHaveLength(2);

    // Satellite is empty (0 < M) → reconcile schedules a reap.
    warren.notifyPopulationChange(sat);
    await flush();

    expect((sat as Stuff).isDestroyed()).toBe(true);
    expect((host as Stuff).isDestroyed()).toBe(false); // host never reaped
    expect(warren.getMembers()).toEqual([host]);
    // Host-side hub exit to the reaped satellite is gone (no dead exit).
    const dangling = [...(host as unknown as Lounge).getExits().values()]
      .map((e) => {
        try {
          return e.getDestination();
        } catch {
          return null;
        }
      })
      .filter((d) => d === sat);
    expect(dangling).toHaveLength(0);
  });

  it('Dave’s Bar is never pulled into the member set (AC 12)', async () => {
    const warren = await StuffApi.singleton<LoungeWarren>(
      LoungeWarren.WARREN_PATH,
    );
    const host = await warren.getHost();
    const bar = await StuffApi.singleton<Stuff & Container>(
      LoungeWarren.BAR_PATH,
    );
    expect(warren.getMembers()).toEqual([host]);
    expect(warren.hasMember(bar)).toBe(false);
  });
});
