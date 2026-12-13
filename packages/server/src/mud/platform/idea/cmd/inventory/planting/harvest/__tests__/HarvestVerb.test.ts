/**
 * `harvest` — taking the crop off a mature plant (Hinkley Hills Wave 5).
 *
 * Three claims worth testing, and one of them is the reason the whole
 * `_worstLimiting` field exists:
 *
 *   1. The crop is minted, stamped and handed over; the plant ends.
 *   2. ⭐ The GRADE is weakest-link. Two plants finishing in identical
 *      condition grade differently when one had a bad stretch — which
 *      cannot be recovered from the smoothed vigor after the fact.
 *   3. Nitrogen is exported, so an unfed bed yields worse each round.
 */

import "../../../../../../../../test-bootstrap";
import { AdvancementMixin } from '../../../../../../../lib/advancement/Advancement';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import HarvestController from '../HarvestController';
import HarvestWordedController from '../HarvestWordedController';
import Plant from '../../../../../../thing/Plant';
import Crop from '../../../../../../thing/Crop';
import type { Crafted } from '../../../../../../../lib/craft/Crafted';
import GardenBed from '../../../../../../thing/GardenBed';
import Tool from '../../../../../../thing/Tool';
import Material from '../../../../../../../lib/material/Material';
import { Reserve } from '../../../../../../../lib/reserve/Reserved';
import { type GrowthProfileData } from '../../../../../../../lib/husbandry/Growing';
import {
  PLANT_SLOT,
  SOIL_MOISTURE_RESERVE_KEY,
  SOIL_NITROGEN_RESERVE_KEY,
} from '../../../../../../../lib/husbandry/Cultivable';
import { Quantity } from '../../../../../../../lib/quantity';
import { CommandGiverMixin } from '../../../../../../../lib/command/CommandGiver';
import { NamedMixin } from '../../../../../../../lib/description/Named';
import { SensorMixin } from '../../../../../../../lib/message/Sensor';
import { ContainerMixin } from '../../../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../../../lib/spatial/Containable';
import { AmbientLitMixin } from '../../../../../../../lib/perception/AmbientLit';
import { Idea } from '../../../../../../../lib/stuff/Idea';
import Place from '../../../../../../../lib/stuff/Place';
import type { Stuff } from '../../../../../../../lib/stuff/Stuff';
import { ShadowApi } from '../../../../../../../api/shadow';
import { StuffApi } from '../../../../../../../api/stuff';
import { MixinApi } from '../../../../../../../api/mixin';
import { ContainmentApi } from '../../../../../../../api/containment';
import { PersistableApi } from '../../../../../../../api/persistable';
import { WorldClockApi } from '../../../../../../../api/worldclock';
import { Document } from '../../../../../../../lib/persistence/Document';
import { CommandDefinition } from '../../../../../../../lib/command/CommandDefinition';
import {
  CommandApi,
  type CommandContext,
  type ModelData,
} from '../../../../../../../api/command';
import type { MqlOneResult } from '../../../../../../../api/mql';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../../../../lib/security/__tests__/test-setup';
import {
  installV1QuantityMarshallers,
  installV1QuantityTagTables,
} from '../../../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '../../../../../../../lib/perception/modalities/__tests__/test-helpers';
import '../../../../../registry/WorldClockRegistry';
import { TestHarnessApi } from '../../../../../../../api/test-harness';

class TestGiver extends AdvancementMixin(
  SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))),
)
) {
  static _mixinName = 'TestGiverHarvest';
  received: unknown[] = [];
  protected handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}
class LitRoom extends AmbientLitMixin(Place) {}

const BASE = 40_000_000;
let now = BASE;
function setNow(s: number): void {
  now = BASE + s;
}
let seq = 0;
function freshPath(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

const CROP_PATH = '/trade/farming/thing/crop/_test-carrot';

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

function tissue(): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName('plant-tissue');
    m.setSpecificHeat(Quantity.of(3000, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.3, 'W/(m·K)'));
    return m;
  }, freshPath('/stuff/idea/material/_test/harv-tissue')) as unknown as Material;
}

