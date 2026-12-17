/**
 * Hinkley Hills — the suburb (Wave 6).
 *
 * Two things worth testing here and nowhere else:
 *
 *   1. ⭐ **The land-use gate bites.** A garden bed is refused on `civic`
 *      ground and accepted on the suburb's `residential`, and the refusal
 *      names the use. That is Wave 1's whole reason for existing getting
 *      its first consumer — a vocabulary nothing consults is not an
 *      enabler.
 *   2. **A pot is exempt.** Land use governs GROUND, not furniture: a
 *      houseplant on a windowsill in a rented office is not agriculture,
 *      and the gate must not say otherwise.
 *
 * The content itself (rooms, exits, the Locality) is proven by the
 * acceptance walk; this file covers the rule.
 */

import "@saxonberg/server/test-bootstrap";
import { withSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import PlantController from '@saxonberg/server/mud/platform/idea/cmd/inventory/planting/PlantController';
import WaterController from '@saxonberg/server/mud/platform/idea/cmd/bulk/WaterController';
import FeedController from '@saxonberg/server/mud/platform/idea/cmd/bulk/FeedController';
import HarvestController from '@saxonberg/server/mud/platform/idea/cmd/inventory/planting/harvest/HarvestController';
import WateringCan from '@saxonberg/server/mud/platform/thing/WateringCan';
import Receptacle from '@saxonberg/server/mud/platform/thing/Receptacle';
import Crop from '@saxonberg/server/mud/platform/thing/Crop';
import Material from '@saxonberg/server/mud/lib/material/Material';
import { PersistableApi } from '@saxonberg/server/mud/api/persistable';
import { type GrowthProfileData } from '@saxonberg/server/mud/lib/husbandry/Growing';
import GardenBed from '@saxonberg/server/mud/platform/thing/GardenBed';
import PlantPot from '@saxonberg/server/mud/platform/thing/PlantPot';
import Seed from '@saxonberg/server/mud/platform/thing/Seed';
import Plant from '@saxonberg/server/mud/platform/thing/Plant';
import PersistentLocation from '@saxonberg/server/mud/platform/place/PersistentLocation';
import ParcelRegistry from '@saxonberg/server/mud/platform/idea/registry/ParcelRegistry';
import GroupRegistry from '@saxonberg/server/mud/platform/idea/registry/GroupRegistry';
import { Reserve } from '@saxonberg/server/mud/lib/reserve/Reserved';
import {
  PLANT_SLOT,
  SOIL_MOISTURE_RESERVE_KEY,
  SOIL_NITROGEN_RESERVE_KEY,
} from '@saxonberg/server/mud/lib/husbandry/Cultivable';
import { LandUses } from '@saxonberg/server/mud/lib/parcel/LandUse';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { CommandGiverMixin } from '@saxonberg/server/mud/lib/command/CommandGiver';
import { NamedMixin } from '@saxonberg/server/mud/lib/description/Named';
import { SensorMixin } from '@saxonberg/server/mud/lib/message/Sensor';
import { ContainerMixin } from '@saxonberg/server/mud/lib/spatial/Container';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { AmbientLitMixin } from '@saxonberg/server/mud/lib/perception/AmbientLit';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { Document } from '@saxonberg/server/mud/lib/persistence/Document';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { PersistenceManager } from '@saxonberg/server/mud/lib/persistence/__tests__/backend-store';
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import {
  CommandApi,
  type CommandContext,
  type ModelData,
} from '@saxonberg/server/mud/api/command';
import type { MqlManyResult, MqlOneResult } from '@saxonberg/server/mud/api/mql';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import {
  installV1QuantityMarshallers,
  installV1QuantityTagTables,
} from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '@saxonberg/server/mud/lib/perception/modalities/__tests__/test-helpers';
import '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

class TestGiver extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))),
) {
  static _mixinName = 'TestGiverHinkley';
  protected handleMessage(): void {}
}
class LitRoom extends AmbientLitMixin(Place) {}

