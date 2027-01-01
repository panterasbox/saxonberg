/**
 * HoldingWarren — the holding as a warren one level down (residences
 * D16 / wave 4): whole-holding wake over `(scope = row, key =
 * extent/leaf)` records, the locked front-door edge, whole-holding
 * dormancy (never room-by-room), the shell condition clock honest
 * across restarts, and the parcel surface's plural read.
 *
 * Synthetic fixture rows against an in-memory store (the DormWarren
 * harness shape).
 */

import '@saxonberg/server/test-bootstrap';
import { withSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { KERNEL_CONTENT_ROWS } from '@saxonberg/server/test-bootstrap';
import { withHands } from '@saxonberg/server/mud/lib/slot/__tests__/carrying-fixture';
import { Lock } from "@saxonberg/server/mud/lib/lock/Lock";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import HoldingBuilding from '../idea/HoldingBuilding';
import type Place from '@saxonberg/server/mud/lib/stuff/Place';
import HoldingWarren from '../idea/HoldingWarren';
import HouseholdersKit from '../thing/HouseholdersKit';
import MaintainController from '../idea/cmd/crafting/MaintainController';
import FrontDoorExit from '../idea/FrontDoorExit';
import type Exit from '@saxonberg/server/mud/lib/boundary/Exit';
import { CirculationWarren } from '@saxonberg/server/mud/lib/place/CirculationWarren';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import PersistentLocation from '@saxonberg/server/mud/platform/place/PersistentLocation';
import Thing from '@saxonberg/server/mud/platform/thing/Thing';
import Avatar from '@saxonberg/server/mud/platform/agent/PrimaryAvatar';
import ParcelRegistry from '@saxonberg/server/mud/platform/idea/registry/ParcelRegistry';
import LocationGraphRegistry from '@saxonberg/server/mud/platform/idea/registry/LocationGraphRegistry';
import GroupRegistry from '@saxonberg/server/mud/platform/idea/registry/GroupRegistry';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import { Document } from '@saxonberg/server/mud/lib/persistence/Document';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { PersistableApi } from '@saxonberg/server/mud/api/persistable';
import { CommandApi, type CommandContext, type CommandModel } from '@saxonberg/server/mud/api/command';
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import Tool from '@saxonberg/server/mud/platform/thing/Tool';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { Exitable } from '@saxonberg/server/mud/lib/boundary/Exitable';
import { PersistenceManager } from '@saxonberg/server/mud/lib/persistence/__tests__/backend-store';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { BoundaryApi } from '@saxonberg/server/mud/api/boundary';
import { NavigationApi } from '@saxonberg/server/mud/api/navigation';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

type MemberStuff = Stuff & Container;

interface Doc extends Record<string, unknown> {
  _id?: string;
}

const PH = TemplateApplier.templatePath;
const PARENT = '/world/prog-test/lots';
const WARREN_PATH = '/world/prog-test/holder';
const PROGRAMME = '/world/prog-test/house-programme';
const ROOM_A = '/world/prog-test/house/home/hall';
const ROOM_B = '/world/prog-test/house/home/bedroom';
const ROOM_C = '/world/prog-test/house/porch';
const ROOM_D = '/world/prog-test/house/shed';
const STREET = '/world/prog-test/lane';
const LOT1 = `${PARENT}/lot-1`;

/** The generic institution the programme hangs off (a PlatWarren stand-in). */
class TestInstitution extends SingletonMixin(
  CirculationWarren,
) {
  static _mixinName = 'ProgTestInstitution';
  protected async standUpHolding(key: string): Promise<MemberStuff> {
    const programme = await StuffApi.clone<MemberStuff>(PROGRAMME);
    this.addMember(programme);
    const { PersistableApi } = await import(
      '@saxonberg/server/mud/api/persistable'
    );
    await PersistableApi.restoreOrSeed(programme, key);
    await (programme as unknown as { wake(): Promise<void> }).wake();
    return programme;
  }
  protected circulationTemplateFor(): string | null {
    return null; // authored street only
  }
  protected async wireCirculationNode(): Promise<void> {}
  protected async entryEdgeFor(): Promise<null> {
    return null;
  }
  protected async createMember(): Promise<MemberStuff> {
    throw new Error('unused');
  }
  public async admitArrival(): Promise<void> {}
  protected attachmentFor(): { direction: string } {
    return { direction: 'out' };
  }
  protected async wireHostFixtures(): Promise<void> {}
  protected async unwireHostFixtures(): Promise<void> {}
  protected override async wireHubExit(): Promise<void> {}
  /** The door a real institution hangs in its entry edge (boundary D6). */
  public async hangFrontDoorOn(key: string, edge: Exit): Promise<void> {
    await this.hangEntryDoor(key, '/system/residence/thing/boundaries/keyed-door', edge);
  }
}

let store: Map<string, Doc[]>;
let idCounter = 0;

function col(name: string): Doc[] {
  let arr = store.get(name);
  if (!arr) {
    arr = [];
    store.set(name, arr);
  }
  return arr;
}

function seedDomain(): void {
  const domain = col('content');
  const add = (path: string, cls: string, data: Record<string, unknown> = {}) =>
    domain.push({ _id: `d-${++idCounter}`, path, class: cls, data });
  domain.push({ _id: `d-${++idCounter}`, path: PH, class: PH, data: {} });
  // ⭐ The engine's own rows: every exit is a clone of a kind row
  // and a boundary's anchors are clones too.
  for (const row of KERNEL_CONTENT_ROWS) {
    domain.push({ _id: `d-${++idCounter}`, ...row });
  }
  add('/system/residence/idea/exits/upstairs', '/system/residence/idea/UpstairsExit');
  add('/system/residence/idea/exits/way-out', '/system/residence/idea/CirculationExit');
  add('/system/residence/idea/holding-building', '/system/residence/idea/HoldingBuilding', {
    shortDescription: 'house',
    keywords: ['house'],
  });
  add('/system/residence/idea/exits/front-door', '/system/residence/idea/FrontDoorExit');
  add('/system/residence/idea/exits/lot-gate', '/system/residence/idea/LotGateExit');
  add('/system/residence/idea/exits/keyed-door', '/platform/idea/Exit');
  // The doors the warrens hang (boundary build, D6).
  add('/system/residence/thing/boundaries/keyed-door', '/platform/thing/Door', { shortDescription: 'door', keywords: ['door'], locked: true, closesBehind: true });
  add('/system/residence/thing/boundaries/lot-gate', '/platform/thing/Door', { shortDescription: 'gate', keywords: ['gate'], open: true });

  add(WARREN_PATH, WARREN_PATH.replace('/holder', '/TestInstitution'));
  // ⭐ The house's PLAN is the programme row's own (harbors review 3;
  // 2026-11-03 — no blueprint row): ordinary rows under an extent, and the
  // way in. ⭐ Its buildings are AUTHORED: the house (first, the main one)
  // over `house/home/`, and the shed over its one room. The porch lies
  // under neither — open ground, whatever its air.
  add(PROGRAMME, '/system/residence/idea/HoldingWarren', {
    extent: '/world/prog-test/house',
    entrance: ROOM_A,
    buildings: ['/world/prog-test/house-building', '/world/prog-test/shed-building'],
    upkeepTerm: 'owner-all',
    // ⭐ Each holding's copy is a zone of its own, named by its parcel
    // extent (zone-instancing D1).
    zoneNaming: 'key',
    joins: 'parcel',
  });
  add('/world/prog-test/house-building', '/system/residence/idea/HoldingBuilding', {
    shortDescription: 'house',
    keywords: ['house'],
    extent: '/world/prog-test/house/home',
    entrance: ROOM_A,
  });
  add('/world/prog-test/shed-building', '/system/residence/idea/HoldingBuilding', {
    shortDescription: 'shed',
    keywords: ['shed', 'building'],
    extent: ROOM_D,
    entrance: ROOM_D,
  });
  // The plan's own zone — COPIED: each holding's rooms stand in its own
  // copy, minted at the holding's extent — and the lots' zone, which the
  // copies are filed under.
  add('/world/prog-test/house', '/platform/idea/zone/MintedZone', { name: 'the house', cellSize: 6, mintedBy: PROGRAMME });
  // ⭐ The lots stand in a district whose address its zone states, and which
  // is not the path the rows are filed under.
  add(PARENT, '/platform/idea/zone/CartesianZone', { name: 'the lots', cellSize: 4, _address: 'prog-hill' });
  add(ROOM_A, '/platform/place/PersistentLocation', {
    shortDescription: 'the hall',
    coords: { x: 0, y: 0, z: 0 },
    props: ['/world/prog-test/coatrack'],
    exits: { north: { destination: ROOM_B }, east: { destination: ROOM_C } },
  });
  add(ROOM_B, '/platform/place/PersistentLocation', {
    shortDescription: 'a bedroom',
    coords: { x: 0, y: 1, z: 0 },
    exits: { south: { destination: ROOM_A } },
  });
  // A PLAIN room: keeps nothing, so has no record (tracts build review).
  add(ROOM_C, '/platform/place/Location', {
    shortDescription: 'a porch',
    coords: { x: 1, y: 0, z: 0 },
    // Open to the sky — but that is not why it is no building's: no
    // building the programme names has it under its extent.
    enclosure: 'none',
    roof: 'none',
    exits: { west: { destination: ROOM_A }, north: { destination: ROOM_D } },
  });
  // ⭐ A building of its own (paint review), across the open porch.
  // (A room that knows its warren — a plain Location does not, so no
  // place could ask it which building it is in.)
  add(ROOM_D, '/platform/place/PersistentLocation', {
    shortDescription: 'a shed',
    coords: { x: 1, y: 1, z: 0 },
    exits: { south: { destination: ROOM_C } },
  });
  add('/world/prog-test/coatrack', '/platform/thing/Thing', {
    shortDescription: 'a coat rack',
  });
  add(STREET, '/platform/place/PersistentLocation', {
    shortDescription: 'the lane',
  });
  add('/platform/thing/issued/Key', '/platform/thing/Key', { shortDescription: 'a key' });
}

function installStore(): void {
  store = new Map();
  idCounter = 0;
  seedDomain();
  col('parcels').push({
    _id: `p-${++idCounter}`,
    extent: PARENT,
    zonePath: PARENT,
    owner: { kind: 'group', path: '/test/groups/prog-test' },
    parentParcel: null,
    grants: [],
    allowance: null,
  });
  const save = vi.fn(async (c: string, doc: Doc) => {
    const arr = col(c);
    if (doc._id) {
      const i = arr.findIndex((d) => d._id === doc._id);
      if (i >= 0) arr[i] = { ...doc };
      else arr.push({ ...doc });
      return doc._id;
    }
    const id = String(++idCounter);
    arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(async (c: string, q: Record<string, unknown>) => {
    const arr = col(c);
    const keys = Object.keys(q);
    if (keys.length === 0) return arr.slice();
    return arr.filter((d) =>
      keys.every((k) => {
        const stored = d[k];
        const want = q[k];
        if (want !== null && typeof want === 'object' && '$regex' in (want as object)) {
          return typeof stored === 'string' && new RegExp(String((want as { $regex: string }).$regex)).test(stored);
        }
        if (Array.isArray(stored)) return stored.includes(want);
        return stored === want;
      }),
    );
  });
  const findById = vi.fn(
    async (c: string, id: string) => col(c).find((d) => d._id === id) ?? null,
  );
  const del = vi.fn(async (c: string, id: string) => {
    const arr = col(c);
    const i = arr.findIndex((d) => d._id === id);
    if (i >= 0) arr.splice(i, 1);
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
    findById,
    delete: del,
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  installV1QuantityMarshallers();
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
}

function seedLot(): void {
  col('parcels').push({
    _id: `p-${++idCounter}`,
    extent: LOT1,
    zonePath: LOT1,
    owner: { kind: 'player', templatePath: '/platform/agent/Avatar/iris' },
    parentParcel: PARENT,
    grants: [],
    allowance: null,
  });
}

async function bootRegistries(): Promise<void> {
  const groups = makeStuffAtPath(() => new GroupRegistry(), '/platform/idea/registry/GroupRegistry');
  await groups.onCreate();
  const parcels = makeStuffAtPath(
    () => new ParcelRegistry(),
    '/platform/idea/registry/ParcelRegistry',
  );
  await parcels.onCreate();
}

async function institution(): Promise<TestInstitution> {
  const w = makeStuffAtPath(() => new TestInstitution(), WARREN_PATH);
  w.setParentExtent(PARENT);
  await w.refreshProvisioned();
  return w;
}

function snapshots(): Doc[] {
  return col('holder_snapshots');
}

function reset(): void {
  vi.restoreAllMocks();
  ParcelApi._resetRegistryRefForReload();
  StuffApi.clearAll();
}

// The institution's class resolves by a path the store can't map — stub
// the clone ONLY for the institution row? No: TestInstitution is minted
// via makeStuffAtPath, and the programme/rooms clone through the real
// pipeline (their classes are real pack/kernel classes).

describe('the residential programme (D16)', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('⭐ wakes whole: keyed rooms from real rows, wired, addressed', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    const entry = await w.admit(LOT1);

    // The entry is the hall (floorplan `entry: true`), a keyed instance
    // of the REAL row — templatePath resolves to the row (D17), the
    // instance identity is the (scope, key) pair.
    expect(entry).toBeInstanceOf(PersistentLocation);
    expect(entry.getTemplatePath()).toBe(ROOM_A);
    expect(
      (entry as unknown as { getPersistenceKey(): string }).getPersistenceKey(),
    ).toBe(`${LOT1}/hall`);
    // Born-with fixture landed once.
    expect(
      entry.getContents().some((c) => c instanceof Thing),
    ).toBe(true);
    // Wired: hall → bedroom, and back.
    const hallEx = entry as unknown as Exitable;
    expect(hallEx.getExit('north')).toBeDefined();
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    const bedroom = holding.roomForLeaf('bedroom')!;
    expect(bedroom.getTemplatePath()).toBe(ROOM_B);
    expect((bedroom as unknown as Exitable).getExit('south')).toBeDefined();
    // Addressed: the human per-place identity — where the lot stands, as its
    // zone states it, never the folders its rows are filed in.
    expect(
      MixinApi.isAddressable(bedroom) ? bedroom.getAddress() : null,
    ).toBe('prog-hill/lot-1/bedroom');
    // The upkeep term reads on the programme (D5).
    expect(holding.getUpkeepTerm()).toBe('owner-all');
  });

  it('⭐ a room that keeps nothing stands up with no record (persistence is the exception)', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    await w.admit(LOT1);
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    const porch = holding.roomForLeaf('porch')!;
    expect(porch.getTemplatePath()).toBe(ROOM_C);
    expect(MixinApi.isPersistable(porch)).toBe(false);
  });

  it('⭐ harbors review 2: a holding\'s room stood up by its key goes through its holding — never minted alone, never twice', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    // The seam a parked character re-enters a keyed room by, admitting the
    // holding (the location graph that finds the institution is not
    // standing in this unit world).
    const admit = vi.spyOn(CirculationWarren, 'admitFor').mockImplementation(async (key: string) => {
      await w.admit(LOT1);
      return (w.holdingFor(LOT1) as unknown as HoldingWarren).roomForKey(key);
    });
    const scan = vi.spyOn(StuffApi, 'findAllByTemplatePath');
    const bedroom = await PersistableApi.standUpKeyed(ROOM_B, `${LOT1}/bedroom`);
    expect(admit).toHaveBeenCalledWith(`${LOT1}/bedroom`);
    expect(scan).not.toHaveBeenCalled();
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    expect(bedroom).toBe(holding.roomForLeaf('bedroom'));
    // The holding woken again hands back that room: one bedroom, not two.
    await w.admit(LOT1);
    expect(holding.roomForLeaf('bedroom')).toBe(bedroom);
    scan.mockRestore();
    expect(StuffApi.findAllByTemplatePath(ROOM_B).filter((r) => !r.isDestroyed())).toHaveLength(1);
    // Standing, the pair is a lookup: the institution is not asked again.
    admit.mockClear();
    expect(await PersistableApi.standUpKeyed(ROOM_B, `${LOT1}/bedroom`)).toBe(bedroom);
    expect(admit).not.toHaveBeenCalled();
  });

  it('⭐⭐ lays its rooms out on the cells its plan rows author (B53, zone-instancing D9)', async () => {
    // Every place but the void has coordinates. A holding's rooms take
    // theirs from their plan rows: the hall at
    // (0,0,0), the bedroom north of it.
    seedLot();
    await bootRegistries();
    const w = await institution();
    const hall = await w.admit(LOT1);
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    const cell = (r: unknown) =>
      (r as { getCoordinates(): [number, number, number] }).getCoordinates();
    expect(cell(hall)).toEqual([0, 0, 0]);
    expect(cell(holding.roomForLeaf('bedroom'))).toEqual([0, 1, 0]);
  });

  it('⭐⭐ its rooms stand in the HOLDING\'s own zone — a copy of the plan\'s, named for the lot (zone-instancing)', async () => {
    // A room's size is its zone's cell. Each holding is a COPY of the
    // plan's zone row (6 m), minted at the holding's extent: its rooms
    // stand in it, never in the lots' 4 m zone and never in the row.
    seedLot();
    await bootRegistries();
    const w = await institution();
    const hall = await w.admit(LOT1);
    expect(hall).toBeInstanceOf(PersistentLocation);
    expect(hall.getTemplatePath()).toBe(ROOM_A);
    const zone = hall.getZone()!;
    expect(zone.getTemplatePath()).toBe('/world/prog-test/house');
    expect(zone.getIdentityPath()).toBe(LOT1);
    // ⭐ navigation-server D2 on zone instancing: a map claim names the COPY's
    // zone — house A and house B are two places on a map, never the row's one.
    const subject = (hall as unknown as { mapSubject(): { at: { zone?: string } } | null }).mapSubject();
    expect(subject?.at.zone).toBe(LOT1);
    expect((hall as unknown as PersistentLocation).getSizeScale()).toBe(36);
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    for (const leaf of ['bedroom', 'porch', 'shed']) {
      expect(holding.roomForLeaf(leaf)!.getZone()).toBe(zone);
    }
  });

  it('⭐ sleeps and wakes WHOLE — rooms + fixtures + placed goods together', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    const entry = await w.admit(LOT1);
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    const bedroom = holding.roomForLeaf('bedroom')!;

    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    iris.setPlayerId('iris');
    ContainmentApi.move(iris, bedroom);

    // Occupied (in the BEDROOM, not the entry): nothing reaps.
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    expect(entry.isDestroyed()).toBe(false);
    expect(bedroom.isDestroyed()).toBe(false);

    // Vacate → the WHOLE holding sleeps: both rooms captured + reaped
    // together (partial reap impossible by construction).
    StuffApi.destruct(iris as unknown as Stuff);
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    expect(entry.isDestroyed()).toBe(true);
    expect(bedroom.isDestroyed()).toBe(true);
    const owners = snapshots().map((s) => s.owner);
    expect(owners).toContain(`${LOT1}/hall`);
    expect(owners).toContain(`${LOT1}/bedroom`);
    expect(owners).toContain(LOT1); // the programme's own record

    // Re-admit → the same keyed state.
    const reborn = await w.admit(LOT1);
    expect(reborn.isDestroyed()).toBe(false);
    expect(reborn.getTemplatePath()).toBe(ROOM_A);
    expect(
      reborn.getContents().some((c) => c instanceof Thing),
    ).toBe(true);
  });

  it('⭐ the front door refuses the keyless and admits a presented key', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    const street = await StuffApi.singleton<MemberStuff>(STREET);

    // The constructor arguments became a `configure` step (the exit is
    // a clone of `/system/residence/idea/exits/front-door` now). ⭐ The
    // lock is the DOOR the institution hangs in it (boundary build, D6).
    const door = await StuffApi.clone<FrontDoorExit>(
      '/system/residence/idea/exits/front-door',
    );
    door.configureFrontDoor(w, LOT1);
    await w.hangFrontDoorOn(LOT1, door as unknown as Exit);
    expect(w.entryDoorOf(LOT1)).not.toBeNull();

    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    iris.setPlayerId('iris');

    // No keyway on the lot → locked to everyone.
    expect((await door.canTraverse(iris as never)).ok).toBe(false);

    await ParcelApi.setKeyway(LOT1, 'kw-77');
    await w.refreshProvisioned();
    // Keyless still refused; a presented key admits.
    const bob = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/bob'));
    bob.setPlayerId('bob');
    await new Lock('kw-77', 'pin-tumbler').issueKeyTo(iris);
    expect((await door.canTraverse(iris as never)).ok).toBe(true);
    expect((await door.canTraverse(bob as never)).ok).toBe(false);

    // Traversal materializes the holding and lands in the ENTRY room.
    const dest = await door.resolveDestination();
    expect(dest.getTemplatePath()).toBe(ROOM_A);
  });

  it('⭐ the holding stands its HOUSE up; a bare house wears, honest across restarts (paint D6/D13)', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    await w.admit(LOT1);
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    const house = holding.house()!;
    expect(house).not.toBeNull();
    expect(house.getExtent()).toBe(LOT1);

    const base = WorldClockApi.getNow().rawValue();
    const clock = vi.spyOn(WorldClockApi, 'getNow');
    clock.mockReturnValue(Quantity.of(base, 's'));
    expect(house.getConditionWord()).toBe('sound');

    // A house that starts bare wears from the day it is held:
    // 45 game-days = the shipped daysToWorn default → half gone.
    clock.mockReturnValue(Quantity.of(base + 45 * 86_400, 's'));
    expect(house.getCondition()).toBeCloseTo(0.5, 2);
    expect(house.getConditionWord()).toBe('worn');
    expect(house.weatherCause()).toMatch(/paint has gone/i);

    // "Restart": capture, tear down, re-admit → the decline SURVIVED
    // (the house persists under the holding's key), and keeps declining.
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    await w.admit(LOT1);
    const holding2 = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    const house2 = holding2.house()!;
    expect(house2.getCondition()).toBeLessThanOrEqual(0.51);

    // The maintenance restore (P10) — the fabric, not the coat.
    house2.setCondition(1);
    expect(house2.getConditionWord()).toBe('sound');
    clock.mockRestore();
  });

  it('⭐ a holding has the buildings its programme NAMES; ground under none is no building', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    await w.admit(LOT1);
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    const all = holding.standingBuildings();
    expect(all).toHaveLength(2);
    const [house, shed] = all as [HoldingBuilding, HoldingBuilding];
    const hall = holding.roomForLeaf('hall')!;
    const bedroom = holding.roomForLeaf('bedroom')!;
    const porch = holding.roomForLeaf('porch')!;
    const shedRoom = holding.roomForLeaf('shed')!;
    expect(holding.house()).toBe(house);
    // The hall and the bedroom lie under the house's extent: one building.
    expect(house.hasRoom(hall)).toBe(true);
    expect(house.hasRoom(bedroom)).toBe(true);
    expect(house.hasRoom(porch)).toBe(false);
    expect(house.hasRoom(shedRoom)).toBe(false);
    expect(shed.hasRoom(shedRoom)).toBe(true);
    // By path, only the main building answers, and only at the extent.
    expect(house.hasMember(LOT1)).toBe(true);
    expect(shed.hasMember(LOT1)).toBe(false);
    expect(shed.getPresentation()).toMatch(/shed/);
    // ⭐ A room asks its warren which building it is in — no path names it.
    expect((shedRoom as unknown as Place).structureNow()).toBe(shed);
    expect((bedroom as unknown as Place).structureNow()).toBe(house);
    expect((hall as unknown as Place).structureNow()).toBe(house);
    expect((porch as unknown as Place).structureNow()).toBeNull();
    expect(holding.buildingOf(porch)).toBeNull();
    // Each keeps its own condition.
    shed.setCondition(0.3);
    expect(shed.getConditionWord()).toBe('badly worn');
    expect(house.getConditionWord()).toBe('sound');
  });

  it('heldUnitsOf returns every rung (lease + lease)', async () => {
    await bootRegistries();
    col('parcels').push(
      {
        _id: `p-${++idCounter}`,
        extent: `${PARENT}/lot-2`,
        zonePath: `${PARENT}/lot-2`,
        owner: { kind: 'group', path: '/test/groups/prog-test' },
        parentParcel: PARENT,
        grants: [],
        allowance: null,
      },
      {
        _id: `p-${++idCounter}`,
        extent: `${PARENT}/lot-3`,
        zonePath: `${PARENT}/lot-3`,
        owner: { kind: 'group', path: '/test/groups/prog-test' },
        parentParcel: PARENT,
        grants: [],
        allowance: null,
      },
    );
    await ParcelApi.rebuildCoverageIndex();
    await ParcelApi.grantUse(`${PARENT}/lot-2`, '/platform/agent/Avatar/iris', null);
    await ParcelApi.grantUse(`${PARENT}/lot-3`, '/platform/agent/Avatar/iris', null);

    const all = await ParcelApi.heldUnitsOf('/platform/agent/Avatar/iris');
    expect(all.map((r) => r.getExtent()).sort()).toEqual([
      `${PARENT}/lot-2`,
      `${PARENT}/lot-3`,
    ]);
    // The scoped singular.
    expect(
      (await ParcelApi.heldUnitOf('/platform/agent/Avatar/iris', PARENT))?.getExtent(),
    ).toBeTruthy();
    expect(
      await ParcelApi.heldUnitOf('/platform/agent/Avatar/iris', '/world/elsewhere'),
    ).toBeNull();
  });
});

