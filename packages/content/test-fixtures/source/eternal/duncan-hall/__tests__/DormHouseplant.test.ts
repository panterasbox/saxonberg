/**
 * The dorm houseplant, end to end (husbandry Waves 6 + 7).
 *
 * Runs the REAL DormWarren + the real seed content (loaded from disk through
 * the actual clone pipeline) against the multi-collection in-memory store,
 * and drives the real verb controllers. Two halves:
 *
 *   - **Wave 6 — content and placement.** A fresh dorm room comes with a
 *     soil-filled pot holding a peace lily on the desk, a watering can and a
 *     working tap; the full care loop runs through real verbs; the
 *     footlocker is a genuinely darker place.
 *   - **Wave 7 — durability, proven where it matters.** The properties that
 *     motivated the whole design: a plant survives a reap/restore, it stays
 *     yours when you carry it out of the dorm (its OWN record, reached by
 *     `{ref, key}`, with no dorm code in the path), two rooms' plants never
 *     bleed, a dead plant stays dead, an abandoned one really is abandoned,
 *     and the restart-rollback property holds in both directions.
 *
 * Harness mirrors DormResidence.test.ts.
 */

import "@saxonberg/server/test-bootstrap";
import { withSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { withHands } from '@saxonberg/server/mud/lib/slot/__tests__/carrying-fixture';
import { KERNEL_CONTENT_ROWS } from '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { ModuleApi } from '@saxonberg/server/mud/api/module';
import YAML from 'yaml';
import DormWarren from '../idea/DormWarren';
import DormRoom from '../place/DormRoom';
import Desk from '../thing/Desk';
import Chest from '@saxonberg/server/mud/platform/thing/Chest';
import Plant from '@saxonberg/server/mud/platform/thing/Plant';
import PlantPot, { PLANT_SLOT } from '@saxonberg/server/mud/platform/thing/PlantPot';
import { SOIL_MOISTURE_RESERVE_KEY } from '@saxonberg/server/mud/lib/husbandry/Cultivable';
import { Reserve } from '@saxonberg/server/mud/lib/reserve/Reserved';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Seed from '@saxonberg/server/mud/platform/thing/Seed';
import WateringCan from '@saxonberg/server/mud/platform/thing/WateringCan';
import WaterController from '@saxonberg/server/mud/platform/idea/cmd/bulk/WaterController';
import PlantController from '@saxonberg/server/mud/platform/idea/cmd/inventory/planting/PlantController';
import RepotController from '@saxonberg/server/mud/platform/idea/cmd/inventory/planting/RepotController';
import PourController from '@saxonberg/server/mud/platform/idea/cmd/bulk/PourController';
import FillController from '@saxonberg/server/mud/platform/idea/cmd/bulk/FillController';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { Construction } from '@saxonberg/server/mud/lib/material/Construction';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { PersistableApi } from '@saxonberg/server/mud/api/persistable';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { PerceptionApi } from '@saxonberg/server/mud/api/perception';
import { AppSettings } from '@saxonberg/server/mud/lib/config/AppSettings';
import { Light } from '@saxonberg/server/mud/lib/perception/Light';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from '@saxonberg/server/mud/api/command';
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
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
  registerMarshallerForTest,
  withRootContext,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { QuantityMarshaller } from '@saxonberg/server/mud/platform/idea/persistence/QuantityMarshaller';
import type { Unit } from '@saxonberg/server/mud/lib/quantity';
import { installV1QuantityTagTables } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '@saxonberg/server/mud/lib/perception/modalities/__tests__/test-helpers';
import { TemplatePaths } from '@saxonberg/server/mud/lib/paths';
import '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import { rememberFabric } from '@saxonberg/server/mud/lib/material/__tests__/fabrics';
import { standMaterials } from '@saxonberg/server/mud/lib/material/__tests__/materials';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

// Every test here simulates hundreds of game-days of growth through the real
// verb path, and the acceptance walk runs two full stage ladders. The default
// 5s per-test budget is tight for that, and tighter under parallel load.
vi.setConfig({ testTimeout: 120_000 });

interface Doc extends Record<string, unknown> {
  _id?: string;
}

const PH = TemplateApplier.templatePath;
const DORMS = DormWarren.DORMS_EXTENT;

// The rows this stand-up reads live in four packs (content-packs wave 3).
const PACKS = fileURLToPath(new URL("../../../../../", import.meta.url));
const SEEDS = `${PACKS}test-fixtures/content/`;
const OBJECTS = `${PACKS}generic-objects/content/`;
const PRODUCE = `${PACKS}trade-farming/content/`;
const SPECIES = `${PACKS}species/content/`;
const PLATFORM = `${PACKS}platform/content/`;
const CONTENT = fileURLToPath(
  new URL('../../../../../', import.meta.url),
);

const DAY = 86_400; // game-seconds per game-day
/** The game second the clock starts at: day 2, 18:40 (the light and the season the dorm reads). */
const BASE = 240_000;
let now = BASE;
function setNow(gameSeconds: number): void {
  now = BASE + gameSeconds;
}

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

/** Load a real seed YAML from disk and register it at `path`. */
function addSeed(path: string, file: string): void {
  const parsed = YAML.parse(readFileSync(file, 'utf-8')) as Record<
    string,
    unknown
  >;
  // ⭐ A row's kind seeds with it (idea-rows: water, a ceramic and a
  // houseplant extend their kinds, which state the family's lines).
  if (typeof parsed.extends === 'string' && !col('content').some((d) => d.path === parsed.extends)) {
    const parent = parsed.extends;
    const owner = readdirSync(PACKS).find((pk) => existsSync(`${PACKS}${pk}/content${parent}.yaml`));
    if (owner) addSeed(parent, `${PACKS}${owner}/content${parent}.yaml`);
  }
  col('content').push({
    _id: `d-${++idCounter}`,
    path,
    // A child row names its parent rather than a class (an aroma under its root).
    ...(typeof parsed.extends === 'string' ? { extends: parsed.extends } : { class: parsed.class as string }),
    data: (parsed.data as Record<string, unknown>) ?? {},
  });
}

const LILY_SPECIES =
  '/stuff/idea/species/plantae/tracheophyta/liliopsida/alismatales/araceae/' +
  'spathiphyllum/wallisii';
const SNAKE_SPECIES =
  '/stuff/idea/species/plantae/tracheophyta/liliopsida/asparagales/asparagaceae/' +
  'dracaena/trifasciata';

/**
 * Every template this scenario touches, from the REAL seed files — the
 * dorm shell, the gardening objects, and the material / species / body-plan
 * rows they reference.
 */
function seedDomain(): void {
  col('content').push({ _id: `d-${++idCounter}`, path: PH, class: PH, data: {} });
  // ⭐ The engine's own rows plus the hall's exit kinds — every exit in
  // the world is a clone of a kind row now.
  for (const row of KERNEL_CONTENT_ROWS) {
    col('content').push({ _id: `d-${++idCounter}`, ...row });
  }
  // The parent of every holding's building row (paint D6).
  col('content').push({ _id: `d-${++idCounter}`, path: '/system/residence/idea/holding-building', class: '/system/residence/idea/HoldingBuilding', data: { shortDescription: 'house' } });
  for (const [path, cls] of [
    ['/world/terminus/eternal/duncan-hall/idea/exits/floor-stair', '/world/terminus/eternal/duncan-hall/idea/FloorStairExit'],
    ['/system/residence/idea/exits/way-out', '/system/residence/idea/CirculationExit'],
    ['/world/terminus/eternal/duncan-hall/idea/exits/dorm-door', '/world/terminus/eternal/duncan-hall/idea/DormDoor'],
    ['/stuff/idea/exits/stair', '/platform/idea/Exit'],
  ] as const) {
    col('content').push({ _id: `d-${++idCounter}`, path, class: cls, data: {} });
  }

  addSeed(DormWarren.WARREN_PATH, `${SEEDS}world/terminus/eternal/duncan-hall/idea/dorm-warren.yaml`);
  // D16 step 2: the unit's degenerate one-room programme row.
  addSeed(
    DormWarren.PROGRAMME_PATH,
    `${SEEDS}world/terminus/eternal/duncan-hall/idea/dorm-programme.yaml`,
  );
  // The one building its plan names (harbors review, 2026-11-03 — the
  // plan is the programme row's own; no blueprint row).
  addSeed(
    '/world/terminus/eternal/duncan-hall/idea/dorm-building',
    `${SEEDS}world/terminus/eternal/duncan-hall/idea/dorm-building.yaml`,
  );
  addSeed(DormRoom.SCOPE, `${SEEDS}world/terminus/eternal/duncan-hall/unit/room.yaml`);
  // The unit plan's zone — each let unit is a copy of it (zone-instancing D5).
  addSeed(
    DormRoom.SCOPE.slice(0, DormRoom.SCOPE.lastIndexOf('/')),
    `${SEEDS}world/terminus/eternal/duncan-hall/unit.yaml`,
  );
  addSeed(
    DormWarren.CORRIDOR_TEMPLATE,
    `${SEEDS}world/terminus/eternal/duncan-hall/place/corridor.yaml`,
  );
  addSeed(
    DormWarren.LOBBY_PATH,
    `${SEEDS}world/terminus/eternal/duncan-hall/place/corridor.yaml`,
  );
  /*
   * ⭐ The sandbox's door. A circle belongs to the player who owns it, so
   * the crossing stands in the room they hold — and a dorm room IS the
   * bedroom, the whole room being the whole home. It is a `props:` entry
   * like the bed, so the harness has to seed it like the bed.
   */
  addSeed(
    '/platform/thing/sandbox/wardrobe',
    `${PLATFORM}platform/thing/sandbox/wardrobe.yaml`,
  );
  // ⭐ The bed kind the dorm bed extends (thing-rows W7).
  addSeed('/stuff/thing/kind/bed', `${OBJECTS}stuff/thing/kind/bed.yaml`);
  for (const f of ['bed', 'desk', 'footlocker', 'tap']) {
    addSeed(
      `/world/terminus/eternal/duncan-hall/thing/${f}`,
      `${SEEDS}world/terminus/eternal/duncan-hall/thing/${f}.yaml`,
    );
  }
  // The gardening objects.
  addSeed('/trade/farming/thing/pot/starter', `${PRODUCE}trade/farming/thing/pot/starter.yaml`);
  addSeed('/trade/farming/thing/pot/small', `${PRODUCE}trade/farming/thing/pot/small.yaml`);
  addSeed('/trade/farming/thing/pot/large', `${PRODUCE}trade/farming/thing/pot/large.yaml`);
  addSeed('/trade/farming/thing/plant/peace-lily', `${PRODUCE}trade/farming/thing/plant/peace-lily.yaml`);
  addSeed('/trade/farming/thing/plant/snake-plant', `${PRODUCE}trade/farming/thing/plant/snake-plant.yaml`);
  addSeed('/trade/farming/thing/seed/peace-lily', `${PRODUCE}trade/farming/thing/seed/peace-lily.yaml`);
  addSeed('/trade/farming/thing/seed/snake-plant', `${PRODUCE}trade/farming/thing/seed/snake-plant.yaml`);
  addSeed('/stuff/thing/vessel/watering-can', `${OBJECTS}stuff/thing/vessel/watering-can.yaml`);
  // ⭐ The run the dorm room stands up for its basin (the default, `Plumbed`).
  addSeed('/stuff/thing/fixture/iron-run', `${OBJECTS}stuff/thing/fixture/iron-run.yaml`);
  // ⭐ The winter coat the footlocker is born with (the climate build, D18).
  addSeed('/stuff/thing/clothes/greatcoat', `${OBJECTS}stuff/thing/clothes/greatcoat.yaml`);
  // …and the `long-coat` kind it extends (thing-rows W7).
  addSeed('/stuff/thing/clothes/kind/long-coat', `${OBJECTS}stuff/thing/clothes/kind/long-coat.yaml`);
  // …and its fabric form, which the real world's catalogue registers.
  rememberFabric({ key: 'felted', layerBand: 1, loft: 0.6, weaveDensity: 0.9, drape: 0.3 });
  // ⭐ …and the `sack` kind it extends (thing-rows W4).
  addSeed('/stuff/thing/kind/sack', `${OBJECTS}stuff/thing/kind/sack.yaml`);
  addSeed('/stuff/thing/vessel/soil-sack', `${OBJECTS}stuff/thing/vessel/soil-sack.yaml`);
  // Materials + taxonomy the above reference.
  // The dorm's mana lamp (TPA reform W5): the DOMESTIC half of the
  // device category, seated by the room's `props:` like the bed and the
  // desk. It needs arcana's class registered as well as its row, which
  // `registerPackSource` below does.
  addSeed(
    '/system/arcana/thing/mana-lamp',
    `${CONTENT}arcana/content/thing/mana-lamp.yaml`,
  );
  // The dorm's phone charger (aether-devices D12) — the energy pack's row
  // and class, seated by `props:` beside the lamp.
  addSeed(
    '/system/energy/thing/charger',
    `${CONTENT}energy/content/thing/charger.yaml`,
  );
  addSeed(
    '/stuff/idea/material/bulk/water',
    `${CONTENT}base-library/elsewhere/stuff/content/idea/material/bulk/water.yaml`,
  );

  addSeed(
    '/stuff/idea/material/bulk/potting-soil',
    `${CONTENT}base-library/elsewhere/stuff/content/idea/material/bulk/potting-soil.yaml`,
  );
  addSeed(
    '/stuff/idea/material/ceramic/ceramic',
    `${CONTENT}base-library/elsewhere/stuff/content/idea/material/ceramic/ceramic.yaml`,
  );
  addSeed(
    '/stuff/idea/material/alloy/steel',
    `${CONTENT}base-library/elsewhere/stuff/content/idea/material/alloy/steel.yaml`,
  );
  // The aromas those materials name, which load with them.
  const earth = PerceptionApi.aromas().remember('/base-library/aromas/living/earth', {}, null);
  PerceptionApi.aromas().remember('/base-library/aromas/living/earth/loam', {}, earth);
  PerceptionApi.aromas().remember('/base-library/aromas/living/cut-leaves', {}, null);
  addSeed(
    '/stuff/idea/material/tissue/plant-tissue',
    `${CONTENT}base-library/elsewhere/stuff/content/idea/material/tissue/plant-tissue.yaml`,
  );
  addSeed('/stuff/idea/species/BodyPlan/sessile', `${SPECIES}stuff/idea/species/BodyPlan/sessile.yaml`);
  addSeed(
    '/stuff/idea/species/plantae',
    `${CONTENT}species/elsewhere/stuff/content/idea/species/plantae.yaml`,
  );
  addSeed(
    LILY_SPECIES,
    `${CONTENT}species/elsewhere/stuff/content/idea/species/plantae/tracheophyta/` +
      `liliopsida/alismatales/araceae/spathiphyllum/wallisii.yaml`,
  );
  addSeed(
    SNAKE_SPECIES,
    `${CONTENT}species/elsewhere/stuff/content/idea/species/plantae/tracheophyta/` +
      `liliopsida/asparagales/asparagaceae/dracaena/trifasciata.yaml`,
  );
}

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
  // The arcana pack's `src/`, so `/system/arcana/thing/ManaLamp` (the
  // dorm's own wall lamp) resolves — the same registration a pack test
  // makes for a sibling pack.
  ModuleApi.registerPackSource(`${PACKS}arcana/src`, '/system/arcana');
  ModuleApi.registerPackSource(`${PACKS}energy/src`, '/system/energy');
  seedDomain();
  // The materials the seeded rows cite — loaded with each row in a world
  // (constituents, load-on-use W8); this store ships no material rows, so
  // they stand in blank, as the cold read answered before.
  const cited = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') {
      if (v.includes('/idea/material/')) cited.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  const rows = new Set(col('content').map((d) => (d as { path?: string }).path));
  for (const d of col('content')) walk((d as { data?: unknown }).data);
  standMaterials([...cited].filter((p) => !rows.has(p)));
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
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>) => {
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
    },
  );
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
  // Every marshaller PRODUCTION seeds, read off disk — this scenario walks
  // real content (materials with conductivity, an Avatar's body state), and
  // a unit whose marshaller is missing falls through to a clone of a
  // template the test store doesn't hold. The shared
  // `installV1QuantityMarshallers` helper's hand-kept unit list has fallen
  // behind the `Unit` union, so the seed directory is the honest source.
  // A compound unit's row sits in `compound/` (row-folders W5), so the walk recurses.
  for (const file of readdirSync(`${PLATFORM}platform/idea/persistence/QuantityMarshaller/`, { recursive: true }) as string[]) {
    if (!file.endsWith('.yaml')) continue;
    const unit = (
      YAML.parse(
        readFileSync(`${PLATFORM}platform/idea/persistence/QuantityMarshaller/${file}`, 'utf-8'),
      ) as { data?: { unit?: string } }
    ).data?.unit as Unit | undefined;
    if (!unit) continue;
    registerMarshallerForTest(() => {
      const m = new QuantityMarshaller<typeof unit>();
      (m as unknown as { unit: Unit }).unit = unit;
      return m;
    }, QuantityMarshaller.pathFor(unit));
  }
  installV1QuantityTagTables();
  buildAllModalities();
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
}