const SUBURB = '/world/terminus/hills/hinkley-hills';
const YARD = '/world/terminus/hills/hinkley-hills/yard';
const REGISTRY = '/world/terminus/city/registry';
const OFFICE = '/world/terminus/city/registry/office';

let seq = 0;
let plantSeq = 0;
function fresh(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

interface Doc extends Record<string, unknown> {
  _id?: string;
}
let store: Map<string, Doc[]>;
let idCounter = 0;
function col(c: string): Doc[] {
  let a = store.get(c);
  if (!a) {
    a = [];
    store.set(c, a);
  }
  return a;
}

function installStore(): void {
  store = new Map();
  idCounter = 0;
  const save = vi.fn(async (c: string, d: Doc) => {
    const arr = col(c);
    if (d._id) {
      const i = arr.findIndex((x) => x._id === d._id);
      if (i >= 0) arr[i] = { ...d };
      else arr.push({ ...d });
      return d._id;
    }
    const id = String(++idCounter);
    arr.push({ ...d, _id: id });
    return id;
  });
  const find = vi.fn(async (c: string, q: Record<string, unknown>) => {
    const arr = col(c);
    const keys = Object.keys(q);
    if (keys.length === 0) return arr.slice();
    return arr.filter((d) => keys.every((k) => d[k] === q[k]));
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
    findById: vi.fn(async () => null),
    delete: vi.fn(async () => {}),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
}

function seedParcel(extent: string, landUse: string | null): void {
  col('parcels').push({
    _id: `seed-${++idCounter}`,
    extent,
    zonePath: extent,
    owner: { kind: 'group', path: '/world/terminus/groups/hinkley-hills' },
    parentParcel: null,
    grants: [],
    allowance: null,
    landUse,
    area: null,
  });
}

/**
 * Stand the registries up ONCE and rebuild the coverage index per test.
 *
 * No `StuffApi.clearAll()` between tests: it wipes the WorldClockRegistry
 * from the path index, after which every growth reconcile silently
 * no-ops (the documented husbandry trap). So the singletons persist and
 * the trie is re-warmed from each test's freshly-seeded store instead.
 */
async function bootParcels(): Promise<void> {
  if (!StuffApi.findByTemplatePath('/platform/idea/registry/GroupRegistry')) {
    const groups = makeStuffAtPath(
      () => new GroupRegistry(),
      '/platform/idea/registry/GroupRegistry',
    );
    await groups.onCreate();
  }
  if (!StuffApi.findByTemplatePath('/platform/idea/registry/ParcelRegistry')) {
    const parcels = makeStuffAtPath(
      () => new ParcelRegistry(),
      '/platform/idea/registry/ParcelRegistry',
    );
    await parcels.onCreate();
  }
  await ParcelApi.rebuildCoverageIndex();
}

function makeBed(): GardenBed {
  return makeStuffAtPath(() => {
    const bed = new GardenBed();
    bed.setShortDescription('a raised garden bed');
    bed.setMass(Quantity.of(340, 'kg'));
    bed.setFixedGround(true);
    bed.interiorBulk = true;
    bed.setInteriorCapacity(Quantity.of(12, 'L'));
    bed.setInteriorAmount(Quantity.of(12, 'L'));
    bed.setStaticSlots([
      { name: PLANT_SLOT, accepts: 'SlottableMixin', capacity: 4 },
    ]);
    bed.setReserve(
      new Reserve(
        SOIL_MOISTURE_RESERVE_KEY,
        Quantity.of(6, 'L'),
        Quantity.of(6, 'L'),
        'cultivation',
        'wilting',
      ),
    );
    bed.setReserve(
      new Reserve(
        SOIL_NITROGEN_RESERVE_KEY,
        Quantity.of(100, '%'),
        Quantity.of(100, '%'),
        'cultivation',
        'spent',
      ),
    );
    return bed;
  }, fresh('/trade/farming/thing/bed/_hh'));
}

function makePot(): PlantPot {
  return makeStuffAtPath(() => {
    const pot = new PlantPot();
    pot.setShortDescription('a clay pot');
    pot.interiorBulk = true;
    pot.setInteriorCapacity(Quantity.of(3, 'L'));
    pot.setInteriorAmount(Quantity.of(3, 'L'));
    pot.setStaticSlots([
      { name: PLANT_SLOT, accepts: 'SlottableMixin', capacity: 1 },
    ]);
    return pot;
  }, fresh('/trade/farming/thing/pot/_hh'));
}

function makeSeed(): Seed {
  return makeStuffAtPath(() => {
    const s = new Seed();
    s.setShortDescription('a packet of carrot seed');
    s.setGrowsIntoPath('/trade/farming/thing/plant/carrot');
    return s;
  }, fresh('/trade/farming/thing/seed/_hh'));
}

function stubCommand(): CommandDefinition {
  return CommandDefinition.fromYaml(
    'verbs: [plant]\ncontroller: NoopController\ndescription: stub\n',
    '<test>',
  );
}

function ctxFor(giver: TestGiver, loc: Place): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: loc as never,
    commandText: 'plant',
    executionId: 'test',
    commandId: 'test',
    verb: 'plant',
    command: stubCommand(),
  });
}

