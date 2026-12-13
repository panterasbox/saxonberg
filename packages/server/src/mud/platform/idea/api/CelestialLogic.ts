// CelestialLogic — the hot-reloadable logic singleton behind
// CelestialApi. (Doc comment lives on the class declaration below so
// @internal lands on the reflection TypeDoc emits, not on the module.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Zone } from '../../../lib/zone/Zone';
import { MixinApi } from '../../../api/mixin';
import { ZoneApi } from '../../../api/zone';
import { Quantity } from '../../../lib/quantity';
import {
  type CelestialProfile,
  type Season,
  EARTH_LIKE,
} from '../../../lib/time/CelestialProfile';
import {
  WorldClockApi,
  type ClockCallback,
  type ScheduleOpts,
  type ClockHandle,
} from '../../../api/worldclock';
import { StuffApi } from '../../../api/stuff';
import { TemplatePaths } from '../../../lib/paths';
import { DEFAULT_CLIMATE_SITE } from '../../../lib/weather/WeatherType';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';

/**
 * The four constants of {@link skyIlluminanceFactor}, so the pure
 * geometry stays plain-numbers-in / plain-numbers-out (the pedagogical
 * seam) while the live read supplies them from `settings/world/light.yaml`.
 */
/**
 * The sky's illuminance at the moment the sun touches the horizon, as a
 * fraction of a clear noon overhead sun — diffuse skylight, which is
 * what you actually see by at sunset. Both branches of the sun term are
 * anchored here, so the curve is continuous across the horizon.
 *
 * Not a dial: it is the join between the two branches, and moving it
 * without moving both would put the step back.
 */
const HORIZON_DIFFUSE = 0.1;

/** The next sun change at a place (see `CelestialApi.nextSunChange`). */
export interface SunChange {
  readonly which: 'sunrise' | 'sunset';
  /** Game-seconds of the change. */
  readonly atS: number;
  /** Game-seconds from the time asked until the change. */
  readonly inS: number;
}

export interface SkyFactorOpts {
  /** Degrees of sun depression per factor-of-ten twilight falloff. */
  twilightDecadeDeg?: number;
  /** The factor a full moon at the zenith contributes. */
  moonMax?: number;
  /** The moonless, cloudless floor — starlight and airglow. */
  starlight?: number;
}

const DEG_PER_TURN = 360;
/**
 * Sample count for the day-scan that finds the sky's daily peak. 48 is
 * one per half game-hour — the curve has one broad maximum a day, so
 * this lands within a fraction of a percent of it.
 */
const SKY_SCAN_SAMPLES = 48;
const TWO_PI = Math.PI * 2;

/**
 * The realm's DEFAULT latitude (°N) — what a place resolves when nothing
 * in its zone chain authors `latitude`. Since the climate build latitude
 * is a zone field (`ZoneApi.climateSiteFor`); this constant survives as
 * the default, and as `DEFAULT_CLIMATE_SITE.latitudeDeg`.
 */
export const CAMPUS_LATITUDE = 42;
/** Campus longitude (°E). Reserved for future time-zone work. */
export const CAMPUS_LONGITUDE = 0;

const toRad = (deg: number): number => (deg * Math.PI) / 180;
const toDeg = (rad: number): number => (rad * 180) / Math.PI;
const clamp = (x: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, x));

const CelestialApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/celestial#CelestialApi'),
  SecurityPolicies.SelfOnly
);

/**
 * CelestialLogic — the hot-reloadable logic singleton behind
 * {@link CelestialApi}.
 *
 * Lives at `/platform/idea/api/celestial` (a stateless `Stuff` singleton, no
 * backing `Template`); `CelestialApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Any module that grabs this singleton and
 * calls a method other than through the Api gets `SecurityError`.
 *
 * Guts-variant gate (`AnyOf(FromModule, SelfOnly)`): the high-level
 * sky queries fan out to each other and to the profile resolver via
 * intra-singleton `this.x()` self-calls (`SelfOnly`), while the facade
 * forwarders supply the `FromModule` half. The entire pure-geometry
 * layer (declination / hour-angle / altitude / azimuth / moon model)
 * lives in module-private free functions — the pedagogical seam stays
 * plain-numbers-in, plain-numbers-out — and the public geometry methods
 * are thin gated wrappers over them. The former static `#`-private
 * helpers (`#t`, `#synodic`, `#moonEclipticLongitudeDeg`) are likewise
 * module-private free functions; the `CAMPUS_*` constants are placed
 * here and re-exposed on the facade.
 *
 * The gate is applied **per public method**, not at the class level —
 * see {@link MaterialLogic} for why.
 *
 * @internal
 */
@Unshadowable
export class CelestialLogic extends ApiLogic {
  /* ──────────────────── profile resolution ──────────────────── */