/**
 * Stand the taxonomy up as LIVE singletons. `Organism.getSpecies()`
 * resolves `_speciesPath` through `findByTemplatePath` — a live-instance
 * lookup, not a clone — so a species row sitting in the store is invisible
 * until something materializes it (a content pack's job in production).
 */
async function bootTaxonomy(): Promise<void> {
  await StuffApi.singleton('/stuff/idea/species/BodyPlan/sessile');
  await StuffApi.singleton('/stuff/idea/species/plantae');
  await StuffApi.singleton(LILY_SPECIES);
  await StuffApi.singleton(SNAKE_SPECIES);
  // Materials resolve the same way — `BulkSlot.getMaterial()` and
  // `Tangible.getMaterial()` both walk `findByTemplatePath`, so an
  // unmaterialized row reads as "this holder is empty".
  for (const path of [
    '/stuff/idea/material/bulk/water',
    '/stuff/idea/material/bulk/potting-soil',
    '/stuff/idea/material/ceramic/ceramic',
    '/stuff/idea/material/alloy/steel',
    '/stuff/idea/material/tissue/plant-tissue',
  ]) {
    await StuffApi.singleton(path);
  }
}

async function bootRegistries(): Promise<void> {
  const groups = makeStuffAtPath(
    () => new GroupRegistry(),
    '/platform/idea/registry/GroupRegistry',
  );
  await groups.onCreate();
  const parcels = makeStuffAtPath(
    () => new ParcelRegistry(),
    '/platform/idea/registry/ParcelRegistry',
  );
  await parcels.onCreate();
}