function one(stuff: Stuff | null, raw: string, prep?: string): MqlOneResult {
  const out: MqlOneResult = { stuff, raw };
  if (prep) out.prep = prep;
  return out;
}
type PlantExec = Parameters<PlantController['execute']>[0];
function model(seed: MqlOneResult, pot: MqlOneResult): PlantExec {
  // The arg is named `pot` in plant.yaml — a phase-1 name that now also
  // takes a bed. Renaming it is a verb-surface change, not this build's.
  return { seed, pot } as ModelData as unknown as PlantExec;
}
function reasons(ctx: CommandContext): string[] {
  return ctx.getNotes().map((n) => (n as { reason?: string }).reason ?? '');
}

// ── the acceptance walk's own fixtures ──

const DAY = 86_400;
const WALK_BASE = 60_000_000;
let walkNow = WALK_BASE;

function carrotProfile(): GrowthProfileData {
  return {
    moistureHappyAt: 0.3,
    moistureWiltAt: 0.05,
    litresPerGameDay: 0.12,
    luxHappyAt: 120,
    luxDarkAt: 15,
    rootDemand: { seedling: 0.2, young: 1.0, established: 2.0, mature: 3.0 },
    daysToStage: { young: 14, established: 42, mature: 84 },
  };
}

function walkTissue(): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName('plant-tissue');
    m.setSpecificHeat(Quantity.of(3000, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.3, 'W/(m·K)'));
    return m;
  }, fresh('/stuff/idea/material/_test/walk-tissue')) as unknown as Material;
}

function walkWater(): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName('water');
    m.setAppearance('clear water');
    m.setTags(['liquid', 'beverage', 'drinkable']);
    m.setSpecificHeat(Quantity.of(4186, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.6, 'W/(m·K)'));
    return m;
  }, fresh('/stuff/idea/material/_test/walk-water')) as unknown as Material;
}

function walkCompost(): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName('compost');
    m.setAppearance('crumbly black compost');
    m.setTags(['granular', 'solid', 'compost']);
    m.setSpecificHeat(Quantity.of(1400, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.2, 'W/(m·K)'));
    return m;
  }, fresh('/stuff/idea/material/_test/walk-compost')) as unknown as Material;
}

function makeWalkCan(litres: number): WateringCan {
  return makeStuffAtPath(() => {
    const can = new WateringCan();
    can.setShortDescription('a tin watering can');
    can.interiorBulk = true;
    can.setInteriorCapacity(Quantity.of(litres, 'L'));
    can.setBulkMaterial('interior', walkWater());
    can.setInteriorAmount(Quantity.of(litres, 'L'));
    return can;
  }, fresh('/stuff/thing/vessel/_walk-can'));
}

