/**
 * The rain edge (watershed W1) — **precipitation reaches the ground it
 * falls on**, at the cheapest scale the build has: a garden bed.
 *
 * `mm × m² = litres`, with the millimetres from the exact precipitation
 * integral and the square metres from the bed's authored land
 * requirement. Two things are actually at stake here and both get their
 * own tests:
 *
 *  1. **Drought becomes possible.** Before this edge, soil moisture only
 *     ever went down (drain) or up by hand (`water`). The sky is the
 *     first thing that fills a bed nobody is standing next to.
 *  2. ⚠⚠ **An unresolved sky ref reads UNKNOWN, never ZERO.** The
 *     covering locality resolves asynchronously and the reconcile is
 *     synchronous, so there is a window in which the ground does not
 *     know where it is. The rain edge carries its **own checkpoint**
 *     through that window: the stamp does not advance while unresolved,
 *     so the first successful resolve integrates the whole backlog.
 *     These tests are written unresolved-path FIRST, because a test that
 *     hand-constructs the resolved value never exercises the path that
 *     fails.
 *
 * See docs/subsystems/watershed.md.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import GardenBed from '../../../platform/thing/GardenBed';
import { SkyExposedBiome } from '../../../platform/idea/SkyExposedBiome';
import Biome from '../../biome/Biome';
import { AtmosphericMixin } from '../../biome/Atmospheric';
import Place from '../../stuff/Place';
import { Reserve } from '../../reserve/Reserved';
import {
  PLANT_SLOT,
  SOIL_MOISTURE_RESERVE_KEY,
} from '../Cultivable';
import { Quantity } from '../../quantity';
import { WeatherApi } from '../../../api/weather';
import { ContainmentApi } from '../../../api/containment';
import { WorldClockApi } from '../../../api/worldclock';
import { DEFAULT_CLIMATE_SITE } from '../../weather/WeatherType';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../security/__tests__/test-setup';
import '../../../platform/idea/registry/WorldClockRegistry';

class AirRoom extends AtmosphericMixin(Place) {}

const DAY = 86_400;
const BASE = 30_000_000;
let now = BASE;
/**
 * Advance the clock by `gameSeconds`. The test now-provider is a
 * **real-millisecond** source and the scale is 1000, so one real
 * millisecond is one game second — the shape the GardenBed suite uses.
 */
const setNow = (gameSeconds: number): void => {
  now = BASE + gameSeconds;
};

/** Game-seconds now, read from the clock rather than assumed. */
const clock = (): number => WorldClockApi.getNow().rawValue();

/**
 * The liquid millimetres the sky delivered between two game-times, at
 * the realm's default site (these rooms stand in no zone). ⚠ Since the
 * climate build the PHASE is the temperature's: a `rain` segment on a
 * cold night falls as snow and waters nothing, so the expectation is
 * read through the same site the soil reads, never the bare descriptor.
 */
const fell = (t0: number, t1: number) =>
  WeatherApi.precipitationBetween(
    Quantity.of(t0, 's'),
    Quantity.of(t1, 's'),
    null,
    DEFAULT_CLIMATE_SITE,
  );
const fellMm = (t0: number, t1: number): number => fell(t0, t1).liquid.rawValue();

let seq = 0;

/** A bed of `areaM2` productive ground with a `water`-litre reserve. */
function makeBed(areaM2: number, water = 200): GardenBed {
  seq += 1;
  return makeStuffAtPath(() => {
    const bed = new GardenBed();
    bed.setShortDescription('a raised garden bed');
    bed.setMass(Quantity.of(340, 'kg'));
    bed.interiorBulk = true;
    bed.setInteriorCapacity(Quantity.of(200, 'L'));
    bed.setInteriorAmount(Quantity.of(200, 'L'));
    bed.setLandRequirementM2(areaM2);
    bed.setStaticSlots([
      { name: PLANT_SLOT, accepts: 'SlottableMixin', capacity: 4 },
    ]);
    bed.setReserve(
      new Reserve(
        SOIL_MOISTURE_RESERVE_KEY,
        Quantity.of(water, 'L'), // capacity
        Quantity.of(0, 'L'), // starts EMPTY: the sky is what fills it

        'cultivation',
        'wilting',
      ),
    );
    return bed;
  }, `/test/water/bed-${seq}`) as GardenBed;
}

/** A room under open sky (`open`) or under a roof. */
function makeRoom(open: boolean): AirRoom {
  seq += 1;
  const biome = makeStuffAtPath(
    () => (open ? new SkyExposedBiome() : new Biome()),
    `/test/water/biome-${seq}`,
  ) as Biome;
  return makeStuff(() => {
    const room = new AirRoom();
    room.setBiome(biome);
    return room;
  }) as AirRoom;
}

