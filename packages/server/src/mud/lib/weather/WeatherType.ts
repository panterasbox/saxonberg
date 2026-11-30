/**
 * WeatherType — the weather subsystem's one concept: the weather-grammar
 * vocabulary, its data tables, the dial constants, and the I/O shapes.
 * **Consts and types only — no functions.**
 *
 * Weather is a thin, stateless driver over biome's static atmospheric
 * state: a deterministic, lazy-compute-on-read field that deviates
 * SkyExposed scopes' temperature / humidity / wind / pressure over time,
 * coherently, per locality. There is no simulation, no tick, and no
 * stored weather state — `WeatherApi.weatherAt(time, locality)` is a pure
 * function of its inputs (see {@link ../../platform/idea/api/WeatherLogic}).
 *
 * This module is the home for the **data** (the {@link WeatherType}
 * vocabulary, {@link WEATHER_PROFILES}, {@link TRANSITIONS},
 * {@link SEASON_BIAS}, {@link WEATHER_DEFAULTS}) and the **output shapes**
 * ({@link WeatherSample}, {@link WeatherForecast}). The grammar
 * **behavior** (`segmentIndexAt`, `typeForSegment`, `nextTypeFrom`, the
 * hash, the seed, the interpolation) lives as module-private functions on
 * the `WeatherLogic` singleton — the `BiomeLogic` free-function shape. A
 * `lib/` module of *exported* pure functions is forbidden by the
 * export-discipline rule, so the dials/data live in this value-object and
 * the behavior lives on the logic singleton (the same call the celestial
 * review made folding `solar.ts` onto `CelestialApi`).
 *
 * Parallel to `lib/quantity.ts` (Unit union + tag tables) and
 * `THERMAL_DEFAULTS` inside `lib/thermal/Thermal.ts`: the subsystem's
 * dials/data live in its value-object file, **never a standalone
 * `defaults.ts`**.
 */

import { Quantity } from '../quantity';
import type { Season } from '../time/CelestialProfile';

/* ─────────────────────────── vocabulary ─────────────────────────── */

/** The weather-grammar vocabulary — six coherent atmospheric states. */
export type WeatherType =
  | 'clear'
  | 'overcast'
  | 'rain'
  | 'storm'
  | 'fog'
  | 'snow';

/** Validation array for {@link WeatherType} (the `WEATHER_TYPES` guard). */
export const WEATHER_TYPES: readonly WeatherType[] = [
  'clear',
  'overcast',
  'rain',
  'storm',
  'fog',
  'snow',
] as const;

/**
 * The four biome fields weather deviates (D5). Gravity / atmosphere are
 * **not** weather-deviated. The biome seam keys its gate on this set.
 */
export type WeatherField = 'temperature' | 'humidity' | 'wind' | 'pressure';

/** Validation array / iteration order for {@link WeatherField}. */
export const WEATHER_FIELDS: readonly WeatherField[] = [
  'temperature',
  'humidity',
  'wind',
  'pressure',
] as const;

/** The Quantity unit each weather field carries. */
export type WeatherFieldUnit = 'K' | '%' | 'm/s' | 'Pa';

/** Per-field unit map — drives the zero-Quantity construction. */
export const WEATHER_FIELD_UNITS: Record<WeatherField, WeatherFieldUnit> = {
  temperature: 'K',
  humidity: '%',
  wind: 'm/s',
  pressure: 'Pa',
};

/* ─────────────────────────── deviation bundle ─────────────────────────── */

/**
 * A signed per-field additive deviation from biome's base reads. The
 * biome resolve folds the matching field into its SkyExposed result; a
 * `clear` profile is zero everywhere, so weather-flat is biome-identical.
 */
export interface WeatherDeviation {
  /** Signed Δ temperature (K). */
  temperature: Quantity<'K'>;
  /** Signed Δ relative humidity (%). */
  humidity: Quantity<'%'>;
  /** Signed Δ wind speed — scalar (m/s) per D5. */
  wind: Quantity<'m/s'>;
  /** Signed Δ pressure (Pa). Storm/rain are **negative** (the Barometer). */
  pressure: Quantity<'Pa'>;
}