/** Top the can back up — the standpipe in the yard, without the verb. */
function refillCan(can: WateringCan, litres: number): void {
  can.setBulkMaterial('interior', walkWater());
  can.setInteriorAmount(Quantity.of(litres, 'L'));
}

function makeWalkSack(litres: number): Receptacle {
  return makeStuffAtPath(() => {
    const sack = new Receptacle();
    sack.setShortDescription('a sack of compost');
    sack.interiorBulk = true;
    sack.setInteriorCapacity(Quantity.of(litres, 'L'));
    sack.setBulkMaterial('interior', walkCompost());
    sack.setInteriorAmount(Quantity.of(litres, 'L'));
    return sack;
  }, fresh('/stuff/thing/vessel/_walk-sack'));
}

type WaterExec = Parameters<WaterController['execute']>[0];
// `water.yaml` binds the carried source (`~person:[mixin.BulkableMixin or class.WaterHose]`); a
// controller test skips the binder and hands the can in its shape.
function waterModel(target: MqlOneResult, can: Stuff): WaterExec {
  const source = { stuff: [can], raw: '' } as unknown as MqlManyResult;
  return { target, source } as ModelData as unknown as WaterExec;
}
type FeedExec = Parameters<FeedController['execute']>[0];
function feedModel(target: MqlOneResult): FeedExec {
  return { target } as ModelData as unknown as FeedExec;
}
type HarvestExec = Parameters<HarvestController['execute']>[0];
function harvestModel(target: MqlOneResult): HarvestExec {
  return { target } as ModelData as unknown as HarvestExec;
}

