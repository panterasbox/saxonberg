/**
 * SunSource — ⭐ **panels that make power from the sun on them**
 * (power-utility S3, D16).
 *
 * `I_noon · skyFactor(t) · (1 − cloud) · sky · A · η`, never above the
 * rated capacity: the noon irradiance is the one calibration dial the
 * envelope's sun term reads (`light.solar.noonIrradianceWm2`), the sky
 * factor is the light walk's own curve at the panels' latitude (zero at
 * night), the cloud is the weather over the panels' place, and `sky` is how
 * much of the open sky lights that place (its `Exposure` — 1 in the open, 0
 * under a ceiling). So panels make nothing at night, less under cloud and
 * nothing indoors, with nothing authored to keep in step.
 *
 * It composes the kernel's `PowerSourceMixin`, so a feeder names it among
 * its `sources` (or a premises as its own source). Its output moves with
 * the sun and the weather, which the grid's game-hour tick re-reads.
 *
 * A row is a bank of panels — *the panels* — so its reading says *they*.
 *
 * See [docs/subsystems/energy.md].
 */

import { Watts } from '../lib/Watts';
import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import Thing from '@saxonberg/server/mud/lib/stuff/Thing';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { BiomeApi } from '@saxonberg/server/mud/api/biome';
import { CelestialApi } from '@saxonberg/server/mud/api/celestial';
import { WeatherApi } from '@saxonberg/server/mud/api/weather';
import { ZoneApi } from '@saxonberg/server/mud/api/zone';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { SingletonMixin } from '@saxonberg/server/mud/lib/stuff/Singleton';
import { PowerSourceMixin } from '@saxonberg/server/mud/lib/supply/PowerSource';
import type { SupplyReport } from '@saxonberg/server/mud/lib/supply/SupplyState';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';
import type { WeatherType } from '@saxonberg/server/mud/lib/weather/WeatherType';

// ⭐ One of its row, as an intertie is (`Intertie`): a feeder or a premises
// names it by path and reads it before anybody has stood its place.
const SunSourceBase = SingletonMixin(PowerSourceMixin(Thing));

/** The envelope's own fallback for the noon irradiance dial, W/m² (`Atmospheric.solarGainW`). */
const NOON_IRRADIANCE_FALLBACK_WM2 = 700;

/** The sky over the panels, as the reading words it beside the sun. */
const SKY_WORDS: Record<WeatherType, string> = {
  clear: 'clear sky',
  overcast: 'overcast sky',
  fog: 'fog',
  rain: 'rain',
  storm: 'a storm',
  snow: 'snow',
};

/** What the sun is doing over the panels now. */
interface SunHere {
  /** The sky's illuminance factor at the panels' latitude, 0…1 (0 at night). */
  sky: number;
  /** Cloud cover, 0…1. */
  cloud: number;
  /** How much of the open sky lights the place, 0…1. */
  exposure: number;
  /** The weather over it. */
  weather: WeatherType;
  /** The sun's altitude, degrees. */
  altitudeDeg: number;
}

export default class SunSource extends SunSourceBase {
  // A works on the line: the panels are racked where the sun reaches them.
  public override fixedInPlace = true;

  static fieldMeta: FieldMeta = {
    panelAreaM2: { persistent: true, authorable: true },
    efficiency: { persistent: true, authorable: true },
    ratedW: { persistent: true, authorable: true },
  };

  /** Authored: the panels' area, m². */
  public panelAreaM2 = 0;
  /** Authored: the share of the sunlight on them they make into power, 0…1. */
  public efficiency = 0;
  /** Authored: the most they make, W — what they are rated for. */
  public ratedW = 0;