  /** See {@link CelestialApi.profileFor}. */
  @CallSecurity(CelestialApiCallers)
  public async profileFor(location: Stuff): Promise<CelestialProfile> {
    const zone = (
      location as Stuff & { getZone?: () => Zone | null }
    ).getZone?.();
    const profile = zone
      ? await zone.lookupField<CelestialProfile>('celestialProfile')
      : null;
    // ⚠⚠ The single-profile guard (envelope D1). `skyFactorNow()` is a
    // per-game-minute memo over EARTH_LIKE, keyed by LATITUDE since the
    // climate build, consumed SYNCHRONOUSLY by the light walk for every
    // room in the realm — one sun for one world. A second profile (a
    // different tilt, a different day) would make that memo silently
    // wrong for the rooms it does not describe, and the walk has no
    // profile-keyed seam to fix it in. So a zone that authors one fails
    // loudly and by name rather than reading the other world's sun.
    // `lint:light-sources` clause (f) refuses the row at build time; this
    // is the runtime half, for a profile that arrives some other way.
    if (profile && profile !== EARTH_LIKE) {
      throw new Error(
        'CelestialLogic.profileFor: a second celestial profile is ' +
          'unsupported while the sky factor is global — envelope D1. ' +
          'Per-zone celestial profiles are a named deferred seam ' +
          '(time.md § Future work, the biome-normalization slate).'
      );
    }
    return profile ?? EARTH_LIKE;
  }

  /* ──────────────────── the sky's illuminance ──────────────────── */

  /**
   * Per-game-minute memo of {@link skyFactorNow}. Instance fields on the
   * singleton, not module scope: the logic tier is a `Stuff` and this is
   * its state (`CLAUDE.md` § Module scope declares; lifecycles
   * initialize). `null` = nothing memoized yet.
   */
  private _skyFactorMinute: number | null = null;
  /** Per-latitude values for `_skyFactorMinute` (½° keys; cleared each minute). */
  private _skyFactorByLat = new Map<number, number>();

  /** See {@link CelestialApi.skyIlluminanceFactor}. */
  @CallSecurity(CelestialApiCallers)
  public skyIlluminanceFactor(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number,
    opts?: SkyFactorOpts
  ): number {
    return skyIlluminanceFactor(profile, latitudeDegrees, t, opts);
  }

  /** See {@link CelestialApi.skyFactorAt}. */
  @CallSecurity(CelestialApiCallers)
  public skyFactorAt(t: number, latitudeDeg: number = CAMPUS_LATITUDE): number {
    return skyIlluminanceFactor(EARTH_LIKE, latitudeDeg, t, {
      twilightDecadeDeg: dial(AppSettingKeys.lightSkyTwilightDecadeDeg, 3),
      moonMax: dial(AppSettingKeys.lightSkyMoonMax, 0.03),
      starlight: dial(AppSettingKeys.lightSkyStarlight, 0.002),
    });
  }

  /** See {@link CelestialApi.skyFactorNow}. */
  @CallSecurity(CelestialApiCallers)
  public skyFactorNow(latitudeDeg: number = CAMPUS_LATITUDE): number {
    const t = WorldClockApi.getNow().rawValue();
    const minute = Math.floor(t / 60);
    if (this._skyFactorMinute !== minute) {
      this._skyFactorMinute = minute;
      this._skyFactorByLat.clear();
    }
    const key = Math.round(latitudeDeg * 2);
    const hit = this._skyFactorByLat.get(key);
    if (hit !== undefined) return hit;
    const factor = skyIlluminanceFactor(EARTH_LIKE, key / 2, t, {
      twilightDecadeDeg: dial(AppSettingKeys.lightSkyTwilightDecadeDeg, 3),
      moonMax: dial(AppSettingKeys.lightSkyMoonMax, 0.03),
      starlight: dial(AppSettingKeys.lightSkyStarlight, 0.002),
    });
    this._skyFactorByLat.set(key, factor);
    return factor;
  }

  /**
   * Per-game-day memo of {@link skyFactorDailyPeak}. Same shape as the
   * per-minute memo above, one rung coarser.
   */
  private _skyPeakDay: number | null = null;
  private _skyPeakByLat = new Map<number, number>();