function makePlant(opts: { harvestable?: boolean } = {}): Plant {
  return makeStuffAtPath(() => {
    const p = new Plant();
    p.setShortDescription('a row of carrots');
    p.setMaterial(tissue());
    p.setMass(Quantity.of(0.5, 'kg'));
    p.setLastAmbientK(295);
    p.setLifecycleState('alive');
    p.setProfile(carrotProfile());
    if (opts.harvestable !== false) p.setHarvestTemplatePath(CROP_PATH);
    p.setNutrientDraw(15);
    return p;
  }, freshPath('/trade/farming/thing/plant/_harv'));
}

function makeBed(nitrogen = 100, water = 6): GardenBed {
  return makeStuffAtPath(() => {
    const bed = new GardenBed();
    bed.setShortDescription('a raised garden bed');
    bed.setMass(Quantity.of(340, 'kg'));
    bed.interiorBulk = true;
    bed.setInteriorCapacity(Quantity.of(12, 'L'));
    bed.setInteriorAmount(Quantity.of(12, 'L'));
    bed.setStaticSlots([
      { name: PLANT_SLOT, accepts: 'SlottableMixin', capacity: 4 },
    ]);
    bed.setReserve(
      new Reserve(
        SOIL_MOISTURE_RESERVE_KEY,
        Quantity.of(water, 'L'),
        Quantity.of(water, 'L'),
        'cultivation',
        'wilting',
      ),
    );
    bed.setReserve(
      new Reserve(
        SOIL_NITROGEN_RESERVE_KEY,
        Quantity.of(100, '%'),
        Quantity.of(nitrogen, '%'),
        'cultivation',
        'spent',
      ),
    );
    return bed;
  }, freshPath('/trade/farming/thing/bed/_harv'));
}

function forceStage(plant: Plant, stage: string): void {
  (plant as unknown as { growthStage: string }).growthStage = stage;
}
function forceWorst(plant: Plant, worst: number): void {
  (plant as unknown as { _worstLimiting: number })._worstLimiting = worst;
}

function stubCommand(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
    '<test>',
  );
}

function makeContext(giver: TestGiver, location: Place): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
    commandText: 'harvest',
    executionId: 'test',
    commandId: 'test',
    verb: 'harvest',
    command: stubCommand('harvest'),
  });
}

function one(stuff: Stuff | null, raw: string): MqlOneResult {
  return { stuff, raw };
}
type HarvestExecModel = Parameters<HarvestController['execute']>[0];
function model(
  target: MqlOneResult,
  tool?: MqlOneResult,
): HarvestExecModel {
  return { target, tool } as ModelData as unknown as HarvestExecModel;
}
function noteReasons(ctx: CommandContext): string[] {
  return ctx.getNotes().map((n) => (n as { reason?: string }).reason ?? '');
}

/**
 * Narrow a minted crop to the `Crafted` interface. `getGrade` comes from
 * the inner `GradedMixin`, which TypeScript does not surface on an
 * anonymous mixin base — `MixinApi.isCrafted` is the shipped way through
 * (`Crafted extends Graded`).
 */
function crafted(s: Stuff | undefined): Crafted {
  expect(s).toBeDefined();
  expect(MixinApi.isCrafted(s!)).toBe(true);
  return s as unknown as Crafted;
}

let deeds: Array<{ discipline: string; difficulty: string; outcome: string }>;
let cropSeq = 0;

