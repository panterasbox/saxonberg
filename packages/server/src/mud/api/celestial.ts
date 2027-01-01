/**
 * CelestialApi — sky queries over the world-time axis, plus the pure
 * solar / lunar geometry they sit on.
 *
 * The high-level surface resolves the governing `CelestialProfile`
 * (zone inheritance → `EARTH_LIKE` fallback) and the campus latitude
 * and returns `Quantity`-packaged angles / times; the lower
 * `── pure geometry ──` section is the pedagogical seam — stateless
 * methods that take plain numbers and return plain numbers so an
 * astronomy student can compare engine output to textbook formulas.
 * Astronomical scheduling shortcuts compute a deadline and hand it to
 * `WorldClockApi.at` — compose, don't reimplement.
 *
 * Wave 2 ships the celestial *compute* substrate only: there is NO
 * wiring into ambient light (D6) — that waits on the perception
 * branch. Geography (latitude / longitude) and the profile are module
 * constants / zone fields, never EnvironmentMixin settings, because
 * `ShellApi.resolveSetting` can't resolve a world-level key with a `Location`
 * host (plan §2.5 / R8).
 *
 * Conventions for the geometry: angles are radians internally, degrees
 * at the boundary; dayIndex 0 = vernal equinox = Arienle 1; hour angle
 * 0 at noon, positive west; azimuth from north, clockwise; moon t = 0
 * is a reference new moon (full moon at synodic/2).
 *
 * Profile-resolving queries are async: `Zone.lookupField` is async.
 *
 * Thin, security-gated forwarding shell: the logic + the pure geometry
 * live in the hot-reloadable {@link CelestialLogic} singleton at
 * `/platform/idea/api/celestial`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/celestial` reloads it.
 */

import { TestOnly } from '../lib/security/decorators';
import type { Stuff } from '../lib/stuff/Stuff';
import { Quantity } from '../lib/quantity';
import { type CelestialProfile, type Season } from '../lib/time/CelestialProfile';
import {
  type ClockCallback,
  type ScheduleOpts,
  type ClockHandle,
} from './worldclock';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import {
  CelestialLogic,
  CAMPUS_LATITUDE,
  CAMPUS_LONGITUDE,
  type SkyFactorOpts,
  type SunChange,
} from '../platform/idea/api/CelestialLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

const LOGIC_PATH = '/platform/idea/api/celestial';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/CelestialLogic', import.meta.url)
);

/** Resolve the HMR-able CelestialLogic singleton (sync). */
function logic(): CelestialLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'CelestialLogic'
      ) as typeof CelestialLogic | null) ?? CelestialLogic)()
  );
}

export class CelestialApi {
  /** Campus latitude (°N). Single-region v1; per-zone latitude is future work. */
  static readonly CAMPUS_LATITUDE = CAMPUS_LATITUDE;
  /** Campus longitude (°E). Reserved for future time-zone work. */
  static readonly CAMPUS_LONGITUDE = CAMPUS_LONGITUDE;

  /* ──────────────────── profile resolution ──────────────────── */

  /**
   * Resolve the governing profile for a location, or for a zone itself:
   * the nearest spatial zone's `celestialProfile` field (walking enclosing zones), or
   * `EARTH_LIKE` when nothing in the chain defines one. No per-zone
   * authoring is required for v1 — the fallback covers the campus.
   */
  public static async profileFor(location: Stuff): Promise<CelestialProfile> {
    return logic().profileFor(location);
  }

  /* ──────────────────── instantaneous queries ──────────────────── */

