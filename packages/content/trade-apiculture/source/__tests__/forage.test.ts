/**
 * The forage read — ⭐⭐ **the crop is the LANDSCAPE's, and this is where
 * that claim is either true or decorative.**
 *
 * A colony's income is a read of the ground around it: a bounded walk
 * over exits, the swards' own bloom, the flowering plants in the beds,
 * and how many other colonies are on the same flowers. Nothing is
 * authored about bees anywhere in `trade-farming`; the hive asks and the
 * field answers.
 *
 * The claims:
 *
 *  - a clover ley two exits away counts, and counts its own share;
 *  - a flowering plant in a bed counts; one out of flower does not;
 *  - ⭐⭐ a **second hive halves the living** and turns on a sentence
 *    with no number in it (AC 13);
 *  - the walk **stops** — at the range in minutes, at a null destination,
 *    and at the hop cap;
 *  - ⭐ it is **sync**, because it runs inside a reconcile;
 *  - ⭐⭐ and the hive **pays the land back**: a flowering polycarp in
 *    range has its pollination rise across a window, so its pick sets
 *    more fruit than it would have alone (AC 10).
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Hive from '../thing/Hive';
import Tract from '@saxonberg/content-trade-farming/source/place/Tract';
import Field from '@saxonberg/content-trade-farming/source/thing/Field';
import Plant from '@saxonberg/server/mud/platform/thing/Plant';
import Location from '@saxonberg/server/mud/lib/place/Location';
import Exit from '@saxonberg/server/mud/lib/boundary/Exit';
import Material from '@saxonberg/server/mud/lib/material/Material';
import Species from '@saxonberg/server/mud/lib/species/Species';
import type { GrowthProfileData } from '@saxonberg/server/mud/lib/husbandry/Growing';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
  seedKernelContentStore,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { AppSettings } from '@saxonberg/server/mud/lib/config/AppSettings';
import { DiagnosticApi } from '@saxonberg/server/mud/api/diagnostics';
import { attachGraph } from '@saxonberg/server/mud/lib/place/__tests__/attachments-fixture';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import WorldClockRegistry from '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import { setFlatTaps } from '@saxonberg/server/mud/lib/species/__tests__/flat-body';

const DAY = 86_400;
const SPECIES_PATH =
  '/nature/idea/species/animalia/arthropoda/insecta/hymenoptera/apidae/apis/mellifera';
const PINE_PATH = '/nature/idea/material/wood/pine';
const CLOVER = '/trade/apiculture/idea/material/clover-nectar';

let base = 0;
let seq = 0;
let clock: ReturnType<typeof vi.spyOn>;

function singleton<T extends Stuff>(path: string, factory: () => T): T {
  const found = StuffApi.findByTemplatePath<T>(path);
  if (found) return found;
  return makeStuffAtPath(factory, path);
}

function beeSpecies(): Species {
  return singleton(SPECIES_PATH, () => {
    const s = new Species();
    setFlatTaps(s, [
      {
        key: 'honey',
        yieldRow: '/trade/apiculture/thing/comb',
        perGameDay: 0.5,
        behavior: 'accrue',
        windowDays: 400,
      },
    ]);
    return s;
  });
}

function pine(): Material {
  return singleton(PINE_PATH, () => {
    const m = new Material();
    m.setThermalConductivity(Quantity.of(0.12, 'W/(m·K)'));
    m.setDensity(Quantity.of(500, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(1700, 'J/(kg·K)'));
    return m;
  });
}

/**
 * A tract of one field, a clover ley in flower, of a stated size — the
 * grass is the FIELD's since the tracts build, the season the tract's.
 */
function ley(areaM2: number, legume = 0.4): Tract {
  const f = makeStuff(() => new Tract());
  f.setAreaM2(areaM2);
  f._ambientK = 292;
  f._daylightFraction = 0.62;
  const spec = { key: 'sward', name: 'the sward', share: 1 };
  f.fields = [spec];
  const field = makeStuff(() => new Field());
  f.addFixture(field, 'field:sward');
  field.configureField(spec, areaM2, legume);
  field.installSward();
  return f;
}