async function warren(): Promise<DormWarren> {
  return StuffApi.singleton<DormWarren>(DormWarren.WARREN_PATH);
}

function reset(): void {
  vi.restoreAllMocks();
  ParcelApi._resetRegistryRefForReload();
  // `StuffApi.clearAll()` wipes the WorldClockRegistry out of the
  // template-path index, but `WorldClockLogic` deliberately keeps a private
  // pointer to it across the clear (so `_advanceForTesting` keeps working).
  // The result is a registry that answers `WorldClockApi.getNow()` while
  // being INVISIBLE to `findByTemplatePath` — and that lookup is exactly the
  // clock guard every reconcile-on-read mixin opens with, so from the second
  // test onward every growth reconcile would silently no-op. Carry the
  // instance across the clear so the two views agree. (This is what the
  // Caster / Respiration suites avoid by never clearing at all; a suite that
  // must clear has to do this instead.)
  const clock = StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry);
  StuffApi.clearAll();
  if (clock) StuffApi.register(clock);
  WorldClockApi._resetForTesting();
}

function ctxFor(giver: Stuff, verb: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: makeStuff(() => new Place()) as never,
    commandText: verb,
    executionId: 'test',
    commandId: 'test',
    verb,
    command: CommandDefinition.fromYaml(
      `verbs: [${verb}]\ncontroller: Noop\ndescription: stub\n`,
      '<test>',
    ),
  });
}

