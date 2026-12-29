/**
 * ⭐ Who is online, whose body is whose, and which places players are in —
 * tracked as it changes (sweep-2 W7, K1–K3), over real bodies and real sockets.
 *
 * Every step is checked against a recount of the world (`recountTracked`): the
 * tracked answer must be what a fresh walk would find, whichever change came last.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { TrackedDeclaration } from '../tracked';
import { PersistApi } from '../persist';
import { PlayerApi } from '../player';
import { ConnectionApi } from '../connection';
import { SandboxApi } from '../sandbox';
import { StuffApi } from '../stuff';
import { ShadowApi } from '../shadow';
import { EventApi } from '../event';
import { ExecutionContextApi } from '../execution-context';
import { ContainmentApi } from '../containment';
import { recountTracked } from './tracked-recount';
import { ScheduleApi } from '../schedule';
import { ModerationApi } from '../moderation';
import { MessageApi } from '../message';
import { PersistableApi } from '../persistable';
import { Events } from '../../lib/events';
import { Stuff } from '../../lib/stuff/Stuff';
import type { Container } from '../../lib/spatial/Container';
import { User } from '../../lib/identity/User';
import { Document } from '../../lib/persistence/Document';
import Avatar from '../../platform/agent/PrimaryAvatar';
import ShadeAvatar from '../../platform/agent/ShadeAvatar';
import Login from '../../platform/idea/Login';
import Interactive from '../../platform/idea/Interactive';
import Location from '../../platform/place/Location';
import EventRegistry from '../../platform/idea/registry/EventRegistry';
import TrackedRegistry from '../../platform/idea/registry/TrackedRegistry';
import { ConnectionLogic } from '../../platform/idea/api/ConnectionLogic';
import { PlayerLogic } from '../../platform/idea/api/PlayerLogic';
import {
  asModule,
  makeStuff,
  makeStuffAtPath,
  seedKernelContentStore,
  
} from '../../lib/security/__tests__/test-setup';

// The crossings run a whole session ceremony (see sandbox.crossing.test.ts).
vi.setConfig({ testTimeout: 30_000 });

let sock = 0;
function line(): Interactive {
  sock += 1;
  return makeStuff(() => new Interactive(`sock-${sock}`, `sess-${sock}`, Object.assign(new User(), { _id: `u-${sock}` })));
}

/** A character in the world, holding its slot, with nobody on it yet. */
function person(id: string, name: string, room?: Stuff & Container): Avatar {
  const a = makeStuff(() => new Avatar());
  a.setPlayerId(id);
  a.setName(name);
  vi.spyOn(a, 'save').mockResolvedValue(undefined);
  PlayerApi.registerAvatar(a);
  if (room) ContainmentApi.move(a, room);
  return a;
}
const place = (): Location => makeStuff(() => new Location());

/**
 * ⚠ Ids, never the live objects: a failing assertion over a connected body
 * serializes the whole world to print its diff — minutes and gigabytes.
 */
const id = (x: { stuffId: string } | null | undefined): string | null => x?.stuffId ?? null;
const ids = (xs: Iterable<{ stuffId: string }>): string[] => [...xs].map((x) => x.stuffId).sort();
const online = (): string[] => PlayerApi.connectedAvatars().map((a) => a.getName());
const occupied = (opts?: { circles?: boolean; away?: boolean }): string[] =>
  asModule('/platform/idea/api/ResidencyLogic#ResidencyLogic', () => ids(ConnectionApi.occupiedPlaces(opts)));

const TRACKERS: TrackedDeclaration<Stuff>[] = [PlayerLogic.BODIES, PlayerLogic.ONLINE, ConnectionLogic.OCCUPIED];
/** Every tracker is what a fresh walk of the bodies would find. */
async function recount(): Promise<void> {
  for (const decl of TRACKERS) {
    const a = await recountTracked(decl === ConnectionLogic.OCCUPIED ? ConnectionLogic : PlayerLogic, decl);
    expect({ name: a.name, missing: a.missing, extra: a.extra }).toEqual({ name: decl.name, missing: [], extra: 0 });
  }
}