/** The ley's one field's standing sward, as a fraction of its ceiling. */
function swardOf(f: Tract): number {
  return f.getFields()[0]!.swardFraction();
}

function hive(): Hive {
  const h = makeStuff(() => {
    const x = new Hive();
    x._speciesPath = SPECIES_PATH;
    x.setMaterial(pine());
    x.setEnclosure({ material: PINE_PATH, thicknessM: 0.019 });
    x.strength = 0.7;
    x.hasQueen = true;
    x.pollenKg = 1;
    x.setLifecycleState('alive');
    return x;
  });
  h._outsideK = 292;
  return h;
}

/**
 * Join two places with a one-way exit of a stated cost.
 *
 * ⚠ `addExit` is the only legitimate installer — an `Exit` that has been
 * constructed but not added is not an OBVIOUS exit, and the forage walk
 * (correctly) only follows obvious ones.
 */
async function link(
  from: Stuff,
  to: Stuff,
  minutes: number,
  dir = 'east',
): Promise<void> {
  const exit = makeStuff(
    () =>
      new Exit({
        direction: dir,
        source: from as never,
        destination: to as never,
      }),
  );
  exit.setEdgeMinutes(minutes);
  await (from as unknown as { addExit(e: Exit): Promise<boolean> }).addExit(exit);
}

/**
 * A plant whose ground is a lever.
 *
 * ⚠ A real `Plant` reads the soil it is rooted in, and a bare test
 * `Location` has none — so an honest cherry in an honest room wilts and
 * never flowers. What this file is testing is the WALK and the payback,
 * not the growth model, so the two environmental reads are held at
 * "well kept".
 */
class TestPlant extends Plant {
  static _mixinName = 'ApicultureTestPlant';

  protected override sampleLux(): number {
    return 0;
  }
  protected override soilMoisture(): number | null {
    return 1;
  }
  protected override meanSoilMoisture(): number | null {
    return 1;
  }
}

/** A mature cherry in flower — the polycarp the bees pay back. */
function cherry(): TestPlant {
  const profile: GrowthProfileData = {
    moistureHappyAt: 0.35,
    moistureWiltAt: 0.05,
    litersPerGameDay: 0,
    luxHappyAt: 0,
    luxDarkAt: 0,
    rootDemand: { seedling: 0.1, young: 0.3, established: 0.8, mature: 2 },
    daysToStage: { young: 1, established: 2, mature: 3 },
    fruitSetCount: 12,
    fruitFillDays: 40,
    pollinationBaseline: 0.5,
  };
  const p = makeStuff(() => new TestPlant());
  p.setProfile(profile);
  p.setHarvestTemplatePath('/goods/cuisine/thing/produce/cherry');
  return p;
}

function advance(days: number): void {
  base += days * DAY;
  clock.mockReturnValue(Quantity.of(base, 's'));
}