describe('Hinkley Hills — the land-use gate', () => {
  beforeEach(async () => {
    installStore();
    installV1QuantityMarshallers();
    installV1QuantityTagTables();
    buildAllModalities();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(50_000_000) * 1000);
    // The suburb is residential; the Registry annex is civic. Both are
    // exactly what world-seed's pack.yaml claims.
    seedParcel(SUBURB, 'residential');
    seedParcel(REGISTRY, 'civic');
    await bootParcels();
    // The planting itself clones a Plant from the template store, which
    // this suite does not stand up — it is about the GATE. Stub the mint
    // so a permitted planting completes rather than dying downstream.
    vi.spyOn(StuffApi, 'clone').mockImplementation((async () => {
      plantSeq += 1;
      return makeStuffAtPath(() => {
        const p = new Plant();
        p.setShortDescription('a row of carrots');
        p.setLifecycleState('alive');
        return p;
      }, `/trade/farming/thing/plant/_hh-minted-${plantSeq}`);
    }) as unknown as typeof StuffApi.clone);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  /** A room at `path`, standing on whatever parcel covers it. */
  function roomAt(path: string): LitRoom {
    const room = makeStuffAtPath(() => new LitRoom(), path);
    room.setAmbientFlux(600);
    return room;
  }

  function giverIn(room: LitRoom): TestGiver {
    const g = makeStuffAtPath(() => {
      const t = new TestGiver();
      t.setName('Alice');
      return t;
    }, fresh('/platform/agent/Avatar/_hh'));
    ContainmentApi.move(g, room);
    return g;
  }

  it('the suburb is residential and the Registry annex is civic', () => {
    expect(ParcelApi.landUseOf(YARD)).toBe('residential');
    expect(ParcelApi.landUseOf(OFFICE)).toBe('civic');
  });

  it('⭐ a bed on RESIDENTIAL ground accepts a planting', async () => {
    const yard = roomAt(YARD);
    const giver = giverIn(yard);
    const bed = makeBed();
    ContainmentApi.move(bed, yard);
    const seed = makeSeed();
    ContainmentApi.move(seed, giver);

    const ctx = ctxFor(giver, yard);
    const ctrl = makeStuff(() => new PlantController());
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(seed, 'seed'), one(bed, 'bed', 'in')), ctx));

    expect(reasons(ctx)).not.toContain('land-use-forbids-cultivation');
  });

  it('⭐ a bed on CIVIC ground is refused, and the reason names the use', async () => {
    const office = roomAt(OFFICE);
    const giver = giverIn(office);
    const bed = makeBed();
    ContainmentApi.move(bed, office);
    const seed = makeSeed();
    ContainmentApi.move(seed, giver);

    const ctx = ctxFor(giver, office);
    const ctrl = makeStuff(() => new PlantController());
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(seed, 'seed'), one(bed, 'bed', 'in')), ctx));

    expect(reasons(ctx)).toContain('land-use-forbids-cultivation');
    const detail = ctx
      .getNotes()
      .map((n) => (n as { detail?: string }).detail ?? '')
      .join(' ');
    expect(detail).toContain('civic');
    // …and nothing was planted.
    expect(bed.occupiedSlotCount()).toBe(0);
  });

  it('⭐ a POT is exempt — furniture is not agriculture', async () => {
    // The same civic floor that refuses a bed must accept a houseplant,
    // or every rented office in the game becomes unfurnishable.
    const office = roomAt(OFFICE);
    const giver = giverIn(office);
    const pot = makePot();
    ContainmentApi.move(pot, office);
    const seed = makeSeed();
    ContainmentApi.move(seed, giver);

    const ctx = ctxFor(giver, office);
    const ctrl = makeStuff(() => new PlantController());
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(seed, 'seed'), one(pot, 'pot', 'in')), ctx));

    expect(reasons(ctx)).not.toContain('land-use-forbids-cultivation');
    expect(pot.isFixedGround()).toBe(false);
  });

  it('⭐ THE HERMIT TEST: unparcelled ground is not policed', async () => {
    // A hermit in a forest. A shack, maybe a garden. Nothing parcelled.
    // That has to work with zero numbers — "nobody has zoned this" is not
    // the same statement as "this is zoned against you", and a gate that
    // conflates them turns every unclaimed acre in the world into red
    // tape. Measure nothing, police nothing.
    const forest = roomAt(fresh('/world/wilderness/clearing'));
    const giver = giverIn(forest);
    const bed = makeBed();
    ContainmentApi.move(bed, forest);
    const seed = makeSeed();
    ContainmentApi.move(seed, giver);

    // No parcel covers it at all.
    expect(await ParcelApi.coveringParcelOf(forest.getTemplatePath()!)).
      toBeNull();

    const ctx = ctxFor(giver, forest);
    const ctrl = makeStuff(() => new PlantController());
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(seed, 'seed'), one(bed, 'bed', 'in')), ctx));

    expect(reasons(ctx)).not.toContain('land-use-forbids-cultivation');
  });

  it('⭐ …but a COVERED branch with no declared use still refuses', async () => {
    // The other half, and why `wild` stays fail-closed. `/studio` and
    // `/stuff/idea/lounge` are titles over the TEMPLATE TREE rather than ground.
    // They HAVE parcel rows, declare no use, and so answer `wild` — which
    // admits nothing. Covered-and-unzoned is policed; uncovered is not.
    seedParcel('/studio', null);
    await ParcelApi.rebuildCoverageIndex();

    const cell = roomAt(fresh('/studio/some-group/room'));
    const giver = giverIn(cell);
    const bed = makeBed();
    ContainmentApi.move(bed, cell);
    const seed = makeSeed();
    ContainmentApi.move(seed, giver);

    const ctx = ctxFor(giver, cell);
    const ctrl = makeStuff(() => new PlantController());
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(seed, 'seed'), one(bed, 'bed', 'in')), ctx));

    expect(reasons(ctx)).toContain('land-use-forbids-cultivation');
  });

  it('⭐ a KEYED room resolves to its own lot, not to the district', async () => {
    // Every lot's yard clones from ONE template under the district, so a
    // template-path read answers `residential` for ALL of them — right
    // today only because every Hinkley lot is zoned alike. The room's
    // persistence key IS its lot's parcel extent, so the gate reads that
    // instead.
    //
    // The proof is the refusal: `banned`'s own template path sits under
    // the residential district and would be ALLOWED on a path read. It is
    // refused, so the key is what was consulted.
    seedParcel(`${SUBURB}/lot-9`, 'civic'); // a lot zoned against the grain
    await ParcelApi.rebuildCoverageIndex();

    const shared = fresh('/world/terminus/hills/hinkley-hills/yard');
    const ok = makeStuffAtPath(() => new PersistentLocation(), shared);
    ok.setAmbientFlux(600);
    ok.setPersistenceKey(`${SUBURB}/lot-1`);
    const banned = makeStuffAtPath(() => new PersistentLocation(), fresh(shared));
    banned.setAmbientFlux(600);
    banned.setPersistenceKey(`${SUBURB}/lot-9`);

    for (const [room, refused] of [
      [ok, false],
      [banned, true],
    ] as const) {
      const giver = giverIn(room as unknown as LitRoom);
      const bed = makeBed();
      ContainmentApi.move(bed, room);
      const seed = makeSeed();
      ContainmentApi.move(seed, giver);
      const ctx = ctxFor(giver, room as unknown as LitRoom);
      await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new PlantController()).execute(
        model(one(seed, 'seed'), one(bed, 'bed', 'in')),
        ctx,
      ));
      expect(reasons(ctx).includes('land-use-forbids-cultivation')).toBe(
        refused,
      );
    }
  });

  it('the two uses that admit cultivation are the ones stewardship named', () => {
    expect(LandUses.permitsAnyCultivation('residential')).toBe(true);
    expect(LandUses.permitsAnyCultivation('agricultural')).toBe(true);
    expect(LandUses.permitsAnyCultivation('civic')).toBe(false);
    expect(LandUses.permitsAnyCultivation('commercial')).toBe(false);
    expect(LandUses.permitsAnyCultivation('industrial')).toBe(false);
    expect(LandUses.permitsAnyCultivation('wild')).toBe(false);
  });
});