  /** See {@link CelestialApi.skyFactorDailyPeak}. */
  @CallSecurity(CelestialApiCallers)
  public skyFactorDailyPeak(latitudeDeg: number = CAMPUS_LATITUDE): number {
    const now = WorldClockApi.getNow().rawValue();
    const dayS = EARTH_LIKE.dayLengthSeconds;
    const day = Math.floor(now / dayS);
    if (this._skyPeakDay !== day) {
      this._skyPeakDay = day;
      this._skyPeakByLat.clear();
    }
    const key = Math.round(latitudeDeg * 2);
    const held = this._skyPeakByLat.get(key);
    if (held !== undefined) return held;
    const lat = key / 2;
    const opts = {
      twilightDecadeDeg: dial(AppSettingKeys.lightSkyTwilightDecadeDeg, 3),
      moonMax: dial(AppSettingKeys.lightSkyMoonMax, 0.03),
      starlight: dial(AppSettingKeys.lightSkyStarlight, 0.002),
    };
    // ⭐ Sampled rather than solved for: the curve has one broad maximum
    // a day, and a closed form for "when is the sun highest" would have
    // to carry the moon term too. A coarse scan, then a second pass
    // across the winning sample's two neighbours — which is what makes
    // the answer a true bound. ⚠ Without the refinement the coarse grid
    // straddles solar noon and under-reports the peak by ~0.2%, so
    // `signalAt` at noon came out ABOVE `peakSignalAt`, and a "peak"
    // a reading can exceed is not a peak. Cheap either way: once per
    // game day, memoized.
    const t0 = day * dayS;
    const scan = (from: number, to: number, steps: number): [number, number] => {
      let best = 0;
      let bestT = from;
      for (let i = 0; i <= steps; i++) {
        const t = from + ((to - from) * i) / steps;
        const f = skyIlluminanceFactor(EARTH_LIKE, lat, t, opts);
        if (f > best) {
          best = f;
          bestT = t;
        }
      }
      return [best, bestT];
    };
    const step = dayS / SKY_SCAN_SAMPLES;
    const [, coarseT] = scan(t0, t0 + dayS, SKY_SCAN_SAMPLES);
    const [peak] = scan(coarseT - step, coarseT + step, SKY_SCAN_SAMPLES);
    this._skyPeakByLat.set(key, peak);
    return peak;
  }

  /** See {@link CelestialApi.lampDuskFactor}. */
  @CallSecurity(CelestialApiCallers)
  public lampDuskFactor(): number {
    return dial(AppSettingKeys.lightSkyLampDuskFactor, 0.1);
  }

  /* ──────────────────── instantaneous queries ──────────────────── */

