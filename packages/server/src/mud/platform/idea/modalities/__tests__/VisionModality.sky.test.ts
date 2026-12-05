/**
 * The sky in the light walk (envelope D1/D2/D4) — the leg that makes the
 * same street read two different ways at noon and at midnight with
 * nothing authored on the row.
 *
 * Three factors that know nothing about each other: the room's own noon
 * flux, `CelestialApi.skyFactorNow()`, and the weather's cloud dim.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach  } from 'vitest';
import { VisionModality } from '../VisionModality';
import Location from '../../../../lib/place/Location';
import CartesianZone from '../../place/CartesianZone';
import { AmbientLitMixin } from '../../../../lib/perception/AmbientLit';
import { StuffApi } from '../../../../api/stuff';
import { WorldClockApi } from '../../../../api/worldclock';
import { makeStuff,
  seedKernelContentStore,
} from '../../../../lib/security/__tests__/test-setup';
import { installV1QuantityTagTables } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '../../../../lib/perception/modalities/__tests__/test-helpers';
import { PerceptionApi } from '../../../../api/perception';
import { Light } from '../../../../lib/perception/Light';
import { Quantity } from '../../../../lib/quantity';

const vision = (): VisionModality =>
  PerceptionApi.modalityByName('vision') as VisionModality;

class AmbientLocation extends AmbientLitMixin(Location) {}

const DAY = 86_400;
const SCALE = 12; // the shipped clock scale: a game hour per 5 real minutes

/**
 * Park the world clock at game-second `t`. `getNow()` is
 * provider-ms / 1000 × scale after a reset from a zero anchor, so the
 * provider value for a game second is `t / scale × 1000`.
 */
function atGameSecond(t: number): void {
  WorldClockApi._setNowProviderForTesting(() => (t / SCALE) * 1000);
}

/**
 * A 3 m Terminus-sized cell that follows the sun. `ambientSource` is
 * bracket-assigned exactly as the applier's Phase-2 dispatch assigns
 * it from a row's `data:` — there is deliberately no runtime setter,
 * because nothing in the game ever changes what a room's light source
 * IS at runtime.
 */
function skyLitCell(): AmbientLocation {
  const zone = makeStuff(() => new CartesianZone());
  zone.setCellSize(3);
  const loc = makeStuff(() => new AmbientLocation());
  zone.addLocation(loc, 0, 0, 0);
  (loc as unknown as Record<string, unknown>).ambientSource = 'sky';
  return loc;
}

