/**
 * ⭐⭐ **The town's lamps are a property of the street** (envelope D7).
 *
 * A street declares that the town lights it; whether it is burning is
 * DERIVED — the service is funded, it is after dusk, therefore it
 * burns. Nothing is minted, and `check-light-sources` clause (e)
 * refuses any class that would be a street lamp.
 *
 * ⭐ The test that decides object-or-property is *is it the target of a
 * verb?* Nobody binds a street lamp; every act that matters — funding
 * the service, the street being lit or dark, looking at it — happens at
 * street granularity. The escape hatch is the shipped forestry pattern:
 * if a later build wants ONE lamp smashed or climbed, that lamp becomes
 * a prop at THAT spot and every other street keeps the property.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Location from '../../place/Location';
import StreetClass from '../../../platform/place/Street';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import Locality from '../../../platform/idea/Locality';
import { VisionModality } from '../../../platform/idea/modalities/VisionModality';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { PerceptionApi } from '../../../api/perception';
import { AddressApi } from '../../../api/address';
import { WorldClockApi } from '../../../api/worldclock';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../security/__tests__/test-setup';
import { installV1QuantityTagTables } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '../modalities/__tests__/test-helpers';

const DAY = 86_400;
const CITY = '/address/city';
const STREET = '/world/_civic/street';

const vision = (): VisionModality =>
  PerceptionApi.modalityByName('vision') as VisionModality;

function atGameSecond(t: number): void {
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(t) * 1000);
}

type Street = Location & {
  setLighting(spec: unknown): void;
  isLitNow(): boolean;
  lightingFlux(): number;
  getDetail(id: string): string | null;
};

let city: Locality;
let street: Street;

function makeStreet(seniority = 1): Street {
  const zone = makeStuff(() => new CartesianZone());
  zone.setCellSize(3);
  const s = makeStuffAtPath(
    () => new StreetClass(),
    STREET,
  ) as unknown as Street;
  zone.addLocation(s as unknown as Location, 0, 0, 0);
  s.setLighting({
    flux: 400,
    colorTemperature: 2200,
    detail: 'lamps',
    seniority,
  });
  // The covering locality is resolved once at onCreate in
  // production; the test wires it directly.
  (s as unknown as { _lightingLocalityPath: string })._lightingLocalityPath =
    CITY;
  return s;
}

beforeEach(() => {
  installV1QuantityTagTables();
  buildAllModalities();
  WorldClockApi._resetForTesting();
  city = makeStuffAtPath(() => new Locality(), CITY) as unknown as Locality;
  street = makeStreet();
});
afterEach(() => {
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

/** Mark the street as lit tonight, the way a settle would. */
function fund(): void {
  (city as unknown as { _lightingLitStreets: string[] })._lightingLitStreets =
    [STREET];
}

describe('lit iff night AND funded', () => {
  it('⭐ by day it is out, funded or not', () => {
    fund();
    atGameSecond(DAY / 2); // noon
    expect(street.isLitNow()).toBe(false);
    expect(street.lightingFlux()).toBe(0);
  });

  it('⭐ at night, funded, it burns — and the LIGHT WALK reads it', () => {
    fund();
    atGameSecond(0); // midnight
    expect(street.isLitNow()).toBe(true);
    expect(street.lightingFlux()).toBe(400);
    // ⭐ 400 lm over a 9 m² cell ≈ 44 lux, which is `lit` — enough to
    // walk and work by, and nothing like daylight. That is the right
    // band for a street lamp, and it is what makes the difference
    // between moonlight and a lit street RELIABILITY rather than
    // brightness: the moon gives you `very-dim` when it is up and
    // clear, and the town gives you `lit` every night it pays.
    expect(vision().bandAt(street as unknown as Location)).toBe(
      'lit',
    );
  });

  it('⭐ a street that stands up after dusk is lit as it does; one that stands by day waits for dusk', async () => {
    (city as unknown as { _publicLighting: unknown })._publicLighting = {};
    vi.spyOn(AddressApi, 'resolveLocalityFor').mockResolvedValue(city);
    const standsUp = (street as unknown as { resolveLightingSupply(): Promise<void> });
    atGameSecond(DAY / 2);
    await standsUp.resolveLightingSupply();
    expect(city.getLitStreets()).toEqual([]);
    atGameSecond(DAY); // midnight
    expect(street.isLitNow()).toBe(false);
    await standsUp.resolveLightingSupply();
    expect(street.isLitNow()).toBe(true);
    vi.restoreAllMocks();
  });

  it('⚠ at night, UNFUNDED, it is dark — that is the failure mode and it is the point', () => {
    atGameSecond(0);
    expect(street.isLitNow()).toBe(false);
    expect(street.lightingFlux()).toBe(0);
  });
});