/**
 * The maintenance act (residences D4/D5) — the other half of the
 * weathering clock.
 *
 * A shell decays on game time with no scheduler; `maintain` is what
 * reverses it, and it costs a tool, some wear on the tool, and
 * somebody's attention. The tenure TERM says who owes it; the verb
 * refuses nobody, which is the deliberate split.
 */
describe('the maintenance act (D4/D5)', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  /** Wear a holding's shell down to `worn` and hand back the pieces. */
  async function wornHolding(): Promise<{
    holding: HoldingWarren;
    hall: MemberStuff;
    clock: ReturnType<typeof vi.spyOn>;
  }> {
    seedLot();
    await bootRegistries();
    const w = await institution();
    const hall = await w.admit(LOT1);
    const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
    const base = WorldClockApi.getNow().rawValue();
    const clock = vi.spyOn(WorldClockApi, 'getNow');
    clock.mockReturnValue(Quantity.of(base, 's'));
    holding.house()!.getCondition();
    clock.mockReturnValue(Quantity.of(base + 45 * 86_400, 's'));
    expect(holding.house()!.getConditionWord()).toBe('worn');
    return { holding, hall, clock };
  }

  function kit(): HouseholdersKit {
    const k = makeStuffAtPath(
      () => new HouseholdersKit(),
      '/system/residence/thing/householders-kit',
    );
    k.setCapabilities([{ kind: 'upkeep', rate: 1 }]);
    return k;
  }

  async function maintain(
    actor: Stuff,
    room: Stuff | null,
    target?: Stuff,
  ): Promise<CommandContext> {
    const ctx = CommandApi.createCommandContext({
      commandGiver: actor as never,
      location: room as never,
      commandText: 'maintain',
      executionId: 'test',
      commandId: 'test',
      verb: 'maintain',
      command: CommandDefinition.fromYaml(
        'verbs: [maintain]\ncontroller: NoopController\ndescription: stub\n',
        '<test>',
      ),
    });
    const controller = makeStuffAtPath(
      () => new MaintainController(),
      '/system/residence/idea/cmd/crafting/MaintainController',
    );
    // ⚠ Stand in for the BINDER: `maintain`'s `kit` is a declared arg
    // defaulting to `~reachable:[capability.upkeep]`, so the binder finds
    // the kit and the controller reads it. A hand-built model skips the
    // binder and must carry what the view would have put there.
    const held =
      (actor as unknown as { getContents?(): unknown[] }).getContents?.() ?? [];
    const kit = held.find((i) => {
      const t = i as { hasCapability?(c: string): boolean };
      return typeof t.hasCapability === 'function' && t.hasCapability('upkeep');
    });
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(
      {
        ...(kit === undefined ? {} : { kit: { stuff: kit, raw: 'kit' } }),
        ...(target === undefined ? {} : { target: { stuff: target, raw: 'target' } }),
      } as CommandModel,
      ctx,
    ));
    return ctx;
  }

  const reasons = (ctx: CommandContext): string[] =>
    ctx
      .getNotes()
      .filter((n) => n.kind === 'controller-rejected')
      .map((n) => (n as { reason: string }).reason);

  it('⭐ restores a worn shell to sound, and wears the kit doing it', async () => {
    const { holding, hall } = await wornHolding();
    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    ContainmentApi.move(iris as unknown as Stuff & Containable, hall);
    const k = kit();
    ContainmentApi.move(
      k as unknown as Stuff & Containable,
      iris as unknown as Stuff & Container,
    );
    const before = k.getCondition();

    const ctx = await maintain(iris as unknown as Stuff, hall as unknown as Stuff);
    expect(reasons(ctx)).toEqual([]);
    expect(holding.house()!.getConditionWord()).toBe('sound');
    // Law 2: the tool wears with USE. That is the recurring cost of
    // upkeep, and the whole economic content of the act.
    expect(k.getCondition()).toBeLessThan(before);
  });

  it('⭐ a house credits no Discipline — keeping one is nobody\'s yet (harbors P24)', async () => {
    const { holding, hall } = await wornHolding();
    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    ContainmentApi.move(iris as unknown as Stuff & Containable, hall);
    ContainmentApi.move(
      kit() as unknown as Stuff & Containable,
      iris as unknown as Stuff & Container,
    );
    const credit = vi.fn(async () => undefined);
    vi.spyOn(MixinApi, 'isAdvancing').mockReturnValue(true);
    (iris as unknown as { creditDeed: unknown }).creditDeed = credit;
    await maintain(iris as unknown as Stuff, hall as unknown as Stuff);
    expect(holding.house()!.getConditionWord()).toBe('sound');
    expect(credit).not.toHaveBeenCalled();
  });

  it('⭐ a named thing that is not a building is refused as such (paint B33)', async () => {
    const { hall } = await wornHolding();
    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    ContainmentApi.move(iris as unknown as Stuff & Containable, hall);
    const notABuilding = makeStuffAtPath(() => new Tool(), '/world/prog-test/oar');
    const ctx = await maintain(iris as unknown as Stuff, hall as unknown as Stuff, notABuilding as unknown as Stuff);
    expect(reasons(ctx)).toEqual(['not-a-building']);
  });

  it('refuses without a kit — the shell is untouched', async () => {
    const { holding, hall } = await wornHolding();
    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    ContainmentApi.move(iris as unknown as Stuff & Containable, hall);

    const ctx = await maintain(iris as unknown as Stuff, hall as unknown as Stuff);
    expect(reasons(ctx)).toContain('no-upkeep-tool');
    expect(holding.house()!.getConditionWord()).toBe('worn');
  });

  it('refuses where there is no holding to keep', async () => {
    seedLot();
    await bootRegistries();
    await institution();
    const street = await StuffApi.clone<MemberStuff>(STREET);
    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    ContainmentApi.move(iris as unknown as Stuff & Containable, street);
    ContainmentApi.move(
      kit() as unknown as Stuff & Containable,
      iris as unknown as Stuff & Container,
    );

    const ctx = await maintain(iris as unknown as Stuff, street as unknown as Stuff);
    expect(reasons(ctx)).toContain('nothing-to-maintain');
  });

  it('spares the kit when there is nothing to do', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    const hall = await w.admit(LOT1);
    const iris = withHands(makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/iris'));
    ContainmentApi.move(iris as unknown as Stuff & Containable, hall);
    const k = kit();
    ContainmentApi.move(
      k as unknown as Stuff & Containable,
      iris as unknown as Stuff & Container,
    );

    const ctx = await maintain(iris as unknown as Stuff, hall as unknown as Stuff);
    // ⭐ A sound fabric under no coat: the kit is spared, and the refusal
    // says the house wants PAINT, which is a brush's work (paint D13).
    expect(reasons(ctx)).toContain('coat-not-fabric');
    expect(k.getCondition()).toBe(1);
  });

  it('⭐ ANYBODY may do it — the term says who OWES, not who MAY', async () => {
    // The owner of record is iris; a passing stranger with a kit puts
    // her window frames right, and the world lets them. Refusing would
    // be modeling permission where the world models work.
    const { holding, hall } = await wornHolding();
    const stranger = withHands(makeStuffAtPath(
      () => new Avatar(),
      '/platform/agent/Avatar/passerby',
    ));
    ContainmentApi.move(stranger as unknown as Stuff & Containable, hall);
    ContainmentApi.move(
      kit() as unknown as Stuff & Containable,
      stranger as unknown as Stuff & Container,
    );

    const ctx = await maintain(stranger as unknown as Stuff, hall as unknown as Stuff);
    expect(reasons(ctx)).toEqual([]);
    expect(holding.house()!.getConditionWord()).toBe('sound');
  });

  it('⭐ interior goods show ZERO clock-wear over the same elapsed time (Law 2)', async () => {
    // The regression that keeps the two clocks apart: a SHELL weathers
    // on the passage of days; a GOOD wears only when you use it. If a
    // durable in the room ever loses condition to the calendar, the
    // economy's second law is broken and everything a player owns rots.
    const { holding, hall, clock } = await wornHolding();
    const tool = makeStuffAtPath(() => new Tool(), '/world/prog-test/spanner');
    ContainmentApi.move(tool as unknown as Stuff & Containable, hall);
    const before = tool.getCondition();

    const base = WorldClockApi.getNow().rawValue();
    clock.mockReturnValue(Quantity.of(base + 365 * 86_400, 's'));
    holding.house()!.getCondition();

    expect(holding.house()!.getConditionWord()).toBe('broken');
    expect(tool.getCondition()).toBe(before);
    clock.mockRestore();
  });

  it('the kit confers the verb — outward, to whoever holds it', async () => {
    const verbs = CommandApi.collectContributions(HouseholdersKit, 'environment')
      .map((d) => d.verbs)
      .flat();
    expect(verbs).toContain('maintain');
  });
});

