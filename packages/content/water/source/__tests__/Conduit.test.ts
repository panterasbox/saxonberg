/**
 * Conduit (watershed W5) — **the conveyance ladder**.
 *
 * Getting water from a source to a place is not a topology; it is a
 * question terrain asks of every place. The claims:
 *
 *  - **feasibility derives from Δh** — nobody declares gravity-fed;
 *  - a lift **needs a pump**, and that pump draws power, forever;
 *  - capacity refuses with **`overdrawn`**, and every one of the six
 *    failure states is reachable and legible;
 *  - delivery resolves by **longest-prefix extent**, so a parcel under
 *    a served extent reads as on the main;
 *  - ⭐ **a sewer is the same object reversed** — one `direction` field,
 *    and the head expression read the other way.
 *
 * See docs/subsystems/watershed.md.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PersistApi } from '@saxonberg/server/mud/api/persist';
import { Collections } from '@saxonberg/server/mud/lib/persistence/Collections';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WeatherApi } from '@saxonberg/server/mud/api/weather';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Biome from '@saxonberg/server/mud/lib/biome/Biome';
import {
  asModule,
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { SUPPLY_STATES } from '@saxonberg/server/mud/lib/supply/SupplyState';
import { WasteLoad } from '@saxonberg/server/mud/lib/supply/WasteSink';
import { CarriedLoads } from '@saxonberg/server/mud/lib/cleanliness/CarriedLoads';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import Conduit from '../thing/Conduit';
import WatercourseCatalogue, {
  WATERCOURSE_CATALOGUE_PATH,
} from '../idea/WatercourseCatalogue';
import type { DrawLedger } from '../idea/WatercourseCatalogue';

/**
 * "A year in" — on a summer afternoon. ⚠ Since the climate build the
 * catchment reads the realm's real climate: 365 days is day 5 of a
 * 360-day year, an equinox midnight cold enough that a conduit freezes
 * and the high reaches snow. These suites are about flow, fouling and
 * the failure vocabulary, so they read where it is unambiguously warm.
 */
const YEAR = (360 + 100) * 86_400 + 15 * 3600;

interface Row {
  path: string;
  class: string;
  data: Record<string, unknown>;
}

/**
 * The Kestrel, one locality on it, and two zones at different heights —
 * `/world/lowtown` down at 5 m and `/world/hightown` up at 900 m.
 */
const WORLD: Row[] = [
  // The hydrator the zone rows name — a row like any other.
  {
    path: '/platform/idea/TemplateApplier',
    class: '/platform/idea/TemplateApplier',
    data: {},
  },
  {
    path: '/stuff/idea/Watercourse/kestrel',
    class: '/system/water/idea/Watercourse',
    data: {
      key: 'kestrel',
      name: 'the Kestrel',
      basin: 'kestrel',
      branchesFrom: null,
      source: { kind: 'rills' },
      mouth: { into: 'sink' },
      nodes: [
        { km: 10, name: 'falls', elevation: 400, channelWidthM: 20 },
        { km: 0, name: 'confluence', elevation: 40, channelWidthM: 80 },
      ],
    },
  },
  {
    path: '/address/terminus',
    class: '/platform/idea/Locality',
    data: { name: 'terminus', _reach: 'kestrel:falls', _catchmentKm2: 900 },
  },
  // ⭐ The zone's `elevation` arrives because the row has `data` — the
  // applier runs on that alone since 2026-10-01. The orphaned-`data`
  // trap this comment used to warn about (a row whose missing
  // `hydratorClass` silently discarded every key) is structurally gone.
  {
    path: '/world/lowtown',
    class: '/platform/idea/zone/CartesianZone',
    data: { elevation: 5 },
  },
  {
    path: '/world/hightown',
    class: '/platform/idea/zone/CartesianZone',
    data: { elevation: 900 },
  },
  // A zone that declares NO elevation — the unresolved-head case.
  {
    path: '/world/nowhere',
    class: '/platform/idea/zone/CartesianZone',
    data: {},
  },
];

/**
 * ⚠ The row store is module-scoped so a FIXTURE can add to it. A water
 * work is found by its `content` row naming a waterwork class — that is
 * how the catalogue finds the city's conduits without walking the world
 * — so a conduit built only in memory is, correctly, invisible to the
 * river. `work()` below is what makes a fixture a real one.
 */
let store: Array<{ _id: string; path: string } & Record<string, unknown>> = [];