/**
 * The data bundle each {@link WeatherType} carries: its per-field
 * deviation targets plus the Wave-2 cloud / precipitation descriptors
 * (reported by `analyze weather`; they drive nothing in Wave 1).
 */
export interface WeatherTypeProfile {
  type: WeatherType;
  /** Per-field signed deviation from the biome base. */
  deviation: WeatherDeviation;
  /** Cloud cover 0..1 — Wave-2 light-dimming seam. */
  cloud: number;
  /** Precipitation descriptor — Wave-2 wetness seam. */
  precipitation: 'none' | 'rain' | 'snow';
}

/* ─────────────────────────── profiles (playtest-tuned) ─────────────────────────── */

/** Build a deviation bundle from plain numbers (terser table below). */
function dev(
  temperature: number,
  humidity: number,
  wind: number,
  pressure: number,
): WeatherDeviation {
  return {
    temperature: Quantity.of(temperature, 'K'),
    humidity: Quantity.of(humidity, '%'),
    wind: Quantity.of(wind, 'm/s'),
    pressure: Quantity.of(pressure, 'Pa'),
  };
}

/**
 * Per-type deviation targets + descriptors. Directions are playtest
 * dials, **not** plan decisions — only the **pressure sign** is
 * load-bearing (storm/rain must read low on the Barometer). `clear` is
 * zero everywhere, so a clear segment is biome-identical.
 */
export const WEATHER_PROFILES: Record<WeatherType, WeatherTypeProfile> = {
  clear: {
    type: 'clear',
    deviation: dev(0, 0, 0, 0),
    cloud: 0.0,
    precipitation: 'none',
  },
  overcast: {
    type: 'overcast',
    deviation: dev(-1, 15, 0.5, -100),
    cloud: 0.7,
    precipitation: 'none',
  },
  rain: {
    type: 'rain',
    deviation: dev(-3, 35, 3, -800),
    cloud: 0.9,
    precipitation: 'rain',
  },
  storm: {
    type: 'storm',
    deviation: dev(-5, 45, 12, -2500),
    cloud: 1.0,
    precipitation: 'rain',
  },
  fog: {
    type: 'fog',
    deviation: dev(-1, 40, -1, -50),
    cloud: 0.6,
    precipitation: 'none',
  },
  snow: {
    type: 'snow',
    deviation: dev(-6, 20, 2, -300),
    cloud: 0.85,
    precipitation: 'snow',
  },
};

/* ─────────────────────────── the climate site ─────────────────────────── */

/**
 * **Where a place is on the world, as the climate reads it** — the four
 * levers one temperature is derived from (`WeatherApi.temperatureAt`).
 *
 * `latitudeDeg` decides how much sun arrives and when (and, by its
 * sign, the hemisphere); `elevationM` lapses the air colder with
 * height; `continentality` decides how much the season swings and how
 * late it lags (0 a sea-coast, 1 the middle of a continent); `offsetK`
 * is the anomaly nothing local derives — a warm current, a frost
 * hollow. A place resolves its site from its zone chain
 * (`ZoneApi.climateSiteFor`); a river authors its own.
 */
export interface ClimateSite {
  /** Signed degrees from the equator; negative is the southern hemisphere. */
  latitudeDeg: number;
  /** Metres above sea level. */
  elevationM: number;
  /** 0 = maritime … 1 = continental. */
  continentality: number;
  /** The anomaly no local term derives, in K. */
  offsetK: number;
}

/**
 * The site a place resolves when its chain authors nothing: the realm's
 * historical latitude (`CAMPUS_LATITUDE`), at sea level, halfway between
 * coast and continent, with no anomaly. Every reader of latitude answers
 * exactly as it did before latitude was a field.
 */
export const DEFAULT_CLIMATE_SITE: ClimateSite = {
  latitudeDeg: 42,
  elevationM: 0,
  continentality: 0.5,
  offsetK: 0,
};

/**
 * The coldest and warmest the air reaches over one game-day at a site —
 * what a tree's sap answers to (a freeze-thaw day is one whose range
 * straddles freezing).
 */
