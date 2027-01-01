/**
 * DormWarren tests — the elastic two-tier dorm manager over REAL cloned
 * content (DormRoom / Corridor / fixtures), against a multi-collection
 * in-memory store (domain clone + holder_snapshots D1 + parcels lease).
 *
 * Covers: D1 on real content (two rooms, one template, distinct
 * parcel-keyed records, fixtures restored), room dormancy reap +
 * re-materialize, floor reconstitution (ensureFloor builds the corridor +
 * unit door), sync floor reachability, and the DormDoor lease-gate.
 */

import "@saxonberg/server/test-bootstrap";
import { withSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { withHands } from '@saxonberg/server/mud/lib/slot/__tests__/carrying-fixture';
import { KERNEL_CONTENT_ROWS } from '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import DormWarren from '../idea/DormWarren';
import DormRoom from '../place/DormRoom';
import Corridor from '../place/Corridor';
import Furniture from '@saxonberg/server/mud/platform/thing/Furniture';
import Desk from '../thing/Desk';
import Chest from '@saxonberg/server/mud/platform/thing/Chest';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { Lock } from '@saxonberg/server/mud/lib/lock/Lock';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { HasInteractiveMixin } from '@saxonberg/server/mud/lib/connection/HasInteractive';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import { Document } from '@saxonberg/server/mud/lib/persistence/Document';
import ParcelRegistry from '@saxonberg/server/mud/platform/idea/registry/ParcelRegistry';
import GroupRegistry from '@saxonberg/server/mud/platform/idea/registry/GroupRegistry';
import Avatar from '@saxonberg/server/mud/platform/agent/PrimaryAvatar';
import { PersistenceManager } from '@saxonberg/server/mud/lib/persistence/__tests__/backend-store';
import {
  makeStuffAtPath,
  withRootContext,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type Exit from '@saxonberg/server/mud/lib/boundary/Exit';
import { BoundaryApi } from '@saxonberg/server/mud/api/boundary';

interface Doc extends Record<string, unknown> {
  _id?: string;
}

/** The unit plan's zone row — the room row's parent. */
const UNIT_ZONE = DormRoom.SCOPE.slice(0, DormRoom.SCOPE.lastIndexOf('/'));
const PH = TemplateApplier.templatePath;
const DORMS = DormWarren.DORMS_EXTENT;

// The born-with fixtures a DormRoom seeds, declared as `props:` data (the
// same list the real dormroom.yaml carries) — no longer a class const.
const FIXTURES = [
  '/world/terminus/eternal/duncan-hall/thing/bed',
  '/world/terminus/eternal/duncan-hall/thing/desk',
  '/world/terminus/eternal/duncan-hall/thing/footlocker',
];

let store: Map<string, Doc[]>;
let idCounter = 0;

function col(collection: string): Doc[] {
  let arr = store.get(collection);
  if (!arr) {
    arr = [];
    store.set(collection, arr);
  }
  return arr;
}

/** Seed the domain templates the clone pipeline resolves. */
function seedDomain(): void {
  const domain = col('content');
  const add = (path: string, cls: string, data: Record<string, unknown> = {}) =>
    domain.push({ _id: `d-${++idCounter}`, path, class: cls, data });
  domain.push({ _id: `d-${++idCounter}`, path: PH, class: PH, data: {} });
  // ⭐ The engine's own rows plus the hall's exit kinds.
  for (const row of KERNEL_CONTENT_ROWS) {
    domain.push({ _id: `d-${++idCounter}`, ...row });
  }
  // The parent of every holding's building row (paint D6).
  domain.push({ _id: `d-${++idCounter}`, path: '/system/residence/idea/holding-building', class: '/system/residence/idea/HoldingBuilding', data: { shortDescription: 'house' } });
  add('/world/terminus/eternal/duncan-hall/idea/exits/floor-stair', '/world/terminus/eternal/duncan-hall/idea/FloorStairExit');
  add('/system/residence/idea/exits/way-out', '/system/residence/idea/CirculationExit');
  add('/world/terminus/eternal/duncan-hall/idea/exits/dorm-door', '/world/terminus/eternal/duncan-hall/idea/DormDoor');
  // The door the warren hangs in each room's way (boundary build, D6).
  add('/world/terminus/eternal/duncan-hall/thing/dorm-door', '/platform/thing/Door', { shortDescription: 'dorm-room door', keywords: ['door'], locked: true, closesBehind: true });
  add('/platform/idea/exits/stair', '/platform/idea/Exit');

  add(DormWarren.WARREN_PATH, '/world/terminus/eternal/duncan-hall/idea/DormWarren');
  // D16 step 2: the unit's degenerate one-room programme row.
  // A one-room plan, the programme's own (harbors review 3; no blueprint
  // row): its extent is the room's row.
  // ⭐ Each let unit is a copy of the unit's zone (zone-instancing D5),
  // named by the unit extent; its one room is keyed `<extent>/room`.
  add(UNIT_ZONE, '/platform/idea/zone/MintedZone', {
    name: 'a dorm unit',
    cellSize: 3,
    mintedBy: DormWarren.PROGRAMME_PATH,
  });
  add(DormWarren.PROGRAMME_PATH, '/system/residence/idea/HoldingWarren', {
    extent: UNIT_ZONE,
    entrance: DormRoom.SCOPE,
    zoneNaming: 'key',
    joins: 'parcel',
    // ⭐ Its one building, authored.
    buildings: ['/test/dorm-building'],
    upkeepTerm: 'institution-all',
  });
  add('/test/dorm-building', '/system/residence/idea/HoldingBuilding', {
    shortDescription: 'dorm room',
    extent: DormRoom.SCOPE,
    entrance: DormRoom.SCOPE,
  });
  add(DormRoom.SCOPE, '/world/terminus/eternal/duncan-hall/place/DormRoom', {
    coords: { x: 0, y: 0, z: 0 },
    shortDescription: 'dorm room',
    // Fixtures as data — the spine's seedBornWith lays these down once.
    props: FIXTURES,
  });
  add(DormWarren.CORRIDOR_TEMPLATE, '/world/terminus/eternal/duncan-hall/place/Corridor', {
    shortDescription: 'a dorm corridor',
  });
  // The lobby stand-in — a Corridor-class exitable container (the real lobby
  // is a Location needing its zone; the stair wiring only needs an
  // Exitable container here).
  add(DormWarren.LOBBY_PATH, '/world/terminus/eternal/duncan-hall/place/Corridor', {
    shortDescription: 'the lobby',
  });
  add(FIXTURES[0]!, '/platform/thing/Furniture', {
    shortDescription: 'a narrow bed',
  });
  add(FIXTURES[1]!, '/world/terminus/eternal/duncan-hall/thing/Desk', {
    shortDescription: 'a plain desk',
  });
  add(FIXTURES[2]!, '/platform/thing/Chest', {
    shortDescription: 'a footlocker',
  });
  add('/platform/thing/issued/Key', '/platform/thing/Key', { shortDescription: 'a key' });
}

/** Seed a unit parcel row directly (a provisioned unit). */
function seedUnit(floor: number, pos: number): string {
  const extent = `${DORMS}/f${floor}-r${pos}`;
  col('parcels').push({
    _id: `p-${++idCounter}`,
    extent,
    zonePath: extent,
    owner: { kind: 'group', path: '/world/terminus/groups/terminus' },
    parentParcel: DORMS,
    grants: [],
    allowance: null,
  });
  return extent;
}

function installStore(): void {
  store = new Map();
  idCounter = 0;
  seedDomain();
  // The dorms parent parcel.
  col('parcels').push({
    _id: `p-${++idCounter}`,
    extent: DORMS,
    zonePath: DORMS,
    owner: { kind: 'group', path: '/world/terminus/groups/terminus' },
    parentParcel: null,
    grants: [],
    allowance: null,
  });

  const save = vi.fn(async (collection: string, doc: Doc) => {
    const arr = col(collection);
    if (doc._id) {
      const idx = arr.findIndex((d) => d._id === doc._id);
      if (idx >= 0) arr[idx] = { ...doc };
      else arr.push({ ...doc });
      return doc._id;
    }
    const id = String(++idCounter);
    arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(async (collection: string, query: Record<string, unknown>) => {
    const arr = col(collection);
    const keys = Object.keys(query);
    if (keys.length === 0) return arr.slice();
    return arr.filter((d) =>
      keys.every((k) => {
        const stored = d[k];
        const wanted = query[k];
        if (Array.isArray(stored)) return stored.includes(wanted);
        return stored === wanted;
      }),
    );
  });
  const findById = vi.fn(
    async (collection: string, id: string) =>
      col(collection).find((d) => d._id === id) ?? null,
  );
  const del = vi.fn(async (collection: string, id: string) => {
    const arr = col(collection);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr.splice(idx, 1);
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
    findById,
    delete: del,
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  // Thing-based fixtures carry marshalled Quantity fields (mass, …) — seed
  // the marshaller singletons + a no-op preload resolver.
  installV1QuantityMarshallers();
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
}

async function bootRegistries(): Promise<void> {
  const groups = makeStuffAtPath(() => new GroupRegistry(), '/platform/idea/registry/GroupRegistry');
  await groups.onCreate();
  const parcels = makeStuffAtPath(() => new ParcelRegistry(), '/platform/idea/registry/ParcelRegistry');
  await parcels.onCreate();
}

async function warren(): Promise<DormWarren> {
  const w = await StuffApi.singleton<DormWarren>(DormWarren.WARREN_PATH);
  return w;
}

/** A countable occupant (HasInteractive + Containable). */
class Occupant extends HasInteractiveMixin(ContainableMixin(Idea)) {
  protected handleMessage(): void {}
  protected handleEnvelope(): void {}
}
function occupant(): Occupant {
  return makeStuffAtPath(() => new Occupant(), `/obj/occ-${++idCounter}`);
}

function reset(): void {
  vi.restoreAllMocks();
  ParcelApi._resetRegistryRefForReload();
  StuffApi.clearAll();
}

const snapshots = () => col('holder_snapshots');
const fixtureLabels = (room: Stuff & Container) =>
  room
    .getContents()
    .map((c) => (c as unknown as { getShortDescription?: () => string }).getShortDescription?.())
    .filter(Boolean)
    .sort();

// Real rows, as `DormHouseplant` beside it: past five seconds on a busy box.
vi.setConfig({ testTimeout: 30_000 });

describe('DormWarren — D1 on real content', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('two rooms, one template, distinct parcel-keyed records + restored fixtures', async () => {
    const k1 = seedUnit(1, 1);
    const k2 = seedUnit(1, 2);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();

    const a = await w.admit(k1);
    const b = await w.admit(k2);
    expect(a).not.toBe(b);
    expect(a).toBeInstanceOf(DormRoom);

    // Fixtures seeded imperatively on the no-record branch.
    expect(fixtureLabels(a)).toEqual(['a footlocker', 'a narrow bed', 'a plain desk']);

    // Two distinct D1 records, one scope, distinct owners (each unit's
    // room, keyed under its unit — zone-instancing D5).
    const recs = snapshots().filter((s) => s.scope === DormRoom.SCOPE);
    expect(recs).toHaveLength(2);
    expect(recs.map((s) => s.owner).sort()).toEqual([`${k1}/room`, `${k2}/room`].sort());

    // Evict both; re-admit k1 → materializes the same three fixtures.
    await w.dropUnit(k1);
    await w.dropUnit(k2);
    const reborn = await w.admit(k1);
    expect(reborn).not.toBe(a);
    expect(fixtureLabels(reborn)).toEqual([
      'a footlocker',
      'a narrow bed',
      'a plain desk',
    ]);
    // Drift guard: the fixtures are the real classes.
    const kinds = reborn.getContents().map((c) => c.constructor);
    expect(kinds).toContain(Furniture);
    expect(kinds).toContain(Desk);
    expect(kinds).toContain(Chest);
  });
});

describe('DormWarren — dormancy reap', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('an empty room captures + reaps on reconcile; re-admit re-materializes', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();

    const room = await w.admit(k1);
    // Occupy then leave → the room is empty.
    const occ = occupant();
    ContainmentApi.move(occ, room);
    ContainmentApi.move(occ, room); // idempotent-ish; ensure it's in
    StuffApi.destruct(occ as unknown as Stuff); // leaves → empty

    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    expect(room.isDestroyed()).toBe(true); // reaped

    const reborn = await w.admit(k1);
    expect(reborn.isDestroyed()).toBe(false);
    expect(fixtureLabels(reborn)).toHaveLength(3);
  });
});

describe('DormWarren — waking in your own room (#303)', () => {
  type Ways = { getExit(d: string): Exit | undefined };
  const wayOut = (room: Stuff): Exit => (room as unknown as Ways).getExit('out')!;

  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('⭐ waits for the room alone: its way out and its door are there before the corridor or the lobby is', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    // The lobby takes for ever to stand, and the corridor's stairs lead to it.
    let open!: () => void;
    const held = new Promise<void>((r) => (open = r));
    const singleton = StuffApi.singleton.bind(StuffApi);
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string, ...rest: unknown[]) => {
      if (path === DormWarren.LOBBY_PATH) await held;
      return (singleton as (...a: unknown[]) => unknown)(path, ...rest);
    }) as never);

    const w = await warren();
    const room = await w.admit(k1);
    expect(fixtureLabels(room)).toHaveLength(3);
    const out = wayOut(room);
    expect(out.getBoundary()).not.toBeNull();
    // Taking it before the corridor stands waits for the corridor then.
    let there: Stuff | null = null;
    const going = out.resolveDestination().then((c) => (there = c));
    await new Promise((r) => setTimeout(r, 20));
    expect(there === null).toBe(true);

    open();
    await going;
    await w.frontageStands();
    const corridor = w.corridorForUnit(k1)!;
    expect(there === corridor).toBe(true);
    expect(out.peekDestination() === corridor).toBe(true);
    // One door, both sides of it.
    expect(w.doorFor(k1)!.getBoundary() === out.getBoundary()).toBe(true);
    const lobby = (corridor as unknown as Ways).getExit('down')!.getDestination();
    expect((lobby as unknown as Ways).getExit('up')).toBeDefined();
  });

  it('⭐ two people let into one unit at once go into one room', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    const [a, b] = await Promise.all([w.admit(k1), w.admit(k1)]);
    expect(a === b).toBe(true);
  });

  it('⭐ two people waking on one floor at once share its corridor, and each unit has its one door', async () => {
    const keys = [seedUnit(1, 1), seedUnit(1, 2)];
    await bootRegistries();
    const w = await warren();
    const rooms = await Promise.all(keys.map((k) => w.admit(k)));
    const halls = await Promise.all(rooms.map((r) => wayOut(r).resolveDestination()));
    expect(halls[0] === halls[1]).toBe(true);
    for (const [i, k] of keys.entries()) {
      expect(w.doorFor(k)!.getBoundary() === wayOut(rooms[i]!).getBoundary()).toBe(true);
    }
  });
});

