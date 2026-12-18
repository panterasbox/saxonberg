/**
 * `hauls` — ⭐ the carter's TPA leg and the bought supply order
 * (eternal-city D15): where no road joins two extents he rides a gate by
 * the verbs a player types; a category order is bought to its measure at
 * the counter and put on the fixture it names, in that fixture's room.
 *
 * A two-extent fixture: `journey` reaches only within an extent (the
 * street, the lounge); `teleport` crosses.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ContractApi } from '@saxonberg/server/mud/api/contract';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { brain } from '../hauls';

const COURT = '/world/street/place/court';
const SHOP = '/world/street/place/merchant';
const LOUNGE = '/world/lounge/place/lounge';
const BAR = '/world/lounge/place/bar';
const BENCH = '/trade/haulage/thing/receiving-bench';
const GIN = '/world/street/thing/merchant/gin';
const COUNTER = '/world/street/thing/merchant-counter';

interface Thing {
  path: string;
  keywords: string[];
  litres?: number;
  container: Room | Carter | Thing | null;
  contents?: Thing[];
}
interface Room {
  path: string;
  contents: Thing[];
}
interface Carter {
  room: Room;
  inv: Thing[];
}

const rooms = new Map<string, Room>();
function room(path: string): Room {
  const r = { path, contents: [] };
  rooms.set(path, r);
  return r;
}

let said: string[];
let world: { carter: Carter; stockOnCounter: number; teleports: boolean; vehicle: boolean };

function stuffOf(t: Thing): unknown {
  return {
    getTemplatePath: () => t.path,
    getPrimaryKeyword: () => t.keywords[0],
    getKeywords: () => t.keywords,
    getContainer: () =>
      t.container && 'inv' in t.container
        ? carterStuff
        : t.container && 'keywords' in t.container
          ? thingStuff(t.container)
          : roomStuff(t.container as Room),
    getContents: () => (t.contents ?? []).map(thingStuff),
    hasInteriorBulk: () => t.litres !== undefined,
    getBulkAmount: () => ({ rawValue: () => t.litres ?? 0 }),
    getMaterial: () => ({ hasTag: (tag: string) => tag === 'gin' && t.path === GIN }),
    __thing: t,
  };
}
const stuffCache = new Map<Thing | Room, unknown>();
function cached(k: Thing | Room, make: () => unknown): unknown {
  if (!stuffCache.has(k)) stuffCache.set(k, make());
  return stuffCache.get(k);
}
function thingStuff(t: Thing): unknown {
  return cached(t, () => stuffOf(t));
}
function roomStuff(r: Room | null): unknown {
  if (!r) return null;
  return cached(r, () => ({
    getTemplatePath: () => r.path,
    getContents: () => r.contents.map(thingStuff),
    __room: true,
  }));
}

const extentOf = (p: string): string => p.split('/').slice(0, 3).join('/');
function moveCarter(to: string): void {
  world.carter.room = rooms.get(to)!;
}

const carterStuff = {
  getContainer: () => roomStuff(world.carter.room),
  getContents: () => world.carter.inv.map(thingStuff),
  forceCommand: async (c: string) => {
    said.push(c);
    const journey = /^journey to (\S+)/.exec(c);
    if (journey) {
      // ⭐ A road only within an extent.
      if (extentOf(journey[1]!) === extentOf(world.carter.room.path)) moveCarter(journey[1]!);
      return;
    }
    if (c === 'teleport lounge' && world.teleports) moveCarter(LOUNGE);
    if (c === 'teleport court' && world.teleports) moveCarter(COURT);
    if (c === 'buy gin' && world.stockOnCounter > 0) {
      world.stockOnCounter -= 1;
      world.carter.inv.push({ path: GIN, keywords: ['gin', 'bottle'], litres: 0.75, container: world.carter });
    }
    const put = /^put (\S+) on bench$/.exec(c);
    if (put) {
      const bench = rooms.get(BAR)!.contents.find((t) => t.path === BENCH)!;
      for (const t of world.carter.inv.filter((i) => i.keywords.includes(put[1]!))) {
        world.carter.inv.splice(world.carter.inv.indexOf(t), 1);
        t.container = bench;
        rooms.get(BAR)!.contents.push(t);
      }
    }
  },
};

const GATES = [
  { from: '/world/street', to: '/world/lounge', at: COURT, stop: 'lounge' },
  { from: '/world/lounge', to: '/world/street', at: LOUNGE, stop: 'court' },
];

function ctx() {
  return {
    host: carterStuff,
    // The brain's walk (BrainMoves.goTo): on foot, a road only within an extent.
    goTo: async (place: string) => {
      said.push(`walk to ${place}`);
      if (extentOf(place) === extentOf(world.carter.room.path)) moveCarter(place);
      return world.carter.room.path === place;
    },
    state: {},
    config: { boards: ['/board'], gates: GATES },
    trigger: { source: 'cadence', raw: 'candidate' },
  } as never;
}

function gig(litres: number) {
  return {
    contractId: 'abcdef1234567890',
    n: 3,
    path: '/world/test/thing/board/gigs/3',
    claimant: '',
    postedAt: 0,
    origin: SHOP,
    clause: {
      condition: {
        template: 'supply',
        item: { kind: 'category', category: 'gin', unit: 'L' },
        destinationPath: BENCH,
        count: litres,
      },
    },
  };
}

beforeEach(() => {
  said = [];
  rooms.clear();
  stuffCache.clear();
  room(COURT);
  room(SHOP);
  room(LOUNGE);
  const bar = room(BAR);
  bar.contents.push({ path: BENCH, keywords: ['bench'], container: bar });
  // The counter, and one bottle on it (what the carter reads).
  const counter: Thing = { path: COUNTER, keywords: ['tube'], container: rooms.get(SHOP)!, contents: [] };
  counter.contents!.push({ path: GIN, keywords: ['gin', 'bottle'], litres: 0.75, container: counter });
  rooms.get(SHOP)!.contents.push(counter);
  world = { carter: { room: rooms.get(COURT)!, inv: [] }, stockOnCounter: 10, teleports: true, vehicle: true };
  // A vehicle beside him affords `journey` (the transport pack's marker).
  vi.spyOn(MixinApi, 'isActive').mockImplementation(((_s: unknown, name: string) => name === 'VehicularMixin' && world.vehicle) as never);

  vi.spyOn(MixinApi, 'isMobile').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isCommandGiver').mockReturnValue(true);
  const isCounter = (s: { __thing?: Thing }): boolean => s.__thing?.path === COUNTER;
  vi.spyOn(MixinApi, 'isContainer').mockImplementation(((s: { __thing?: Thing }) => !s.__thing || isCounter(s)) as never);
  vi.spyOn(MixinApi, 'isContainable').mockImplementation(((s: { __thing?: unknown }) => !!s.__thing) as never);
  vi.spyOn(MixinApi, 'isPerceptible').mockImplementation(((s: { __thing?: unknown }) => !!s.__thing) as never);
  vi.spyOn(MixinApi, 'isPlacing').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isExitable').mockReturnValue(false);
  vi.spyOn(MixinApi, 'isConsignmentShelf').mockImplementation(isCounter as never);
  vi.spyOn(MixinApi, 'isStackable').mockReturnValue(false);
  vi.spyOn(MixinApi, 'isTangible').mockImplementation(((s: { __thing?: unknown }) => !!s.__thing) as never);
  vi.spyOn(MixinApi, 'isBulkable').mockImplementation(((s: { __thing?: unknown }) => !!s.__thing) as never);
  vi.spyOn(WorldClockApi, 'getNow').mockReturnValue({ rawValue: () => 1e9 } as never);
  vi.spyOn(StuffApi, 'findAllByTemplatePath').mockImplementation(((p: string) => {
    const bench = rooms.get(BAR)!.contents.find((t) => t.path === p);
    return bench ? [thingStuff(bench)] : [];
  }) as never);
});

afterEach(() => vi.restoreAllMocks());

describe('hauls — the gate leg and the bought order (eternal-city D15)', () => {
  it('buys to the measure, rides the gate both ways and puts the goods on the bench', async () => {
    vi.spyOn(ContractApi, 'openGigsOn').mockResolvedValue([gig(1.5)] as never);
    await brain.act(ctx());

    // Two 0.75 L bottles make 1.5 L — and not a third.
    expect(said.filter((c) => c === 'buy gin')).toHaveLength(2);
    // Out by the gate: journey to it, register, pay as the house, ride.
    const out = said.indexOf('teleport lounge');
    expect(out).toBeGreaterThan(-1);
    expect(said.slice(0, out)).toEqual(expect.arrayContaining([`journey to ${COURT}`, 'tpa register', 'wallet use house']));
    // Delivered in the bench's room, on the bench, then turned in.
    expect(said).toContain(`journey to ${BAR}`);
    expect(said).toContain('put gin on bench');
    expect(said.indexOf('job complete /world/test/thing/board/gigs/3')).toBeGreaterThan(said.indexOf('put gin on bench'));
    expect(rooms.get(BAR)!.contents.filter((t) => t.path === GIN)).toHaveLength(2);
    // And home again by the lounge's gate.
    expect(said).toContain('teleport court');
    expect(world.carter.room.path).toBe(COURT);
  });

  it('with no gate that matches, blocked means blocked: nothing is bought', async () => {
    vi.spyOn(ContractApi, 'openGigsOn').mockResolvedValue([gig(1.5)] as never);
    const c = ctx() as unknown as { config: Record<string, unknown> };
    c.config.gates = [];
    world.carter.room = rooms.get(BAR)!;
    await brain.act(c as never);
    expect(said.some((x) => x.startsWith('buy'))).toBe(false);
    expect(said.some((x) => x.startsWith('teleport'))).toBe(false);
  });

  it('stops buying when the counter runs dry, and still carries what it has', async () => {
    world.stockOnCounter = 1;
    vi.spyOn(ContractApi, 'openGigsOn').mockResolvedValue([gig(6)] as never);
    await brain.act(ctx());
    expect(said.filter((c) => c === 'buy gin')).toHaveLength(2);
    expect(rooms.get(BAR)!.contents.filter((t) => t.path === GIN)).toHaveLength(1);
  });

  it('⭐ with nothing to drive he WALKS the same legs — never `journey`, a verb only a vehicle affords (money-sweep W9)', async () => {
    world.vehicle = false;
    vi.spyOn(ContractApi, 'openGigsOn').mockResolvedValue([gig(0.75)] as never);
    await brain.act(ctx());
    expect(said.some((c) => c.startsWith('journey'))).toBe(false);
    expect(said).toEqual(expect.arrayContaining([`walk to ${SHOP}`, `walk to ${COURT}`, 'teleport lounge', `walk to ${BAR}`]));
    expect(said.indexOf('job complete /world/test/thing/board/gigs/3')).toBeGreaterThan(said.indexOf('put gin on bench'));
    expect(said.indexOf('put gin on bench')).toBeGreaterThan(-1);
    expect(world.carter.room.path).toBe(COURT);
  });

  it('a gate whose ride does not happen leaves him where he was', async () => {
    world.teleports = false;
    vi.spyOn(ContractApi, 'openGigsOn').mockResolvedValue([gig(0.75)] as never);
    await brain.act(ctx());
    expect(said).toContain('teleport lounge');
    expect(said).not.toContain('put gin on bench');
    expect(said.some((c) => c.startsWith('job complete'))).toBe(false);
    expect(world.carter.room.path.startsWith('/world/street/')).toBe(true);
  });
});