export interface DailyRange {
  minK: number;
  maxK: number;
}

/**
 * ⭐ **The snow lying at a site** — `WeatherApi.snowCoverAt`'s answer, and
 * the one the floor's snow and the catchment's snowpack share.
 */
export interface SnowCover {
  /** Water-equivalent lying now, mm. */
  packMm: number;
  /** Water-equivalent that melted off over the melt window, mm. */
  meltMm: number;
  /** How deep it lies: `packMm × climate.snowDensityRatio`, in metres. */
  depthM: number;
  /**
   * No melt-out within the walk-back bound: the pack is reported at the
   * cap (`climate.snow.perennialMaxMm`) — firn and glaciers are not
   * modelled, and a reading says *perennial* rather than a number.
   */
  perennial: boolean;
  /** The melt window's length, s. */
  overS: number;
}

/**
 * One segment of an exact snow walk, handed to a caller that integrates
 * something else alongside the pack — the ice on a still reach reads the
 * snow lying on it, segment by segment.
 */
export interface SnowStep {
  /** Game-second the segment starts at. */
  startsAtS: number;
  /** Seconds of it inside the walk. */
  overlapS: number;
  /** The air at the segment's midpoint — the climate plus the type's deviation. */
  airK: number;
  /** What fell in it. */
  phase: 'none' | 'rain' | 'snow';
  /** Water-equivalent lying at the END of the segment, mm. */
  packMm: number;
}

/* ─────────────────────────── the precipitation integral ─────────────────────────── */

/**
 * How hard each weather type precipitates, in **millimetres of liquid
 * water equivalent per hour**. The one new number the watershed build
 * asks of weather.
 *
 * ⚠ `WeatherTypeProfile.precipitation` is a **descriptor** (`none` /
 * `rain` / `snow`) — it says *what falls*, never *how much*. The
 * integral needs a rate, and a rate has to be authored: there is no
 * honest way to derive "how much rain" from "it is raining". This table
 * is that authorship, and `storm` is the reason it keys on the
 * {@link WeatherType} rather than on the descriptor — a storm and a
 * shower share the descriptor `rain` and differ by a factor of four.
 *
 * **Scale.** These are honest *rainfall intensities*, and a segment of
 * a wet type rains at that intensity for its whole six hours: `rain` is
 * steady light-to-moderate rain (1.5 mm/h — the AMS calls under 2.5
 * light), `storm` a heavy convective downpour (4 mm/h), `snow` a steady
 * snowfall (0.8 mm/h of water, about 8 mm of fresh snow an hour). The
 * annual total is the product of these and how OFTEN the grammar rains,
 * and the frequency is the half that carries the climate: under the
 * shipped {@link TRANSITIONS} and {@link SEASON_BIAS} an unleaned
 * temperate locality rains or storms in ~5% of its segments and totals
 * ≈2.8 mm a day (≈1,000 mm a year — a wet temperate valley: 3.2 in
 * spring, 2.4 in summer, 3.0 in fall, 2.7 in winter, most of winter's as
 * snow). Clear, overcast and fog are still what a player sees ~90% of
 * the time.
 *
 * ⚠ Calibrated 2026-10-30 (cover build B42). Before it the table was
 * 0.3 / 1.2 / 0.25 — "six-hour averages" — under a grammar that rained
 * ~15% of segments: ≈1.2 mm a day of liquid, against a field's 1–5 mm
 * of draw, so every unirrigated field in the realm dried out by summer.
 * `Precipitation.test.ts` and `WeatherLogic.phase.test.ts` pin the
 * annual total, so a dial change that would make the realm a desert or a
 * rainforest fails rather than passing quietly.
 *
 * Snow's figure is its **water equivalent** — what melts out of it, not
 * how deep the drift is. Where it goes (run-off now, or a pack that
 * releases later) is the integral's business, not this table's.
 */
export const PRECIPITATION_RATES_MM_PER_HOUR: Record<WeatherType, number> = {
  clear: 0,
  overcast: 0,
  fog: 0,
  rain: 1.5,
  storm: 4,
  snow: 0.8,
};