  public getPanelAreaM2(): number {
    return this.panelAreaM2;
  }
  public setPanelAreaM2(value: number): void {
    this.panelAreaM2 = SunSource.nonNegative('panelAreaM2', value);
  }
  public getEfficiency(): number {
    return this.efficiency;
  }
  public setEfficiency(value: number): void {
    const n = SunSource.nonNegative('efficiency', value);
    if (n > 1) throw new Error(`SunSource.efficiency: a share, 0 to 1 (got ${String(value)})`);
    this.efficiency = n;
  }
  public getRatedW(): number {
    return this.ratedW;
  }
  public setRatedW(value: number): void {
    this.ratedW = SunSource.nonNegative('ratedW', value);
  }

  /**
   * ⭐ What they make under a sky factor `sky`, a cloud cover `cloud` and
   * an exposure `exposure`: `I_noon · sky · (1 − cloud) · exposure · A · η`,
   * never above their rating.
   */
  public powerUnderW(sky: number, cloud: number, exposure: number): number {
    const w =
      SunSource.noonIrradianceWm2() *
      SunSource.clamp01(sky) *
      (1 - SunSource.clamp01(cloud)) *
      SunSource.clamp01(exposure) *
      this.panelAreaM2 *
      this.efficiency;
    return Math.max(0, Math.min(w, this.ratedW));
  }

  /** The sun over the panels' place at `nowS`, or `null` where they stand nowhere. */
  private async sunHere(nowS: number): Promise<SunHere | null> {
    const place = this.getEnclosingPlace();
    if (place === null) return null;
    const site = await ZoneApi.climateSiteFor(place);
    const weather = (await WeatherApi.resolveWeatherFor(place)).sample;
    const altitude = await CelestialApi.sunAltitude(place, Quantity.of(nowS, 's'));
    return {
      sky: CelestialApi.skyFactorAt(nowS, site.latitudeDeg),
      cloud: weather.cloud,
      exposure: BiomeApi.exposureOf(place)?.skyLightFraction() ?? 0,
      weather: weather.type,
      altitudeDeg: altitude.rawValue(),
    };
  }

  public override async outputW(nowS: number): Promise<number> {
    const sun = await this.sunHere(nowS);
    return sun === null ? 0 : this.powerUnderW(sun.sky, sun.cloud, sun.exposure);
  }

  public override async capacityW(_nowS: number): Promise<number | null> {
    return this.ratedW;
  }

  /**
   * ⭐ `analyze power` on the panels — the sun's height and the sky, and
   * what they make of what they can; *no sun* at night.
   */
  public override async supplyReport(nowS: number): Promise<SupplyReport> {
    const label = this.getPresentation();
    const sun = await this.sunHere(nowS);
    if (sun === null || !(sun.sky > 0) || !(sun.altitudeDeg > 0)) {
      return { label, state: null, lines: [`${GrammarApi.cap(label)}: no sun, making nothing.`] };
    }
    const w = this.powerUnderW(sun.sky, sun.cloud, sun.exposure);
    const making = w > 0 ? `making ${new Watts(w).said()} of the ${new Watts(this.ratedW).said()} they can` : 'making nothing';
    return {
      label,
      state: null,
      lines: [
        `${GrammarApi.cap(label)}: the sun at ${Math.round(sun.altitudeDeg)}° and ${SKY_WORDS[sun.weather]}, ${making}.`,
      ],
    };
  }

  // ---------- private helpers (folded in from module scope) ----------

  private static clamp01(x: number): number {
    return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
  }

  /** A field that is a number, 0 or more — or a throw naming it. */
  private static nonNegative(field: string, value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`SunSource.${field}: a number, 0 or more (got ${String(value)})`);
    }
    return n;
  }

  /** The noon irradiance dial, W/m² — the envelope's own read of it. */
  private static noonIrradianceWm2(): number {
    const n = Number.parseFloat(AppApi.setting(AppSettingKeys.lightSolarNoonIrradianceWm2) ?? '');
    return Number.isFinite(n) && n >= 0 ? n : NOON_IRRADIANCE_FALLBACK_WM2;
  }
}