  public static async isDayAt(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<boolean> {
    return logic().isDayAt(location, time);
  }

  public static async sunAltitude(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'degrees'>> {
    return logic().sunAltitude(location, time);
  }

  public static async sunAzimuth(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'degrees'>> {
    return logic().sunAzimuth(location, time);
  }

  public static async currentSeason(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Season> {
    return logic().currentSeason(location, time);
  }

  /* ──────────────────── event times ──────────────────── */

  public static async nextSunrise(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'s'>> {
    return logic().nextSunrise(location, time);
  }

  public static async nextSunset(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'s'>> {
    return logic().nextSunset(location, time);
  }

  /**
   * ⭐ Whichever sun change comes next at `location` — sunset by day,
   * sunrise by night — at game-seconds `atS`, `inS` from `time`; `null`
   * on a polar day or
   * night, when neither comes (one-clock D19).
   */
  public static async nextSunChange(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<SunChange | null> {
    return logic().nextSunChange(location, time);
  }

  /** Next full moon. Uses the universe-default lunar profile (no location). */
  public static nextFullMoon(time?: Quantity<'s'>): Quantity<'s'> {
    return logic().nextFullMoon(time);
  }

  /** Moon phase in [0, 1): 0 = new, 0.5 = full. */
  public static moonPhase(time?: Quantity<'s'>): number {
    return logic().moonPhase(time);
  }

  public static async moonAltitude(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'degrees'>> {
    return logic().moonAltitude(location, time);
  }

  public static async moonAzimuth(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'degrees'>> {
    return logic().moonAzimuth(location, time);
  }

  /* ──────────────────── astronomical scheduling ──────────────────── */

  public static async atNextSunrise(
    location: Stuff,
    cb: ClockCallback,
    opts?: ScheduleOpts
  ): Promise<ClockHandle> {
    return logic().atNextSunrise(location, cb, opts);
  }

  public static async atNextSunset(
    location: Stuff,
    cb: ClockCallback,
    opts?: ScheduleOpts
  ): Promise<ClockHandle> {
    return logic().atNextSunset(location, cb, opts);
  }

  public static atNextFullMoon(
    cb: ClockCallback,
    opts?: ScheduleOpts
  ): ClockHandle {
    return logic().atNextFullMoon(cb, opts);
  }

  /* ──────────────────── pure geometry ──────────────────── */

  /** 0-based day-of-year in `[0, yearLengthDays)`. */
  public static dayOfYear(profile: CelestialProfile, t: number): number {
    return logic().dayOfYear(profile, t);
  }

  /** Seconds elapsed since local midnight, in `[0, dayLengthSeconds)`. */
  public static secondOfDay(profile: CelestialProfile, t: number): number {
    return logic().secondOfDay(profile, t);
  }

  /**
   * Solar declination in degrees: `δ = tilt · sin(2π · dayIndex / Y)`.
   * 0 at the equinoxes, ±tilt at the solstices.
   */
  public static declinationDeg(profile: CelestialProfile, t: number): number {
    return logic().declinationDeg(profile, t);
  }

  /**
   * Hour angle in degrees: `(secOfDay / D) · 360 − 180`, so local noon
   * is 0 and the afternoon is positive.
   */
  public static hourAngleDeg(profile: CelestialProfile, t: number): number {
    return logic().hourAngleDeg(profile, t);
  }

  /**
   * Altitude in degrees of any body from its declination and hour
   * angle: `sin(alt) = sin(lat)·sin(δ) + cos(lat)·cos(δ)·cos(H)`.
   */
  public static altitudeFor(
    latitudeDegrees: number,
    decDegrees: number,
    hourAngleDegrees: number
  ): number {
    return logic().altitudeFor(latitudeDegrees, decDegrees, hourAngleDegrees);
  }

  /**
   * Azimuth in degrees (from north, clockwise) of any body from its
   * declination and hour angle:
   *   cos(Az) = (sin(δ) − sin(lat)·sin(alt)) / (cos(lat)·cos(alt))
   * with the western half taken when the hour angle is positive.
   */
  public static azimuthFor(
    latitudeDegrees: number,
    decDegrees: number,
    hourAngleDegrees: number
  ): number {
    return logic().azimuthFor(latitudeDegrees, decDegrees, hourAngleDegrees);
  }

  /** Solar altitude in degrees. */
  public static solarAltitudeDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number {
    return logic().solarAltitudeDeg(profile, latitudeDegrees, t);
  }

  /** Solar azimuth in degrees, from north clockwise. */
  public static solarAzimuthDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number {
    return logic().solarAzimuthDeg(profile, latitudeDegrees, t);
  }

  /** True when the sun is above the horizon (altitude > 0). */
  public static isDay(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): boolean {
    return logic().isDay(profile, latitudeDegrees, t);
  }

  /**
   * The hour-angle magnitude at sunrise/sunset (altitude 0):
   *   cos(H0) = −tan(lat)·tan(δ)
   * Returns `'polar-day'` when the sun never sets, `'polar-night'` when
   * it never rises, otherwise the H0 magnitude in degrees.
   */
  public static sunriseHourAngleDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number | 'polar-day' | 'polar-night' {
    return logic().sunriseHourAngleDeg(profile, latitudeDegrees, t);
  }

  /**
   * ⭐⭐ **Daylength at a place — the keystone signal, and it drives three
   * systems** (farmstead D11).
   *
   * Crop dormancy and bolting (the signal real plants use), hens going
   * off lay in short days, and the breeding season — ewes are short-day
   * breeders and lamb in late winter, cattle are near-aseasonal, horses
   * are long-day. **Lambing in spring is a consequence of the calendar,
   * not a flavor decision anybody authors.**
   *
   * ⭐ And it is arithmetic on two calls this Api already had: the
   * declination comes from real orbital geometry, the hour angle at
   * altitude 0 falls out of it, and daylength is `2·H0/360` of a
   * rotation. Nothing new is modeled; the number was derivable all
   * along and nobody had ever asked for it.
   */
  public static async daylightAt(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<Quantity<'s'>> {
    return logic().daylightAt(location, time);
  }

  /**
   * Daylength as a fraction of the rotation, `[0, 1]` — the form a
   * growth model or a laying hen actually wants, since what matters to
   * both is *long days or short*, never how many hours a day has.
   */
  public static async daylightFractionAt(
    location: Stuff,
    time?: Quantity<'s'>
  ): Promise<number> {
    return logic().daylightFractionAt(location, time);
  }

  /**
   * ⭐ The daylength where `stuff` stands, `offsetS` game-seconds from now,
   * as a fraction — SYNC (organism-biology D9): the climate site of the
   * first place up its containment that has an atmosphere, the world's
   * own celestial profile, the daylight pin honored. `null` with no world
   * clock. A body's coat and its seasons read it inside a reconcile.
   */
  public static daylightHere(stuff: Stuff, offsetS = 0): number | null {
    return logic().daylightHere(stuff, offsetS);
  }

  /**
   * ⛔ Hold every daylength read at `fraction` of the rotation (`null`
   * releases it) — the test world's daylight pin (organism-biology D16).
   * Nothing in the game moves the length of the day.
   */
  @TestOnly('In a test world, pin the daylength with `testharness daylight-pin <fraction>`.')
  public static pinDaylightFraction(fraction: number | null): void {
    logic().pinDaylightFraction(fraction);
  }

  /**
   * The pure form: daylength in seconds for an explicit profile and
   * latitude. The synchronous twin of {@link CelestialApi.daylightAt},
   * for a caller that already holds a profile.
   */
  public static daylightSecondsFor(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number {
    return logic().daylightSecondsFor(profile, latitudeDegrees, t);
  }

  /** Second-of-day of sunrise, or null on a polar day / night. */
  public static sunriseSecOfDay(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number | null {
    return logic().sunriseSecOfDay(profile, latitudeDegrees, t);
  }

  /** Second-of-day of sunset, or null on a polar day / night. */
  public static sunsetSecOfDay(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number
  ): number | null {
    return logic().sunsetSecOfDay(profile, latitudeDegrees, t);
  }

  /**
   * First game-time strictly after `t` at which sunrise (or sunset, per
   * `which`) occurs. Walks forward day by day — declination drifts so
   * the event time changes daily — skipping polar days/nights, up to a
   * full year. Returns null if no such event occurs within a year.
   */
  public static nextSolarEvent(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number,
    which: 'sunrise' | 'sunset'
  ): number | null {
    return logic().nextSolarEvent(profile, latitudeDegrees, t, which);
  }

  /**
   * Season from day-of-year quarter (the northern vernal equinox = day 0
   * = spring), **at a latitude**: the southern hemisphere's seasons run
   * half a year out of step, so day 0 is its autumn. The hemisphere is
   * the SIGN of the latitude; `latitudeDeg` defaults to
   * {@link CelestialApi.CAMPUS_LATITUDE}, so a caller that names none
   * gets the northern answer it always got.
   */
  public static seasonFor(
    profile: CelestialProfile,
    t: number,
    latitudeDeg?: number
  ): Season {
    return logic().seasonFor(profile, t, latitudeDeg);
  }

  /** Moon phase in `[0, 1)`: 0 = new, 0.5 = full. */
  public static moonPhaseFor(
    profile: CelestialProfile,
    synodicPeriodDays: number,
    t: number
  ): number {
    return logic().moonPhaseFor(profile, synodicPeriodDays, t);
  }

  /** First game-time strictly after `t` at which the moon is full. */
  public static nextFullMoonFor(
    profile: CelestialProfile,
    synodicPeriodDays: number,
    t: number
  ): number {
    return logic().nextFullMoonFor(profile, synodicPeriodDays, t);
  }

  /**
   * Sun's ecliptic longitude in degrees, 0 at the vernal equinox,
   * advancing one turn per orbital year. Continuous in `t`.
   */
  public static solarEclipticLongitudeDeg(
    profile: CelestialProfile,
    t: number
  ): number {
    return logic().solarEclipticLongitudeDeg(profile, t);
  }

  public static moonDeclinationDeg(
    profile: CelestialProfile,
    synodicPeriodDays: number,
    t: number
  ): number {
    return logic().moonDeclinationDeg(profile, synodicPeriodDays, t);
  }

  /** Hour angle of the moon: the sun's, lagged by 360° · phase. */
  public static moonHourAngleDeg(
    profile: CelestialProfile,
    synodicPeriodDays: number,
    t: number
  ): number {
    return logic().moonHourAngleDeg(profile, synodicPeriodDays, t);
  }

  public static moonAltitudeDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    synodicPeriodDays: number,
    t: number
  ): number {
    return logic().moonAltitudeDeg(profile, latitudeDegrees, synodicPeriodDays, t);
  }

  public static moonAzimuthDeg(
    profile: CelestialProfile,
    latitudeDegrees: number,
    synodicPeriodDays: number,
    t: number
  ): number {
    return logic().moonAzimuthDeg(profile, latitudeDegrees, synodicPeriodDays, t);
  }

  /* ──────────────────── the sky's illuminance ──────────────────── */

  /**
   * ⭐ How bright the sky is, as a fraction of a clear noon overhead
   * sun. Pure geometry — sun altitude, moon altitude and moon phase,
   * plus a starlight floor — with no clock and no world state, so an
   * astronomy student can check it against a textbook the same way the
   * altitude formulas above can be checked.
   *
   * The live consumer is {@link skyFactorNow}; this is the seam it sits
   * on. `opts` supplies the four playtest dials (`settings/world/light.yaml`);
   * omitted, the shipped values apply.
   */
  public static skyIlluminanceFactor(
    profile: CelestialProfile,
    latitudeDegrees: number,
    t: number,
    opts?: SkyFactorOpts
  ): number {
    return logic().skyIlluminanceFactor(profile, latitudeDegrees, t, opts);
  }

  /**
   * ⭐⭐ The sky's illuminance factor **right now**, memoized per game
   * minute. Synchronous, because the light walk is synchronous and runs
   * for every room in every `look`.
   *
   * `latitudeDeg` (default {@link CAMPUS_LATITUDE}) is the place's: the
   * vision walk passes the room's memoized climate site, so a polar
   * station sits in its polar night while the campus has a dawn. The
   * memo is keyed by latitude (½°) within the minute. ⚠ Still ONE
   * celestial PROFILE for the world — {@link profileFor} throws on a
   * second (envelope D1); latitude varies, the sun does not.
   */
  public static skyFactorNow(latitudeDeg?: number): number {
    return logic().skyFactorNow(latitudeDeg);
  }

  /**
   * ⭐ The sky's illuminance factor at game-time `t` (s) — the same curve
   * {@link skyFactorNow} samples, at any instant and unmemoized. The
   * envelope's solar term integrates a gap that may span a night, so it
   * samples each segment's midpoint (rubber build).
   */
  public static skyFactorAt(t: number, latitudeDeg?: number): number {
    return logic().skyFactorAt(t, latitudeDeg);
  }

  /**
   * ⭐⭐ The **brightest the sky gets today**, memoized per game day —
   * the peak of the same curve {@link skyFactorNow} samples an instant
   * of. At the campus latitude that is the sun at its noon altitude:
   * `1.0` only where the sun passes overhead, and lower as the
   * latitude (or the season) keeps it off the zenith.
   *
   * ⭐ Why it exists: a mechanism that asks *how good is this place*
   * rather than *what is it doing right now* cannot sample the instant.
   * Before the envelope build a scope's lux was a constant, so the two
   * questions had one answer; now a sky-lit scope swings from
   * `pitch-black` to `bright` and back every game day. `GrowingMixin`
   * is the consumer, through {@link Modality.peakSignalAt}: a plant
   * profile's `luxHappyAt` is a claim about how bright a place IS, and
   * it was authored against constants. Sampling the instant instead
   * would mean a lily on a sunny windowsill starved of light because
   * its owner waters it in the evening.
   */
  public static skyFactorDailyPeak(latitudeDeg?: number): number {
    return logic().skyFactorDailyPeak(latitudeDeg);
  }

  /**
   * The sky factor below which a town's lamps burn (`light.sky.
   * lampDuskFactor`, default `0.1` — the horizon). Read by the street
   * lighting property and the `civic:lighting` schedule so dusk means
   * one thing in both places.
   */
  public static lampDuskFactor(): number {
    return logic().lampDuskFactor();
  }
}

SecurityApi.decorateApiClass(CelestialApi);