async function run(
  controller: { execute(m: never, c: CommandContext): unknown },
  giver: Stuff,
  model: CommandModel,
  ctx: CommandContext,
): Promise<void> {
  await withRootContext(null, 'houseplant.test', async () => {
    ExecutionContextApi.tagActingAuthor(giver);
    await TestHarnessApi.actAs(ctx.commandGiver, () => controller.execute(model as never, ctx));
  });
}

function rejection(ctx: CommandContext): string | null {
  const rej = ctx.getNotes().find((n) => n.kind === 'controller-rejected') as
    | { reason?: string }
    | undefined;
  return rej?.reason ?? null;
}

/* ─────────────────────────── scene readers ─────────────────────────── */

function findIn<T>(
  host: Stuff & Container,
  pred: (s: Stuff) => boolean,
): T | null {
  return (host.getDeepContents().find(pred) as T | undefined) ?? null;
}

const potIn = (room: Stuff & Container): PlantPot | null =>
  findIn<PlantPot>(room, (s) => s instanceof PlantPot);
const plantIn = (room: Stuff & Container): Plant | null =>
  findIn<Plant>(room, (s) => s instanceof Plant);
const canIn = (room: Stuff & Container): WateringCan | null =>
  findIn<WateringCan>(room, (s) => s instanceof WateringCan);
const deskIn = (room: Stuff & Container): Desk | null =>
  findIn<Desk>(room, (s) => s instanceof Desk);
const lockerIn = (room: Stuff & Container): Chest | null =>
  findIn<Chest>(room, (s) => s instanceof Chest);
/** The tap — the room's unbounded water source. */
function tapIn(room: Stuff & Container): Stuff | null {
  return (
    room
      .getDeepContents()
      .find(
        (s) =>
          MixinApi.isBulkable(s) &&
          !(s instanceof WateringCan) &&
          !(s instanceof PlantPot) &&
          s.getBulkMaterialPath('interior') === '/stuff/idea/material/bulk/water',
      ) ?? null
  );
}

/**
 * ⭐⭐ **How bright this place GETS**, not what it is doing this minute
 * — `peakSignalAt`, the same read `GrowingMixin` takes.
 *
 * ⚠ It used to be `signalAt`, and that was the same number until the
 * envelope build: a room's lux was an authored constant. Now the dorm
 * room follows the sun through its window, so `signalAt` answers a
 * question about the CLOCK (these tests run at midnight, where it is
 * 0.08 lux and correctly so) while every assertion below is about the
 * ROOM — whether a peace lily can live on that desk.
 */
function luxAt(loc: Stuff & Container): number {
  const vision = PerceptionApi.modalityByName('vision');
  const light = (vision.peakSignalAt(loc) as Light | null) ?? Light.ZERO;
  return light.intensity.rawValue();
}

/** The long-description lines the condition augmenter appends. */
function conditionLines(plant: Plant): string {
  const augs = (
    plant as unknown as {
      constructor: {
        markupAugmenters: Array<(s: string, h: unknown, v: unknown) => string>;
      };
    }
  ).constructor.markupAugmenters;
  return augs.reduce((text, aug) => aug(text, plant, plant), '');
}