/** Give `path` a row, so the catalogue's roster can find what stands there. */
function work(path: string, cls = '/system/water/thing/Conduit'): string {
  store.push({ _id: `w-${store.length + 1}`, path, class: cls, data: {} });
  return path;
}

function installWorld(extra: Row[] = []): void {
  store = [...WORLD, ...extra].map((r, i) => ({ _id: String(i + 1), ...r }));
  vi.spyOn(PersistApi, 'find').mockImplementation(
    async (collection: string, query: Record<string, unknown>) => {
      if (collection !== Collections.Content) return [];
      const q = query.path as { $regex?: string } | string | undefined;
      if (typeof q === 'object' && q !== null && typeof q.$regex === 'string') {
        const re = new RegExp(q.$regex);
        return store.filter((d) => re.test(d.path));
      }
      if (typeof q === 'string') return store.filter((d) => d.path === q);
      return store.slice();
    },
  );
}

/** The universe biome, so density / gravity reads have something to say. */
function installRootBiome(): void {
  makeStuffAtPath(() => {
    const b = new Biome();
    b.setDefaultTemperature(Quantity.of(295, 'K'));
    b.setDefaultPressure(Quantity.of(101_325, 'Pa'));
    b.setDefaultHumidity(Quantity.of(50, '%'));
    b.setDefaultGravity(Quantity.of(9.81, 'm/s²'));
    b.setDefaultWind(Quantity.of(0, 'm/s'));
    b.setDefaultAtmosphere('air');
    return b;
  }, '/nature/idea/biome/universe');
}

const catalogue = (): WatercourseCatalogue =>
  makeStuffAtPath(
    () => new WatercourseCatalogue(),
    WATERCOURSE_CATALOGUE_PATH,
  ) as WatercourseCatalogue;

let seq = 0;
function makeConduit(spec: {
  reach?: string;
  extent?: string;
  direction?: 'supply' | 'disposal';
  capacity?: number;
  treatment?: number;
}): Conduit {
  seq += 1;
  return makeStuffAtPath(() => {
    const c = new Conduit();
    c.setShortDescription('the city intake');
    c.setConduitKey(`test-${seq}`);
    c.setReachRef(spec.reach ?? 'kestrel:falls');
    c.setExtent(spec.extent ?? '/world/lowtown');
    c.setDirection(spec.direction ?? 'supply');
    c.setCapacityM3S(spec.capacity ?? 2);
    c.setTreatmentFactor(spec.treatment ?? 0);
    c.switchOn();
    return c;
  }, work(`/system/water/thing/Conduit/_test-${seq}`)) as Conduit;
}

beforeEach(() => {
  StuffApi.clearAll();
});

afterEach(() => {
  WeatherApi._forceTypeForTesting(null);
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ feasibility derives from Δh — nobody declares gravity-fed', () => {
  it('a source ABOVE its delivery runs on gravity and costs nothing to run', async () => {
    installWorld();
    installRootBiome();
    const c = makeConduit({ reach: 'kestrel:falls', extent: '/world/lowtown' });
    const head = await c.resolveHead(catalogue());
    expect(head).toBe(395); // 400 m of river over a 5 m town
    expect(c.isGravityFed()).toBe(true);
    expect(c.requiresPump()).toBe(false);
    expect(c.pumpWattsFor(1)).toBe(0);
  });

  it('a source BELOW its delivery must be pumped, and the pump draws power', async () => {
    installWorld();
    installRootBiome();
    const c = makeConduit({ reach: 'kestrel:falls', extent: '/world/hightown' });
    const head = await c.resolveHead(catalogue());
    expect(head).toBe(-500); // 400 m of river under a 900 m town
    expect(c.isGravityFed()).toBe(false);
    expect(c.requiresPump()).toBe(true);

    // ρ·g·Δh·Q / η — the SAME equation hydro generation reads the other
    // way. 1000 × 9.81 × 500 × 1 / 0.6 ≈ 8.18 MW.
    expect(c.pumpWattsFor(1)).toBeCloseTo((1000 * 9.81 * 500) / 0.6, 0);
    // …and it scales with what you actually move.
    expect(c.pumpWattsFor(2)).toBeCloseTo(c.pumpWattsFor(1) * 2, 3);
  });

  it('⚠ an unsurveyed head reads UNKNOWN, never flat', async () => {
    installWorld();
    const c = makeConduit({ extent: '/world/nowhere' });
    expect(c.getHeadM()).toBeNull();
    expect(await c.resolveHead(catalogue())).toBeNull();
    expect(c.getHeadM()).toBeNull();
    // Unknown is not "no": neither predicate claims to know.
    expect(c.isGravityFed()).toBe(false);
    expect(c.requiresPump()).toBe(false);
  });

  it('a reach that names nothing leaves the head unresolved', async () => {
    installWorld();
    const c = makeConduit({ reach: 'kestrel:imaginary' });
    expect(await c.resolveHead(catalogue())).toBeNull();
  });
});