/**
 * The result of integrating precipitation over a window: what fell as
 * liquid, what fell as snow, and how much of the window was actually
 * walked.
 *
 * **Two figures, not one**, because the two consumers of the walk want
 * different halves of it and a build that returned only the sum would
 * have to walk twice. Liquid reaches the ground now — into a bed, into
 * a reach. Frozen is water *banked at altitude*, and it releases on
 * melt, which is the mechanism behind the spring rise and the
 * late-summer low.
 */
/**
 * One segment's share of a window — the general form of the walk the
 * precipitation integral does.
 *
 * Weather owns *what the weather was, segment by segment*; a consumer
 * owns what that does to it. The watershed's snowpack, for instance,
 * needs the segment's **season** and **type** to decide whether snow
 * fell and whether it is melting at a catchment's altitude — a question
 * weather has no business answering, since it involves a lapse rate and
 * a degree-day model that belong to hydrology.
 */
export interface WeatherSegment {
  /** The segment's index in the global segmentation. */
  segmentIndex: number;
  /** The type governing it (an authored locality pin forces this). */
  type: WeatherType;
  /** The season at its start. */
  season: Season;
  /** Game-second the segment begins at. */
  startsAtS: number;
  /** Game-seconds of it that lie inside the requested window. */
  overlapS: number;
  /**
   * ⭐ **What actually fell**, which is not always what the grammar called
   * the segment. With a climate site in hand the phase is decided by the
   * TEMPERATURE at the segment's midpoint (at or below
   * `climate.snowThresholdK` it is snow, whatever the type word says), so
   * one storm snows on the peak and rains in the valley, and it cannot
   * snow at 290 K. With no site it is the type's descriptor, as it was.
   * `'none'` for a type that does not precipitate.
   */
  phase: 'none' | 'rain' | 'snow';
}

export interface PrecipitationIntegral {
  /** Liquid water that reached the ground over the window. */
  liquid: Quantity<'mm'>;
  /** Water-equivalent that fell as snow — banked, not run off. */
  frozen: Quantity<'mm'>;
  /**
   * Game-seconds actually integrated. Equal to the requested window
   * unless the segment cap bit, in which case it is the tail of the
   * window that was walked. **Never silently zero:** a caller that hands
   * in an inverted or empty window gets `0` here alongside zero
   * quantities, which is a different statement from "it did not rain".
   */
  coveredS: number;
}

/* ─────────────────────────── grammar tables ─────────────────────────── */

/** One weighted transition candidate. */
export interface WeatherTransition {
  type: WeatherType;
  weight: number;
}

/**
 * The transition grammar: per current type, the weighted set of plausible
 * next types. Implausible jumps are absent (weight 0) — `clear` never
 * jumps straight to `storm`; it must pass through `overcast`/`rain`
 * (the coherence acceptance criterion). `snow` is reachable only from
 * `overcast`/`snow`, so a snow spell only forms after clouding over.
 *
 * ⭐ The weights into and out of `rain` are the realm's rain FREQUENCY,
 * and they are calibrated against {@link PRECIPITATION_RATES_MM_PER_HOUR}
 * (B42, 2026-10-30): an overcast sky turns to rain one time in ~9, and a
 * rain spell breaks more often than it persists — honest intensities,
 * honest frequency, an honest annual total.
 */
export const TRANSITIONS: Record<WeatherType, WeatherTransition[]> = {
  clear: [
    { type: 'clear', weight: 5 },
    { type: 'overcast', weight: 3 },
    { type: 'fog', weight: 2 },
  ],
  overcast: [
    { type: 'overcast', weight: 3 },
    { type: 'clear', weight: 3 },
    { type: 'rain', weight: 1.2 },
    { type: 'fog', weight: 1 },
    { type: 'snow', weight: 1 },
  ],
  rain: [
    { type: 'rain', weight: 2 },
    { type: 'overcast', weight: 4 },
    { type: 'storm', weight: 2 },
    { type: 'clear', weight: 2 },
  ],
  storm: [
    { type: 'storm', weight: 2 },
    { type: 'rain', weight: 4 },
    { type: 'overcast', weight: 2 },
  ],
  fog: [
    { type: 'fog', weight: 3 },
    { type: 'clear', weight: 3 },
    { type: 'overcast', weight: 2 },
  ],
  snow: [
    { type: 'snow', weight: 3 },
    { type: 'overcast', weight: 3 },
    { type: 'clear', weight: 2 },
  ],
};