describe('a holding is a copy — a zone of its own (zone-instancing A1)', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  const LOT2 = `${PARENT}/lot-2`;
  function seedLot2(): void {
    col('parcels').push({
      _id: `p-${++idCounter}`,
      extent: LOT2,
      zonePath: LOT2,
      owner: { kind: 'player', templatePath: '/platform/agent/Avatar/june' },
      parentParcel: PARENT,
      grants: [],
      allowance: null,
    });
  }
  const cell = (r: unknown) =>
    (r as { getCoordinates(): [number, number, number] }).getCoordinates();

  it('⭐ two holdings of one programme stand in two zones, each named for its extent', async () => {
    seedLot();
    seedLot2();
    await bootRegistries();
    const w = await institution();
    const hall1 = await w.admit(LOT1);
    const hall2 = await w.admit(LOT2);
    const z1 = hall1.getZone()!;
    const z2 = hall2.getZone()!;
    expect(z1).not.toBe(z2);
    expect(z1.getIdentityPath()).toBe(LOT1);
    expect(z2.getIdentityPath()).toBe(LOT2);
    // ⭐ The same cell in two grids: the plan's row claims one per copy.
    expect(cell(hall1)).toEqual([0, 0, 0]);
    expect(cell(hall2)).toEqual([0, 0, 0]);
  });

  it('⭐ a room reads its lot’s chain — never the folder the plan is filed in', async () => {
    seedLot();
    await bootRegistries();
    const lots = await StuffApi.singleton<Stuff>(PARENT);
    (lots as unknown as Record<string, unknown>).biome = 'the lots’';
    const w = await institution();
    const hall = await w.admit(LOT1);
    const zone = hall.getZone()!;
    expect(await zone.lookupField<string>('biome')).toBe('the lots’');
  });

  it('a mirrored copy is laid out reflected on its own grid', async () => {
    seedLot();
    await bootRegistries();
    const holding = await StuffApi.clone<HoldingWarren>(PROGRAMME);
    holding.setMirrorAxis('east-west');
    await PersistableApi.restoreOrSeed(holding, LOT1);
    await holding.wake();
    expect(cell(holding.roomForLeaf('hall'))).toEqual([0, 0, 0]);
    expect(cell(holding.roomForLeaf('bedroom'))).toEqual([0, 1, 0]);
    expect(cell(holding.roomForLeaf('porch'))).toEqual([-1, 0, 0]);
    expect(cell(holding.roomForLeaf('shed'))).toEqual([-1, 1, 0]);
    // …and the porch's way back to the hall is reflected with it.
    expect((holding.roomForLeaf('porch') as unknown as Exitable).getExit('east')).toBeDefined();
  });

  it('⭐ the copy’s zone sleeps with the holding and is minted again, under the same name, at the next wake', async () => {
    seedLot();
    await bootRegistries();
    const w = await institution();
    const hall = await w.admit(LOT1);
    const zone = hall.getZone()!;
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    expect(hall.isDestroyed()).toBe(true);
    expect(zone.isDestroyed()).toBe(true);
    expect(StuffApi.findByIdentityPath(LOT1).filter((s) => !s.isDestroyed())).toHaveLength(0);
    const reborn = await w.admit(LOT1);
    const again = reborn.getZone()!;
    expect(again).not.toBe(zone);
    expect(again.getIdentityPath()).toBe(LOT1);
  });

  it('refuses to mint a zone row that names another warren', async () => {
    seedLot();
    const house = col('content').find((d) => d.path === '/world/prog-test/house')!;
    (house.data as Record<string, unknown>).mintedBy = '/world/prog-test/elsewhere';
    await bootRegistries();
    const w = await institution();
    await expect(w.admit(LOT1)).rejects.toThrow(/copied by '\/world\/prog-test\/elsewhere'/);
  });

  it('refuses a copy no parcel covers (joins: parcel)', async () => {
    await bootRegistries();
    const holding = await StuffApi.clone<HoldingWarren>(PROGRAMME);
    await PersistableApi.restoreOrSeed(holding, '/world/elsewhere/lot-9');
    await expect(holding.wake()).rejects.toThrow(/no parcel covers it/);
  });

  describe('the location graph records the copy (zone-instancing A3)', () => {
    const copyNodes = () => col('location_graph').filter((n) => n.origin === 'copy');
    const standGraph = () =>
      makeStuffAtPath(() => new LocationGraphRegistry(), '/platform/idea/registry/LocationGraphRegistry');

    it('⭐ a wake records one node per room under the copy’s zone; a sleep keeps them', async () => {
      seedLot();
      await bootRegistries();
      standGraph();
      const w = await institution();
      await w.admit(LOT1);
      const nodes = copyNodes();
      expect(nodes.map((n) => n.identity).sort()).toEqual(
        [`${ROOM_A}#${LOT1}/hall`, `${ROOM_B}#${LOT1}/bedroom`, `${ROOM_C}#${LOT1}/porch`, `${ROOM_D}#${LOT1}/shed`].sort(),
      );
      expect(nodes.every((n) => n.zone === LOT1)).toBe(true);
      const hall = nodes.find((n) => n.template === ROOM_A)!;
      expect((hall.edges as Array<{ dir: string; to: string }>).find((e) => e.dir === 'north')!.to).toBe(
        `${ROOM_B}#${LOT1}/bedroom`,
      );
      // Asleep: the copy is still on the map.
      await (w as unknown as { reconcile(): Promise<void> }).reconcile();
      expect(copyNodes()).toHaveLength(4);
    });

    it('a mirrored copy is recorded mirrored', async () => {
      seedLot();
      await bootRegistries();
      standGraph();
      const holding = await StuffApi.clone<HoldingWarren>(PROGRAMME);
      holding.setMirrorAxis('east-west');
      await PersistableApi.restoreOrSeed(holding, LOT1);
      await holding.wake();
      const porch = copyNodes().find((n) => n.template === ROOM_C)!;
      expect(porch.coords).toEqual([-1, 0, 0]);
      expect((porch.edges as Array<{ dir: string }>).map((e) => e.dir).sort()).toEqual(['east', 'north']);
    });

    it('⭐ the end of the lease retires them', async () => {
      seedLot();
      await bootRegistries();
      standGraph();
      const w = await institution();
      await w.admit(LOT1);
      const holding = w.holdingFor(LOT1)! as unknown as HoldingWarren;
      await holding.revert();
      expect(copyNodes()).toHaveLength(0);
    });
  });

  it('⭐ a parked character re-enters a room whose lot lies a folder below the institution (Hinkley: `<parent>/lots/lot-N`)', async () => {
    // Found by the zone-instancing drive: the holding was taken to be the
    // first segment under the parent (`<parent>/lots`), so a character left
    // in their own yard could not be re-entered. The holding is the PARCEL
    // that covers the key.
    seedLot();
    await bootRegistries();
    const w = makeStuffAtPath(() => new TestInstitution(), WARREN_PATH);
    w.setParentExtent('/world/prog-test');
    await w.refreshProvisioned();
    vi.spyOn(NavigationApi, 'attachedTo').mockResolvedValue([WARREN_PATH]);
    const room = await CirculationWarren.admitFor(`${LOT1}/bedroom`);
    expect(room).not.toBeNull();
    expect(room!.getTemplatePath()).toBe(ROOM_B);
    expect(room!.getZone()?.getIdentityPath()).toBe(LOT1);
  });

  describe('the edge rules judge every way inside a copy (zone-instancing B4)', () => {
    const patch = (path: string, data: Record<string, unknown>) => {
      const row = col('content').find((d) => d.path === path)!;
      row.data = { ...(row.data as Record<string, unknown>), ...data };
    };

    it('⭐ a NAMED way between two rooms of one copy is refused — they share a grid', async () => {
      seedLot();
      // The porch names its way to the shed instead of a compass point.
      patch(ROOM_C, { exits: { west: { destination: ROOM_A }, shedward: { destination: ROOM_D } } });
      await bootRegistries();
      const holding = await StuffApi.clone<HoldingWarren>(PROGRAMME);
      await PersistableApi.restoreOrSeed(holding, LOT1);
      await expect(holding.wake()).rejects.toThrow(/non-cardinal direction 'shedward'/);
    });

    it('⭐ a way whose cells are not adjacent is installed UNBUILT, and says why', async () => {
      seedLot();
      // The bedroom authored two cells north of the hall, the way still `north`.
      patch(ROOM_B, { coords: { x: 0, y: 2, z: 0 } });
      await bootRegistries();
      const holding = await StuffApi.clone<HoldingWarren>(PROGRAMME);
      await PersistableApi.restoreOrSeed(holding, LOT1);
      await holding.wake();
      const way = (holding.roomForLeaf('hall') as unknown as Exitable).getExit('north')!;
      expect(way.isUnbuilt()).toBe(true);
    });

    it('a named way OUT of a copy is a way between zones — admitted with the far side standing or not', async () => {
      seedLot();
      patch(ROOM_A, {
        exits: { north: { destination: ROOM_B }, east: { destination: ROOM_C }, out: { destination: STREET } },
      });
      await bootRegistries();
      const holding = await StuffApi.clone<HoldingWarren>(PROGRAMME);
      await PersistableApi.restoreOrSeed(holding, LOT1);
      await holding.wake();
      expect((holding.roomForLeaf('hall') as unknown as Exitable).getExit('out')).toBeDefined();
      // And with the lane standing first.
      await StuffApi.singleton(STREET);
      const other = await StuffApi.clone<HoldingWarren>(PROGRAMME);
      seedLot2Extent();
      await PersistableApi.restoreOrSeed(other, `${PARENT}/lot-9`);
      await other.wake();
      expect((other.roomForLeaf('hall') as unknown as Exitable).getExit('out')).toBeDefined();
    });

    function seedLot2Extent(): void {
      col('parcels').push({
        _id: `p-${++idCounter}`,
        extent: `${PARENT}/lot-9`,
        zonePath: `${PARENT}/lot-9`,
        owner: { kind: 'player', templatePath: '/platform/agent/Avatar/kim' },
        parentParcel: PARENT,
        grants: [],
        allowance: null,
      });
    }
  });
});