describe('⭐ a sewer is the same object reversed', () => {
  it('`disposal` computes the head the other way, with no second class', async () => {
    installWorld();
    installRootBiome();
    // The town at 900 m draining down into the river at 400 m.
    const sewer = makeConduit({
      reach: 'kestrel:falls',
      extent: '/world/hightown',
      direction: 'disposal',
    });
    expect(await sewer.resolveHead(catalogue())).toBe(500);
    expect(sewer.isGravityFed()).toBe(true);

    // The SAME two ends, as a supply, need a pump — which is exactly
    // the point: one primitive, and direction is the only difference.
    const main = makeConduit({
      reach: 'kestrel:falls',
      extent: '/world/hightown',
      direction: 'supply',
    });
    await main.resolveHead(catalogue());
    expect(main.requiresPump()).toBe(true);
  });

  it('a disposal conduit never reports `dry` — it is not asking the river for anything', async () => {
    WeatherApi._forceTypeForTesting('clear');
    installWorld();
    installRootBiome();
    const sewer = makeConduit({
      extent: '/world/hightown',
      direction: 'disposal',
      capacity: 5,
    });
    await sewer.resolveHead(catalogue());
    const r = await sewer.readingFor(catalogue(), YEAR, 1);
    expect(r.state).not.toBe('dry');
  });
});

describe('⭐ a sewer takes a drain (sanitation D10)', () => {
  it('a flush joins what is in transit and leaves the outfall over its transit, pathogens with it', async () => {
    let nowS = 10_000;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => ({ rawValue: () => nowS }) as never);
    const sewer = makeConduit({ extent: '/world/lowtown', direction: 'disposal' });
    sewer.setDischargeLoadPerSecond(0.6);
    expect(MixinApi.isWasteSink(sewer)).toBe(true);
    expect(sewer.sinkState()).toBeNull();
    expect(sewer.serves('/world/lowtown/house/wc')).toBe(true);
    expect(sewer.dischargeLoad().load).toBeCloseTo(0.6, 9);
    // ⭐ Only a toilet's flush hands a sink its load (finalize audit).
    await asModule('/platform/thing/Toilet', () =>
      sewer.takeWaste(
        new WasteLoad({
          urineL: 0.4,
          solidsKg: 0.25,
          waterL: 9,
          carrying: new CarriedLoads({ salmonella: { load: 1, from: '/p/ann', actId: null } }),
        }),
      ),
    );
    const peak = sewer.dischargeLoad().load;
    expect(peak).toBeGreaterThan(0.6 + 0.2);
    // The organism rides the water; whose it was does not (P31).
    expect(sewer.receivedCarrying().organisms()).toEqual(['salmonella']);
    expect(sewer.receivedCarrying().get('salmonella')?.from).toBe('');
    nowS += 3600;
    const later = sewer.dischargeLoad().load;
    expect(later - 0.6).toBeCloseTo((peak - 0.6) / Math.E, 6);
    nowS += 24 * 3600;
    expect(sewer.dischargeLoad().load).toBeCloseTo(0.6, 6);
    expect(sewer.receivedCarrying().isEmpty()).toBe(true);
  });

  it('a supply main takes no drain, and a shut sewer takes nothing', () => {
    const main = makeConduit({ direction: 'supply' });
    expect(main.sinkState()).toBe('unplumbed');
    const sewer = makeConduit({ direction: 'disposal' });
    sewer.switchOff();
    expect(sewer.sinkState()).toBe('off');
  });
});

describe('delivery resolves by longest-prefix extent', () => {
  it('a path under the served extent is on the main; a sibling is not', () => {
    const c = makeConduit({ extent: '/world/terminus/city' });
    expect(c.serves('/world/terminus/city')).toBe(true);
    expect(c.serves('/world/terminus/city/university-avenue/crossing')).toBe(true);
    expect(c.serves('/world/terminus/docks')).toBe(false);
    expect(c.serves('/world/terminus/citywall')).toBe(false); // not a path segment
  });

  it('⚠ an empty extent serves NOTHING — never everything', () => {
    const c = makeConduit({ extent: '' });
    expect(c.serves('/world/anywhere')).toBe(false);
    expect(c.serves('')).toBe(false);
  });
});