/**
 * The calm types the warmup-anchor (D-C) may start from — never `rain` /
 * `storm` / `snow`. A fresh anchor is always calm, so the bounded
 * back-walk can never *begin* in severe weather; severe states only
 * emerge through transitions inside a warmup window.
 */
export const ANCHOR_CANDIDATES: WeatherTransition[] = [
  { type: 'clear', weight: 5 },
  { type: 'overcast', weight: 3 },
  { type: 'fog', weight: 2 },
];

/**
 * Per-season multiplicative weight bias over the transition / anchor
 * candidates. Snow leans heavy in winter and is **zeroed in summer**
 * (the season-bias acceptance criterion); storms lean summer; fog leans
 * the shoulder seasons. A `1` (or absent) entry is neutral. Since the
 * rainfall calibration (B42) the rain leans are gentle — spring 1.1,
 * summer 1.2, fall 1.2, winter 0.6 — and winter's snow is 1.5: at 0.8 mm/h
 * of water a snowfall is a real one, and the old 4× buried a sea-level
 * valley at 42° under metres of snow a winter.
 */
export const SEASON_BIAS: Record<Season, Partial<Record<WeatherType, number>>> =
  {
    spring: { rain: 1.1, clear: 1.1, snow: 0.3 },
    summer: { snow: 0, storm: 1.6, clear: 1.3, fog: 0.7, rain: 1.2 },
    fall: { overcast: 1.3, fog: 1.5, rain: 1.2, snow: 0.5 },
    winter: { snow: 1.5, fog: 1.4, storm: 1.2, clear: 0.8, rain: 0.6 },
  };

/* ─────────────────────────── dials ─────────────────────────── */

/**
 * The weather subsystem's tuning dials. Playtest values, not plan
 * decisions — the home that kills the `defaults.ts` reflex.
 */
export const WEATHER_DEFAULTS = {
  /** Segment length in game-seconds — a piecewise-constant ambient (6h). */
  SEGMENT_LENGTH_S: 6 * 3600,
  /** Global base seed XOR'd into every locality seed (and the `null` seed). */
  GLOBAL_BASE_SEED: 0x5715_9b2d,
  /** Default number of upcoming segments `forecastFor` reports. */
  FORECAST_SEGMENTS: 4,
  /**
   * Bounded warmup-anchor depth (D-C): `typeForSegment` re-anchors every
   * `GRAMMAR_WARMUP` segments and walks forward at most this many steps.
   * O(WARMUP), pure, process-stable.
   */
  GRAMMAR_WARMUP: 8,
  /**
   * Interpolation lead-in band (D-D): the fraction of a segment, measured
   * from its start boundary, over which the deviation ramps from the
   * previous segment's targets to the current's. Outside the band the
   * deviation is the current segment's targets (piecewise-constant within
   * thermal's tolerance). Keeps the deviation continuous across
   * boundaries; the type is always the current segment's.
   */
  INTERP_BAND: 0.15,
  /**
   * The floor of the `alive`-pin intensity animation (Wave 2). A
   * `pinned-but-alive` scope forces its `type` but lets the model still
   * animate the deviation magnitude — a per-segment deterministic scale
   * in `[ALIVE_ANIM_MIN, 1]` of the pinned type's profile deviation.
   * `1` would make `alive` indistinguishable from `frozen`; a lower floor
   * gives a visibly breathing storm without ever changing the type. The
   * exact formula is a playtest dial; the type-forcing is the invariant.
   */
  ALIVE_ANIM_MIN: 0.6,
  /**
   * The precipitation integral's segment cap — the most segments one
   * `precipitationBetween` walk will ever sum, counted back from the END
   * of the window.
   *
   * ⚠ **The cap is part of the integral, not a later optimisation.**
   * The walk is exact over an arbitrary absence, and "arbitrary"
   * includes a place nobody has touched since the epoch: uncapped, a
   * first read after a long dormancy replays every segment since
   * `t = 0`. 120 segments is thirty game-days, which is far longer than
   * any bounded sink in the build takes to saturate — a soil reserve
   * fills many times over inside it — so the cap costs no observable
   * water while bounding the work. A caller that needs to know it bit
   * reads {@link PrecipitationIntegral.coveredS}.
   */
  PRECIPITATION_MAX_SEGMENTS: 120,
} as const;

