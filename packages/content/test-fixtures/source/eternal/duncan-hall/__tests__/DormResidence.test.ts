/**
 * DormResidence — the residence verbs end-to-end over the REAL DormWarren +
 * content, against the multi-collection in-memory store (domain clone /
 * holder_snapshots D1 / parcels lease). Covers Phase 5 (provisioning +
 * decorate theme-seal), Phase 6 (unprovision revert + slot reuse), and the
 * Phase 7 reap/reconstitution scenarios not covered by DormWarren.test.
 */

import "@saxonberg/server/test-bootstrap";
import { withSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { withHands } from '@saxonberg/server/mud/lib/slot/__tests__/carrying-fixture';
import { KERNEL_CONTENT_ROWS } from '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import DormWarren from '../idea/DormWarren';
import DormRoom from '../place/DormRoom';
import Desk from '../thing/Desk';
import Chest from '@saxonberg/server/mud/platform/thing/Chest';
import Furniture from '@saxonberg/server/mud/platform/thing/Furniture';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { PersistableApi } from '@saxonberg/server/mud/api/persistable';
import ProvisionController from '../idea/cmd/ProvisionController';
import UnprovisionController from '../idea/cmd/UnprovisionController';
import { ChattelApi } from '@saxonberg/server/mud/api/chattel';
import RemodelController from '../idea/cmd/RemodelController';
import DormThemes from '../idea/DormThemes';
import type Interactive from '@saxonberg/server/mud/platform/idea/Interactive';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from '@saxonberg/server/mud/api/command';
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { HasInteractiveMixin } from '@saxonberg/server/mud/lib/connection/HasInteractive';
import { ContainableMixin, type Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import { Document } from '@saxonberg/server/mud/lib/persistence/Document';
import ParcelRegistry from '@saxonberg/server/mud/platform/idea/registry/ParcelRegistry';
import GroupRegistry from '@saxonberg/server/mud/platform/idea/registry/GroupRegistry';
import Avatar from '@saxonberg/server/mud/platform/agent/PrimaryAvatar';
import { PersistenceManager } from '@saxonberg/server/mud/lib/persistence/__tests__/backend-store';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { AccessApi } from '@saxonberg/server/mud/api/access';
import { CompactApi } from '@saxonberg/server/mud/api/compact';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

interface Doc extends Record<string, unknown> {
  _id?: string;
}

/** The unit plan's zone row — the room row's parent. */
const UNIT_ZONE = DormRoom.SCOPE.slice(0, DormRoom.SCOPE.lastIndexOf('/'));
const PH = TemplateApplier.templatePath;
const DORMS = DormWarren.DORMS_EXTENT;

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

// The born-with fixtures a DormRoom seeds, declared as `props:` data (the
// same list the real dormroom.yaml carries) — no longer a class const.
const FIXTURES = [
  '/world/terminus/eternal/duncan-hall/thing/bed',
  '/world/terminus/eternal/duncan-hall/thing/desk',
  '/world/terminus/eternal/duncan-hall/thing/footlocker',
];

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
  // The parent of every holding's building row (paint D6).
  domain.push({ _id: `d-${++idCounter}`, path: '/system/residence/idea/holding-building', class: '/system/residence/idea/HoldingBuilding', data: { shortDescription: 'house' } });
  add('/world/terminus/eternal/duncan-hall/idea/exits/floor-stair', '/world/terminus/eternal/duncan-hall/idea/FloorStairExit');
  add('/system/residence/idea/exits/way-out', '/system/residence/idea/CirculationExit');
  add('/world/terminus/eternal/duncan-hall/idea/exits/dorm-door', '/world/terminus/eternal/duncan-hall/idea/DormDoor');
  // The door the warren hangs in each room's way (boundary build, D6).
  add('/world/terminus/eternal/duncan-hall/thing/dorm-door', '/platform/thing/Door', { shortDescription: 'dorm-room door', keywords: ['door'], locked: true, closesBehind: true });
  add('/platform/idea/exits/stair', '/platform/idea/Exit');

  // ⭐ The lobby is the letting office: its storeroom cage is where a
  // former tenant's things are boxed (persistence-model D11).
  add(DormWarren.WARREN_PATH, '/world/terminus/eternal/duncan-hall/idea/DormWarren', {
    storeroom: DormWarren.LOBBY_PATH,
  });
  // ⭐ The theme catalogue is a SINGLETON Idea now, not a class of statics
  // — so the test world has to seed its row like any other singleton.
  add(DormThemes.CATALOGUE_PATH, '/world/terminus/eternal/duncan-hall/idea/DormThemes');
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
  add(DormWarren.LOBBY_PATH, '/world/terminus/eternal/duncan-hall/place/Corridor', {
    shortDescription: 'the lobby',
    props: [{ template: STOREROOM, as: 'storeroom' }],
  });
  add(STOREROOM, '/platform/thing/Locker', { shortDescription: 'storeroom cage' });
  add(CUP, '/platform/thing/Good', { shortDescription: 'tin cup', keywords: ['cup'] });
  add(FIXTURES[0]!, '/platform/thing/Furniture', {
    shortDescription: 'a narrow bed',
    fixedInPlace: false,
    staticSlots: [{ name: 'lie:1', accepts: 'SlottableMixin', capacity: 1, postures: ['lie', 'sit'] }],
  });
  add(FIXTURES[1]!, '/world/terminus/eternal/duncan-hall/thing/Desk', {
    shortDescription: 'a plain desk',
  });
  add(FIXTURES[2]!, '/platform/thing/Chest', {
    shortDescription: 'a footlocker',
    // Born with something folded in it, as the real row is (the greatcoat).
    props: [CUP],
  });
  add('/platform/thing/issued/Key', '/platform/thing/Key', { shortDescription: 'a key' });
}

const STOREROOM = '/world/terminus/eternal/duncan-hall/thing/storeroom';
const CUP = '/test/cup';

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
  return StuffApi.singleton<DormWarren>(DormWarren.WARREN_PATH);
}