describe('the six-word failure vocabulary', () => {
  it('a working conduit reports no state at all', async () => {
    WeatherApi._forceTypeForTesting('storm');
    installWorld();
    installRootBiome();
    const c = makeConduit({ capacity: 2 });
    await c.resolveHead(catalogue());
    const r = await c.readingFor(catalogue(), YEAR, 1);
    expect(r.state).toBeNull();
    expect(r.deliveredM3S).toBe(1);
  });

  it('`overdrawn` — more asked of it than it carries', async () => {
    WeatherApi._forceTypeForTesting('storm');
    installWorld();
    installRootBiome();
    const c = makeConduit({ capacity: 2 });
    const r = await c.readingFor(catalogue(), YEAR, 5);
    expect(r.state).toBe('overdrawn');
    expect(r.deliveredM3S).toBe(0);
  });

  it('`dry` — the river below what is being asked of it', async () => {
    WeatherApi._forceTypeForTesting('clear');
    installWorld();
    installRootBiome();
    const c = makeConduit({ capacity: 100 });
    const r = await c.readingFor(catalogue(), YEAR, 90);
    expect(r.state).toBe('dry');
  });

  it('`dry` — a supply whose reach names no water FAILS CLOSED', async () => {
    installWorld();
    installRootBiome();
    const c = makeConduit({ reach: 'kestrel:imaginary', capacity: 2 });
    expect((await c.readingFor(catalogue(), YEAR, 1)).state).toBe('dry');
  });

  it('`off` — somebody shut it, and somebody can open it again', async () => {
    WeatherApi._forceTypeForTesting('storm');
    installWorld();
    installRootBiome();
    const c = makeConduit({});
    c.switchOff();
    expect((await c.readingFor(catalogue(), YEAR, 1)).state).toBe('off');
    c.switchOn();
    expect((await c.readingFor(catalogue(), YEAR, 1)).state).toBeNull();
  });

  it('`cut` — the line broken, the one failure that is STORED', async () => {
    WeatherApi._forceTypeForTesting('storm');
    installWorld();
    installRootBiome();
    const c = makeConduit({});
    c.setCut(true);
    expect((await c.readingFor(catalogue(), YEAR, 1)).state).toBe('cut');
  });

  it('⭐ precedence: a severed pipe never reports `overdrawn`', async () => {
    WeatherApi._forceTypeForTesting('clear');
    installWorld();
    installRootBiome();
    const c = makeConduit({ capacity: 1 });
    c.setCut(true);
    c.switchOff();
    // Cut AND off AND dry AND overdrawn, all at once. The player is
    // told the one furthest from being fixed by asking.
    expect((await c.readingFor(catalogue(), YEAR, 99)).state).toBe('cut');
  });

  it('`off` outranks the river — a closed valve is not a drought', async () => {
    WeatherApi._forceTypeForTesting('clear');
    installWorld();
    installRootBiome();
    const c = makeConduit({ capacity: 100 });
    c.switchOff();
    expect((await c.readingFor(catalogue(), YEAR, 90)).state).toBe('off');
  });

  it('an upstream draw can push a working conduit into `dry`', async () => {
    WeatherApi._forceTypeForTesting('storm');
    installWorld();
    installRootBiome();
    const c = makeConduit({ capacity: 100 });
    const open = await c.readingFor(catalogue(), YEAR, 1);
    expect(open.state).toBeNull();
    const greedy: DrawLedger = new Map([['kestrel:falls', 10_000]]);
    const starved = await c.readingFor(catalogue(), YEAR, 1, greedy);
    expect(starved.state).toBe('dry');
  });

  it('the vocabulary is exactly seven words — an eighth is a design conversation', () => {
    // ⭐ The seventh, `unplumbed`, WAS one (water-supply D7).
    expect([...SUPPLY_STATES].sort()).toEqual([
      'cut',
      'dry',
      'fouled',
      'frozen',
      'off',
      'overdrawn',
      'unplumbed',
    ]);
  });
});

describe('treatment is an attribute of the conduit', () => {
  it('a treated conduit reduces what arrives; an untreated one changes nothing', () => {
    expect(makeConduit({ treatment: 0 }).foulingOf(0.8)).toBeCloseTo(0.8, 9);
    expect(makeConduit({ treatment: 0.75 }).foulingOf(0.8)).toBeCloseTo(0.2, 9);
    // Clean water in, clean water out — treatment cannot go negative.
    expect(makeConduit({ treatment: 0.75 }).foulingOf(0)).toBe(0);
  });

  it('the factor clamps to [0, 1] — no conduit removes more than everything', () => {
    const c = makeConduit({});
    c.setTreatmentFactor(5);
    expect(c.getTreatmentFactor()).toBe(1);
    c.setTreatmentFactor(-1);
    expect(c.getTreatmentFactor()).toBe(0);
  });
});