/* ─────────────────────────── Wave-2 coexistence resolve ─────────────────────────── */

/**
 * An authored climate lean: a soft per-`Locality`
 * multiplicative bias over the procgen transition/anchor distribution — a
 * direct `SEASON_BIAS` sibling multiplied into `pickWeighted`. "Narnia is
 * polar" is `{ snow: 4, storm: 1.5, clear: 0.5 }`. A missing / `1` entry is
 * neutral. It shapes only the **procgen branch** a hard pin outranks, so
 * "author always wins" (D) is preserved.
 */
export type ClimateLean = Partial<Record<WeatherType, number>>;

/**
 * The two flavors an authored weather pin carries:
 * `frozen` — fully static, the weather never changes here (the cheap
 * narrative set-piece); `alive` — the *type* is forced but the model still
 * animates its intensity by season / time-of-day.
 */
export type WeatherPinMode = 'frozen' | 'alive';

/**
 * An authored weather pin: "this scope is *always*
 * this weather." One declarative `{ type, mode }` field, authored on both
 * the `Locality` tier (covers its address subtree) and the scope tier
 * (`AtmosphericMixin`, a single room overriding within an otherwise-
 * modelled Locality), resolved by one shared upward walk. Higher-precedence
 * than the {@link ClimateLean}; the model never overrides it (D).
 */
export interface WeatherPin {
  type: WeatherType;
  mode: WeatherPinMode;
  /**
   * ⭐ The outdoor AIR held at this temperature (kelvin), climate and
   * weather deviation together — a staging pin (`testharness air-pin`),
   * so a drive can stand in a January dawn on any game day
   * (cast-in-winter W0). Absent: the climate and the type's deviation.
   */
  airK?: number;
}

/* ─────────────────────────── cloud forms (Wave 2, Phase H) ─────────────────────────── */

/**
 * A small cloud-genus vocabulary (Phase H) — the sky's visible *form*,
 * **derived** from the resolved weather type + the near-term forecast trend
 * (the Wave-1 `cloud` scalar is the sky's *coverage*; this is its *form*).
 * A legibility + inquiry (sky-reading) surface — **presentation only, never
 * a physics input**. High wisps (`cirrus`) genuinely presage a front because
 * our weather is deterministic, so the tell is a *true, learnable* signal —
 * but the player-facing prose stays honestly hedged.
 */
export type CloudForm =
  | 'clear'
  | 'cirrus'
  | 'cirrostratus'
  | 'cumulus'
  | 'stratus'
  | 'nimbostratus'
  | 'cumulonimbus';

/** Validation array for {@link CloudForm}. */
export const CLOUD_FORMS: readonly CloudForm[] = [
  'clear',
  'cirrus',
  'cirrostratus',
  'cumulus',
  'stratus',
  'nimbostratus',
  'cumulonimbus',
] as const;

/**
 * The base cloud form each resolved weather *type* shows when nothing is
 * changing (no presaging front). `storm → cumulonimbus`, `overcast →
 * stratus`, `rain → nimbostratus`. The presage upgrade (a fair sky with a
 * front in the near forecast → `cirrus`/`cirrostratus` thickening) is layered
 * on top by the derivation, not stored here.
 */
export const CLOUD_FORM_BY_TYPE: Record<WeatherType, CloudForm> = {
  clear: 'clear',
  overcast: 'stratus',
  rain: 'nimbostratus',
  storm: 'cumulonimbus',
  fog: 'stratus',
  snow: 'nimbostratus',
};