/** Moisture litres currently in the bed. */
function litres(bed: GardenBed): number {
  return bed.getReserve(SOIL_MOISTURE_RESERVE_KEY)!.current.rawValue();
}

beforeEach(() => {
  WorldClockApi._resetForTesting();
  setNow(0);
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
});

// NO StuffApi.clearAll() — it wipes the WorldClockRegistry out of the
// byTemplatePath index and every reconcile silently no-ops thereafter
// (the GardenBed suite's note, and it applies verbatim here).
afterEach(() => {
  vi.restoreAllMocks();
  WeatherApi._forceTypeForTesting(null);
  WorldClockApi._resetForTesting();
});

describe('the rain edge — ⚠⚠ unresolved reads UNKNOWN, never zero', () => {
  it('a bed that has not resolved its sky reports null litres, not 0', async () => {
    const bed = makeBed(4);
    // Deliberately never placed, so the resolve has nowhere to look.
    expect(bed.isWatershedResolved()).toBe(false);
    expect(bed.rainfallAbsorbedLitres()).toBeNull();
    await bed.restampWatershed();
    // Still unresolved: an unplaced bed has no sky, and resolving it to
    // "nothing" here would swallow the rain it catches once put down.
    expect(bed.isWatershedResolved()).toBe(false);
  });

  it('holds its checkpoint while unresolved, then back-fills the WHOLE absence', async () => {
    WeatherApi._forceTypeForTesting('rain');
    // A reserve deep enough that three days of steady rain (≈108 mm since
    // the rainfall calibration) does not saturate it — the test is about
    // the back-fill, not the cap.
    const bed = makeBed(4, 1000);
    const room = makeRoom(true);
    await ContainmentApi.move(bed, room);
    await bed.restampWatershed();

    // Open the window, then force the ref back to unresolved — the state
    // a fresh clone, or a restore into a room it never "moved" into, is
    // genuinely in. (Direct field writes: there is no un-resolve method,
    // and inventing one would be production surface for a test.)
    bed.reconcileSoil();
    const opened = bed.rainClockStamp;
    expect(opened).toBeGreaterThan(0);
    bed._rainResolved = false;

    setNow(3 * DAY);
    bed.reconcileSoil();
    expect(bed.rainClockStamp).toBe(opened); // the stamp HELD
    expect(litres(bed)).toBe(0);
    expect(bed.rainfallAbsorbedLitres()).toBeNull(); // UNKNOWN, not dry

    // The kick the reconcile fired lands…
    await bed.restampWatershed();
    expect(bed.isWatershedResolved()).toBe(true);

    // …and the next read integrates every hour of the absence at once.
    const closed = clock();
    bed.reconcileSoil();
    const expected = fellMm(opened, closed) * 4;
    expect(expected).toBeGreaterThan(0);
    expect(litres(bed)).toBeCloseTo(expected, 6);
    expect(bed.rainfallAbsorbedLitres()).toBeCloseTo(expected, 6);
  });
});