describe('harvest <plant>', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    installV1QuantityMarshallers();
    installV1QuantityTagTables();
    buildAllModalities();
    // Destructing the plant runs its cleanup capture, which preloads
    // marshallers. Nothing here asserts on the record store, so a no-op
    // resolver keeps the teardown quiet (the OfficeController precedent).
    Document.setMarshallerResolver(
      () => undefined,
      async () => undefined,
    );
    WorldClockApi._resetForTesting();
    setNow(0);
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
    deeds = [];
    vi.spyOn(PersistableApi, 'captureHostOf').mockImplementation(
      (async () => {}) as unknown as typeof PersistableApi.captureHostOf,
    );
    // The crop mint goes through the gated clone path; stand in a fresh
    // Crop so the test exercises the stamp rather than the template store.
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      if (path !== CROP_PATH) throw new Error(`no template ${path}`);
      cropSeq += 1;
      return makeStuffAtPath(() => {
        const c = new Crop();
        c.setShortDescription('a bunch of carrots');
        return c;
      }, `/trade/farming/thing/crop/_minted-${cropSeq}`);
    }) as unknown as typeof StuffApi.clone);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  function scene(): { giver: TestGiver; room: LitRoom; bed: GardenBed } {
    const room = makeStuff(() => new LitRoom());
    room.setAmbientFlux(400);
    // At a PATH: the maker's mark is a durable templatePath, so a
    // pathless giver would stamp an empty maker — which is the shape a
    // real Avatar never has.
    const giver = makeStuffAtPath(() => {
      const g = new TestGiver();
      g.setName('Alice');
      return g;
    }, freshPath('/platform/agent/Avatar/_harv-alice'));
    // Credits land on the giver's own creditDeed since the OO sweep —
    // the instance is the capture seam.
    vi.spyOn(
      giver as unknown as {
        creditDeed(sub: {
          discipline: string;
          difficulty: string;
          outcome: string;
        }): Promise<void>;
      },
      'creditDeed',
    ).mockImplementation(async (subcheck) => {
      deeds.push(subcheck);
    });
    ContainmentApi.move(giver, room);
    const bed = makeBed();
    ContainmentApi.move(bed, room);
    return { giver, room, bed };
  }

  /** Seat a mature plant with a chosen worst-limiting history. */
  function ripe(bed: GardenBed, worst = 1): Plant {
    const p = makePlant();
    bed.seatInSlot(p, PLANT_SLOT);
    forceStage(p, 'mature');
    forceWorst(p, worst);
    return p;
  }

  it('⭐ mints the crop, hands it over, and ENDS the plant', async () => {
    const { giver, room, bed } = scene();
    const plant = ripe(bed);

    const ctrl = makeStuff(() => new HarvestController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(plant, 'carrots')), ctx$)))(makeContext(giver, room));

    const crop = giver.getContents().find((s) => s instanceof Crop);
    expect(crop).toBeDefined();
    expect(plant.isDestroyed()).toBe(true);
    // …and the bed has its place back.
    expect(bed.occupiedSlotCount()).toBe(0);
    expect(bed.hasFreePlantSlot()).toBe(true);
  });

  it('the crop carries a MAKER and a band', async () => {
    const { giver, room, bed } = scene();
    const plant = ripe(bed);

    const ctrl = makeStuff(() => new HarvestController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(plant, 'carrots')), ctx$)))(makeContext(giver, room));

    const crop = crafted(giver.getContents().find((s) => s instanceof Crop));
    expect(crop.getMaker()).toBeTruthy();
    expect(crop.getGrade().getBand()).toBeTruthy();
    // The prose surface crafting already ships works unchanged.
    expect(crop.renderVerdict()).toMatch(/It looks /);
  });

  it('⭐ the grade is WEAKEST-LINK, not final condition', async () => {
    // Two plants in identical shape at harvest — same stage, same bed,
    // same everything — differing only in whether they had a bad
    // stretch. The nursed-back one must grade worse, and no read of its
    // present condition could tell you that.
    const { giver, room, bed } = scene();
    const kept = ripe(bed, 1.0);
    const neglected = ripe(bed, 0.4);
    expect(kept.getGrowthStage()).toBe(neglected.getGrowthStage());

    const ctrl = makeStuff(() => new HarvestController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(kept, 'carrots')), ctx$)))(makeContext(giver, room));
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(neglected, 'carrots')), ctx$)))(makeContext(giver, room));

    const raw = giver.getContents().filter((s) => s instanceof Crop);
    expect(raw).toHaveLength(2);
    const first = crafted(raw[0]);
    const second = crafted(raw[1]);
    expect(first.getGrade().getOrdinal()).toBeGreaterThan(
      second.getGrade().getOrdinal(),
    );
    expect(first.getGrade().getBand()).toBe('masterful');
    expect(second.getGrade().getBand()).toBe('fair');
  });

  it('walks the whole ladder as the worst reading falls', async () => {
    const { giver, room, bed } = scene();
    const ctrl = makeStuff(() => new HarvestController());
    const bands: string[] = [];
    for (const worst of [1.0, 0.85, 0.7, 0.4, 0.1]) {
      const p = ripe(bed, worst);
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(p, 'carrots')), ctx$)))(makeContext(giver, room));
      const crops = giver.getContents().filter((s) => s instanceof Crop);
      bands.push(crafted(crops[crops.length - 1]).getGrade().getBand());
    }
    expect(bands).toEqual([
      'masterful',
      'exceptional',
      'fine',
      'fair',
      'poor',
    ]);
  });

  it('⭐ exports nitrogen — an unfed bed yields worse across rounds', async () => {
    const { giver, room, bed } = scene();
    const ctrl = makeStuff(() => new HarvestController());
    expect(bed.nutrientFraction()).toBe(1);

    const levels: number[] = [];
    for (let round = 0; round < 3; round++) {
      const p = ripe(bed);
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(p, 'carrots')), ctx$)))(makeContext(giver, room));
      levels.push(bed.nutrientFraction()!);
    }
    // 15 points a crop: 100 → 85 → 70 → 55, monotonically down.
    expect(levels).toEqual([0.85, 0.7, 0.55]);
    expect(levels[2]!).toBeLessThan(levels[0]!);
  });

  it('feeding puts it back, so the loop closes', async () => {
    const { giver, room, bed } = scene();
    const ctrl = makeStuff(() => new HarvestController());
    const p = ripe(bed);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(p, 'carrots')), ctx$)))(makeContext(giver, room));
    expect(bed.nutrientFraction()).toBe(0.85);

    bed.feedSoil(15);
    expect(bed.nutrientFraction()).toBe(1);
  });

  it('refuses an IMMATURE plant, naming the stage', async () => {
    const { giver, room, bed } = scene();
    const p = makePlant();
    bed.seatInSlot(p, PLANT_SLOT);
    forceStage(p, 'young');

    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(p, 'carrots')), ctx));

    expect(noteReasons(ctx)).toContain('not-mature');
    const detail = ctx
      .getNotes()
      .map((n) => (n as { detail?: string }).detail ?? '')
      .join(' ');
    expect(detail).toContain('young');
    expect(p.isDestroyed()).toBe(false);
    expect(bed.nutrientFraction()).toBe(1); // nothing was exported
  });

  it('⭐ naming an UNRIPE stand takes a ripe one of the same kind beside it (the sugar drive: a field of cane)', async () => {
    const { giver, room } = scene();
    // Two stands of one KIND loose in the room — a field, not a bed.
    const kind = freshPath('/trade/farming/thing/plant/_stand');
    const stand = (): Plant =>
      makeStuffAtPath(() => {
        const p = new Plant();
        p.setShortDescription('a row of carrots');
        p.setMaterial(tissue());
        p.setMass(Quantity.of(0.5, 'kg'));
        p.setLastAmbientK(295);
        p.setLifecycleState('alive');
        p.setProfile(carrotProfile());
        p.setHarvestTemplatePath(CROP_PATH);
        p.setNutrientDraw(15);
        return p;
      }, kind);
    const green = stand();
    ContainmentApi.move(green, room);
    forceStage(green, 'young');
    const grown = stand();
    ContainmentApi.move(grown, room);
    forceStage(grown, 'mature');
    forceWorst(grown, 1);

    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    // The binder handed over the FIRST match — the green one.
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(green, 'carrots')), ctx));

    expect(noteReasons(ctx)).not.toContain('not-mature');
    expect(giver.getContents().some((s) => s instanceof Crop)).toBe(true);
    expect(green.isDestroyed()).toBe(false);
    expect(grown.isDestroyed()).toBe(true);
  });

  it('still refuses when NOTHING of the kind is ripe', async () => {
    const { giver, room } = scene();
    const p = makePlant();
    ContainmentApi.move(p, room);
    forceStage(p, 'young');
    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(p, 'carrots')), ctx));
    expect(noteReasons(ctx)).toContain('not-mature');
  });

  it('refuses an ORNAMENTAL that yields nothing', async () => {
    const { giver, room, bed } = scene();
    const p = makePlant({ harvestable: false });
    bed.seatInSlot(p, PLANT_SLOT);
    forceStage(p, 'mature');

    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(p, 'carrots')), ctx));

    expect(noteReasons(ctx)).toContain('not-harvestable');
    expect(p.isDestroyed()).toBe(false);
  });

  it('refuses something that is not a plant (a bed now RESOLVES — see below)', async () => {
    const { giver, room } = scene();
    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(room, 'room')), ctx));
    expect(noteReasons(ctx)).toContain('not-a-plant');
  });

  it('credits horticulture — the practised leaf', async () => {
    const { giver, room, bed } = scene();
    const plant = ripe(bed);
    const ctrl = makeStuff(() => new HarvestController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(plant, 'carrots')), ctx$)))(makeContext(giver, room));

    expect(deeds).toHaveLength(1);
    expect(deeds[0]!.discipline).toBe('horticulture');
  });

  /* ───────────── the polycarp branch — `pick` (farming A3) ─────────── */

  /** Seat a RIPE polycarp tree: mature, window open, fill 1. */
  function ripeTree(bed: GardenBed, worst = 1): Plant {
    const p = makeStuffAtPath(() => {
      const t = new Plant();
      t.setShortDescription('a cherry tree');
      t.setMaterial(tissue());
      t.setMass(Quantity.of(40, 'kg'));
      t.setLastAmbientK(295);
      t.setLifecycleState('alive');
      t.setProfile({ ...carrotProfile(), fruitSetCount: 3, fruitFillDays: 20 });
      t.setHarvestTemplatePath(CROP_PATH);
      t.setNutrientDraw(15);
      return t;
    }, freshPath('/trade/farming/thing/plant/_tree'));
    bed.seatInSlot(p, PLANT_SLOT);
    forceStage(p, 'mature');
    forceWorst(p, worst);
    (p as unknown as { _flowering: boolean })._flowering = true;
    (p as unknown as { _seedSet: boolean })._seedSet = true;
    (p as unknown as { _fruitFill: number })._fruitFill = 1;
    return p;
  }

  it('⭐ pick mints the SET COUNT, each off the cycle window — and the tree survives', async () => {
    const { giver, room, bed } = scene();
    const tree = ripeTree(bed, 0.7); // a `fine` cycle
    const ctrl = makeStuff(() => new HarvestController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(tree, 'cherries')), ctx$)))(makeContext(giver, room));

    const crops = giver.getContents().filter((s) => s instanceof Crop);
    expect(crops).toHaveLength(3);
    for (const c of crops) expect(crafted(c).getGrade().getBand()).toBe('fine');
    expect(tree.isDestroyed()).toBe(false);
    expect(bed.occupiedSlotCount()).toBe(1); // it keeps its place
    expect(tree.isHarvestable()).toBe(false); // the window closed
    // A routine pick is honest labor, never a levelling mill.
    expect(deeds[0]!.difficulty).toBe('easy');
    expect(deeds[0]!.discipline).toBe('horticulture');
  });

  it('⭐ the second cycle REGRADES CLEAN — the poor one does not follow the tree', async () => {
    const { giver, room, bed } = scene();
    const tree = ripeTree(bed, 0.4); // a neglected first cycle
    const ctrl = makeStuff(() => new HarvestController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(tree, 'cherries')), ctx$)))(makeContext(giver, room));
    let crops = giver.getContents().filter((s) => s instanceof Crop);
    expect(crafted(crops[0]).getGrade().getBand()).toBe('fair');

    // The next window: set again, kept well this time. (The re-seed at
    // the SET is Fruiting.test.ts's claim; here we assert the pick reads
    // the fresh window rather than the tree's history.)
    forceWorst(tree, 1);
    (tree as unknown as { _flowering: boolean })._flowering = true;
    (tree as unknown as { _seedSet: boolean })._seedSet = true;
    (tree as unknown as { _fruitFill: number })._fruitFill = 1;
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(tree, 'cherries')), ctx$)))(makeContext(giver, room));
    crops = giver.getContents().filter((s) => s instanceof Crop);
    expect(crops).toHaveLength(6);
    expect(crafted(crops[5]).getGrade().getBand()).toBe('masterful');
  });

  it('a pick draws the FULL authored nitrogen — one export per cycle', async () => {
    const { giver, room, bed } = scene();
    const tree = ripeTree(bed);
    const ctrl = makeStuff(() => new HarvestController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(tree, 'cherries')), ctx$)))(makeContext(giver, room));
    expect(bed.nutrientFraction()).toBe(0.85);
  });

  it('⭐ naming the GROUND picks its ripe occupant over a bare one', async () => {
    const { giver, room, bed } = scene();
    const seedling = makePlant();
    bed.seatInSlot(seedling, PLANT_SLOT);
    forceStage(seedling, 'young');
    const tree = ripeTree(bed);

    const ctrl = makeStuff(() => new HarvestController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(bed, 'bed')), ctx$)))(makeContext(giver, room));

    const crops = giver.getContents().filter((s) => s instanceof Crop);
    expect(crops).toHaveLength(3); // the tree's set, not the seedling
    expect(seedling.isDestroyed()).toBe(false);
    expect(tree.isHarvestable()).toBe(false);
  });

  it('a bed with only an unready plant refuses NAMING the stage', async () => {
    const { giver, room, bed } = scene();
    const seedling = makePlant();
    bed.seatInSlot(seedling, PLANT_SLOT);
    forceStage(seedling, 'young');

    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(bed, 'bed')), ctx));
    expect(noteReasons(ctx)).toContain('not-mature');
    const detail = ctx
      .getNotes()
      .map((n) => (n as { detail?: string }).detail ?? '')
      .join(' ');
    expect(detail).toContain('young');
  });

  it('an empty bed says nothing is growing', async () => {
    const { giver, room, bed } = scene();
    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(bed, 'bed')), ctx));
    expect(noteReasons(ctx)).toContain('nothing-growing');
  });

  it('an unripe polycarp refuses with nothing-ripe (mature is not enough)', async () => {
    const { giver, room, bed } = scene();
    const tree = ripeTree(bed);
    (tree as unknown as { _fruitFill: number })._fruitFill = 0.4; // filling
    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(tree, 'cherries')), ctx));
    expect(noteReasons(ctx)).toContain('nothing-ripe');
    expect(tree.isDestroyed()).toBe(false);
    expect(bed.nutrientFraction()).toBe(1); // nothing exported
  });

  /* ───────── the plant names its tool and its Discipline (forestry.md — `harvestTool` / `discipline`) ───────── */

  function billhook(): Tool {
    return makeStuffAtPath(() => {
      const t = new Tool();
      t.setShortDescription('a billhook');
      t.setCapabilities(['cutting']);
      return t;
    }, freshPath('/trade/forestry/thing/_billhook'));
  }

  /** A ripe stool: a polycarp that says it is cut, and by silviculture. */
  function ripeStool(bed: GardenBed): Plant {
    const stool = ripeTree(bed);
    stool.setHarvestTool('cutting');
    stool.setDiscipline('silviculture');
    return stool;
  }

  it('⭐ a plant that names a harvestTool REFUSES the bare hand (needs-tool)', async () => {
    const { giver, room, bed } = scene();
    const stool = ripeStool(bed);
    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(stool, 'stool')), ctx));
    expect(noteReasons(ctx)).toContain('needs-tool');
    expect(stool.isDestroyed()).toBe(false);
    expect(giver.getContents().some((s) => s instanceof Crop)).toBe(false);
  });

  it('…and a bound tool WITHOUT the capability is refused the same way', async () => {
    const { giver, room, bed } = scene();
    const stool = ripeStool(bed);
    const trowel = makeStuffAtPath(() => {
      const t = new Tool();
      t.setShortDescription('a trowel');
      t.setCapabilities(['digging']);
      return t;
    }, freshPath('/trade/forestry/thing/_trowel'));
    ContainmentApi.move(trowel, giver);
    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(stool, 'stool'), one(trowel, 'trowel')), ctx));
    expect(noteReasons(ctx)).toContain('needs-tool');
  });

  it('⭐ with the BOUND tool the cut proceeds and credits the PLANT\'s Discipline', async () => {
    const { giver, room, bed } = scene();
    const stool = ripeStool(bed);
    const hook = billhook();
    ContainmentApi.move(hook, giver);
    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(stool, 'stool'), one(hook, 'billhook')), ctx));
    expect(noteReasons(ctx)).not.toContain('needs-tool');
    expect(giver.getContents().filter((s) => s instanceof Crop)).toHaveLength(3);
    expect(stool.isDestroyed()).toBe(false);
    expect(deeds).toHaveLength(1);
    expect(deeds[0]!.discipline).toBe('silviculture');
  });

  it('a plant that names NO tool ignores whatever bound — the carrot is pulled', async () => {
    const { giver, room, bed } = scene();
    const plant = ripe(bed);
    const trowel = makeStuffAtPath(() => {
      const t = new Tool();
      t.setCapabilities(['digging']);
      return t;
    }, freshPath('/trade/forestry/thing/_trowel2'));
    const ctrl = makeStuff(() => new HarvestController());
    const ctx = makeContext(giver, room);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model(one(plant, 'carrots'), one(trowel, 'trowel')), ctx));
    expect(noteReasons(ctx)).not.toContain('needs-tool');
    expect(plant.isDestroyed()).toBe(true);
    expect(deeds[0]!.discipline).toBe('horticulture');
  });

  describe('⭐⭐ the plant decides; the controller words (controllers-are-io D11)', () => {
    it('the plant answers a reason with no words on it', () => {
      const { giver, bed } = scene();
      const plant = ripe(bed);
      forceStage(plant, 'seedling');
      const answer = plant.harvestPlanFor({ by: giver, part: null, tool: null });
      expect(answer.ok).toBe(false);
      if (!answer.ok) expect(answer.reason).toBe('not-mature');
    });

    it('naming the ground asks what grows in it', () => {
      const { giver, bed } = scene();
      const answer = bed.harvestPlanFor({ by: giver, part: null, tool: null });
      expect(answer.ok).toBe(false);
      if (!answer.ok) expect(answer.reason).toBe('nothing-growing');
    });

    it("the maker's mark is the PERSON, never the lineage (the before-record's 10c)", async () => {
      const { giver, room, bed } = scene();
      const plant = ripe(bed);
      const ctrl = makeStuff(() => new HarvestController());
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model(one(plant, 'carrots')), ctx$)))(makeContext(giver, room));
      const crop = crafted(giver.getContents().find((s) => s instanceof Crop));
      expect(crop.getMaker()).toBe(giver.getIdentityPath());
    });

    it('⭐ the doctrine test: an alternate controller makes the same state in other words', async () => {
      const a = scene();
      const b = scene();
      const pa = ripe(a.bed, 0.7);
      const pb = ripe(b.bed, 0.7);
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HarvestController()).execute(model(one(pa, 'carrots')), ctx$)))(makeContext(a.giver, a.room));
      await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HarvestWordedController()).execute(model(one(pb, 'carrots')), ctx$)))(makeContext(b.giver, b.room));
      const ca = crafted(a.giver.getContents().find((s) => s instanceof Crop));
      const cb = crafted(b.giver.getContents().find((s) => s instanceof Crop));
      expect(pb.isDestroyed()).toBe(pa.isDestroyed());
      expect(cb.getGrade().getBand()).toBe(ca.getGrade().getBand());
      expect(b.bed.occupiedSlotCount()).toBe(a.bed.occupiedSlotCount());
      // …and every word is its own.
      const refused = { ok: false, reason: 'not-mature', facts: { detail: 'x', subject: pa, stageWord: 'young' } } as const;
      const words = (c: unknown): unknown =>
        (c as { refusalWords(r: unknown): unknown }).refusalWords(refused);
      expect(words(HarvestWordedController)).not.toEqual(words(HarvestController));
    });
  });

  describe('⭐ the slot a plant takes (put)', () => {
    it('a plant fits the plant slot of ground with soil in it', () => {
      const { bed } = scene();
      expect(bed.openSlotFor(makePlant())).toBe(PLANT_SLOT);
      expect(bed.openSlotFor(makePlant(), 'on')).toBeNull();
    });

    it('seatInSlot: contents first, then the slot', () => {
      const { bed } = scene();
      const plant = makePlant();
      bed.seatInSlot(plant, PLANT_SLOT);
      expect(plant.getContainer()).toBe(bed);
      expect(bed.getPlants()).toContain(plant);
    });
  });
});
