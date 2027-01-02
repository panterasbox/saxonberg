/**
 * ⭐⭐ **The town keeps a service, and finds out it is short when the
 * streets go dark** (envelope D7; power-utility D22).
 *
 * The civic half of street lighting. What this file is about:
 *
 *  - **The order is written in ADVANCE.** Streets are lit by
 *    `seniority`, recorded on each street's own row, and handed in in
 *    that order.
 *  - **The goods leg is the only leg.** The supply covers what it
 *    physically can (oil on hand, a live wire); a locality naming no
 *    supply lights everything.
 *  - ⭐ **No money moves at the settle** (power-utility D22): the
 *    street-lighting appropriation is retired — an oil town buys oil
 *    through procurement, a grid town's lit streets are the utility's
 *    metered book. The treasury the book bills across a pen is
 *    `resolveTreasury`'s, tested below.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Locality from '../idea/Locality';
import Location from '../../lib/place/Location';
import CartesianZone from '../idea/zone/CartesianZone';
import { BankingApi } from '../../api/banking';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { GovernmentApi } from '../../api/government';
import { EmploymentApi } from '../../api/employment';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

const CITY = '/address/testtown';
const A = '/world/_civic/high-street';
const B = '/world/_civic/back-lane';
const C = '/world/_civic/the-cut';

type Street = Location & { setLighting(spec: unknown): void };

let city: Locality;

/**
 * The queue the address tier hands in — every street this extent
 * covers, already sorted by the seniority its row records.
 *
 * ⚠ The extent does NOT look these up. Finding them is a registry-wide
 * read, gated by name to the address tier, because *being handed a
 * slice of the world has to be asked for*. What lives on the extent is
 * the order and the record — which is what this file tests.
 */
const QUEUE: readonly string[] = [A, B, C];

/** Stand a street up with a declared service and a place in the queue. */
function street(path: string, seniority: number): Street {
  const zone = makeStuff(() => new CartesianZone());
  zone.setCellSize(3);
  const s = makeStuffAtPath(
    () => new Location(),
    path,
  ) as unknown as Street;
  zone.addLocation(s as unknown as Location, 0, 0, 0);
  s.setLighting({ flux: 400, detail: 'lamps', seniority });
  (s as unknown as { _lightingLocalityPath: string })._lightingLocalityPath =
    CITY;
  return s;
}

beforeEach(() => {
  installV1QuantityMarshallers();
  city = makeStuffAtPath(() => new Locality(), CITY) as unknown as Locality;
  (city as unknown as { _publicLighting: unknown })._publicLighting = {};
  street(A, 1);
  street(B, 2);
  street(C, 3);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a night with no supply named', () => {
  it('lights every street, and never appropriates', async () => {
    const appr = vi.spyOn(BankingApi, 'appropriate');
    await city.settleStreetLighting(0, QUEUE);
    expect([...city.getLitStreets()]).toEqual([A, B, C]);
    expect(appr).not.toHaveBeenCalled();
  });

  it('⚠ does not double-settle: a second call the same night is a no-op', async () => {
    await city.settleStreetLighting(0, QUEUE);
    await city.settleStreetLighting(3600, [A]); // same night
    expect([...city.getLitStreets()]).toEqual([A, B, C]);

    // Tomorrow settles again.
    await city.settleStreetLighting(86_400 + 3600, [A]);
    expect([...city.getLitStreets()]).toEqual([A]);
  });

  it('⭐ a fresh world\'s first evening settles: the boot settle found no streets, and the small hours are the night before (#322)', async () => {
    await city.settleStreetLighting(60, []); // 00:01 on day 0, before the street rows load
    expect([...city.getLitStreets()]).toEqual([]);
    await city.settleStreetLighting(18 * 3600, QUEUE); // day 0's dusk
    expect([...city.getLitStreets()]).toEqual([A, B, C]);
    // Past midnight is still that night.
    await city.settleStreetLighting(86_400 + 3600, [A]);
    expect([...city.getLitStreets()]).toEqual([A, B, C]);
  });
});

describe('an extent that keeps no service', () => {
  it('settles nothing', async () => {
    (city as unknown as { _publicLighting: unknown })._publicLighting = null;
    await city.settleStreetLighting(0, QUEUE);
    expect([...city.getLitStreets()]).toEqual([]);
  });
});

/**
 * ⭐⭐ **The goods leg** (energy build D10): a `supply` covers as many streets
 * as it physically can (oil on hand / a live wire).
 */