describe('the lamps are PROSE, and say which of three things is true', () => {
  it('burning', () => {
    fund();
    atGameSecond(0);
    expect(street.getDetail('lamps')).toMatch(/lamps are burning/);
  });

  it('⭐ standing cold — NOT "broken", NOT "there are none"', () => {
    // A funded service that lapsed and a street the town never lit are
    // different facts, and a player must be able to tell them apart.
    atGameSecond(0);
    expect(street.getDetail('lamps')).toMatch(/stand cold/);
    expect(street.getDetail('lamps')).not.toMatch(/broken/);
  });

  it('out, because it is daylight', () => {
    fund();
    atGameSecond(DAY / 2);
    expect(street.getDetail('lamps')).toMatch(/out; it is daylight/);
  });

  it('a road the town never lit is not the town\'s, and has no lights at all', () => {
    // ⚠⚠ **This assertion flipped twice, and both flips are the point.**
    // In 2026-09 every cell was a PUBLIC-lighting host switched off, which
    // was the test agreeing with a mis-hosted mixin; the town's service
    // moved to `Street`. In alpha-places W10 a place's OWN lights came back
    // onto `Location` — so a road CAN state lights, and the town's service
    // is still only a street's. A road that states none has no lamps
    // detail: the absence is a null spec, honestly "no fixed lights".
    // `delight-road/crossroads` — the drive's unlit road — is this row.
    const road = makeStuff(() => new Location());
    expect(MixinApi.isPublicLighting(road as never)).toBe(false);
    expect(MixinApi.isLighting(road as never)).toBe(true);
    expect((road as unknown as Street).getDetail('lamps')).toBeNull();
    expect((road as unknown as Street).lightingFlux()).toBe(0);
  });

  it('⚠ a street that states no seniority is refused at stand-up — the order is written in ADVANCE', async () => {
    const unordered = makeStuffAtPath(
      () => new StreetClass(),
      '/world/_civic/unordered',
    ) as unknown as Street & { resolveLightingSupply(): Promise<void> };
    unordered.setLighting({ flux: 400, detail: 'lamps' });
    await expect(unordered.resolveLightingSupply()).rejects.toThrow(/seniority/);
  });
});

describe('⭐⭐ the extent decides, in an order written in ADVANCE', () => {
  it('lights as many streets as the money covers, by seniority', () => {
    // The seniority order is the whole civic claim: nobody is judged at
    // the moment of refusal, because the decision was made before
    // anybody knew there would be a shortfall.
    const second = makeStuffAtPath(
      () => new StreetClass(),
      '/world/_civic/street-2',
    ) as unknown as Street;
    second.setLighting({ flux: 400, detail: 'lamps', seniority: 9 });
    (
      second as unknown as { _lightingLocalityPath: string }
    )._lightingLocalityPath = CITY;

    // Only the senior street is funded tonight.
    (city as unknown as { _lightingLitStreets: string[] })
      ._lightingLitStreets = [STREET];
    atGameSecond(0);
    expect(street.isLitNow()).toBe(true);
    expect(second.isLitNow()).toBe(false);
  });

  it('an extent that funds nothing lights nothing — no lamps, no bill', () => {
    expect(city.getPublicLightingFunding()).toBeNull();
    atGameSecond(0);
    expect(street.isLitNow()).toBe(false);
  });
});
