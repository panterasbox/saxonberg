/**
 * HydroStation + the flow pin (power-utility W1, D3 / D19) — ⭐ **a turbine
 * that feeds a grid reports its watts off the river passing now.**
 *
 * The claims:
 *  - a `HydroStation` is a kernel `PowerSource` and still a control
 *    structure (the mills' `generationW` read is untouched);
 *  - its `outputW` is `generationW` on the flow its reach carries NOW, so a
 *    dry flow lowers it and no flow stops it;
 *  - the staged flow pin (`setFlowPin`) is what a drive lowers it with, and
 *    releasing the pin returns the river's own flow;
 *  - its supply report is the dam's `analyze power` wording.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PersistApi } from '@saxonberg/server/mud/api/persist';
import { Collections } from '@saxonberg/server/mud/lib/persistence/Collections';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { SecurityApi } from '@saxonberg/server/mud/api/security';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Biome from '@saxonberg/server/mud/lib/biome/Biome';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import WatercourseCatalogue, {
  WATERCOURSE_CATALOGUE_PATH,
} from '../idea/WatercourseCatalogue';
import HydroStation from '../thing/HydroStation';

const SUMMER = (360 + 100) * 86_400 + 15 * 3600;

/** One fell stream with a cascade, fed by one locality's catchment. */
function installFell(): void {
  const store = [
    {
      _id: '1',
      path: '/stuff/idea/Watercourse/fell',
      class: '/system/water/idea/Watercourse',
      data: {
        key: 'fell',
        name: 'the fell beck',
        basin: 'fell',
        branchesFrom: null,
        source: { kind: 'rills' },
        mouth: { into: 'sink' },
        nodes: [
          { km: 10, name: 'tarn', elevation: 900 },
          { km: 0, name: 'cascade', elevation: 300 },
        ],
      },
    },
    {
      _id: '2',
      path: '/stuff/idea/Locality/fellside',
      class: '/platform/idea/Locality',
      data: { name: 'fellside', _reach: 'fell:tarn', _catchmentKm2: 200 },
    },
  ];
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

/** ρ and g come from the root biome, as in every generation test. */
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
  }, '/stuff/idea/biome/universe');
}

function station(): HydroStation {
  return makeStuff(() => {
    const s = new HydroStation();
    s.setShortDescription('aqueduct house');
    s.setRegister('definite');
    s.setReachRef('fell:cascade');
    s.setHeadM(60);
    s.setGenerates(true);
    s.setRate(0.03);
    return s;
  }) as HydroStation;
}

let catalogue: WatercourseCatalogue;

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  installRootBiome();
  installFell();
  catalogue = makeStuffAtPath(
    () => new WatercourseCatalogue(),
    WATERCOURSE_CATALOGUE_PATH,
  ) as WatercourseCatalogue;
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a HydroStation is a power source and still a control structure', () => {
  it('⭐ narrows as a PowerSource and keeps the hydraulic take', () => {
    const s = station();
    expect(MixinApi.isPowerSource(s)).toBe(true);
    expect(MixinApi.isWaterPowered(s)).toBe(true);
    expect(s.generationW(1)).toBeGreaterThan(0);
    expect(s.getRate()).toBe(0.03);
    expect(s.powerPayee()).toEqual({ kind: 'pen' });
  });
});

describe('its output follows the river', () => {
  it('⭐ a dry flow lowers outputW, and no flow stops it', async () => {
    const s = station();
    catalogue.setFlowPin('fell:cascade', 1);
    const ordinary = await s.outputW(SUMMER);
    expect(ordinary).toBeCloseTo(s.generationW(1), 3);

    catalogue.setFlowPin('fell:cascade', 0.25);
    const dry = await s.outputW(SUMMER);
    expect(dry).toBeLessThan(ordinary);
    expect(dry).toBeCloseTo(ordinary / 4, 3);

    catalogue.setFlowPin('fell:cascade', 0);
    expect(await s.outputW(SUMMER)).toBe(0);
  });

  it('releasing the pin returns the river’s own flow', async () => {
    const s = station();
    const own = (await catalogue.flowAt('fell:cascade', SUMMER))!.m3s;
    catalogue.setFlowPin('fell:cascade', own + 5);
    expect((await catalogue.flowAt('fell:cascade', SUMMER))!.m3s).toBeCloseTo(own + 5, 6);
    catalogue.setFlowPin('fell:cascade', null);
    expect((await catalogue.flowAt('fell:cascade', SUMMER))!.m3s).toBeCloseTo(own, 6);
    expect(await s.outputW(SUMMER)).toBeCloseTo(s.generationW(own), 3);
  });

  it('a turbine not set to generate makes nothing, whatever the flow', async () => {
    const s = station();
    s.setGenerates(false);
    catalogue.setFlowPin('fell:cascade', 2);
    expect(await s.outputW(SUMMER)).toBe(0);
  });
});

describe('the flow pin is a test seam', () => {
  it('⚠ is refused in a world somebody plays in', () => {
    vi.spyOn(SecurityApi, 'isTestEnvironment').mockReturnValue(false);
    expect(() => catalogue.setFlowPin('fell:cascade', 1)).toThrow(/test seam/);
  });

  it('refuses a flow that is not a number of m³/s', () => {
    expect(() => catalogue.setFlowPin('fell:cascade', -1)).toThrow(/m³\/s/);
  });
});

describe('its supply report is the dam’s reading', () => {
  it('⭐ names the reach, the flow, the head and the watts', async () => {
    const s = station();
    catalogue.setFlowPin('fell:cascade', 0.5);
    const report = await s.supplyReport(SUMMER);
    const w = s.generationW(0.5);
    expect(report.lines).toEqual([
      'reach: fell:cascade',
      '0.50 m³/s passing',
      '60 m of head',
      `making ${(w / 1000).toFixed(1)} kW`,
    ]);
    expect(report.state).toBeNull();
  });
});