describe('the sky leg', () => {
  beforeEach(() => {
    seedKernelContentStore();
  });

  beforeEach(() => {
    installV1QuantityTagTables();
    buildAllModalities();
    WorldClockApi._resetForTesting();
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('⭐ a sky-lit room reads BRIGHT at noon and PITCH-BLACK at a moonless midnight, with nothing authored', () => {
    const loc = skyLitCell();
    expect(loc.getAmbientFlux().rawValue()).toBe(0); // no row value at all

    atGameSecond(DAY / 2); // equinox noon
    const noon = vision().bandAt(loc);

    atGameSecond(0); // midnight on day 0 — a new moon, by construction
    const midnight = vision().bandAt(loc);

    expect(noon).toBe('bright');
    expect(midnight).toBe('pitch-black');
  });

  it('is DERIVED per room size: a big yard and a small closet both read the noon dial', () => {
    const big = skyLitCell();
    const small = makeStuff(() => new AmbientLocation());
    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(1);
    zone.addLocation(small, 0, 0, 0);
    (small as unknown as Record<string, unknown>).ambientSource = 'sky';

    atGameSecond(DAY / 2);
    // ⭐ The flux differs by 9× (their areas), the LUX does not — which
    // is the whole reason an unauthored room is lit correctly.
    expect(vision().bandAt(big)).toBe(vision().bandAt(small));
    expect(vision().lightAt(big).intensity.rawValue()).toBeCloseTo(
      vision().lightAt(small).intensity.rawValue(),
      6,
    );
  });

  it('an authored ambientIntensity is a CALIBRATION the sky still moves', () => {
    const loc = skyLitCell();
    loc.setAmbientFlux(180); // 20 lux at noon on 9 m² — a gloomy alley

    atGameSecond(DAY / 2);
    const noon = vision().lightAt(loc).intensity.rawValue();
    atGameSecond(0);
    const midnight = vision().lightAt(loc).intensity.rawValue();

    expect(noon).toBeLessThan(20); // the calibration held, not the 80 dial
    expect(noon).toBeGreaterThan(midnight * 10);
  });

  it('cloud and sun multiply, and neither knows about the other', () => {
    const loc = skyLitCell();
    atGameSecond(DAY / 2);
    const clear = vision().lightAt(loc).intensity.rawValue();
    loc.setWeatherDimFactor(0.4);
    const overcast = vision().lightAt(loc).intensity.rawValue();
    expect(overcast).toBeCloseTo(clear * 0.4, 6);
  });

  it('a room that is NOT sky-lit ignores the sun entirely — its light is its own', () => {
    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(3);
    const loc = makeStuff(() => new AmbientLocation());
    zone.addLocation(loc, 0, 0, 0);
    (loc as unknown as Record<string, unknown>).ambientSource = 'glow';
    loc.setAmbientFlux(360); // 40 lux on 9 m²

    atGameSecond(DAY / 2);
    const noon = vision().lightAt(loc).intensity.rawValue();
    atGameSecond(0);
    const midnight = vision().lightAt(loc).intensity.rawValue();
    expect(noon).toBe(40);
    expect(midnight).toBe(40);
  });

  it('⭐⭐ SPILL: an enclosed room with a doorless opening onto the sky is lit by day and dark by night', async () => {
    // The mechanism NINETEEN shipped rows depend on after the W6 content
    // pass. A shop floor, a works floor, a barn — none of them authors a
    // light any more. Their doorway stands open onto a yard or a street,
    // and the light walk carries daylight one hop at full strength. The
    // payoff is that they are correctly lit at noon and correctly DARK at
    // night, at the cost of no authored number at all.
    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(3);
    const yard = makeStuff(() => new AmbientLocation());
    const shop = makeStuff(() => new AmbientLocation());
    zone.addLocation(yard, 0, 1, 0);
    zone.addLocation(shop, 0, 0, 0);
    (yard as unknown as Record<string, unknown>).ambientSource = 'sky';
    // The shop authors NOTHING: no source, no intensity. Exits are
    // explicit here as everywhere — the doorway is declared, doorless.
    await shop.addBidirectionalExit(yard, 'north');

    atGameSecond(DAY / 2);
    expect(vision().bandAt(shop)).not.toBe('pitch-black');
    expect(
      Light.compareBand(vision().bandAt(shop), 'dim'),
    ).toBeGreaterThanOrEqual(0);

    atGameSecond(0); // a moonless midnight
    expect(vision().bandAt(shop)).toBe('pitch-black');
  });

  it('⭐⭐ a lantern IN SOMEBODY\'S HAND lights the room', async () => {
    // ⚠ It did not. The walk's contents leg sees the ROOM's contents,
    // and a carried lamp is in the CARRIER's — so a player could light
    // a lantern, stand in the pitch dark, and have the street read
    // exactly as black as before. Acceptance 4 is *"a player who
    // lights a lantern can work by it"*, and it was false until the
    // drive read `analyze light` before and after and got the same
    // number twice.
    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(3);
    const room = makeStuff(() => new AmbientLocation());
    zone.addLocation(room, 0, 0, 0);
    expect(vision().bandAt(room)).toBe('pitch-black');

    const { ContainerMixin } = await import('../../../../lib/spatial/Container');
    const { ContainableMixin } = await import(
      '../../../../lib/spatial/Containable'
    );
    const { LightSourceMixin } = await import(
      '../../../../lib/perception/LightSource'
    );
    const Thing = (await import('../../../../lib/stuff/Thing')).default;
    class Person extends ContainerMixin(ContainableMixin(Thing)) {}
    class Lantern extends LightSourceMixin(ContainableMixin(Thing)) {}
    const { ContainmentApi } = await import('../../../../api/containment');

    const alice = makeStuff(() => new Person());
    ContainmentApi.move(alice as never, room as never);
    expect(vision().bandAt(room)).toBe('pitch-black'); // a person is not a light

    const lamp = makeStuff(() => new Lantern());
    lamp.setEmittedFlux(220);
    ContainmentApi.move(lamp as never, alice as never);
    // 220 lm over a 9 m² cell ≈ 24 lux: lit enough to work by.
    expect(vision().bandAt(room)).toBe('lit');
  });

  it('⭐⭐ `peakSignalAt` asks how bright the place GETS, and the sky is the only leg that moves', async () => {
    // ⚠⚠ The read a GROWTH model needs, and the reason it exists: a
    // `luxHappyAt` is a claim about a PLACE, and every plant profile in
    // the tree was authored when a scope's lux was a constant. Sampling
    // the instant instead would mean a lily on a sunny windowsill
    // starved of light because its owner waters it in the evening.
    const loc = skyLitCell();
    atGameSecond(0); // a moonless midnight
    expect(vision().signalAt(loc).intensity.rawValue()).toBeLessThan(1);
    const peakAtMidnight = vision().peakSignalAt(loc).intensity.rawValue();
    expect(peakAtMidnight).toBeGreaterThan(20);

    // The same number at noon: the peak is a property of the DAY, not
    // of when you asked.
    atGameSecond(DAY / 2);
    expect(vision().peakSignalAt(loc).intensity.rawValue()).toBeCloseTo(
      peakAtMidnight,
      6,
    );
    // …and at noon the instant has caught up with it: never above the
    // peak, and within a percent of it. ⭐ Not exactly equal, and that
    // is the scan grid rather than a defect — the peak is found by
    // sampling the day rather than by solving for the sun's transit,
    // so it lands a half-step either side of true noon.
    const atNoon = vision().signalAt(loc).intensity.rawValue();
    expect(atNoon).toBeLessThanOrEqual(peakAtMidnight);
    expect(atNoon).toBeGreaterThan(peakAtMidnight * 0.99);

    // ⭐ A lamp does not have a day: an enclosed room with a lantern in
    // it reads the same either way, at any hour.
    const { ContainableMixin } = await import(
      '../../../../lib/spatial/Containable'
    );
    const { LightSourceMixin } = await import(
      '../../../../lib/perception/LightSource'
    );
    const Thing = (await import('../../../../lib/stuff/Thing')).default;
    const { ContainmentApi } = await import('../../../../api/containment');
    class Lantern extends LightSourceMixin(ContainableMixin(Thing)) {}

    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(3);
    const cellar = makeStuff(() => new AmbientLocation());
    zone.addLocation(cellar, 1, 0, 0);
    const lamp = makeStuff(() => new Lantern());
    lamp.setEmittedFlux(220);
    ContainmentApi.move(lamp as never, cellar as never);
    for (const h of [0, 6, 12, 18]) {
      atGameSecond(h * 3600);
      expect(vision().peakSignalAt(cellar).intensity.rawValue()).toBeCloseTo(
        vision().signalAt(cellar).intensity.rawValue(),
        6,
      );
    }
  });

  it('an enclosed room with no source is dark at every hour of the day', () => {
    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(3);
    const loc = makeStuff(() => new AmbientLocation());
    zone.addLocation(loc, 0, 0, 0);
    for (let h = 0; h < 24; h++) {
      atGameSecond(h * 3600);
      expect(vision().bandAt(loc)).toBe('pitch-black');
    }
  });

  it('⭐ daylight has the SKY\'s color — a row\'s own typed color is not read while the sky lights it (place-rows D2)', () => {
    const loc = skyLitCell();
    // Bracket-assigned as the applier assigns a row's data (the same seam
    // `skyLitCell` uses for `ambientSource`): a row that typed a warm color.
    (loc as unknown as Record<string, unknown>).ambientColorTemperature = 2700;
    atGameSecond(DAY / 2);
    expect(vision().lightAt(loc).colorTemperature!.rawValue()).toBe(5800);
  });

  it('a lamp in a sky-lit room mixes with daylight by flux: by day the sky outweighs it', async () => {
    const loc = skyLitCell();
    const { ContainableMixin } = await import('../../../../lib/spatial/Containable');
    const { LightSourceMixin } = await import('../../../../lib/perception/LightSource');
    const { ContainmentApi } = await import('../../../../api/containment');
    const Thing = (await import('../../../../lib/stuff/Thing')).default;
    class Lamp extends LightSourceMixin(ContainableMixin(Thing)) {}
    const lamp = makeStuff(() => new Lamp());
    lamp.setEmittedFlux(90);
    lamp.setEmittedColorTemperature(Quantity.of(2200, 'K'));
    ContainmentApi.move(lamp as never, loc as never);
    atGameSecond(DAY / 2);
    const k = vision().lightAt(loc).colorTemperature!.rawValue();
    expect(k).toBeGreaterThan(2200);
    expect(k).toBeLessThan(5800);
    expect(k).toBeGreaterThan(4000); // the sky's flux dominates at noon
  });
});