async function makeAvatar(playerId: string): Promise<Avatar> {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  // Hands for the can and the pot (size and carrying W8).
  return withHands(av);
}

/* ══════════════════ Wave 6 — content, placement, the loop ═════════════ */

describe('the dorm houseplant — content and placement', () => {
  beforeEach(async () => {
    reset();
    installStore();
    await AppSettings.warm();
    await bootRegistries();
    await bootTaxonomy();
    // The clock LAST: `AppSettings.warm()` applies the configured scale, so
    // installing the test provider before it would have the scale reset out
    // from under the anchor. The provider hands `now` to the clock
    // through `toRealSeconds`, so `setNow(gameSeconds)` means what it says
    // at any scale (the Wet.test.ts idiom).
    setNow(0);
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    reset();
  });

  it('a fresh dorm room comes with a planted pot on the desk, a can, and water', async () => {
    const w = await warren();
    const room = await w.admit(seedUnit(1, 1));

    const pot = potIn(room);
    const plant = plantIn(room);
    const can = canIn(room);
    const tap = tapIn(room);
    const desk = deskIn(room);

    expect(pot).not.toBeNull();
    expect(plant).not.toBeNull();
    expect(can).not.toBeNull();
    expect(tap).not.toBeNull();

    // Soil-filled, and the plant is IN THE SLOT (not merely in the pot) —
    // a slot-only-or-contents-only occupant is the capture-slice trap.
    expect(pot!.hasSoil()).toBe(true);
    expect(pot!.getSoilVolume()).toBeGreaterThan(0);
    expect(pot!.getOccupant(PLANT_SLOT)).toBe(plant);
    expect(pot!.getContents()).toContain(plant);
    expect(plant!.getBed()).toBe(pot);

    // Resting on the desk (the `on:` placement key).
    expect((pot!.getPlacement()?.host ?? null)).toBe(desk);

    // ⭐ A warm coat where a new player wakes (the climate build, D18): the
    // footlocker is born with the greatcoat, offered and not worn.
    const footlocker = room
      .getContents()
      .find((f) => (f as Stuff).getTemplatePath() === '/world/terminus/eternal/duncan-hall/thing/footlocker');
    expect(footlocker).toBeDefined();
    const inLocker = MixinApi.isContainer(footlocker as Stuff)
      ? (footlocker as unknown as Stuff & Container).getContents()
      : [];
    expect(
      inLocker.some((c) => (c as Stuff).getTemplatePath() === '/stuff/thing/clothes/greatcoat'),
    ).toBe(true);

    // A real peace lily: species resolved, alive, healthy, and its own host.
    expect(plant!.getSpecies()?.getBinomial()).toBe('Spathiphyllum wallisii');
    expect(plant!.isAlive()).toBe(true);
    expect(plant!.getConditionBand()).toBe('healthy');
    // ⭐ A plant is a thing kept by its container (persistence-model D3).
    expect(MixinApi.isPersistable(plant!)).toBe(false);

    // The room is lit enough for it, and the tap is inexhaustible.
    expect(luxAt(room as Stuff & Container)).toBeGreaterThanOrEqual(20);
    expect(plant!.getLimitingFactor()).toBeNull();
  });

  it('the care loop runs through real verbs: fill at the tap, water the plant', async () => {
    const w = await warren();
    const room = await w.admit(seedUnit(1, 1));
    const plant = plantIn(room)!;
    const can = canIn(room)!;
    const tap = tapIn(room)!;
    // ⚠ This suite stands up no parcel registry, so the dorm's premises
    // cites no main and the tap would read `unplumbed` (water-supply D2) —
    // a true answer about the test world, not about the care loop. The tap
    // runs on its own water here; the supply is `WaterFixture`'s own suite.
    (tap as unknown as { setNatural(v: boolean): void }).setNatural(true);
    const tenant = await makeAvatar('tenant');
    ContainmentApi.move(tenant, room as unknown as Stuff & Container);
    ContainmentApi.move(can, tenant); // carried — the verb needs it in hand

    // Let the soil dry a while so there is room for water.
    plant.getVigor();
    setNow(6 * DAY);
    const before = plant.getSoilMoisture();
    expect(before).toBeLessThan(1);

    // `fill` the can at the tap.
    const fillCtx = ctxFor(tenant, 'fill');
    await run(
      makeStuff(() => new FillController()),
      tenant,
      {
        target: { stuff: can, raw: 'can' },
        source: { stuff: tap, raw: 'tap', prep: 'from' },
      } as unknown as CommandModel,
      fillCtx,
    );
    expect(can.getBulkAmount('interior').rawValue()).toBeGreaterThan(0);

    // `water` the plant. ⚠ The source is what the binder would bind for
    // bare `water` — the carried vessels (`water.yaml`'s `me:i` default);
    // a controller test skips the binder (`lint:controller-resolution`).
    const ctx = ctxFor(tenant, 'water');
    await run(
      makeStuff(() => new WaterController()),
      tenant,
      {
        target: { stuff: plant, raw: 'lily' },
        source: { stuff: [can], raw: '' },
      } as unknown as CommandModel,
      ctx,
    );
    expect(rejection(ctx)).toBeNull();
    expect(plant.getSoilMoisture()).toBeGreaterThan(before);
  });

  it('the dim corridor is a genuinely darker place, and the cause line says so', async () => {
    const w = await warren();
    const room = await w.admit(seedUnit(1, 1));
    const plant = plantIn(room)!;
    const pot = potIn(room)!;
    const tenant = await makeAvatar('tenant');
    ContainmentApi.move(tenant, room as unknown as Stuff & Container);
    // The darker place is the CORRIDOR, not the footlocker: a plant is not
    // kept in a chest (the footlocker has a lid since thing-rows W4), and
    // room-to-room placement is
    // what carries the light axis, which is why this build authors ambient
    // light on the corridor (`dim`, 9 lux) as well as the room (`lit`, 30).
    const corridor = (StuffApi.findAllByTemplatePath(
      DormWarren.CORRIDOR_TEMPLATE,
    )[0] ??
      (await StuffApi.clone(
        DormWarren.CORRIDOR_TEMPLATE,
      ))) as unknown as Stuff & Container;
    expect(corridor).toBeTruthy();

    plant.getVigor();
    // Keep it watered throughout so LIGHT is the only variable — and stay
    // inside the `seedling` stage (30 good game-days), because the starter
    // pot's 0.5 L cannot carry the lily's `young` root demand and ROOT would
    // otherwise become the limiting factor instead.
    // Every two game days: the starter pot holds about four days' water,
    // and on the one clock's vigor (two game days to follow its limit) a
    // dry last day shows (one-clock W3).
    for (let d = 2; d <= 12; d += 2) {
      setNow(d * DAY);
      plant.waterPlant(1);
    }
    expect(plant.getLimitingFactor()).toBeNull();
    expect(luxAt(room as unknown as Stuff & Container)).toBeGreaterThanOrEqual(20);

    expect(luxAt(corridor)).toBeLessThan(luxAt(room as unknown as Stuff & Container));

    // Out into the corridor.
    // A game day there, not four: a dark place starves a lily inside a
    // few game days on the one clock (one-clock W3).
    ContainmentApi.move(pot, corridor);
    setNow(13 * DAY);
    plant.waterPlant(1);
    expect(plant.getLimitingFactor()).toBe('light');
    expect(conditionLines(plant)).toContain('not getting enough light');

    // Back out onto the desk and the cause clears.
    ContainmentApi.move(pot, room as unknown as Stuff & Container);
    setNow(14 * DAY);
    plant.waterPlant(1);
    expect(plant.getLimitingFactor()).toBeNull();
  });

  it('⭐ the acceptance walk: soil → plant → tend → flower → outgrow → repot', async () => {
    const w = await warren();
    const room = await w.admit(seedUnit(1, 1));
    const tenant = await makeAvatar('tenant');
    ContainmentApi.move(tenant, room as unknown as Stuff & Container);

    // Acquire the kit (buyability itself is proven in the store test).
    const sack = await StuffApi.clone<Stuff>('/stuff/thing/vessel/soil-sack');
    const small = await StuffApi.clone<PlantPot>('/trade/farming/thing/pot/small');
    const seed = await StuffApi.clone<Seed>('/trade/farming/thing/seed/snake-plant');
    // Two hands (size and carrying W8): the pot and the seed in hand, the
    // sack set down beside the tenant — within reach for `pour`.
    ContainmentApi.move(sack as Stuff & Containable, room as unknown as Stuff & Container);
    for (const item of [small, seed]) {
      ContainmentApi.move(item as Stuff & Containable, tenant);
    }
    expect(small.hasSoil()).toBe(false);

    // 1. `pour` the soil in — no new verb for filling a pot.
    await run(
      makeStuff(() => new PourController()),
      tenant,
      {
        source: { stuff: sack, raw: 'sack' },
        target: { stuff: small, raw: 'pot', prep: 'into' },
      } as unknown as CommandModel,
      ctxFor(tenant, 'pour'),
    );
    expect(small.hasSoil()).toBe(true);

    // 2. `plant` the seed.
    const plantCtx = ctxFor(tenant, 'plant');
    await run(
      makeStuff(() => new PlantController()),
      tenant,
      {
        seed: { stuff: seed, raw: 'seed' },
        pot: { stuff: small, raw: 'pot', prep: 'in' },
      } as unknown as CommandModel,
      plantCtx,
    );
    expect(rejection(plantCtx)).toBeNull();
    const grown = small.getOccupant(PLANT_SLOT) as Plant;
    expect(grown).toBeInstanceOf(Plant);
    expect(grown.getSpecies()?.getBinomial()).toBe('Dracaena trifasciata');
    expect(seed.isDestroyed()).toBe(true);

    // 3. Tend it. The snake plant's `established` demand (1.2 L) exceeds the
    //    small pot's 0.5 L, so it advances and then binds.
    for (let d = 10; d <= 700; d += 10) {
      setNow(d * DAY);
      grown.waterPlant(1);
    }
    expect(grown.getLimitingFactor()).toBe('root');
    expect(conditionLines(grown)).toContain('outgrown its pot');
    const stalledAt = grown.getGrowthStage();
    expect(grown.isAlive()).toBe(true); // stalls, never dies of it

    // 4. Buy the large pot, fill it, `repot`.
    const large = await StuffApi.clone<PlantPot>('/trade/farming/thing/pot/large');
    ContainmentApi.move(large, room as unknown as Stuff & Container);
    const sack2 = await StuffApi.clone<Stuff>('/stuff/thing/vessel/soil-sack');
    ContainmentApi.move(sack2 as Stuff & Containable, tenant);
    await run(
      makeStuff(() => new PourController()),
      tenant,
      {
        source: { stuff: sack2, raw: 'sack' },
        target: { stuff: large, raw: 'large pot', prep: 'into' },
      } as unknown as CommandModel,
      ctxFor(tenant, 'pour'),
    );
    expect(large.hasSoil()).toBe(true);

    const repotCtx = ctxFor(tenant, 'repot');
    await run(
      makeStuff(() => new RepotController()),
      tenant,
      {
        plant: { stuff: grown, raw: 'snake plant' },
        pot: { stuff: large, raw: 'large pot', prep: 'into' },
      } as unknown as CommandModel,
      repotCtx,
    );
    expect(rejection(repotCtx)).toBeNull();
    expect(large.getOccupant(PLANT_SLOT)).toBe(grown);
    expect(grown.getLimitingFactor()).toBeNull(); // the bind is released

    // 5. Maturation resumes, it flowers, and it sets a seed.
    for (let d = 710; d <= 1400; d += 10) {
      setNow(d * DAY);
      grown.waterPlant(1);
    }
    const stageOrder = ['seedling', 'young', 'established', 'mature'];
    expect(stageOrder.indexOf(grown.getGrowthStage())).toBeGreaterThan(
      stageOrder.indexOf(stalledAt),
    );
    expect(grown.getGrowthStage()).toBe('mature');
    expect(grown.isFlowering()).toBe(true);
    // The seed clone is a real async chain (template read + gated clone),
    // not one microtask — poll for it.
    let setSeed: Seed | undefined;
    for (let i = 0; i < 50 && !setSeed; i++) {
      await new Promise((r) => setTimeout(r, 5));
      setSeed = large.getContents().find((c) => c instanceof Seed) as Seed;
    }
    expect(setSeed).toBeInstanceOf(Seed);
    if (!setSeed) throw new Error('unreachable — asserted above');
    // …and that seed grows the same species: the loop closes with no money.
    expect(setSeed.getGrowsIntoPath()).toBe('/trade/farming/thing/plant/snake-plant');
  });
});