describe('⭐ frozen is read at BOTH ends (the climate build, D7)', () => {
  const ICE_COURSE: Row = {
    path: '/stuff/idea/Watercourse/icecap',
    class: '/system/water/idea/Watercourse',
    data: {
      key: 'icecap',
      name: 'the Icecap',
      basin: 'icecap',
      branchesFrom: null,
      // A southern course: on a northern-summer day it is in its polar night.
      site: { latitudeDeg: -89, continentality: 1 },
      source: { kind: 'rills' },
      mouth: { into: 'sink' },
      nodes: [
        { km: 10, name: 'cap', elevation: 1500 },
        { km: 0, name: 'shore', elevation: 0 },
      ],
    },
  };
  const POLAR_ZONE: Row = {
    path: '/world/polar',
    class: '/platform/idea/zone/CartesianZone',
    // Cold by LATITUDE, not height: below the falls (400 m), so the main
    // is gravity-fed. Since the pump build a main that would need a pump
    // and has none reads `off`, which outranks `frozen`.
    data: { latitude: -89, continentality: 1, elevation: 0 },
  };

  it('a warm intake serving a frozen extent is frozen', async () => {
    WeatherApi._forceTypeForTesting('clear');
    installWorld([POLAR_ZONE]);
    installRootBiome();
    const c = makeConduit({ reach: 'kestrel:falls', extent: '/world/polar' });
    expect((await catalogue().airTemperatureKAt('kestrel:falls', YEAR))!).toBeGreaterThan(273.15);
    expect((await c.extentAirK(YEAR))!).toBeLessThan(273.15);
    // Zero demand: under a clear sky the main is also short of water, and
    // `dry` outranks `frozen` in the vocabulary's precedence.
    expect((await c.readingFor(catalogue(), YEAR, 0)).state).toBe('frozen');
  });

  it('a frozen intake serving a warm extent is frozen', async () => {
    WeatherApi._forceTypeForTesting('clear');
    installWorld([ICE_COURSE]);
    installRootBiome();
    const c = makeConduit({ reach: 'icecap:cap', extent: '/world/lowtown', capacity: 5 });
    expect((await catalogue().airTemperatureKAt('icecap:cap', YEAR))!).toBeLessThan(273.15);
    expect((await c.extentAirK(YEAR))!).toBeGreaterThan(273.15);
    const states = await c.readingFor(catalogue(), YEAR, 0);
    expect(states.state).toBe('frozen');
  });

  it('⭐ the reach and a room at the same site read the same air (AC 1)', async () => {
    WeatherApi._forceTypeForTesting('clear');
    installWorld([
      {
        path: '/world/confluence-bank',
        class: '/platform/idea/zone/CartesianZone',
        data: { elevation: 40, latitude: 42 },
      },
    ]);
    installRootBiome();
    const { BiomeApi } = await import('@saxonberg/server/mud/api/biome');
    const { WorldClockApi } = await import('@saxonberg/server/mud/api/worldclock');
    const { Stuff } = await import('@saxonberg/server/mud/lib/stuff/Stuff');
    const { default: Location } = await import(
      '@saxonberg/server/mud/lib/place/Location'
    );
    const { SkyExposedBiome } = await import(
      '@saxonberg/server/mud/platform/idea/SkyExposedBiome'
    );
    const { makeStuff } = await import(
      '@saxonberg/server/mud/lib/security/__tests__/test-setup'
    );
    let t = 0;
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(t) * 1000);
    t = YEAR;
    const sky = makeStuffAtPath(() => {
      const b = new SkyExposedBiome();
      b.setExtendsBiomePath('/nature/idea/biome/universe');
      return b;
    }, '/nature/idea/biome/outdoor/bank');
    const zone = await StuffApi.singleton('/world/confluence-bank');
    const room = makeStuff(() => new Location());
    Stuff._stampZone(room, zone as never);
    room.setBiome(sky);
    const roomK = (await BiomeApi.resolveTemperatureFor(room)).rawValue();
    const reachK = (await catalogue().airTemperatureKAt('kestrel:confluence', YEAR))!;
    expect(Math.abs(roomK - reachK)).toBeLessThan(0.1);
    WorldClockApi._resetForTesting();
  });
});