describe('the goods leg', () => {
  const SUPPLY = '/system/energy/thing/_test/store';

  function stub(opts: {
    covers?: readonly string[];
    serving?: (p: string) => boolean;
    label?: string | null;
  }): unknown {
    return {
      lightStreets: async (paths: readonly string[]) =>
        opts.covers ?? paths,
      isServingNow: (p: string) => (opts.serving ? opts.serving(p) : true),
      lightingSourceLabel: () => opts.label ?? null,
    };
  }

  it('⭐ a later street is the only one the supply is asked for, and one it refused stays dark', async () => {
    (city as unknown as { _publicLighting: unknown })._publicLighting = { supply: SUPPLY };
    const asked: string[][] = [];
    const s = {
      lightStreets: async (paths: readonly string[]) => {
        asked.push([...paths]);
        return paths.filter((p) => p !== B);
      },
      isServingNow: () => true,
    };
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(s as never);
    vi.spyOn(StuffApi, 'findByTemplatePath').mockReturnValue(s as never);
    await city.settleStreetLighting(0, [A, B]);
    await city.settleStreetLighting(3600, [A, B, C]);
    expect(asked).toEqual([[A, B], [C]]);
    expect([...city.getLitStreets()]).toEqual([A, C]);
  });

  it('lights only what the supply covers, and moves no money', async () => {
    (city as unknown as { _publicLighting: unknown })._publicLighting = {
      supply: SUPPLY,
    };
    const s = stub({ covers: [A, B], label: "burning the town's oil" });
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(s as never);
    vi.spyOn(StuffApi, 'findByTemplatePath').mockReturnValue(s as never);
    const appr = vi.spyOn(BankingApi, 'appropriate');

    await city.settleStreetLighting(0, QUEUE);

    expect([...city.getLitStreets()]).toEqual([A, B]);
    expect(city.isStreetLitTonight(C)).toBe(false);
    expect(appr).not.toHaveBeenCalled();
    expect(city.getLightingSourceLabel()).toBe("burning the town's oil");
  });

  it('⭐ a supply that stops serving darkens the street the same second', async () => {
    (city as unknown as { _publicLighting: unknown })._publicLighting = {
      supply: SUPPLY,
    };
    const serving = new Set([A, B, C]);
    const s = stub({ serving: (p) => serving.has(p) });
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(s as never);
    vi.spyOn(StuffApi, 'findByTemplatePath').mockReturnValue(s as never);

    await city.settleStreetLighting(0, QUEUE);
    expect(city.isStreetLitTonight(C)).toBe(true);

    serving.delete(C); // the feeder is cut / the store ran dry
    expect(city.isStreetLitTonight(C)).toBe(false);
    expect(city.isStreetLitTonight(A)).toBe(true);
  });

  it('⚠ a dry supply lights nothing', async () => {
    (city as unknown as { _publicLighting: unknown })._publicLighting = {
      supply: SUPPLY,
    };
    const s = stub({ covers: [] });
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(s as never);

    await city.settleStreetLighting(0, QUEUE);
    expect([...city.getLitStreets()]).toEqual([]);
  });
});

/**
 * ⭐ **The town's own treasury** (energy build D12): when the locality
 * declares a government with a treasury, that budget Business's account is
 * the one a metered street-lighting book bills across a pen; else the
 * realm's.
 */
describe('the locality treasury', () => {
  it('is its own budget when it has one', async () => {
    // Its address is its path: `/address/testtown` claims `testtown` (paths W11).
    vi.spyOn(GovernmentApi, 'governmentChainAt').mockResolvedValue([
      {
        key: 'testtown',
        name: 'Testtown',
        description: '',
        charter: '',
        treasury: '/test/town-budget',
        departments: [],
        seats: [],
        standards: [],
      },
    ]);
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue({} as never);
    vi.spyOn(MixinApi, 'isBusiness').mockReturnValue(true as never);
    vi.spyOn(EmploymentApi, 'operatingAccountOf').mockResolvedValue('acct:townbudget');

    expect(await city.resolveTreasury('credit')).toEqual({
      ownerPath: '/test/town-budget',
      accountId: 'acct:townbudget',
      own: true,
    });
  });

  it('falls back to the realm treasury when it declares none', async () => {
    vi.spyOn(BankingApi, 'treasuryAccountId').mockResolvedValue('treasury:test');
    expect(await city.resolveTreasury('credit')).toEqual({
      ownerPath: '/compact/executive/organization/treasury',
      accountId: 'treasury:test',
      own: false,
    });
  });
});