describe('the rain edge — a bed fills from the sky', () => {
  it('a day of rain on 4 m² of open ground is mm × m² litres', async () => {
    WeatherApi._forceTypeForTesting('rain');
    const bed = makeBed(4);
    await ContainmentApi.move(bed, makeRoom(true));
    await bed.restampWatershed();
    bed.reconcileSoil(); // opens the window
    const opened = clock();

    setNow(DAY);
    const closed = clock();
    bed.reconcileSoil();

    const mm = fellMm(opened, closed);
    expect(mm).toBeGreaterThan(0);
    expect(litres(bed)).toBeCloseTo(mm * 4, 6);
  });

  it('replaying the same absence gives the same litres', async () => {
    WeatherApi._forceTypeForTesting('rain');
    const readings: number[] = [];
    for (let run = 0; run < 2; run++) {
      now = BASE;
      const bed = makeBed(4);
      await ContainmentApi.move(bed, makeRoom(true));
      await bed.restampWatershed();
      bed.reconcileSoil();
      setNow(2 * DAY + 5000);
      bed.reconcileSoil();
      readings.push(litres(bed));
    }
    expect(readings[0]).toBe(readings[1]);
  });

  it('a bed under a roof stays dry — sky exposure is the caller gate', async () => {
    WeatherApi._forceTypeForTesting('storm');
    const bed = makeBed(4);
    await ContainmentApi.move(bed, makeRoom(false));
    await bed.restampWatershed();
    expect(bed.isWatershedResolved()).toBe(true);
    bed.reconcileSoil();

    setNow(5 * DAY);
    bed.reconcileSoil();
    expect(litres(bed)).toBe(0);
    // Resolved-to-sheltered is an ANSWER: zero, and it says so.
    expect(bed.rainfallAbsorbedLitres()).toBe(0);
  });

  it('clear weather is dry ground — DROUGHT is now possible', async () => {
    WeatherApi._forceTypeForTesting('clear');
    const bed = makeBed(4);
    await ContainmentApi.move(bed, makeRoom(true));
    await bed.restampWatershed();
    bed.reconcileSoil();

    setNow(20 * DAY);
    bed.reconcileSoil();
    expect(litres(bed)).toBe(0);
    expect(bed.rainfallAbsorbedLitres()).toBe(0);
  });

  it('snow does NOT water the soil — the pack releases later, elsewhere', async () => {
    WeatherApi._forceTypeForTesting('snow');
    const bed = makeBed(4);
    await ContainmentApi.move(bed, makeRoom(true));
    await bed.restampWatershed();
    bed.reconcileSoil();
    const opened = clock();

    setNow(4 * DAY);
    const closed = clock();
    bed.reconcileSoil();
    // What fell as snow is not in the soil; only what the air was warm
    // enough to make rain is (a `snow` segment over a mild noon rains).
    const f = fell(opened, closed);
    expect(f.frozen.rawValue()).toBeGreaterThan(0);
    expect(litres(bed)).toBeCloseTo(f.liquid.rawValue() * 4, 6);
    expect(litres(bed)).toBeLessThan((f.liquid.rawValue() + f.frozen.rawValue()) * 4);
  });

  it('rain never overfills — it is capped by the reserve headroom', async () => {
    WeatherApi._forceTypeForTesting('storm');
    const bed = makeBed(40, 5); // huge catchment, tiny reserve
    await ContainmentApi.move(bed, makeRoom(true));
    await bed.restampWatershed();
    bed.reconcileSoil();

    setNow(10 * DAY);
    bed.reconcileSoil();
    expect(litres(bed)).toBe(5);
  });

  it('⭐ a POT catches nothing — it draws no land, and is watered by hand', async () => {
    WeatherApi._forceTypeForTesting('storm');
    const bed = makeBed(0); // landRequirementM2 = 0, the pot's default
    await ContainmentApi.move(bed, makeRoom(true));
    await bed.restampWatershed();
    bed.reconcileSoil();

    setNow(10 * DAY);
    bed.reconcileSoil();
    expect(litres(bed)).toBe(0);
  });
});

describe('the rain edge — ⭐⭐ a long window is walked, not lumped (cover B31)', () => {
  it('a season unread credits the whole season of rain, not its last month', async () => {
    WeatherApi._forceTypeForTesting('rain');
    const bed = makeBed(4, 1_000_000);
    await ContainmentApi.move(bed, makeRoom(true));
    await bed.restampWatershed();
    bed.reconcileSoil(); // opens the window
    const opened = clock();

    setNow(90 * DAY);
    const closed = clock();
    bed.reconcileSoil();

    // The weather walk caps one call at 30 days; summed a month at a time
    // the whole 90 days is what fell.
    let expected = 0;
    for (let t = opened; t < closed; t += 30 * DAY) {
      expected += fellMm(t, Math.min(closed, t + 30 * DAY)) * 4;
    }
    expect(expected).toBeGreaterThan(fellMm(opened, closed) * 4 * 2);
    // Within a percent: walked a day at a time, the segment phase falls
    // a little differently than walked a month at a time.
    expect(Math.abs(litres(bed) - expected) / expected).toBeLessThan(0.01);
  });

  it('ground that out-rains its drinkers stays wet whether read monthly or once a season', async () => {
    WeatherApi._forceTypeForTesting('rain');
    // A steady drinker, well under what the rain brings a day.
    vi.spyOn(GardenBed.prototype, 'soilWaterDemandPerGameDay').mockReturnValue(10);
    const readOnce = makeBed(4);
    const readMonthly = makeBed(4);
    for (const bed of [readOnce, readMonthly]) {
      await ContainmentApi.move(bed, makeRoom(true));
      await bed.restampWatershed();
      bed.reconcileSoil();
    }
    for (let m = 1; m <= 3; m++) {
      setNow(m * 30 * DAY);
      readMonthly.reconcileSoil();
    }
    readOnce.reconcileSoil();
    // ⚠ Lumped, the season's rain overflowed the 200 L in one pour and
    // ninety days of drinking then emptied it: bone dry.
    expect(litres(readMonthly)).toBeGreaterThan(150);
    expect(litres(readOnce)).toBeGreaterThan(150);
  });
});