async function themes(): Promise<DormThemes> {
  return StuffApi.singleton<DormThemes>(DormThemes.CATALOGUE_PATH);
}

class Occupant extends HasInteractiveMixin(ContainableMixin(Idea)) {
  protected handleMessage(): void {}
  protected handleEnvelope(): void {}
}

function reset(): void {
  vi.restoreAllMocks();
  ParcelApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  // (the catalogue instance is discarded by `clearAll` below; its
  //  `themesSource` seam goes with it)
  /*
   * ⚠ Re-stubbed AFTER `restoreAllMocks`, and that ordering is the
   * point — a stub installed in a file-level `beforeEach` is wiped by
   * this call, which every describe block makes.
   *
   * None of this file is about authorization. The permission answer
   * used to be assumed: the access predicates returned true whenever no
   * `AccessRegistry` was registered, which is every test here. That
   * fail-open is gone — a missing authority is not a grant — so the
   * dependency is declared where a reader can see it.
   */
  vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
  // ⭐ The dorms-staff check is `HallController.mayProvision` (economic
  // bootstrap D8): staff of the college, or the hall's committee. Stub
  // the committee arm — the question being asked, not a wizard bit.
  vi.spyOn(CompactApi, 'isCommitteeMember').mockResolvedValue(true);
}

const snapshots = () => col('holder_snapshots');