async function bootEvents(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

beforeEach(async () => {
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  StuffApi.clearAll();
  ShadowApi._clearAllForTesting();
  EventApi._clearAllForTesting();
  ExecutionContextApi._clearForTesting();
  await bootEvents();
  // Warm every tracker first: what follows must be TRACKED, never found by the first read's walk.
  await recount();
});
afterEach(() => {
  ExecutionContextApi._clearForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('who is online', () => {
  it('⭐ a connection taken and dropped; a second window counts once', async () => {
    const ada = person('p-ada', 'Ada');
    person('p-bo', 'Bo');
    expect(online()).toEqual([]);
    const first = line();
    const second = line();
    first.transferTo(ada);
    expect(online()).toEqual(['Ada']);
    expect(PlayerApi.connectedCount()).toBe(1);
    await recount();
    second.transferTo(ada);
    expect(online()).toEqual(['Ada']);
    first.detach();
    expect(online(), 'the other window still holds them on').toEqual(['Ada']);
    second.detach();
    expect(online()).toEqual([]);
    expect(PlayerApi.getAllAvatars().map((a) => a.getName()), 'linkdead is still in the world').toEqual(['Ada', 'Bo']);
    await recount();
  });

  it('⭐ in the order they came into the world: a drop and a return keep their place; a rename too', async () => {
    const [ada, bo, cy] = [person('p-ada', 'Ada'), person('p-bo', 'Bo'), person('p-cy', 'Cy')];
    // On the line in another order than they came.
    line().transferTo(cy);
    line().transferTo(bo);
    const socket = line();
    socket.transferTo(ada);
    expect(online()).toEqual(['Ada', 'Bo', 'Cy']);
    socket.detach();
    expect(online()).toEqual(['Bo', 'Cy']);
    line().transferTo(ada);
    expect(online()).toEqual(['Ada', 'Bo', 'Cy']);
    bo.setName('Zed');
    expect(online()).toEqual(['Ada', 'Zed', 'Cy']);
    // A sign-out gives the slot up: the body that comes back came last.
    StuffApi.destruct(ada);
    line().transferTo(person('p-ada', 'Ada'));
    expect(online()).toEqual(['Zed', 'Cy', 'Ada']);
    await recount();
  });

  it('⭐ only somebody who has not saved this session is asked about when the active are counted', async () => {
    vi.spyOn(PersistableApi, 'capture').mockResolvedValue(undefined);
    const asked: unknown[] = [];
    vi.spyOn(PersistApi, 'count').mockImplementation(async (_c, q) => {
      const scope = (q as { scope: { $in?: string[] } }).scope;
      if (scope.$in === undefined) return 2; // written lately, whoever is on
      asked.push(scope.$in);
      return 0; // none of those asked about
    });
    const ada = person('p-ada', 'Ada');
    const bo = person('p-bo', 'Bo');
    line().transferTo(ada);
    line().transferTo(bo);
    expect(await PlayerApi.activeMemberCount()).toBe(4);
    vi.mocked(ada.save).mockRestore();
    await ada.save();
    expect(await PlayerApi.activeMemberCount()).toBe(3);
    expect(asked).toEqual([
      [Avatar.getTemplatePath('p-ada'), Avatar.getTemplatePath('p-bo')],
      [Avatar.getTemplatePath('p-bo')],
    ]);
    expect(online(), 'still on the line').toEqual(['Ada', 'Bo']);
    await recount();
  });

  it('⭐ found by name as it stands now, and by who they are', async () => {
    const ada = person('p-ada', 'Ada');
    person('p-bo', 'Bo');
    line().transferTo(ada);
    expect(PlayerApi.isNameOnline('ADA')).toBe(true);
    expect(PlayerApi.isNameOnline('bo'), 'in the world, not online').toBe(false);
    ada.setName('Adelaide');
    expect(PlayerApi.isNameOnline('ada')).toBe(false);
    expect(PlayerApi.isNameOnline('adelaide')).toBe(true);
    expect(id(PlayerApi.connectedAvatarAt(Avatar.getTemplatePath('p-ada')))).toBe(id(ada));
    expect(PlayerApi.connectedAvatarAt(Avatar.getTemplatePath('p-bo'))).toBeNull();
    expect(PlayerApi.connectedAvatarAt('/test/agent/p-ada')).toBeNull();
    await recount();
  });

  it('⭐ the body on the line and holding the slot: a guest is not, and a death swaps it', async () => {
    const guest = makeStuff(() => new Avatar());
    line().transferTo(guest);
    expect(online(), 'a guest is nobody\'s character').toEqual([]);

    const ada = person('p-ada', 'Ada');
    const shade = makeStuff(() => new ShadeAvatar());
    shade.setPlayerId('p-ada');
    shade.setName('Ada, dead');
    PlayerApi.registerAvatar(shade);
    expect(id(PlayerApi.findAvatarByPlayerId('p-ada')), 'the slot is held').toBe(id(ada));
    const socket = line();
    socket.transferTo(ada);
    // The death: the slot given up, the old body gone, the shade given both.
    PlayerApi.unregisterAvatar(ada);
    expect(online()).toEqual([]);
    PlayerApi.registerAvatar(shade);
    socket.transferTo(shade);
    expect(online()).toEqual(['Ada, dead']);
    expect(id(PlayerApi.findAvatarByPlayerId('p-ada'))).toBe(id(shade));
    StuffApi.destruct(ada);
    expect(id(PlayerApi.findAvatarByPlayerId('p-ada')), 'only the holder gives it up').toBe(id(shade));
    await recount();
  });

  it('an account\'s bodies answer for it, whichever left last', async () => {
    const user = Object.assign(new User(), { _id: 'acct', playerIds: ['p-1', 'p-2'] });
    const one = person('p-1', 'One');
    const two = person('p-2', 'Two');
    one.setUser(user);
    two.setUser(user);
    expect(ids(PlayerApi.avatarsOfUser('acct'))).toEqual(ids([one, two]));
    expect(id(PlayerApi.findAvatarByUserId('acct'))).toBe(id(two));
    StuffApi.destruct(two);
    expect(ids(PlayerApi.avatarsOfUser('acct'))).toEqual(ids([one]));
    expect(id(PlayerApi.findAvatarByUserId('acct'))).toBe(id(one));
    await recount();
  });

  it('⭐ a body that leaves the world leaves the answer, connected or not', async () => {
    const room = place();
    const ada = person('p-ada', 'Ada', room);
    line().transferTo(ada);
    StuffApi.destruct(ada);
    expect(online()).toEqual([]);
    expect(PlayerApi.getAvatarCount()).toBe(0);
    expect(occupied()).toEqual([]);
    await recount();
  });

  it('⭐ a reload of the logic, or of the trackers themselves, loses nobody', async () => {
    const room = place();
    const ada = person('p-ada', 'Ada', room);
    person('p-bo', 'Bo', room);
    line().transferTo(ada);
    const standing = (): unknown => [online(), PlayerApi.getAvatarCount(), occupied(), id(PlayerApi.findAvatarByPlayerId('p-bo'))];
    const before = standing();
    StuffApi.destruct(StuffApi.findByTemplatePath('/platform/idea/api/player')!);
    expect(standing()).toEqual(before);
    StuffApi.destruct(StuffApi.findByTemplatePath<TrackedRegistry>('/platform/idea/registry/TrackedRegistry')!);
    expect(standing()).toEqual(before);
    // …and what comes after is tracked by the fresh one.
    line().transferTo(PlayerApi.findAvatarByPlayerId('p-bo')!);
    expect(online()).toEqual(['Ada', 'Bo']);
    await recount();
  });
});

describe('the places players are in', () => {
  it('⭐ follow the body\'s moves and its line', async () => {
    const hall = place();
    const yard = place();
    const ada = person('p-ada', 'Ada', hall);
    const bo = person('p-bo', 'Bo', hall);
    expect(occupied(), 'nobody is driving them').toEqual([]);
    const socket = line();
    socket.transferTo(ada);
    line().transferTo(bo);
    expect(occupied()).toEqual(ids([hall]));
    ContainmentApi.move(ada, yard);
    expect(occupied()).toEqual(ids([hall, yard]));
    expect(ids(PlayerApi.onlineIn(yard.stuffId))).toEqual(ids([ada]));
    socket.detach();
    expect(occupied()).toEqual(ids([hall]));
    expect(ids(PlayerApi.onlineIn(yard.stuffId))).toEqual(ids([]));
    await recount();
  });

  it('a guest\'s place is occupied, though no guest is online', async () => {
    const hall = place();
    const guest = makeStuff(() => new Avatar());
    ContainmentApi.move(guest, hall);
    line().transferTo(guest);
    expect(occupied()).toEqual(ids([hall]));
    expect(ids(PlayerApi.onlineIn(hall.stuffId))).toEqual(ids([]));
    await recount();
  });
});

describe('across a circle\'s boundary (risk 8)', () => {
  const SCOPE = '/home/p-ada';
  let hall: Location;
  let ada: Avatar;
  let socket: Interactive;

  beforeEach(async () => {
    seedKernelContentStore([
      { path: '/platform/place/sandbox/CircleFloor', class: '/platform/place/sandbox/CircleFloor', data: {} },
      { path: '/platform/agent/sandbox/SandboxAvatar', class: '/platform/agent/sandbox/SandboxAvatar', data: { playerId: '' } },
    ]);
    hall = place();
    ada = person('p-ada', 'Ada', hall);
    socket = line();
    socket.transferTo(ada);
  });
  afterEach(async () => {
    if (SandboxApi.sessionForScope(SCOPE)) await SandboxApi.closeSession(SCOPE);
  });

  it('⭐ stepping in keeps them online; the room they left is empty and the circle\'s is not', async () => {
    await SandboxApi.enter(ada);
    const vessel = SandboxApi.activeBodyFor('p-ada')!;
    expect(ids(PlayerApi.connectedAvatars()), 'the body of record, never the vessel').toEqual(ids([ada]));
    expect(PlayerApi.isNameOnline('ada')).toBe(true);
    const inside = SandboxApi.entryRoomForScope(SCOPE)!;
    expect(occupied(), 'a field tick is given no circle place').toEqual([]);
    expect(occupied({ circles: true })).toEqual(ids([inside]));
    expect(occupied({ away: true }), 'where their parked body stands').toEqual(ids([hall]));
    expect(ids(PlayerApi.onlineIn(hall.stuffId))).toEqual(ids([ada]));
    await recount();

    // Asked from inside the circle, the same people are online.
    const bo = person('p-bo', 'Bo', hall);
    line().transferTo(bo);
    const seen = ExecutionContextApi.runRoot(vessel, 'look', () => ids(PlayerApi.connectedAvatars()), {
      acting: { boundary: 'test' },
      circleScope: SCOPE,
    });
    expect(seen).toEqual(ids([ada, bo]));
    await recount();
  });

  it('⭐ the line dropping and coming back in there, and the way out', async () => {
    await SandboxApi.enter(ada);
    socket.detach();
    expect(online(), 'nobody is on the vessel').toEqual([]);
    expect(occupied({ circles: true, away: true })).toEqual([]);
    await recount();

    const back = line();
    expect(await SandboxApi.reconnect(back, 'p-ada')).toBe(true);
    expect(online()).toEqual(['Ada']);
    expect(occupied({ away: true })).toEqual(ids([hall]));
    await recount();

    await SandboxApi.exit(SandboxApi.activeBodyFor('p-ada')!);
    expect(id(back.getHolder())).toBe(id(ada));
    expect(ids(PlayerApi.connectedAvatars())).toEqual(ids([ada]));
    expect(occupied({ circles: true })).toEqual(ids([hall]));
    await recount();
  });
});

describe('a line that drops while the body is still arriving', () => {
  let told: string[];
  let windows: Array<() => void>;

  beforeEach(() => {
    told = [];
    windows = [];
    for (const name of [Events.PlayerLoggedIn, Events.PlayerReconnected, Events.PlayerLoggedOut, Events.PlayerDisconnected]) {
      EventApi.on(name, () => void told.push(name));
    }
    const scene = { topic: () => scene, payload: () => scene, toSelf: () => scene, toPeers: () => scene, meta: () => scene, send: () => {} };
    vi.spyOn(MessageApi, 'scene').mockImplementation((() => scene) as never);
  });
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

  /** The body, its drop window caught instead of booked. */
  function arriving(): Avatar {
    const a = person('p-ada', 'Ada', place());
    vi.spyOn(a, 'startAutoSave').mockImplementation(() => {});
    vi.spyOn(a, 'autoLookOnArrival').mockResolvedValue(undefined);
    vi.spyOn(ScheduleApi, 'schedule').mockImplementation(((ms: number, fn: () => void) => {
      if (ms > 60_000) windows.push(fn);
      return { id: 'w' };
    }) as never);
    return a;
  }

  it('⭐ no arrival is announced after the drop, and the held window still ends the visit', async () => {
    const a = arriving();
    const socket = line();
    socket.transferTo(a);
    const cancel = vi.spyOn(ScheduleApi, 'cancel').mockImplementation(() => {});
    vi.spyOn(ModerationApi, 'warm').mockImplementation(async () => socket.detach());
    vi.spyOn(a, 'leaveShifts').mockResolvedValue(undefined);
    vi.spyOn(PersistableApi, 'retire').mockResolvedValue(true);
    await a.enter(socket);
    await settle();
    expect(told, 'the drop, and nothing after it').toEqual([Events.PlayerDisconnected]);
    expect(online()).toEqual([]);
    expect(windows).toHaveLength(1);
    expect(cancel, 'the entry never cancels the window').not.toHaveBeenCalledWith({ id: 'w' });
    windows[0]!();
    await settle();
    expect(told).toEqual([Events.PlayerDisconnected, Events.PlayerLoggedOut]);
    await recount();
  });

  it('⭐ a login that ends with a dropped body in hand books its window again', async () => {
    const a = arriving();
    const socket = line();
    socket.transferTo(a);
    // In the world for a while, then the line goes.
    (a as unknown as { sessionActive: boolean }).sessionActive = true;
    socket.detach();
    expect(windows).toHaveLength(1);
    a.claimForLogin();
    a.retireIfSessionless();
    expect(windows).toHaveLength(2);
  });

  it('⭐ a line gone before the body was stood up is handed nothing', async () => {
    const a = person('p-ada', 'Ada', place());
    const user = Object.assign(new User(), { _id: 'acct', playerIds: ['p-ada'] });
    const socket = makeStuff(() => new Interactive('sock-gone', 'sess-gone', user));
    const login = makeStuffAtPath(() => new Login(socket), '/platform/idea/Login');
    vi.spyOn(SandboxApi, 'reconnect').mockResolvedValue(false);
    vi.spyOn(PlayerApi, 'loadAvatarForUser').mockImplementation(async () => {
      StuffApi.destruct(socket);
      return a;
    });
    const back = vi.spyOn(a, 'retireIfSessionless').mockImplementation(() => {});
    const enter = vi.spyOn(a, 'enter');
    expect(await login.playCharacter('p-ada')).toBe(true);
    expect(enter).not.toHaveBeenCalled();
    expect(back).toHaveBeenCalledTimes(1);
    expect(a.getInteractives().size).toBe(0);
    expect(online()).toEqual([]);
  });

  it('⭐ a window shut while it was arriving greets nobody, though another is on the body', async () => {
    const a = arriving();
    const first = line();
    const second = line();
    first.transferTo(a);
    second.transferTo(a);
    vi.spyOn(ModerationApi, 'warm').mockImplementation(async () => second.detach());
    const welcome = vi.spyOn(a as never, 'sendWelcome').mockImplementation((() => undefined) as never);
    await a.enter(second);
    await settle();
    expect(welcome).not.toHaveBeenCalled();
    expect(told).toEqual([]);
    expect(online()).toEqual(['Ada']);
  });

  it('⭐ two windows back together from one drop are one return; one opened later is none', async () => {
    const a = arriving();
    // Each entry's last step, where the world is told; what comes before reads records.
    const arrive = (l: Interactive): void => (a as unknown as { markSessionStarted(l: Interactive): void }).markSessionStarted(l);
    const returns: boolean[] = [];
    EventApi.on<{ returned: boolean }>(Events.PlayerReconnected, (p) => void returns.push(p.returned));
    (a as unknown as { sessionActive: boolean }).sessionActive = true;
    const before = line();
    before.transferTo(a);
    before.detach();
    const [one, two] = [line(), line()];
    one.transferTo(a);
    two.transferTo(a);
    arrive(one);
    arrive(two);
    await settle();
    expect(returns).toEqual([true, false]);
    const later = line();
    later.transferTo(a);
    arrive(later);
    await settle();
    expect(returns).toEqual([true, false, false]);
  });
});