describe('DormWarren — floor reconstitution + reachability', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('ensureFloor builds the corridor + the unit door; reachability is sync', async () => {
    const k1 = seedUnit(1, 3);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();

    expect(w.floorReachable(1)).toBe(true);
    expect(w.floorReachable(2)).toBe(false);

    const corridor = await w.ensureFloor(1);
    expect(corridor).toBeInstanceOf(Corridor);
    expect(MixinApi.isExitable(corridor!)).toBe(true);
    // The unit's DormDoor is on the corridor (direction unit-<pos>).
    const door = w.doorFor(k1);
    expect(door).not.toBeNull();
    expect((corridor as unknown as { getExit(d: string): unknown }).getExit('unit-3')).toBeDefined();
    // The stairwell: down to the lobby, up is a FloorStairExit.
    expect((corridor as unknown as { getExit(d: string): unknown }).getExit('down')).toBeDefined();
    expect((corridor as unknown as { getExit(d: string): unknown }).getExit('up')).toBeDefined();

    // Floor 2 is unreachable → ensureFloor(2) refuses.
    expect(await w.ensureFloor(2)).toBeNull();
  });
});

describe('DormWarren — the DormDoor key gate', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('opens for whoever holds a matching key; blocks the keyless; re-key kills the old key', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();

    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    iris.setPlayerId('iris');
    const bob = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/bob'));
    bob.setPlayerId('bob');

    // No keyway yet → the door is locked → nobody passes.
    await w.refreshProvisioned();
    await w.ensureFloor(1);
    const door = w.doorFor(k1)!;
    expect(door).not.toBeNull();
    expect((await door.canTraverse(iris as unknown as never)).ok).toBe(false);

    // Key the lock + issue iris a (physical) key → she presents it and passes;
    // bob holds no key and is blocked. Possession, not identity.
    await ParcelApi.setKeyway(k1, 'kw-1');
    await w.refreshProvisioned();
    await new Lock('kw-1', 'pin-tumbler').issueKeyTo(iris);
    expect(w.keywayOf(k1)).toBe('kw-1');
    expect((await door.canTraverse(iris as unknown as never)).ok).toBe(true);
    expect((await door.canTraverse(bob as unknown as never)).ok).toBe(false);

    // Re-key (a new keyway) → iris's old key is dead metal until she's re-issued.
    await ParcelApi.setKeyway(k1, 'kw-2');
    await w.refreshProvisioned();
    expect((await door.canTraverse(iris as unknown as never)).ok).toBe(false);
  });

  it("a master key (the super's ring) opens any dorm door", async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await ParcelApi.setKeyway(k1, 'kw-whatever');
    await w.refreshProvisioned();
    await w.ensureFloor(1);
    const door = w.doorFor(k1)!;

    const sam = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/sam'));
    sam.setPlayerId('sam');
    // No unit key, but a pin-tumbler master → opens regardless of the keyway.
    await new Lock('', 'pin-tumbler').issueMasterKeyTo(sam);
    expect((await door.canTraverse(sam as unknown as never)).ok).toBe(true);
  });
});