/* ══════════════════ Wave 7 — durability where it matters ══════════════ */

describe('the dorm houseplant — durability', () => {
  beforeEach(async () => {
    reset();
    installStore();
    await AppSettings.warm();
    await bootRegistries();
    await bootTaxonomy();
    // The clock LAST: `AppSettings.warm()` applies the configured scale, so
    // installing the test provider before it would have the scale reset out
    // from under the anchor. The provider hands `now` to the clock
    // through `toRealSeconds`, so `setNow(gameSeconds)` means what it says
    // at any scale (the Wet.test.ts idiom).
    setNow(0);
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    reset();
  });

  /**
   * Reap the room (capture + destruct) and re-admit a fresh clone.
   *
   * Destructing the room evacuates its contents rather than culling them,
   * so the pot and its plant can outlive the room object. In production the
   * residency sweep culls that cold tail; here we cull it explicitly, since
   * leaving a live plant registered under the key its record now owns is
   * exactly the `(scope, key)` collision the spine refuses.
   */
  async function reapAndReadmit(
    w: DormWarren,
    room: Stuff & Container,
    unit: string,
  ): Promise<Stuff & Container> {
    // ⭐ The room's record carries the pot and its plant (persistence-model
    // D3 — a plant has no record of its own), so one capture of the room is
    // the whole checkpoint. Snapshot the subtree BEFORE anything is torn
    // down — a destroyed room no longer answers `getDeepContents`.
    const subtree = room.getDeepContents() as Stuff[];
    await PersistableApi.capture(room); // under its own key, `<unit>/room`
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    if (!room.isDestroyed()) StuffApi.destruct(room);
    // Destructing the room evacuates rather than culls, so the pot and its
    // plant can outlive it. In production the residency sweep culls that
    // cold tail; leaving a live plant registered under the key its record
    // now owns is exactly the `(scope, key)` collision the spine refuses.
    for (const s of subtree) {
      if (s instanceof Plant || s instanceof PlantPot) StuffApi.unregister(s);
    }
    return (await w.admit(unit)) as unknown as Stuff & Container;
  }

  it('a potted plant on the desk survives a reap/restore intact', async () => {
    const w = await warren();
    const unit = seedUnit(1, 1);
    const room = await w.admit(unit);
    const plant = plantIn(room)!;

    // Give it real state to lose.
    plant.getVigor();
    for (let d = 4; d <= 40; d += 4) {
      setNow(d * DAY);
      plant.waterPlant(1);
    }
    const before = {
      moisture: plant.getSoilMoisture(),
      vigor: plant.getVigor(),
      stage: plant.getGrowthStage(),
      soil: potIn(room)!.getSoilVolume(),
    };

    const reborn = await reapAndReadmit(w, room as unknown as Stuff & Container, unit);

    const pot2 = potIn(reborn);
    const plant2 = plantIn(reborn);
    expect(pot2).not.toBeNull();
    expect(plant2).not.toBeNull();
    // Its pot and soil, its slot occupancy, and its resting surface.
    expect(pot2!.getSoilVolume()).toBeCloseTo(before.soil, 6);
    expect(pot2!.getOccupant(PLANT_SLOT)).toBe(plant2);
    expect(pot2!.getContents()).toContain(plant2);
    expect((pot2!.getPlacement()?.host ?? null)).toBe(deskIn(reborn));
    // Its growth state — nested in the room's record (persistence-model D3).
    expect(plant2!.getSoilMoisture()).toBeCloseTo(before.moisture, 4);
    expect(plant2!.getVigor()).toBeCloseTo(before.vigor, 4);
    expect(plant2!.getGrowthStage()).toBe(before.stage);
  });

  it('⭐ carry it out of the dorm and it goes with you — it rides your record (persistence-model D3)', async () => {
    const w = await warren();
    const unit = seedUnit(1, 1);
    const room = await w.admit(unit);
    const plant = plantIn(room)!;
    const pot = potIn(room)!;
    const tenant = await makeAvatar('tenant');
    ContainmentApi.move(tenant, room as unknown as Stuff & Container);

    plant.getVigor();
    for (let d = 4; d <= 40; d += 4) {
      setNow(d * DAY);
      plant.waterPlant(1);
    }
    // Pick the pot up: the plant now rides the AVATAR's record, nested in
    // the pot's slice — a plant has no record of its own.
    ContainmentApi.move(pot, tenant);
    const stage = plant.getGrowthStage();
    const vigorAtPack = plant.getVigor();

    await PersistableApi.capture(tenant);

    const records = col('holder_snapshots');
    expect(records.some((r) => r.scope === '/trade/farming/thing/plant/peace-lily')).toBe(false);
    const avatarRec = records.find(
      (r) => r.scope === tenant.getTemplatePath(),
    )!;
    expect(JSON.stringify(avatarRec.state)).toContain('/trade/farming/thing/plant/peace-lily');

    // Time passes while everything is torn down, then the avatar restores.
    setNow(80 * DAY);
    for (const s of [plant, pot, tenant]) StuffApi.unregister(s);
    StuffApi.unregister(room);

    const reborn = makeStuffAtPath(
      () => new Avatar(),
      `/platform/agent/Avatar/tenant`,
    );
    reborn.setPlayerId('tenant');
    await PersistableApi.materialize(reborn);

    const carriedPot = findIn<PlantPot>(
      reborn as unknown as Stuff & Container,
      (s) => s instanceof PlantPot,
    );
    const carriedPlant = findIn<Plant>(
      reborn as unknown as Stuff & Container,
      (s) => s instanceof Plant,
    );
    expect(carriedPot).not.toBeNull();
    expect(carriedPlant).not.toBeNull();
    expect(carriedPlant!.getGrowthStage()).toBe(stage);
    expect(carriedPot!.getOccupant(PLANT_SLOT)).toBe(carriedPlant);

    // And it kept GROWING across the gap, not merely survived it: with no
    // watering for 40 game-days its vigor fell.
    expect(carriedPlant!.getVigor()).toBeLessThan(vigorAtPack);
    expect(carriedPlant!.getSoilMoisture()).toBeLessThan(1);
  });

  it('⭐ two dorm rooms, two plants, no bleed', async () => {
    const w = await warren();
    const u1 = seedUnit(1, 1);
    const u2 = seedUnit(1, 2);
    const r1 = await w.admit(u1);
    const r2 = await w.admit(u2);
    const p1 = plantIn(r1)!;
    const p2 = plantIn(r2)!;

    // Same template, two rooms' records.
    expect(p1.getTemplatePath()).toBe(p2.getTemplatePath());

    // Tend one, neglect the other.
    p1.getVigor();
    p2.getVigor();
    for (let d = 4; d <= 60; d += 4) {
      setNow(d * DAY);
      p1.waterPlant(1);
    }
    expect(p1.getVigor()).toBeGreaterThan(p2.getVigor());

    // Round-trip BOTH and the divergence holds. One `reconcile()` reaps every
    // empty room, so the two rooms have to be captured and culled together
    // rather than one at a time.
    const subtrees = [r1, r2].map(
      (r) => (r as unknown as Stuff & Container).getDeepContents() as Stuff[],
    );
    // Each room under its own stashed key (`<unit>/room`) — it carries its pot and plant.
    for (const r of [r1, r2]) await PersistableApi.capture(r as Stuff);
    await (w as unknown as { reconcile(): Promise<void> }).reconcile();
    for (const s of subtrees.flat()) {
      if (s instanceof Plant || s instanceof PlantPot) StuffApi.unregister(s);
    }
    const r1b = (await w.admit(u1)) as unknown as Stuff & Container;
    const r2b = (await w.admit(u2)) as unknown as Stuff & Container;
    const p1b = plantIn(r1b)!;
    const p2b = plantIn(r2b)!;
    expect(p1b.getVigor()).toBeGreaterThan(p2b.getVigor());
  });

  it('a dead plant is still dead after restore, and is not re-seeded', async () => {
    const w = await warren();
    const unit = seedUnit(1, 1);
    const room = await w.admit(unit);
    const plant = plantIn(room)!;

    plant.getVigor();
    setNow(12 * 360 * DAY); // a simulated real year of total neglect
    expect(plant.getConditionBand()).toBe('dead');

    const reborn = await reapAndReadmit(w, room as unknown as Stuff & Container, unit);
    const plant2 = plantIn(reborn)!;
    expect(plant2.getConditionBand()).toBe('dead');
    expect(plant2.isDead()).toBe(true);
    // `seedBornWith` does NOT re-run on a room that has a record, so no
    // replacement lily appears alongside the dead one.
    const plants = (reborn.getDeepContents() as Stuff[]).filter(
      (s) => s instanceof Plant,
    );
    expect(plants).toHaveLength(1);
  });

  it('the abandonment rule holds and is observable', async () => {
    // Growing ⇒ cultivated ⇒ durable — but durable IN A PERSISTABLE HOST.
    // Left loose in a transient room, a plant goes down with it and does not
    // come back. One rule across all owned things; no rescue registry, no
    // boot walk.
    const w = await warren();
    const room = await w.admit(seedUnit(1, 1));
    const plant = plantIn(room)!;
    const pot = potIn(room)!;

    const transient = makeStuff(() => new Place());
    ContainmentApi.move(pot, transient);
    expect(plant.getBed()).toBe(pot);

    // Cull the transient room. Nothing captured it, so nothing wrote a
    // record: `ContainerMixin.cleanupOnDestruct` has nowhere to evacuate a
    // top-level room's contents to, so it destroys the pot outright, and the
    // plant is left stranded inside a dead room — unreachable, and with no
    // record to be brought back from.
    StuffApi.destruct(transient);
    expect(pot.isDestroyed()).toBe(true);
    expect(transient.isDestroyed()).toBe(true);
    expect(plant.getBed()).toBeNull(); // its slot went with the pot

    // ⭐ No plant record anywhere (persistence-model D3): nothing carries
    // the tended state forward — no rescue registry, no boot walk.
    const records = col('holder_snapshots');
    expect(records.some((r) => r.scope === '/trade/farming/thing/plant/peace-lily')).toBe(false);
  });

  it('growth advances across a multi-day absence with no player and no scheduler', async () => {
    const w = await warren();
    const room = await w.admit(seedUnit(1, 1));
    const plant = plantIn(room)!;

    plant.getVigor();
    const stage = plant.getGrowthStage();
    expect(stage).toBe('seedling');

    // Nobody logs in; nothing ticks. One read, much later.
    setNow(40 * DAY); // over three real days
    expect(plant.getSoilMoisture()).toBe(0); // the absence was integrated
    expect(plant.getVigor()).toBeLessThan(0.7); // and it cost the plant
  });
});