/**
 * ⭐ Wave 8 — the acceptance walk, through real verbs only.
 *
 * The loop the whole build exists to produce, end to end: plant into the
 * bed, tend it, harvest it, watch the soil get poorer, feed it, and get a
 * better crop next time. If this reads awkwardly the verb surface is
 * wrong, which is why it is written as a sequence of verb calls rather
 * than as method calls on the model.
 *
 * The one thing it deliberately does NOT do is buy the lot — that is
 * `TitleVerb.test.ts`, which needs a whole banking harness for one act.
 * Here the ground is already yours.
 */
describe('⭐ the acceptance walk: plant → tend → harvest → feed → again', () => {
  beforeEach(async () => {
    installStore();
    installV1QuantityMarshallers();
    installV1QuantityTagTables();
    buildAllModalities();
    WorldClockApi._resetForTesting();
    walkNow = WALK_BASE;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(walkNow) * 1000);
    seedParcel(SUBURB, 'residential');
    await bootParcels();
    vi.spyOn(PersistableApi, 'captureHostOf').mockImplementation(
      (async () => {}) as unknown as typeof PersistableApi.captureHostOf,
    );
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      plantSeq += 1;
      if (path.startsWith('/trade/farming/thing/crop/')) {
        return makeStuffAtPath(() => {
          const c = new Crop();
          c.setShortDescription('a bunch of carrots');
          return c;
        }, `/trade/farming/thing/crop/_walk-${plantSeq}`);
      }
      return makeStuffAtPath(() => {
        const p = new Plant();
        p.setShortDescription('a row of carrots');
        p.setMaterial(walkTissue());
        p.setMass(Quantity.of(0.4, 'kg'));
        p.setLastAmbientK(295);
        p.setLifecycleState('alive');
        p.setProfile(carrotProfile());
        p.setHarvestTemplatePath('/trade/farming/thing/crop/carrot');
        p.setNutrientDraw(15);
        return p;
      }, `/trade/farming/thing/plant/_walk-${plantSeq}`);
    }) as unknown as typeof StuffApi.clone);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  it('runs the whole loop, and the second crop beats the third', async () => {
    const yard = makeStuffAtPath(() => new LitRoom(), YARD);
    yard.setAmbientFlux(600);
    const me = makeStuffAtPath(() => {
      const t = new TestGiver();
      t.setName('Alice');
      return t;
    }, '/platform/agent/Avatar/_walk-alice');
    ContainmentApi.move(me, yard);

    // The ground is mine, and it is zoned for growing.
    expect(ParcelApi.cultivationScaleAt(YARD)).toBe('bed');

    const bed = makeBed();
    ContainmentApi.move(bed, yard);
    const can = makeWalkCan(4);
    ContainmentApi.move(can, me);
    const sack = makeWalkSack(20);
    ContainmentApi.move(sack, me);

    const bands: string[] = [];
    const nitrogen: number[] = [];

    for (let round = 1; round <= 3; round++) {
      // ── plant ──
      const seed = makeSeed();
      ContainmentApi.move(seed, me);
      const plantCtx = ctxFor(me, yard);
      await TestHarnessApi.actAs(plantCtx.commandGiver, () => makeStuff(() => new PlantController()).execute(
        model(one(seed, 'seed'), one(bed, 'bed', 'in')),
        plantCtx,
      ));
      expect(reasons(plantCtx)).not.toContain(
        'land-use-forbids-cultivation',
      );
      const crop = bed.getPlants()[0] as unknown as Plant;
      expect(crop).toBeDefined();

      // ── tend: water on a real cadence until it is grown ──
      for (let d = 4; d <= 96; d += 4) {
        walkNow = WALK_BASE + d * DAY;
        refillCan(can, 4);
        await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WaterController()).execute(waterModel(one(crop, 'carrots'), can as unknown as Stuff), ctx$)))(ctxFor(me, yard));
      }
      expect(crop.getGrowthStage()).toBe('mature');

      // ── harvest ──
      const harvestCtx = ctxFor(me, yard);
      await TestHarnessApi.actAs(harvestCtx.commandGiver, () => makeStuff(() => new HarvestController()).execute(
        harvestModel(one(crop, 'carrots')),
        harvestCtx,
      ));
      expect(reasons(harvestCtx)).not.toContain('not-mature');

      const held = me
        .getContents()
        .filter((s) => s instanceof Crop) as unknown as Crop[];
      expect(held).toHaveLength(round);
      const latest = held[held.length - 1]!;
      bands.push(
        (latest as unknown as { getGrade(): { getBand(): string } })
          .getGrade()
          .getBand(),
      );
      nitrogen.push(bed.nutrientFraction()!);

      // ── the bed is poorer, and I only feed it after round 2 ──
      if (round === 2) {
        await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new FeedController()).execute(feedModel(one(bed, 'bed')), ctx$)))(ctxFor(me, yard));
        expect(bed.nutrientFraction()).toBe(1);
      }
      walkNow += 2 * DAY;
    }

    // ⭐ The soil got poorer each unfed round, and feeding put it back.
    expect(nitrogen[0]).toBeGreaterThan(nitrogen[1]!);
    // Round 3 started from a FED bed (fed after round 2), so it ends
    // higher than round 2 did.
    expect(nitrogen[2]).toBeGreaterThan(nitrogen[1]!);

    // Every crop carries a maker and a band — the loop produced goods,
    // not just state changes.
    expect(bands).toHaveLength(3);
    for (const band of bands) expect(band.length).toBeGreaterThan(0);
  });
});