  /** See {@link CelestialApi.isDayAt}. */
  @CallSecurity(CelestialApiCallers)
  public async isDayAt(location: Stuff, time?: Quantity<'s'>): Promise<boolean> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    return isDay(profile, lat, nowOr(time));
  }

  /** See {@link CelestialApi.sunAltitude}. */
  @CallSecurity(CelestialApiCallers)
  public async sunAltitude(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'degrees'>> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    return Quantity.of(
      solarAltitudeDeg(profile, lat, nowOr(time)),
      'degrees'
    );
  }

  /** See {@link CelestialApi.sunAzimuth}. */
  @CallSecurity(CelestialApiCallers)
  public async sunAzimuth(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'degrees'>> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    return Quantity.of(
      solarAzimuthDeg(profile, lat, nowOr(time)),
      'degrees'
    );
  }

  /** See {@link CelestialApi.currentSeason}. */
  @CallSecurity(CelestialApiCallers)
  public async currentSeason(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Season> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    return seasonFor(profile, nowOr(time), lat);
  }

  /* ──────────────────── event times ──────────────────── */

  /** See {@link CelestialApi.nextSunrise}. */
  @CallSecurity(CelestialApiCallers)
  public async nextSunrise(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'s'>> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    const next = nextSolarEvent(
      profile,
      lat,
      nowOr(time),
      'sunrise'
    );
    return Quantity.of(next ?? nowOr(time), 's');
  }

  /** See {@link CelestialApi.nextSunset}. */
  @CallSecurity(CelestialApiCallers)
  public async nextSunset(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'s'>> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    const next = nextSolarEvent(
      profile,
      lat,
      nowOr(time),
      'sunset'
    );
    return Quantity.of(next ?? nowOr(time), 's');
  }

  /** See {@link CelestialApi.nextSunChange}. */
  @CallSecurity(CelestialApiCallers)
  public async nextSunChange(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<SunChange | null> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    const t = nowOr(time);
    const which = isDay(profile, lat, t) ? 'sunset' : 'sunrise';
    const atS = nextSolarEvent(profile, lat, t, which);
    return atS === null || !(atS > t) ? null : { which, atS, inS: atS - t };
  }

  /** See {@link CelestialApi.nextFullMoon}. */
  @CallSecurity(CelestialApiCallers)
  public nextFullMoon(time?: Quantity<'s'>): Quantity<'s'> {
    return Quantity.of(
      nextFullMoonFor(EARTH_LIKE, defaultSynodic(), nowOr(time)),
      's'
    );
  }

  /** See {@link CelestialApi.moonPhase}. */
  @CallSecurity(CelestialApiCallers)
  public moonPhase(time?: Quantity<'s'>): number {
    return moonPhaseFor(EARTH_LIKE, defaultSynodic(), nowOr(time));
  }

  /** See {@link CelestialApi.moonAltitude}. */
  @CallSecurity(CelestialApiCallers)
  public async moonAltitude(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'degrees'>> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    const synodic = profile.moons[0]?.synodicPeriodDays ?? defaultSynodic();
    return Quantity.of(
      moonAltitudeDeg(profile, lat, synodic, nowOr(time)),
      'degrees'
    );
  }

  /** See {@link CelestialApi.moonAzimuth}. */
  @CallSecurity(CelestialApiCallers)
  public async moonAzimuth(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'degrees'>> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    const synodic = profile.moons[0]?.synodicPeriodDays ?? defaultSynodic();
    return Quantity.of(
      moonAzimuthDeg(profile, lat, synodic, nowOr(time)),
      'degrees'
    );
  }

  /* ──────────────────── astronomical scheduling ──────────────────── */

  /** See {@link CelestialApi.atNextSunrise}. */
  @CallSecurity(CelestialApiCallers)
  public async atNextSunrise(
    location: Stuff,
    cb: ClockCallback,
    opts?: ScheduleOpts
  ): Promise<ClockHandle> {
    const deadline = await this.nextSunrise(location);
    return WorldClockApi.at(deadline, cb, opts);
  }

  /** See {@link CelestialApi.atNextSunset}. */
  @CallSecurity(CelestialApiCallers)
  public async atNextSunset(
    location: Stuff,
    cb: ClockCallback,
    opts?: ScheduleOpts
  ): Promise<ClockHandle> {
    const deadline = await this.nextSunset(location);
    return WorldClockApi.at(deadline, cb, opts);
  }

  /** See {@link CelestialApi.atNextFullMoon}. */
  @CallSecurity(CelestialApiCallers)
  public atNextFullMoon(cb: ClockCallback, opts?: ScheduleOpts): ClockHandle {
    return WorldClockApi.at(this.nextFullMoon(), cb, opts);
  }

  /* ──────────────────── pure geometry ──────────────────── */

  /** See {@link CelestialApi.dayOfYear}. */
  @CallSecurity(CelestialApiCallers)
  public dayOfYear(profile: CelestialProfile, t: number): number {
    return dayOfYear(profile, t);
  }

  /** See {@link CelestialApi.secondOfDay}. */
  @CallSecurity(CelestialApiCallers)
  public secondOfDay(profile: CelestialProfile, t: number): number {
    return secondOfDay(profile, t);
  }

  /** See {@link CelestialApi.declinationDeg}. */
  @CallSecurity(CelestialApiCallers)
  public declinationDeg(profile: CelestialProfile, t: number): number {
    return declinationDeg(profile, t);
  }

  /** See {@link CelestialApi.hourAngleDeg}. */
  @CallSecurity(CelestialApiCallers)
  public hourAngleDeg(profile: CelestialProfile, t: number): number {
    return hourAngleDeg(profile, t);
  }

  /** See {@link CelestialApi.altitudeFor}. */
  @CallSecurity(CelestialApiCallers)
  public altitudeFor(
    latitudeDegrees: number,
    decDegrees: number,
    hourAngleDegrees: number
  ): number {
    return altitudeFor(latitudeDegrees, decDegrees, hourAngleDegrees);
  }

  /** See {@link CelestialApi.azimuthFor}. */
  @CallSecurity(CelestialApiCallers)
  public azimuthFor(
    latitudeDegrees: number,
    decDegrees: number,
    hourAngleDegrees: number
  ): number {
    return azimuthFor(latitudeDegrees, decDegrees, hourAngleDegrees);
  }

  /** See {@link CelestialApi.solarAltitudeDeg}. */
  @CallSecurity(CelestialApiCallers)
  public solarAltitudeDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number {
    return solarAltitudeDeg(profile, latitudeDegrees, t);
  }

  /** See {@link CelestialApi.solarAzimuthDeg}. */
  @CallSecurity(CelestialApiCallers)
  public solarAzimuthDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number {
    return solarAzimuthDeg(profile, latitudeDegrees, t);
  }

  /** See {@link CelestialApi.isDay}. */
  @CallSecurity(CelestialApiCallers)
  public isDay(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): boolean {
    return isDay(profile, latitudeDegrees, t);
  }

  /** See {@link CelestialApi.sunriseHourAngleDeg}. */
  @CallSecurity(CelestialApiCallers)
  public sunriseHourAngleDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number | 'polar-day' | 'polar-night' {
    return sunriseHourAngleDeg(profile, latitudeDegrees, t);
  }

  /**
   * ⛔ The test world's daylength pin (organism-biology D16): a fraction of
   * the rotation every daylength read answers while it is set, so a drive
   * can stand a ewe in winter without waiting for one. Reached only through
   * `CelestialApi.pinDaylightFraction`, which is `@TestOnly` — in a world
   * somebody plays in it is always `null`. Daylength is a function of
   * latitude and time with no place tier, so the pin is the world's, not a
   * Locality's.
   */
  private _daylightPin: number | null = null;

  /** See {@link CelestialApi.pinDaylightFraction}. */
  @CallSecurity(CelestialApiCallers)
  public pinDaylightFraction(fraction: number | null): void {
    this._daylightPin = fraction;
  }

  /** The pinned daylength in seconds for `profile`, or null when unpinned. */
  private pinnedSeconds(profile: CelestialProfile): number | null {
    return this._daylightPin === null ? null : this._daylightPin * profile.dayLengthSeconds;
  }

  /** See {@link CelestialApi.daylightSecondsFor}. */
  @CallSecurity(CelestialApiCallers)
  public daylightSecondsFor(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number {
    return this.pinnedSeconds(profile) ?? daylightSeconds(profile, latitudeDegrees, t);
  }

  /** See {@link CelestialApi.daylightHere}. */
  @CallSecurity(CelestialApiCallers)
  public daylightHere(stuff: Stuff, offsetS: number): number | null {
    if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return null;
    let cursor: Stuff | null = stuff;
    for (let i = 0; cursor !== null && i < 16; i++) {
      if (MixinApi.isAtmospheric(cursor)) break;
      cursor = MixinApi.isContainable(cursor) ? (cursor.getContainer() as Stuff | null) : null;
    }
    const site = cursor && MixinApi.isAtmospheric(cursor) ? cursor.climateSite() : DEFAULT_CLIMATE_SITE;
    const t = WorldClockApi.getNow().rawValue() + offsetS;
    return this.daylightSecondsFor(EARTH_LIKE, site.latitudeDeg, t) / EARTH_LIKE.dayLengthSeconds;
  }

  /** See {@link CelestialApi.daylightAt}. */
  @CallSecurity(CelestialApiCallers)
  public async daylightAt(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'s'>> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    return Quantity.of(
      this.pinnedSeconds(profile) ?? daylightSeconds(profile, lat, nowOr(time)),
      's'
    );
  }

  /** See {@link CelestialApi.daylightFractionAt}. */
  @CallSecurity(CelestialApiCallers)
  public async daylightFractionAt(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<number> {
    const profile = await this.profileFor(location);
    const lat = await latitudeFor(location);
    const day = profile.dayLengthSeconds;
    if (day <= 0) return 0;
    return (this.pinnedSeconds(profile) ?? daylightSeconds(profile, lat, nowOr(time))) / day;
  }

  /** See {@link CelestialApi.sunriseSecOfDay}. */
  @CallSecurity(CelestialApiCallers)
  public sunriseSecOfDay(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number | null {
    return sunriseSecOfDay(profile, latitudeDegrees, t);
  }

  /** See {@link CelestialApi.sunsetSecOfDay}. */
  @CallSecurity(CelestialApiCallers)
  public sunsetSecOfDay(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number | null {
    return sunsetSecOfDay(profile, latitudeDegrees, t);
  }

  /** See {@link CelestialApi.nextSolarEvent}. */
  @CallSecurity(CelestialApiCallers)
  public nextSolarEvent(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number,
    which: 'sunrise' | 'sunset'
  ): number | null {
    return nextSolarEvent(profile, latitudeDegrees, t, which);
  }

  /** See {@link CelestialApi.seasonFor}. */
  @CallSecurity(CelestialApiCallers)
  public seasonFor(
    profile: CelestialProfile,
    t: number,
    latitudeDeg: number = CAMPUS_LATITUDE
  ): Season {
    return seasonFor(profile, t, latitudeDeg);
  }

  /** See {@link CelestialApi.moonPhaseFor}. */
  @CallSecurity(CelestialApiCallers)
  public moonPhaseFor(
    profile: CelestialProfile,
    synodicPeriodDays: number,
    t: number
  ): number {
    return moonPhaseFor(profile, synodicPeriodDays, t);
  }

  /** See {@link CelestialApi.nextFullMoonFor}. */
  @CallSecurity(CelestialApiCallers)
  public nextFullMoonFor(
    profile: CelestialProfile,
    synodicPeriodDays: number,
    t: number
  ): number {
    return nextFullMoonFor(profile, synodicPeriodDays, t);
  }

  /** See {@link CelestialApi.solarEclipticLongitudeDeg}. */
  @CallSecurity(CelestialApiCallers)
  public solarEclipticLongitudeDeg(
    profile: CelestialProfile,
    t: number
  ): number {
    return solarEclipticLongitudeDeg(profile, t);
  }

  /** See {@link CelestialApi.moonDeclinationDeg}. */
  @CallSecurity(CelestialApiCallers)
  public moonDeclinationDeg(
    profile: CelestialProfile,
    synodicPeriodDays: number,
    t: number
  ): number {
    return moonDeclinationDeg(profile, synodicPeriodDays, t);
  }

  /** See {@link CelestialApi.moonHourAngleDeg}. */
  @CallSecurity(CelestialApiCallers)
  public moonHourAngleDeg(
    profile: CelestialProfile,
    synodicPeriodDays: number,
    t: number
  ): number {
    return moonHourAngleDeg(profile, synodicPeriodDays, t);
  }

  /** See {@link CelestialApi.moonAltitudeDeg}. */
  @CallSecurity(CelestialApiCallers)
  public moonAltitudeDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    synodicPeriodDays: number,
    t: number
  ): number {
    return moonAltitudeDeg(profile, latitudeDegrees, synodicPeriodDays, t);
  }

  /** See {@link CelestialApi.moonAzimuthDeg}. */
  @CallSecurity(CelestialApiCallers)
  public moonAzimuthDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    synodicPeriodDays: number,
    t: number
  ): number {
    return moonAzimuthDeg(profile, latitudeDegrees, synodicPeriodDays, t);
  }
}

// ---------------------------------------------------------------------------
// Pure geometry (module-private free functions, off-class, ungated). The
// pedagogical seam: plain numbers in, plain numbers out.
// ---------------------------------------------------------------------------

/**
 * **The latitude of a place** — its zone chain's `latitude`, through the
 * one resolver the climate uses (`ZoneApi.climateSiteFor`), so the sun's
 * path and the temperature it drives are read at one latitude. A place
 * whose chain authors none is at {@link CAMPUS_LATITUDE}, the default.
 */
async function latitudeFor(location: Stuff): Promise<number> {
  if (MixinApi.isContainer(location)) {
    return (await ZoneApi.climateSiteFor(location)).latitudeDeg;
  }
  const zone = (
    location as Stuff & { getZone?: () => Zone | null }
  ).getZone?.();
  const authored = zone ? await zone.lookupField<number>('latitude') : null;
  return authored ?? CAMPUS_LATITUDE;
}

/** Resolve `time` to a raw second value, defaulting to the world clock. */
function nowOr(time?: Quantity<'s'>): number {
  return (time ?? WorldClockApi.getNow()).rawValue();
}

/** Universe-default lunar synodic period (days). */
function defaultSynodic(): number {
  return EARTH_LIKE.moons[0]?.synodicPeriodDays ?? 30;
}

function dayOfYear(profile: CelestialProfile, t: number): number {
  const D = profile.dayLengthSeconds;
  const Y = profile.yearLengthDays;
  const dayIndex = Math.floor(t / D);
  return ((dayIndex % Y) + Y) % Y;
}

function secondOfDay(profile: CelestialProfile, t: number): number {
  const D = profile.dayLengthSeconds;
  return ((t % D) + D) % D;
}

function declinationDeg(profile: CelestialProfile, t: number): number {
  const tilt = profile.axialTiltDegrees.rawValue();
  const Y = profile.yearLengthDays;
  const dayIndex = dayOfYear(profile, t);
  return tilt * Math.sin((TWO_PI * dayIndex) / Y);
}

function hourAngleDeg(profile: CelestialProfile, t: number): number {
  const D = profile.dayLengthSeconds;
  return (secondOfDay(profile, t) / D) * DEG_PER_TURN - 180;
}

function altitudeFor(
  latitudeDegrees: number,
  decDegrees: number,
  hourAngleDegrees: number
): number {
  const lat = toRad(latitudeDegrees);
  const dec = toRad(decDegrees);
  const H = toRad(hourAngleDegrees);
  const sinAlt =
    Math.sin(lat) * Math.sin(dec) +
    Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  return toDeg(Math.asin(clamp(sinAlt, -1, 1)));
}

function azimuthFor(
  latitudeDegrees: number,
  decDegrees: number,
  hourAngleDegrees: number
): number {
  const lat = toRad(latitudeDegrees);
  const dec = toRad(decDegrees);
  const altDeg = altitudeFor(latitudeDegrees, decDegrees, hourAngleDegrees);
  const alt = toRad(altDeg);
  const denom = Math.cos(lat) * Math.cos(alt);
  if (Math.abs(denom) < 1e-12) {
    // Body at the zenith / pole — azimuth is degenerate; report north.
    return 0;
  }
  const cosAz = (Math.sin(dec) - Math.sin(lat) * Math.sin(alt)) / denom;
  let az = toDeg(Math.acos(clamp(cosAz, -1, 1)));
  if (hourAngleDegrees > 0) az = DEG_PER_TURN - az;
  return az;
}

function solarAltitudeDeg(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number
): number {
  return altitudeFor(
    latitudeDegrees,
    declinationDeg(profile, t),
    hourAngleDeg(profile, t)
  );
}

function solarAzimuthDeg(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number
): number {
  return azimuthFor(
    latitudeDegrees,
    declinationDeg(profile, t),
    hourAngleDeg(profile, t)
  );
}

function isDay(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number
): boolean {
  return solarAltitudeDeg(profile, latitudeDegrees, t) > 0;
}

function sunriseHourAngleDeg(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number
): number | 'polar-day' | 'polar-night' {
  const lat = toRad(latitudeDegrees);
  const dec = toRad(declinationDeg(profile, t));
  const cosH0 = -Math.tan(lat) * Math.tan(dec);
  if (cosH0 < -1) return 'polar-day';
  if (cosH0 > 1) return 'polar-night';
  return toDeg(Math.acos(clamp(cosH0, -1, 1)));
}

/**
 * ⭐ **Daylength — the keystone signal, and arithmetic on two shipped
 * calls** (D11).
 *
 * `2·H0/360` of a rotation, where `H0` is the hour-angle magnitude at
 * altitude 0 that `sunriseHourAngleDeg` already solves from the
 * declination this engine already computes from real orbital geometry.
 * Nothing new is modelled here; the number was derivable all along and
 * nobody had ever asked for it.
 *
 * ⚠ Polar day answers the whole rotation and polar night answers zero,
 * which are the honest limits rather than special cases — at 66.5° and
 * beyond, both genuinely happen.
 */
function daylightSeconds(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number
): number {
  const H0 = sunriseHourAngleDeg(profile, latitudeDegrees, t);
  if (H0 === 'polar-day') return profile.dayLengthSeconds;
  if (H0 === 'polar-night') return 0;
  return (profile.dayLengthSeconds * 2 * H0) / DEG_PER_TURN;
}

function sunriseSecOfDay(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number
): number | null {
  const H0 = sunriseHourAngleDeg(profile, latitudeDegrees, t);
  if (typeof H0 !== 'number') return null;
  return (profile.dayLengthSeconds * (180 - H0)) / DEG_PER_TURN;
}

function sunsetSecOfDay(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number
): number | null {
  const H0 = sunriseHourAngleDeg(profile, latitudeDegrees, t);
  if (typeof H0 !== 'number') return null;
  return (profile.dayLengthSeconds * (180 + H0)) / DEG_PER_TURN;
}

function nextSolarEvent(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number,
  which: 'sunrise' | 'sunset'
): number | null {
  const D = profile.dayLengthSeconds;
  const Y = profile.yearLengthDays;
  const startDay = Math.floor(t / D);
  for (let offset = 0; offset <= Y; offset++) {
    const dayStart = (startDay + offset) * D;
    const secOfDay =
      which === 'sunrise'
        ? sunriseSecOfDay(profile, latitudeDegrees, dayStart)
        : sunsetSecOfDay(profile, latitudeDegrees, dayStart);
    if (secOfDay === null) continue;
    const candidate = dayStart + secOfDay;
    if (candidate > t) return candidate;
  }
  return null;
}

/**
 * The season at a latitude. Day 0 is the NORTHERN vernal equinox; a
 * southern latitude reads the same quarters shifted half a year, so its
 * day 0 is autumn and it snows in July. The equator takes the northern
 * label (a convention; it has no winter to speak of either way).
 */
function seasonFor(
  profile: CelestialProfile,
  t: number,
  latitudeDeg: number = CAMPUS_LATITUDE
): Season {
  const Y = profile.yearLengthDays;
  const north = dayOfYear(profile, t);
  const dayIndex = latitudeDeg < 0 ? (north + Y / 2) % Y : north;
  if (dayIndex < Y / 4) return 'spring';
  if (dayIndex < Y / 2) return 'summer';
  if (dayIndex < (3 * Y) / 4) return 'fall';
  return 'winter';
}

function moonPhaseFor(
  profile: CelestialProfile,
  synodicPeriodDays: number,
  t: number
): number {
  const synodicSeconds = synodicPeriodDays * profile.dayLengthSeconds;
  return (
    (((t % synodicSeconds) + synodicSeconds) % synodicSeconds) / synodicSeconds
  );
}

function nextFullMoonFor(
  profile: CelestialProfile,
  synodicPeriodDays: number,
  t: number
): number {
  const synodicSeconds = synodicPeriodDays * profile.dayLengthSeconds;
  const cycleStart = Math.floor(t / synodicSeconds) * synodicSeconds;
  let full = cycleStart + synodicSeconds / 2;
  if (full <= t) full += synodicSeconds;
  return full;
}

function solarEclipticLongitudeDeg(
  profile: CelestialProfile,
  t: number
): number {
  const yearSeconds = profile.yearLengthDays * profile.dayLengthSeconds;
  const frac = ((t % yearSeconds) + yearSeconds) % yearSeconds;
  return (frac / yearSeconds) * DEG_PER_TURN;
}

function moonDeclinationDeg(
  profile: CelestialProfile,
  synodicPeriodDays: number,
  t: number
): number {
  const tilt = profile.axialTiltDegrees.rawValue();
  const lambda = moonEclipticLongitudeDeg(profile, synodicPeriodDays, t);
  return tilt * Math.sin(toRad(lambda));
}

function moonHourAngleDeg(
  profile: CelestialProfile,
  synodicPeriodDays: number,
  t: number
): number {
  const phase = moonPhaseFor(profile, synodicPeriodDays, t);
  let H = hourAngleDeg(profile, t) - DEG_PER_TURN * phase;
  // Normalize into [-180, 180].
  H = ((((H + 180) % DEG_PER_TURN) + DEG_PER_TURN) % DEG_PER_TURN) - 180;
  return H;
}

function moonAltitudeDeg(
  profile: CelestialProfile,
  latitudeDegrees: number,
  synodicPeriodDays: number,
  t: number
): number {
  return altitudeFor(
    latitudeDegrees,
    moonDeclinationDeg(profile, synodicPeriodDays, t),
    moonHourAngleDeg(profile, synodicPeriodDays, t)
  );
}

function moonAzimuthDeg(
  profile: CelestialProfile,
  latitudeDegrees: number,
  synodicPeriodDays: number,
  t: number
): number {
  return azimuthFor(
    latitudeDegrees,
    moonDeclinationDeg(profile, synodicPeriodDays, t),
    moonHourAngleDeg(profile, synodicPeriodDays, t)
  );
}

/**
 * First-order lunar model (honest but simplified): the moon is a
 * point on the ecliptic whose longitude leads the sun's by
 * `360° · phase` (new moon shares the sun's longitude; full moon
 * sits opposite). Declination follows the ecliptic via the axial
 * tilt; the hour angle lags the sun's by the same separation, so a
 * full moon rides high at local midnight. Ignores the 5° lunar
 * inclination and orbital eccentricity — first order, not an
 * ephemeris.
 */
/**
 * ⭐ The sky's illuminance as a fraction of a clear noon overhead sun
 * (envelope D2). Pure geometry: plain numbers in, a number in `[0, 1]`
 * out, no clock and no world state.
 *
 * Three terms, added and clamped:
 *
 * - **sun** — two parts, because the sky is not only the sun.
 *   `HORIZON_DIFFUSE + (1 − HORIZON_DIFFUSE) · sin(altitude)` above the
 *   horizon: the direct beam follows Lambert's cosine law on a
 *   horizontal surface, and the **diffuse skylight** term does not
 *   vanish when the sun touches the horizon — which is why sunset is
 *   still bright enough to work in. Below the horizon, a twilight tail
 *   falling by a factor of ten every `twilightDecadeDeg` degrees of
 *   depression, anchored at the same `HORIZON_DIFFUSE`.
 *
 *   ⚠ The two branches **meet** at `altitude = 0`, and that is not
 *   decoration. Written as a bare `sin(α)` above the horizon (the
 *   plan's D2 as literally stated), the curve stepped from 0 UP to 0.1
 *   as the sun set: a street got brighter at sunset, monotonically
 *   backwards, and only for the ten minutes either side of it. Found by
 *   the anchor tests, which is what they are for. D2's own worked
 *   numbers already assumed 0.1 at the horizon (*"dim at sunset (0.1 →
 *   8 lux)"*), so this is the arithmetic the plan meant.
 * - **moon** — `moonMax · k(phase) · sin(altitude)`, where the phase
 *   term `k = ((1 − cos 2πp) / 2)²` is 1 at full, 0 at new and 0.25 at
 *   the quarters. The square is the real thing: a half moon is about a
 *   tenth of a full one, not a half, because of the opposition surge
 *   and the shadowed limb.
 * - **stars** — a constant floor, which is the only reason a moonless
 *   midnight is not identically zero.
 *
 * The sun and the moon are computed independently and added, so a
 * daylit moon contributes its (negligible) share without any special
 * case. The result is multiplied by the room's own noon flux and, for a
 * sky-exposed room, by the weather's cloud dim factor — three factors
 * that know nothing about each other.
 */
function skyIlluminanceFactor(
  profile: CelestialProfile,
  latitudeDegrees: number,
  t: number,
  opts?: SkyFactorOpts
): number {
  const twilightDecadeDeg = opts?.twilightDecadeDeg ?? 3;
  const moonMax = opts?.moonMax ?? 0.03;
  const starlight = opts?.starlight ?? 0.002;

  const sunAlt = solarAltitudeDeg(profile, latitudeDegrees, t);
  const sun =
    sunAlt >= 0
      ? HORIZON_DIFFUSE + (1 - HORIZON_DIFFUSE) * Math.sin(toRad(sunAlt))
      : twilightDecadeDeg > 0
        ? HORIZON_DIFFUSE * Math.pow(10, sunAlt / twilightDecadeDeg)
        : 0;

  const synodic = profile.moons[0]?.synodicPeriodDays ?? 0;
  let moon = 0;
  if (synodic > 0 && moonMax > 0) {
    const moonAlt = moonAltitudeDeg(profile, latitudeDegrees, synodic, t);
    if (moonAlt > 0) {
      const phase = moonPhaseFor(profile, synodic, t);
      const k = Math.pow((1 - Math.cos(TWO_PI * phase)) / 2, 2);
      moon = moonMax * k * Math.sin(toRad(moonAlt));
    }
  }

  return clamp(sun + moon + starlight, 0, 1);
}

/** Numeric AppSetting read with a seeded-literal fallback (pre-warm safe). */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

function moonEclipticLongitudeDeg(
  profile: CelestialProfile,
  synodicPeriodDays: number,
  t: number
): number {
  const phase = moonPhaseFor(profile, synodicPeriodDays, t);
  return solarEclipticLongitudeDeg(profile, t) + DEG_PER_TURN * phase;
}