/** A derived sky reading (`look up` / `analyze weather`, Phase H). */
export interface SkyRead {
  /** The current resolved weather type. */
  currentType: WeatherType;
  /** The derived visible cloud form. */
  cloudForm: CloudForm;
  /** True iff the form presages a front (a hedged forecast tell). */
  presageFront: boolean;
}

/**
 * How the resolved atmospheric state was reached, for `analyze weather`
 * legibility (the provenance the acceptance criterion requires):
 * - `pin-frozen` / `pin-alive` — an authored pin won (frozen static /
 *   type-forced animated).
 * - `climate-leaned` — no pin, procgen, but a `Locality` climate lean
 *   shaped the distribution.
 * - `procgen` — no pin, no lean; the shipped per-Locality field.
 * - `biome` — weather is inactive (or the scope resolves no sky); the
 *   static biome baseline, zero deviation.
 */
export type WeatherProvenance =
  | 'pin-frozen'
  | 'pin-alive'
  | 'climate-leaned'
  | 'procgen'
  | 'biome';

/**
 * The single resolved atmospheric state every Wave-2 consumer reads
 * (wetness / thermal / electricity / light / `analyze`), folding
 * **authored pin → procgen (climate-lean-shaped) → biome** in precedence.
 * Indifferent to whether the weather is authored or modelled — an authored
 * always-rainy room and a procgen storm produce the same `precipitationHere`
 * downstream (the spine invariant). Nobody calls `weatherAt`/`deviationFor`
 * directly except the resolver and the biome fold.
 */
export interface ResolvedWeather {
  /** The resolved weather sample (type / deviation / cloud / precipitation). */
  sample: WeatherSample;
  /** How the state was reached (for legibility). */
  provenance: WeatherProvenance;
  /**
   * The resolved "is it raining here" read — **not** sky-gated for an
   * authored pin (an indoor weeping chamber rains), sky-gated for the
   * procgen branch (Wave-1 field-deviation behavior preserved). The
   * wetness / puddle consumers read this, never the raw sample.
   */
  precipitationHere: 'none' | 'rain' | 'snow';
  /**
   * The derived base cloud form for the resolved type (Phase H) — the sky's
   * visible genus with no presaging trend applied. `skyReadFor` layers the
   * presage upgrade on top. Presentation only — no consequence reads it.
   */
  cloudForm: CloudForm;
}

/* ─────────────────────────── output shapes ─────────────────────────── */

/** A resolved weather reading for an instant + locality. */
export interface WeatherSample {
  /** The current segment's weather type (piecewise-constant). */
  type: WeatherType;
  /** The integer segment index `floor(time / SEGMENT_LENGTH_S)`. */
  segmentIndex: number;
  /** The interpolated per-field deviation at the instant. */
  deviation: WeatherDeviation;
  /** Cloud cover descriptor for the current type (0..1). */
  cloud: number;
  /** Precipitation descriptor for the current type. */
  precipitation: 'none' | 'rain' | 'snow';
  /** The season governing the grammar at this instant. */
  season: Season;
}

/** One upcoming segment in a forecast (type only — free from determinism). */
export interface WeatherForecastEntry {
  segmentIndex: number;
  type: WeatherType;
  /** Game-time the segment begins. */
  startsAt: Quantity<'s'>;
}

/** Current sample + the next-N segment types. */
export interface WeatherForecast {
  current: WeatherSample;
  upcoming: WeatherForecastEntry[];
}

/**
 * ⭐ **A thing that answers to a storm it stands in** — the storm-fan-out duck
 * (energy build D13).
 *
 * The presence-gated strike fan-out (`WeatherLogic.runStormFanout`) calls this
 * on every occupant of a stormed SkyExposed scope. An overhead `LineAccess`
 * pole rolls `energy.stormFaultRate` and severs its feeder node; a buried
 * manhole answers nothing (it composes this only when its node is overhead) —
 * storm-safe by construction. Environmental provenance (`uncertainty.md`); the
 * kernel names no pack (a shape, not a mixin — one consumer, the `Discharging`
 * precedent).
 */
export interface StormExposed {
  /** Called when a storm is over the scope this thing stands in. */
  onStormExposure?(nowS: number): void | Promise<void>;
}