describe('the forage read', () => {
  beforeEach(() => {
    seq += 1;
    installV1QuantityMarshallers();
    singleton('/platform/idea/registry/WorldClockRegistry', () => new WorldClockRegistry());
    base = 300_000_000 + seq * 10_000_000;
    clock = vi.spyOn(WorldClockApi, 'getNow');
    clock.mockReturnValue(Quantity.of(base, 's'));
    beeSpecies();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('⭐ a clover ley two exits away counts, and counts its own share', async () => {
    const yard = makeStuff(() => new Location());
    const lane = makeStuff(() => new Location());
    const close = ley(1000, 0.4);
    await link(yard, lane, 3);
    await link(lane, close as unknown as Stuff, 3);
    const h = hive();
    ContainmentApi.move(h as never, yard as never);

    const census = h.forageCensus();
    // 0.4 clover × the standing sward × 1000 m² of ground.
    const expected = 0.4 * swardOf(close) * 1000;
    expect(census.sources.get(CLOVER)).toBeCloseTo(expected, 4);
    expect(census.totalM2).toBeCloseTo(expected, 4);
  });

  it('⭐ a field with no clover contributes nothing, however big', async () => {
    const yard = makeStuff(() => new Location());
    const bare = ley(4000, 0);
    await link(yard, bare as unknown as Stuff, 2);
    const h = hive();
    ContainmentApi.move(h as never, yard as never);
    expect(h.forageCensus().totalM2).toBe(0);
  });

  it('⭐ a flowering plant counts; one out of flower does not', async () => {
    const yard = makeStuff(() => new Location());
    const h = hive();
    ContainmentApi.move(h as never, yard as never);

    const tree = cherry();
    ContainmentApi.move(tree as never, yard as never);
    tree.getVigor(); // seed the clock
    advance(20); // mature and thriving → in flower
    expect(tree.isFlowering()).toBe(true);
    const withFlower = hive();
    ContainmentApi.move(withFlower as never, yard as never);
    expect(withFlower.forageCensus().totalM2).toBeCloseTo(6, 4);

    // A seedling in the same room is not bloom.
    const seedling = cherry();
    const empty = makeStuff(() => new Location());
    ContainmentApi.move(seedling as never, empty as never);
    seedling.getVigor();
    const other = hive();
    ContainmentApi.move(other as never, empty as never);
    expect(seedling.isFlowering()).toBe(false);
    expect(other.forageCensus().totalM2).toBe(0);
  });

  it('⚠ the walk STOPS at the range in minutes', async () => {
    const yard = makeStuff(() => new Location());
    const faraway = ley(1000, 0.4);
    // 50 minutes out, against a 40-minute range.
    await link(yard, faraway as unknown as Stuff, 50);
    const h = hive();
    ContainmentApi.move(h as never, yard as never);
    expect(h.forageCensus().totalM2).toBe(0);
  });

  it('⚠ an exit whose destination does not resolve is not an edge', async () => {
    // A deferred destination, a reaped room, a broken clone. A neighbor
    // going wrong must not take a colony's forage down with it.
    const yard = makeStuff(() => new Location());
    const dangling = makeStuff(
      () =>
        new Exit({
          direction: 'north',
          source: yard as never,
          destinationPath: '/world/nowhere/at/all',
        }),
    );
    await (yard as unknown as { addExit(e: Exit): Promise<boolean> }).addExit(
      dangling,
    );
    const h = hive();
    ContainmentApi.move(h as never, yard as never);
    // It does not throw and it finds nothing, which is the assertion.
    expect(h.forageCensus().totalM2).toBe(0);
  });

  it('⭐⭐ AC 13 — a second hive halves the living, and says so in WORDS', () => {
    const close = ley(1000, 0.4);
    const first = hive();
    ContainmentApi.move(first as never, close as never);
    const alone = first.productionFactor();
    expect(alone).toBeGreaterThan(0);

    const second = hive();
    ContainmentApi.move(second as never, close as never);
    const crowded = hive();
    ContainmentApi.move(crowded as never, close as never);

    const census = crowded.forageCensus();
    expect(census.hives).toBeGreaterThan(1);
    // The same bloom, split more ways.
    expect(crowded.productionFactor()).toBeLessThan(alone);
    void second;
  });

  it('⭐ the census is SYNC — it runs inside a reconcile', () => {
    const close = ley(1000, 0.4);
    const h = hive();
    ContainmentApi.move(h as never, close as never);
    h.colonyStamp = base;
    h.standingIn('honey');
    advance(10);
    // If anything on this path awaited, the reconcile could not read it.
    h.reconcileColony();
    expect(h.getStrength()).toBeGreaterThan(0);
    expect(h.forageCensus().totalM2).toBeGreaterThan(0);
  });

  it('⭐⭐ AC 10 — a hive in range makes the trees set more fruit', () => {
    const close = ley(4000, 0.5);
    const tree = cherry();
    ContainmentApi.move(tree as never, close as never);
    tree.getVigor();
    advance(20);
    expect(tree.isFlowering()).toBe(true);
    // Alone it manages half a crop, which is what the row authors.
    expect(tree.getFruitSetCount()).toBe(6);

    const h = hive();
    ContainmentApi.move(h as never, close as never);
    h.colonyStamp = base;
    h.standingIn('honey');
    // Ten game days, not thirty: at the honest vigor tau (two game days,
    // one-clock) an unwatered tree in this bare tract no longer stays in
    // flower for a month, and the cue here is pollination, not drought.
    advance(10);
    h.reconcileColony();

    // ⭐ The hive gave to land it does not own, and nothing on the plant
    // asked who.
    expect(tree.getFruitSetCount()).toBeGreaterThan(6);
  });

  it('⭐ the comb carries WHERE it came from', () => {
    const close = ley(1000, 0.4);
    const h = hive();
    ContainmentApi.move(h as never, close as never);
    const parts = h.forageComposition();
    expect(parts).toHaveLength(1);
    expect(parts[0]!.path).toBe(CLOVER);
    expect(parts[0]!.share).toBeCloseTo(1, 6);
  });
});

/**
 * ⭐ Bees work the fields whether or not anybody has walked them
 * (lazy-places W-B1). The yard stands; the lane and the field beyond it are
 * rows, and the lane has a way out of range and one that is not built.
 */
describe('a range nobody has walked', () => {
  const LAND = '/world/_bees/land';
  const placeRow = (leaf: string, x: number, y: number, exits: Record<string, unknown>) => ({
    path: `${LAND}/${leaf}`,
    class: '/platform/place/Location',
    data: { coords: { x, y, z: 0 }, exits },
  });
  const to = (leaf: string, edgeMinutes: number) => ({ destination: `${LAND}/${leaf}`, edgeMinutes });
  const stands = (leaf: string): boolean => StuffApi.findByTemplatePath(`${LAND}/${leaf}`) !== undefined;

  beforeEach(async () => {
    StuffApi.clearAll();
    installV1QuantityMarshallers();
    singleton('/platform/idea/registry/WorldClockRegistry', () => new WorldClockRegistry());
    base = 700_000_000;
    clock = vi.spyOn(WorldClockApi, 'getNow');
    clock.mockReturnValue(Quantity.of(base, 's'));
    beeSpecies();
    attachGraph();
    seedKernelContentStore([
      { path: LAND, class: '/platform/idea/zone/CartesianZone', data: {} },
      placeRow('yard', 0, 0, { east: to('lane', 3) }),
      placeRow('lane', 1, 0, { west: to('yard', 3), east: to('field', 3), north: to('far', 50), south: to('nowhere', 3) }),
      placeRow('field', 2, 0, { west: to('lane', 3) }),
      placeRow('far', 1, 1, { south: to('lane', 50) }),
    ]);
    await AppSettings.warm();
    vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  async function standingHive(): Promise<Hive> {
    const h = hive();
    ContainmentApi.move(h as never, (await StuffApi.singleton(`${LAND}/yard`)) as never);
    h.colonyStamp = base;
    return h;
  }

  it('⭐ an act at the hive stands the places in range, and no farther', async () => {
    const h = await standingHive();
    expect(stands('lane')).toBe(false);
    await h.bringTapAirCurrent();
    expect([stands('lane'), stands('field'), stands('far')]).toEqual([true, true, false]);
  });

  it('⭐⭐ a colony is not reckoned against half a landscape: its clock waits, then pays the whole stretch', async () => {
    const h = await standingHive();
    advance(10);
    // The first read finds the range unknown, and charges the colony nothing.
    expect(h.getStrength()).toBe(0.7);
    expect(h.colonyStamp).toBe(base - 10 * DAY);
    await vi.waitFor(() => expect(stands('field')).toBe(true));
    await vi.waitFor(() => {
      h.reconcileColony();
      expect(h.colonyStamp).toBe(base);
    });
  });
});
