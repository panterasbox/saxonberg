/**
 * Wind and sun (power-utility S3, D16) — ⭐ **each source is its own
 * physics, and every one says the N it can.**
 *
 * The claims:
 *  - the windmill makes `½·ρ·A·v³·η`: nothing below its cut-in, nothing
 *    above its cut-out, never more than its rating — and its reading says
 *    the wind, or that the air is still;
 *  - the panels make `I_noon · sky · (1 − cloud) · exposure · A · η`:
 *    nothing at night, less under cloud, nothing indoors, never more than
 *    their rating — and their reading says the sun's height and the sky, or
 *    *no sun*.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { BiomeApi } from '@saxonberg/server/mud/api/biome';
import { CelestialApi } from '@saxonberg/server/mud/api/celestial';
import { WeatherApi } from '@saxonberg/server/mud/api/weather';
import { ZoneApi } from '@saxonberg/server/mud/api/zone';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import WindSource from '../thing/WindSource';
import SunSource from '../thing/SunSource';

const RHO = 1.225;

function windmill(): WindSource {
  const w = makeStuff(() => new WindSource()) as WindSource;
  w.setShortDescription('windmill');
  w.setRegister('definite');
  w.setSweptAreaM2(50);
  w.setEfficiency(0.4);
  w.setRatedW(10_000);
  w.setCutInMs(3);
  w.setCutOutMs(25);
  return w;
}

function panels(): SunSource {
  const p = makeStuff(() => new SunSource()) as SunSource;
  p.setShortDescription('panels');
  p.setRegister('definite');
  p.setPanelAreaM2(20);
  p.setEfficiency(0.2);
  p.setRatedW(4_000);
  return p;
}

/** Stand the source in a place, with this wind / this sun over it. */
function weather(over: { windMs?: number; sky?: number; altitude?: number; cloud?: number; type?: string; exposure?: number }): void {
  const place = {} as never;
  vi.spyOn(WindSource.prototype, 'getEnclosingPlace').mockReturnValue(place);
  vi.spyOn(SunSource.prototype, 'getEnclosingPlace').mockReturnValue(place);
  vi.spyOn(BiomeApi, 'resolveWindFor').mockResolvedValue(Quantity.of(over.windMs ?? 0, 'm/s'));
  vi.spyOn(BiomeApi, 'resolveAtmosphereFor').mockResolvedValue('air');
  vi.spyOn(BiomeApi, 'densityOf').mockReturnValue(Quantity.of(RHO, 'kg/m³'));
  vi.spyOn(ZoneApi, 'climateSiteFor').mockResolvedValue({ latitudeDeg: 45, elevationM: 0, continentality: 0.5, offsetK: 0 });
  vi.spyOn(CelestialApi, 'skyFactorAt').mockReturnValue(over.sky ?? 0);
  vi.spyOn(CelestialApi, 'sunAltitude').mockResolvedValue(Quantity.of(over.altitude ?? 0, 'degrees'));
  vi.spyOn(WeatherApi, 'resolveWeatherFor').mockResolvedValue({
    sample: { type: over.type ?? 'clear', cloud: over.cloud ?? 0 },
  } as never);
  vi.spyOn(BiomeApi, 'exposureOf').mockReturnValue({ skyLightFraction: () => over.exposure ?? 1 } as never);
}

beforeEach(() => {
  StuffApi.clearAll();
  vi.spyOn(AppApi, 'setting').mockImplementation((k: string) =>
    k === AppSettingKeys.lightSolarNoonIrradianceWm2 ? '1000' : '',
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ the windmill — the cubic law', () => {
  it('⭐ ½·ρ·A·v³·η between cut-in and cut-out', () => {
    const w = windmill();
    const at6 = 0.5 * RHO * 50 * 6 ** 3 * 0.4;
    expect(w.powerInW(6, RHO)).toBeCloseTo(at6, 6);
    // Double the wind, eight times the power (until the rating).
    expect(w.powerInW(3, RHO) * 8).toBeCloseTo(at6, 6);
  });

  it('⚠ nothing below cut-in, nothing above cut-out, and never over its rating', () => {
    const w = windmill();
    expect(w.powerInW(2.9, RHO)).toBe(0);
    expect(w.powerInW(26, RHO)).toBe(0);
    expect(w.powerInW(12, RHO)).toBe(10_000); // ½·1.225·50·1728·0.4 = 21 kW, capped
    expect(w.powerInW(25, RHO)).toBe(10_000); // furled only above cut-out
  });

  it('⭐ it is a power source whose capacity is its rating', async () => {
    const w = windmill();
    expect(MixinApi.isPowerSource(w)).toBe(true);
    expect(await w.capacityW(0)).toBe(10_000);
  });

  it('⭐ analyze power: the wind here and what it makes of what it can', async () => {
    weather({ windMs: 7 });
    const w = windmill();
    expect(await w.outputW(0)).toBeCloseTo(0.5 * RHO * 50 * 343 * 0.4, 6);
    expect((await w.supplyReport(0)).lines).toEqual([
      'The windmill: wind at 7 m/s here, making 4.2 kW of the 10 kW it can.',
    ]);
  });

  it('⭐ in a calm: the air is still here, making nothing', async () => {
    weather({ windMs: 1 });
    const w = windmill();
    expect(await w.outputW(0)).toBe(0);
    expect((await w.supplyReport(0)).lines).toEqual(['The windmill: the air is still here, making nothing.']);
  });
});

describe('⭐ the panels — the sun on them', () => {
  it('⭐ I_noon · sky · (1 − cloud) · exposure · A · η, capped at the rating', () => {
    const p = panels();
    expect(p.powerUnderW(0.5, 0, 1)).toBeCloseTo(1000 * 0.5 * 20 * 0.2, 6); // 2 kW
    expect(p.powerUnderW(0.5, 0.7, 1)).toBeCloseTo(1000 * 0.5 * 0.3 * 20 * 0.2, 6); // overcast
    expect(p.powerUnderW(1.5, 0, 1)).toBe(4_000); // capped (and a sky factor over 1 is clamped)
    expect(p.powerUnderW(1, 0, 0)).toBe(0); // indoors
  });

  it('⭐ zero at night', async () => {
    weather({ sky: 0, altitude: -12 });
    const p = panels();
    expect(await p.outputW(0)).toBe(0);
    expect((await p.supplyReport(0)).lines).toEqual(['The panels: no sun, making nothing.']);
  });

  it('⭐ analyze power by day: the sun’s height, the sky, and what they make of what they can', async () => {
    weather({ sky: 0.35, altitude: 40.2, cloud: 0, type: 'clear' });
    const p = panels();
    expect(await p.outputW(0)).toBeCloseTo(1_400, 6);
    expect(await p.capacityW(0)).toBe(4_000);
    expect((await p.supplyReport(0)).lines).toEqual([
      'The panels: the sun at 40° and clear sky, making 1.4 kW of the 4 kW they can.',
    ]);
  });
});