function makeAvatar(playerId: string): Avatar {
  const av = withHands(makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`));
  av.setPlayerId(playerId);
  return av;
}

function ctxFor(
  giver: Stuff,
  verb: string,
  interactive?: Interactive,
): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: makeStuff(() => new Place()) as never,
    commandText: verb,
    executionId: 'test',
    commandId: 'test',
    verb,
    interactive,
    command: CommandDefinition.fromYaml(
      `verbs: [${verb}]\ncontroller: Noop\ndescription: stub\n`,
      '<test>',
    ),
  });
}

/** A context carrying a stub Interactive — for the `remodel` prompt (the
 *  choice itself is mocked; the controller only needs a non-null viewer). */
let choiceFn: ReturnType<typeof vi.fn>;

function ctxWithInteractive(giver: Stuff, verb: string): CommandContext {
  return ctxFor(giver, verb, {
    promptChoice: (...args: unknown[]) => choiceFn(...args),
  } as unknown as Interactive);
}

function rejectionReason(ctx: CommandContext): string | null {
  const rej = ctx.getNotes().find((n) => n.kind === 'controller-rejected') as
    | { reason?: string }
    | undefined;
  return rej?.reason ?? null;
}

async function run(
  controller: { execute(m: never, c: CommandContext): Promise<void> },
  giver: Stuff,
  model: CommandModel,
  ctx: CommandContext,
): Promise<void> {
  await withRootContext(null, 'residence.test', () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(model as never, ctx));
  });
}

const shortDesc = (s: Stuff): string =>
  (s as unknown as { getShortDescription(): string }).getShortDescription();

/**
 * What a player actually reads. ⭐ The theme file holds STEMS now —
 * `dorm-themes.yaml` writes `nautical dorm room`, and the indefinite
 * register supplies the article — so asserting the field alone would
 * stop proving that the room reads right.
 */
const presented = (s: Stuff): string => s.getPresentation();

/* ────────────── Phase 5: shell personalization (move-in + remodel) ────────── */

describe('shell personalization — move-in theme + local remodel', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('move-in: `provision --theme` seals the style; it survives reap', async () => {
    await bootRegistries();
    const w = await warren();
    const op = makeAvatar('op'); // on the hall's committee (stubbed above)
    const tenant = makeAvatar('tenant');

    const ctx = ctxFor(op, 'provision');
    await run(
      makeStuff(() => new ProvisionController()),
      op,
      { player: { stuff: tenant }, theme: 'nautical' } as unknown as CommandModel,
      ctx,
    );
    expect(rejectionReason(ctx)).toBeNull();

    const unit = (await ParcelApi.heldUnitOf(tenant.getTemplatePath()!))!.getExtent();
    const room = await w.admit(unit);
    expect(shortDesc(room)).toBe('nautical dorm room');
    expect(presented(room)).toBe('a nautical dorm room');
    expect(
      shortDesc(room.getContents().find((c) => c instanceof Desk)!),
    ).toBe('chart-laden desk');

    // Dormancy: empty room reaps (captured sealed) → re-admit restores nautical.
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    expect(room.isDestroyed()).toBe(true);
    const reborn = await w.admit(unit);
    expect(shortDesc(reborn)).toBe('nautical dorm room');
    expect(presented(reborn)).toBe('a nautical dorm room');
  });

  it('remodel: the leaseholder redoes the room from the menu (a local prompt)', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    await ParcelApi.grantUse(k1, '/platform/agent/Avatar/iris', null);
    const iris = makeAvatar('iris');
    const room = await w.admit(k1);
    ContainmentApi.move(iris, room); // standing in their room

    // The choice wheel resolves to 'nautical' (the player's pick).
    choiceFn = vi.fn().mockResolvedValue('nautical' as never);
    const ctx = ctxWithInteractive(iris, 'remodel');
    await run(makeStuff(() => new RemodelController()), iris, {} as CommandModel, ctx);
    expect(rejectionReason(ctx)).toBeNull();
    expect(shortDesc(room)).toBe('nautical dorm room');
    expect(presented(room)).toBe('a nautical dorm room');
    expect(
      shortDesc(room.getContents().find((c) => c instanceof Desk)!),
    ).toBe('chart-laden desk');
  });

  it('remodel refuses a non-leaseholder', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    const room = await w.admit(k1); // no grant to anyone
    const stranger = makeAvatar('stranger');
    ContainmentApi.move(stranger, room);

    const ctx = ctxWithInteractive(stranger, 'remodel');
    await run(makeStuff(() => new RemodelController()), stranger, {} as CommandModel, ctx);
    expect(rejectionReason(ctx)).toBe('no-lease');
    expect(shortDesc(room)).toBe('dorm room'); // untouched
  });

  it('function-fixed: a style naming a non-prose field is refused whole', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    await ParcelApi.grantUse(k1, '/platform/agent/Avatar/iris', null);
    const iris = makeAvatar('iris');
    const room = await w.admit(k1);
    ContainmentApi.move(iris, room);

    // A malformed style trying to set an executable-code field.
    (await themes()).themesSource =
      'themes:\n  hack:\n    room:\n      shortDescription: nice\n      class: /obj/evil/Backdoor\n';

    choiceFn = vi.fn().mockResolvedValue('hack' as never);
    const ctx = ctxWithInteractive(iris, 'remodel');
    await run(makeStuff(() => new RemodelController()), iris, {} as CommandModel, ctx);
    expect(rejectionReason(ctx)).toBe('theme-error');
    expect(shortDesc(room)).toBe('dorm room'); // nothing written (atomic refuse)
  });
});

/* ────────────────── Phase 5/6: provision + unprovision ─────────────────── */

describe('provision — lowest-free slot + gap reuse + multi-floor', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  async function provision(giverPlayer: string): Promise<string> {
    const op = makeAvatar(giverPlayer);
    const target = makeAvatar(`t-${++idCounter}`);
    const ctx = ctxFor(op, 'provision');
    await run(
      makeStuff(() => new ProvisionController()),
      op,
      { player: { stuff: target as never, raw: 'target' } } as unknown as CommandModel,
      ctx,
    );
    const held = await ParcelApi.heldUnitOf(target.getTemplatePath()!);
    return held!.getExtent();
  }

  it('provisions the lowest-free slot, then the next, then reuses a freed gap', async () => {
    await bootRegistries();
    await warren();

    const u1 = await provision('op');
    const u2 = await provision('op');
    expect(u1).toBe(`${DORMS}/f1-r1`);
    expect(u2).toBe(`${DORMS}/f1-r2`);

    // Free r1, provision again → the gap is reused (not r3).
    await ParcelApi.retire(u1);
    const u3 = await provision('op');
    expect(u3).toBe(`${DORMS}/f1-r1`);
  });

  it('fills a floor then buds the next (multi-floor)', async () => {
    // Seed floor 1 full (ROOMS_PER_FLOOR units) directly.
    for (let p = 1; p <= DormWarren.ROOMS_PER_FLOOR; p++) seedUnit(1, p);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();

    const next = await provision('op');
    expect(next).toBe(`${DORMS}/f2-r1`);
    await w.refreshProvisioned();
    // The stairwell now climbs to floor 2.
    expect(w.floorReachable(2)).toBe(true);
    const c2 = await w.ensureFloor(2);
    expect(c2).not.toBeNull();
  });
});

describe('unprovision — revert + free slot; re-provision = default look', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('reverts a decorated room; re-provisioning the slot yields the default', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    await ParcelApi.grantUse(k1, '/platform/agent/Avatar/iris', null);
    const iris = makeAvatar('iris');
    const room = await w.admit(k1);
    ContainmentApi.move(iris, room);
    // ⭐ persistence-model D11: a thing the tenant left in the room.
    const cup = await StuffApi.clone<Stuff & Containable>(CUP);
    ContainmentApi.move(cup, room);

    // Personalize (seal a style), then move iris out so the unit is vacant.
    await (await themes()).applyTo(room, 'medic');
    // The ROOM's record (the programme's own D16 record rides the same
    // owner — filter by scope).
    expect(
      snapshots().filter((s) => s.owner === `${k1}/room` && s.scope === DormRoom.SCOPE),
    ).toHaveLength(1);
    ContainmentApi.move(iris, (await w.ensureFloor(1))! as Stuff & Container);

    // Unprovision the tenant (iris → her held unit k1) → revoke + revert +
    // delete record + retire slot.
    const op = makeAvatar('op');
    const ctx = ctxFor(op, 'unprovision');
    // ⭐ persistence-model D11: what the tenant left in the room is boxed
    // into the lobby's storeroom BEFORE the room is dropped; a room's own
    // fixtures are its shell and stay.
    await run(
      makeStuff(() => new UnprovisionController()),
      op,
      { player: { stuff: iris } } as unknown as CommandModel,
      ctx,
    );
    expect(rejectionReason(ctx)).toBeNull();
    const lobby = await StuffApi.singleton<Stuff & Container>(DormWarren.LOBBY_PATH);
    const store = lobby.getContents().find((c) => c.getTemplatePath() === STOREROOM) as (Stuff & Container) | undefined;
    expect(store?.getContents().map((c) => c.getTemplatePath())).toEqual([CUP]);
    // (The room slept and woke meanwhile — the boxed cup is the one its
    // record restored, so it is matched by its row, not by instance.)
    expect(snapshots().filter((s) => s.owner === k1)).toHaveLength(0); // record cleared
    expect(await ParcelApi.hasUseGrant(k1, '/platform/agent/Avatar/iris')).toBe(false);
    expect(await ParcelRecordFor(k1)).toBeNull(); // slot freed

    // Re-provision the same slot → a fresh, DEFAULT room (no phantom medic).
    seedUnit(1, 1); // re-mint the slot (a fresh provision would)
    await w.refreshProvisioned();
    const reborn = await w.admit(k1);
    expect(shortDesc(reborn)).toBe('dorm room');
  });

  it.each([
    ['the landing will not stand', () => vi.spyOn(DormWarren.prototype as never as { ensureNode(n: string): Promise<unknown> }, 'ensureNode').mockRejectedValueOnce(new Error('no landing'))],
    ['the unit\'s records will not go', () => vi.spyOn(PersistableApi, 'deleteAllFor').mockRejectedValueOnce(new Error('no delete'))],
    ['the lease\'s row will not go', () => vi.spyOn(ParcelApi, 'retire').mockRejectedValueOnce(new Error('no retire'))],
  ] as const)('⭐⭐ an end-let that fails because %s leaves the let whole, and asked again it finishes, each good boxed once', async (_why, fail) => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    await ParcelApi.grantUse(k1, '/platform/agent/Avatar/iris', null);
    const iris = makeAvatar('iris');
    const room = await w.admit(k1);
    ContainmentApi.move(iris, room);
    ContainmentApi.move(await StuffApi.clone<Stuff & Containable>(CUP), room);
    const op = makeAvatar('op');
    const end = (): ReturnType<DormWarren['endLet']> =>
      ExecutionContextApi.runRoot(op, 'test', () => w.endLet(op, iris), { acting: { actor: op } });

    fail();
    await expect(end()).rejects.toThrow();
    expect(await ParcelApi.hasUseGrant(k1, '/platform/agent/Avatar/iris'), 'still their let').toBe(true);

    expect(await end()).toMatchObject({ ok: true, unitExtent: k1, lost: [] });
    expect(await ParcelRecordFor(k1)).toBeNull();
    expect(await ParcelApi.heldUnitOf('/platform/agent/Avatar/iris')).toBeNull();
    const lobby = await StuffApi.singleton<Stuff & Container>(DormWarren.LOBBY_PATH);
    const store = lobby.getContents().find((c) => c.getTemplatePath() === STOREROOM) as (Stuff & Container) | undefined;
    expect(store?.getContents().map((c) => c.getTemplatePath())).toEqual([CUP]);
    expect(snapshots().filter((s) => String(s.owner).startsWith(k1))).toEqual([]);
  });

  /** Iris in her let unit with a cup, and staff who may end it. */
  async function letToIris(): Promise<{ k1: string; w: DormWarren; iris: Avatar; room: Stuff & Container; end: () => ReturnType<DormWarren['endLet']> }> {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    await ParcelApi.grantUse(k1, '/platform/agent/Avatar/iris', null);
    const iris = makeAvatar('iris');
    const room = (await w.admit(k1)) as Stuff & Container;
    ContainmentApi.move(iris, room);
    ContainmentApi.move(await StuffApi.clone<Stuff & Containable>(CUP), room);
    const op = makeAvatar('op');
    const end = (): ReturnType<DormWarren['endLet']> =>
      ExecutionContextApi.runRoot(op, 'test', () => w.endLet(op, iris), { acting: { actor: op } });
    return { k1, w, iris, room, end };
  }

  it('⭐⭐ the tenant who walks back in while the let is ended is put out again before the unit comes down (sweep-2 D237)', async () => {
    const { k1, w, iris, end } = await letToIris();
    const landing = await w.ensureFloor(1);
    const forget = PersistableApi.deleteAllFor.bind(PersistableApi);
    let back: Stuff | null = null;
    vi.spyOn(PersistableApi, 'deleteAllFor').mockImplementation(async (key) => {
      if (back === null) {
        back = await w.admit(k1);
        ContainmentApi.move(iris, back as Stuff & Container);
      }
      return forget(key);
    });
    expect(await end()).toMatchObject({ ok: true, unitExtent: k1 });
    expect((back as Stuff | null)?.isDestroyed(), 'the unit came down').toBe(true);
    expect(iris.isDestroyed()).toBe(false);
    expect(iris.getContainer()?.stuffId).toBe(landing?.stuffId);
  });

  it('⭐ somebody inside and no landing to put them on: it throws, and nothing has changed (D237)', async () => {
    const { k1, iris, room, end } = await letToIris();
    vi.spyOn(DormWarren.prototype as never as { ensureNode(n: string): Promise<unknown> }, 'ensureNode').mockResolvedValue(null);
    await expect(end()).rejects.toThrow(/no landing/);
    expect(iris.getContainer()?.stuffId).toBe(room.stuffId);
    expect(room.getContents().some((c) => c.getTemplatePath() === CUP)).toBe(true);
    expect(await ParcelApi.hasUseGrant(k1, '/platform/agent/Avatar/iris')).toBe(true);
  });

  it('⭐⭐ two staff end one let at once: it is done once, both are told so, and whoever is let the unit next is not touched (D237)', async () => {
    const { k1, w, end } = await letToIris();
    const retire = ParcelApi.retire.bind(ParcelApi);
    const retired = vi.spyOn(ParcelApi, 'retire').mockImplementation(async (extent) => {
      await retire(extent);
      // Let again the moment it is free.
      seedUnit(1, 1);
      await ParcelApi.grantUse(k1, '/platform/agent/Avatar/moss', null);
    });
    const answers = await Promise.all([end(), end()]);
    expect(answers.map((a) => (a.ok ? 'ended' : a.reason))).toEqual(['ended', 'ended']);
    expect(retired).toHaveBeenCalledTimes(1);
    expect(await ParcelApi.hasUseGrant(k1, '/platform/agent/Avatar/moss')).toBe(true);
    await w.refreshProvisioned();
  });

  it('provision stamps the domicile; unprovision leaves it standing', async () => {
    await bootRegistries();
    await warren();
    const op = makeAvatar('op');
    const tenant = makeAvatar('tenant');
    expect(tenant.getDomicileAddress()).toBeNull();

    // Provision → the lease grant stamps the tenant's domicile (the
    // civics residency substrate).
    const provCtx = ctxFor(op, 'provision');
    await run(
      makeStuff(() => new ProvisionController()),
      op,
      { player: { stuff: tenant } } as unknown as CommandModel,
      provCtx,
    );
    expect(rejectionReason(provCtx)).toBeNull();
    expect(tenant.getDomicileAddress()).toBe(DormRoom.ADDRESS);

    // Unprovision → the dwelling goes; the domicile STANDS
    // (persists-until-replaced is structural — homelessness is no
    // dwelling, not no civic identity).
    const unprovCtx = ctxFor(op, 'unprovision');
    await run(
      makeStuff(() => new UnprovisionController()),
      op,
      { player: { stuff: tenant } } as unknown as CommandModel,
      unprovCtx,
    );
    expect(rejectionReason(unprovCtx)).toBeNull();
    expect(await ParcelApi.heldUnitOf(tenant.getTemplatePath()!)).toBeNull();
    expect(tenant.getDomicileAddress()).toBe(DormRoom.ADDRESS);
  });
});

/* ─────────────────── Phase 7: corridor reap correctness ────────────────── */

describe('corridor reap — top-down contiguity', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it('a middle floor persists under a live upper floor; never reaps under a live room', async () => {
    const k2 = seedUnit(2, 1);
    const k3 = seedUnit(3, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();

    // Materialize floor 3 (builds corridors 1,2,3 contiguously) + its room,
    // and keep an occupant in the floor-3 room.
    await w.ensureFloor(3);
    const room3 = await w.admit(k3);
    const occ = makeStuffAtPath(() => new Occupant(), '/obj/occ-live');
    ContainmentApi.move(occ, room3);

    // Floor 2's room is empty/never-entered. Reconcile.
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();

    // Corridor 2 must NOT reap (a live corridor 3 sits above it).
    expect(w.corridorForUnit(k2)).not.toBeNull();
    // The floor-3 room is live → its corridor stays.
    expect(w.corridorForUnit(k3)).not.toBeNull();
    expect(room3.isDestroyed()).toBe(false);
  });

  it('⭐ never reaps a corridor out from under somebody standing in it', async () => {
    // Found by the zone-instancing drive: a student stepped out of their
    // unit, the unit slept, and the corridor they stood in was reaped —
    // evacuating them to the void.
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    const room = await w.admit(k1);
    const occ = makeStuffAtPath(() => new Occupant(), '/obj/occ-out');
    ContainmentApi.move(occ, room);
    // The corridor stands just after the room does.
    const corridor = (await w.ensureFloor(1))!;
    expect(w.corridorForUnit(k1) === corridor).toBe(true);
    ContainmentApi.move(occ, corridor as unknown as Stuff & Container);
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    expect(room.isDestroyed()).toBe(true); // the unit sleeps…
    expect((corridor as unknown as Stuff).isDestroyed()).toBe(false); // …the corridor stays
    expect(occ.getContainer()).toBe(corridor);
  });
});

/** Helper: the current parcel row for an extent, or null. */
async function ParcelRecordFor(extent: string) {
  const kids = await ParcelApi.childParcelsOf(DORMS);
  return kids.find((k) => k.getExtent() === extent) ?? null;
}

/* ────────── D4: a record captured under the old shapes restores ────────── */

describe('a dorm room captured before thing-rows restores under the new rows (D4)', () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  // ⭐ The footlocker was `StagedMixin(Vessel)`, a Duncan Hall class; it is
  // a `Chest` row now, which composes every mixin the old class did and
  // adds a lid (`Sealable`), a top (`Placing`) and faces (`Faced`). A record
  // is keyed by template path and restores by mixin name into whatever
  // class the row names now, so a room captured under the old shape must
  // come back whole: its footlocker a Chest, shut, with what it was born
  // with still in it (the real row's greatcoat; a cup here).
  it("the footlocker comes back a Chest — shut, its goods still in it", async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    const room = await w.admit(k1);
    const isLocker = (c: Stuff): boolean => c.getTemplatePath() === FIXTURES[2];
    const locker = room.getContents().find(isLocker)! as unknown as Stuff & Container;
    expect(locker.getContents().map((c) => c.getTemplatePath())).toEqual([CUP]);
    await w.dropUnit(k1);

    // Rewrite the captured footlocker as the old class wrote it: none of
    // the three mixins the old `StagedMixin(Vessel)` did not compose.
    const rec = snapshots().find((s) => s.owner === `${k1}/room`)! as {
      state: { ContainerMixin: { contents: { templatePath: string; state: Record<string, unknown> }[] } };
    };
    const captured = rec.state.ContainerMixin.contents.find((c) => c.templatePath === FIXTURES[2])!;
    expect(captured).toBeDefined();
    for (const added of ['PlacingMixin', 'SealableMixin', 'FacedMixin']) delete captured.state[added];

    const reborn = await w.admit(k1);
    const back = reborn.getContents().find(isLocker)!;
    expect(back).toBeInstanceOf(Chest);
    expect(MixinApi.isSealable(back) && back.isOpen()).toBe(false);
    const inside = (back as unknown as Stuff & Container).getContents();
    expect(inside.some((c) => c.getTemplatePath() === CUP)).toBe(true);
    // …once: what it was born with is restored, not staged a second time.
    expect(inside.filter((c) => c.getTemplatePath() === CUP)).toHaveLength(1);
  });

  // ⭐ The bed was Duncan Hall's `Bed` — `Soilable(Postured(Slotted(Placing(
  // Good))))` — and is a `Furniture` row now, which composes all four and
  // adds `Assembled`, `Crafted` and `Durable`. The desk was
  // `PlacingMixin(Good)` and is a `Fitting` now: the same composition. A room
  // captured under the old shapes comes back with the bed's night still on
  // it, still loose, and the desk with what was set on it.
  it('the bed comes back Furniture with its dirt, the desk a fitting with its cup on it', async () => {
    const k1 = seedUnit(1, 1);
    await bootRegistries();
    const w = await warren();
    await w.refreshProvisioned();
    const room = await w.admit(k1);
    const at = (path: string) => (c: Stuff): boolean => c.getTemplatePath() === path;
    const bed = room.getContents().find(at(FIXTURES[0]!))!;
    const desk = room.getContents().find(at(FIXTURES[1]!))!;
    if (!MixinApi.isSoilable(bed)) throw new Error('the bed keeps no dirt');
    bed.soil('/platform/dirt/sweat', 0.5);
    const cup = await StuffApi.clone<Stuff & Containable>(CUP);
    ContainmentApi.move(cup, desk as unknown as Stuff & Container);
    expect(cup.getPlacement()?.host).toBe(desk);
    await PersistableApi.capture(room); // under its own key, `<unit>/room`
    await w.dropUnit(k1);

    // Rewrite the captured bed as the old class wrote it: none of the three
    // mixins Duncan Hall's `Bed` did not compose.
    const rec = snapshots().find((s) => s.owner === `${k1}/room`)! as {
      state: { ContainerMixin: { contents: { templatePath: string; state: Record<string, unknown> }[] } };
    };
    const capturedBed = rec.state.ContainerMixin.contents.find((c) => c.templatePath === FIXTURES[0])!;
    expect(capturedBed).toBeDefined();
    for (const added of ['AssembledMixin', 'CraftedMixin', 'DurableMixin']) delete capturedBed.state[added];

    const reborn = await w.admit(k1);
    const back = reborn.getContents().find(at(FIXTURES[0]!))!;
    expect(back).toBeInstanceOf(Furniture);
    expect(MixinApi.isSoilable(back) && back.soilBand()).toBe('soiled');
    expect(MixinApi.isContainable(back) && back.isFixedInPlace()).toBe(false);
    expect(MixinApi.isSlotted(back) && back.getSlotSpec('lie:1')).toBeTruthy();
    const backDesk = reborn.getContents().find(at(FIXTURES[1]!))!;
    expect(backDesk).toBeInstanceOf(Desk);
    expect(MixinApi.isContainable(backDesk) && backDesk.isFixedInPlace()).toBe(true);
    const placed = reborn.getContents().filter(at(CUP));
    expect(placed).toHaveLength(1);
    expect((placed[0] as unknown as Stuff & Containable).getPlacement()?.host).toBe(backDesk);
  });
});
