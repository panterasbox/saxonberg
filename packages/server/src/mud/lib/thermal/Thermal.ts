/**
 * ThermalMixin — the generic heat-exchange capability: a lazy
 * Newton's-cooling-on-read drift toward a cached ambient. The
 * substrate that finally makes object temperature real — algor mortis
 * on a corpse, a flask that holds coffee hot, a campfire that cools
 * to embers — and the passive term the Phase-2 body regulation layer
 * drifts to when regulation fails.
 *
 * **Mirrors `MetabolicMixin`.** Same lazy reconcile-on-read shape: a
 * stamped value + a game-time stamp, a `WorldClockApi.getNow()`
 * now-source that returns `null` (idle) when no clock is bootstrapped,
 * a first-touch seed, a linkdead freeze, a far-past absence guard, and
 * a `_thermalReconciling` reentry guard. The one genuine divergence is
 * the **cached ambient**: metabolism is purely lazy and subscribes to
 * nothing, whereas thermal caches the resolved ambient (`lastAmbientK`)
 * so the read stays SYNC, refreshing it only at the discrete re-stamp
 * events (Step 1.6). That keeps `getTemperature()` — and, on the body,
 * the whole `getVitalSign` read surface it backs — synchronous.
 *
 * **τ = R·C.** `C = mass × specificHeat` (the host's `Tangible` mass ×
 * its `Material` specific heat); `R` is the series heat-exchange
 * resistance set by the surrounding medium's conductivity (dominant)
 * plus the wall material's (minute). Only a flask is vacuum-insulated:
 * a shut `Flask` switches its barrier medium to `vacuum` (τ in hours) and
 * opening it collapses R to the air term (τ in minutes). Any other shut
 * vessel — a corked bottle, a lidded cask — exchanges through air like an
 * open one: a lid keeps things in, not heat. A massless / heat-capacity-less host reads
 * ambient immediately (τ → 0); a host with no resolvable ambient reads
 * its stamped value unchanged. No throws on the read path.
 *
 * **NOT an Api.** Thermal is mixin-shaped per the surface-architecture
 * conventions; the read surface (`getTemperature` /
 * `getSurfaceTemperature` / `getContentsTemperature`) lives here on the
 * host. Operational reference (graduated at sweep):
 * `docs/subsystems/thermal.md`.
 */

import { DiagnosticApi } from "../../api/diagnostics";
import { ExecutionContextApi } from '../../api/execution-context';
import { Final, Unshadowable } from '../security/decorators';
import { law, LawClause } from '../governance/LawBinding';
import type { Burner } from '../fire/Burner';
import type Material from '../material/Material';
import type { BulkAffordance, BulkPayload } from '../bulk/Bulkable';
import type { ConcentrationArrow } from '../material/Material';
import type { CrystallizesTo } from '../material/Solution';
import type { Meltable } from './Meltable';
import { ContainmentApi } from '../../api/containment';
import type { MixinConstructor, FieldMeta } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type { Tangible } from "../material/Tangible";
import type { Containable } from "../spatial/Containable";
import type { Container } from "../spatial/Container";
import type { Bulkable } from "../bulk/Bulkable";
import { Quantity } from "../quantity";
import type { Coolbox } from "./Coolbox";
import type { Atmospheric } from "../biome/Atmospheric";
import { MixinApi } from "../../api/mixin";
import { PerceptionApi } from "../../api/perception";
import { StuffApi } from "../../api/stuff";
import { BulkableApi } from '../../api/bulk';
import { BiomeApi } from "../../api/biome";
import { WeatherApi } from "../../api/weather";
import { WorldClockApi, type ClockHandle } from "../../api/worldclock";
import { TemplatePaths } from "../paths";
import { Decay } from "../Decay";
import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../config/AppSettings";
import type {
  KineticChange,
  KineticProgress,
  KineticRecordData,
} from "../material/Kinetics";
import { KineticRecord } from "../material/KineticRecord";
import type { Fusion } from "../material/Fusion";
import type { MarkupAugmenter } from "../../api/mml";
import type { Composition } from "../material/Composition";
import type { CompositionEntry } from "../material/Mixture";
import { Grade } from "../craft/Grade";
import { Freshness } from "../material/Freshness";
import { Contamination } from "../material/Contaminable";
import { Evaporation } from "../material/Evaporation";
import { BlendLabel } from "../metabolism/BlendLabel";
import { DetachedError } from "../errors";
import {
  Piecewise,
  TrajectoryLog,
  type Breakpoint,
} from "../Trajectory";
import { MaterialApi } from '../../api/material';

// ⭐ The latent-heat accumulator for a freezing bulk pool, declared from the
// folder that owns the phase engine (the five-extender pattern — `ThermalDose`
// adds `dose`, `Freshness` adds `freshness`). A pool at/below its melting
// point banks the heat removed here and does not solidify until it equals
// `mass × latentHeatOfFusion` — the plateau the melt path already honours,
// now mirrored for the freeze.
declare module "../bulk/Bulkable" {
  interface BulkPayload {
    latentRemovedJ?: number;
    /**
     * ⭐ Seconds these contents have spent AT the boil (the purification
     * clock — `Material.purifiedByBoiling` swaps once it reaches
     * `PURIFY_HOLD_S`), and the game-second it was last integrated to.
     * Cleared with the payload when the slot empties, and on the swap.
     */
    boilHeldS?: number;
    boilCheckedS?: number;
    /**
     * ⭐ Dissolved solids, kg per litre of these contents (sugar D1) —
     * what boiling concentrates. Absent: the material's own
     * `solidsKgPerL` (a fresh fill). The plateau rewrites it each time it
     * boils water off; a pour folds it by volume.
     */
    dissolvedSolidsKgPerL?: number;
    /**
     * ⭐ Something has started this liquor crystallizing (matter-model-
     * overlaps D14) — a stir stamped it (`noteAgitated`), or a set did. A
     * supersaturated liquor with this unset and no seed, no drying edge and
     * not past its `metastableRatio` HOLDS. A read that finds it back under
     * saturation clears it; it rides the payload through a pour.
     */
    nucleated?: boolean;
    /**
     * ⭐ The crystallizing solute's share of these dissolved solids (D12) —
     * absent: the material's own `purity`. Tempering and skimming raise it;
     * every crop takes out solute only, so what is left is less pure by the
     * mass balance `(S·p − x)/(S − x)`.
     */
    purity?: number;
    /**
     * ⭐ The spent liquor running out of a mould (D13): the game-second the
     * drain was last integrated to, and the one it is through. Both cleared
     * when it is.
     */
    liquorDrainStampS?: number;
    liquorDrainDueS?: number;
  }
}

/**
 * Every thermal dial as a module const-object (the `METABOLIC_DEFAULTS`
 * / `LOAD_BEARING_DEFAULTS` precedent). Magnitudes are defensible
 * defaults tuned for the demo cases (a shut flask holds coffee hot
 * for hours, an open mug cools in minutes); **rates are playtest-tuned,
 * not plan decisions.** Times are GAME-seconds.
 */
export const THERMAL_DEFAULTS = {

  /**
   * ⭐ How long contents must be HELD at their boiling point before a
   * material's `purifiedByBoiling` arrow fires (game-seconds) — "a
   * rolling boil for a minute", the standing public-health instruction.
   * Boiling is a temperature, not a verb: anything that holds the pot at
   * the boil (a fire, a stove, a spell) purifies it.
   */
  PURIFY_HOLD_S: 60,

  /**
   * How far back the purification clock looks on its FIRST read of a
   * boiling pot (game-seconds) — the trajectory already knows how long it
   * has been at the boil, so a pot nobody read while it boiled is still
   * credited for it.
   */
  PURIFY_LOOKBACK_S: 600,

  /** Stamped temperature a fresh host starts at (room, ~22 °C). */
  DEFAULT_TEMPERATURE_K: 295,

  /**
   * Specific-heat fallback (`J/(kg·K)`) when a host's `Material`
   * authors none — water-dominant, since the v1 cases (coffee, water,
   * body) are mostly water.
   */
  DEFAULT_SPECIFIC_HEAT: 4186,

  /** Wall-conductivity fallback (`W/(m·K)`) when a Material authors none. */
  DEFAULT_WALL_CONDUCTIVITY: 1.0,

  /**
   * Lumped geometry factors (the `L/A` characteristic length÷area of
   * the series resistance, m⁻¹-ish). `R = R_GEOMETRY / k`; the medium
   * term dominates (its `k` is smallest), the wall term is minute (a
   * metal wall's `k` is huge). Tuned so an open vessel's τ lands in
   * minutes and the ~260× air/vacuum conductivity ratio pushes a
   * shut flask into hours.
   */
  R_GEOMETRY_MEDIUM: 0.0075,
  R_GEOMETRY_WALL: 0.0075,

  /**
   * Surface-exposure half-constant (`W/(m·K)`). `getSurfaceTemperature`
   * blends core↔ambient by `exposure = k_medium / (k_medium + this)`:
   * an air-exposed bare object reads its own heat; a shut flask (or any
   * vacuum-barrier host) reads ~ambient outside (the insulation hides the
   * scalding contents — the Step 1.9 sensory gate). A shut bottle of hot
   * water feels hot.
   */
  SURFACE_EXPOSURE_K: 0.01,

  // ── Phase-2 thermoregulation (the living body) ──
  /**
   * The least gap (game-seconds) a regulation reconcile integrates: below
   * it the elapsed time accumulates for the next read, so a read storm
   * does not reconcile slivers. (The budget itself is closed-form.)
   */
  REG_MIN_GAP_SEC: 60,
  /** Default setpoint (K) the body defends (the movable fever seam). */
  SETPOINT_K: 310,
  /**
   * ⭐⭐ **The ceiling on shivering a body can SUSTAIN**, as a multiple of
   * resting metabolism (total, rest included): shivering reaches about
   * five times rest for minutes, but over the hours a winter night lasts
   * it holds near three (cast-in-winter D1; the budget's segments are
   * hours long, so the sustained figure is the honest one).
   *
   * Past it the body cannot hold its setpoint and the core relaxes toward
   * the warmest temperature its shivering can defend — hypothermia, which
   * somebody can carry you in from, not starvation in a snowdrift.
   */
  COLD_SPEND_MAX_BASAL_MULT: 3,
  /** Hot-side water spend (hydration %-points per game-min per K of gap). */
  HEAT_SPEND_PER_DEGREE: 0.06,
  /** What a kilogram of sweat carries off as it dries, J: water's latent heat at skin temperature. */
  SWEAT_LATENT_J_PER_KG: 2_430_000,
  /**
   * ⭐⭐ **How fast a body can shed an internal heat load**, in watts.
   *
   * A working human dumps roughly this much through sweat and radiation
   * at a sustainable rate. It is what makes over-casting a **pace**
   * problem rather than a total one: a caster who spaces their frost
   * spells sheds between them and never warms; one who chains them
   * accumulates faster than 400 W can carry away, and the core climbs.
   *
   * ⚠ Zero past the wet-bulb ceiling, and zero with no hydration —
   * shedding is sweating, and sweating into saturated air does nothing.
   * That is the honest failure: you cannot cool yourself in a sauna.
   */
  HEAT_SHED_W: 400,
  /**
   * The body `HEAT_SHED_W` is a person's figure for, kg. A body sheds by
   * its skin, so another body's capacity scales by `(mass / this)^⅔` — the
   * budget's own surface law (`A = 0.1·m^⅔`). A 70 kg person sheds exactly
   * 400 W; a draft horse about four times that (organism-sleep, found by
   * its drive: a horse that shed a person's 400 W died of the heat in a
   * mild yard).
   */
  HEAT_SHED_REFERENCE_KG: 70,
  /**
   * ⭐⭐ **Clothing slows shedding.** The body's own resistance to heat
   * loss — tissue plus the boundary layer of air on bare skin — in clo,
   * so that worn insulation scales the shed rate as
   * `HEAT_SHED_W · REF / (REF + clo)`: a business suit (1 clo) halves it,
   * arctic kit (3 clo) quarters it.
   *
   * Without this a caster in a parka shed heat exactly like a naked one,
   * which is backwards twice over — insulation impedes heat loss in
   * BOTH directions, and the parka that keeps you warm standing still is
   * precisely what cooks you when you work hard in it. One resistance in
   * series with another; the arithmetic is nothing more than that.
   *
   * ⚠ Steady-state LOSS only. The covering fold reads the same garment
   * `clo` but scores a thermal BLOW as a pulse (`1 − exp(−clo/ref)`, its
   * own `response.heat.referenceClo`) — one insulation number per
   * garment, two formulas each honest to its own physics.
   */
  SHED_BODY_CLO: 1.0,
  /**
   * ⭐⭐ **Where hyperthermia actually starts** — above the setpoint, not
   * at `survivableMax`.
   *
   * The row used to spawn at `survivableMax` (315 K, +5 K), and 315 K is
   * **heat STROKE**. Clinical hyperthermia is a core above ~38.3 °C, so
   * the shipped constant named the condition at the wrong temperature —
   * a player who knows physiology would have been surprised *wrongly*.
   *
   * ⭐ Keying it to the setpoint also separates two facts an author
   * should be able to write independently: "when does this species get
   * sick" and "when does it die". Keyed to `survivableMax`, tuning
   * survivability silently moved a different condition's onset.
   * The lethal dwell still reads `survivableMax`.
   */
  HYPERTHERMIA_ONSET_K: 2.5,
  /**
   * ⭐ The cold edge's NEAR line for an ectotherm (organism-biology D9):
   * `sluggish` below `setpoint − SLUGGISH_ONSET_K`, before torpor at
   * `survivableMin` — the hot edge's shape (an onset, then the far line).
   * A chilled trout is slow before it is still.
   */
  SLUGGISH_ONSET_K: 6,
  /** Wet-bulb temperature (K) above which sweat can't shed heat (~35 °C). */
  WET_BULB_CEILING_K: 308,
  /**
   * ⭐ The heat budget's physiology (cast-in-winter D1). One met — a seated
   * body at rest — is 58.2 W per m² of skin (the unit's definition).
   */
  MET_W_PER_M2: 58.2,
  /**
   * ISO 11079's neutral skin temperature, `35.7 °C − 0.0285 · M` (M in
   * W/m²): the coldest a body lets its skin run before it shivers, and
   * lower the harder it works.
   */
  NEUTRAL_SKIN_K: 308.85,
  NEUTRAL_SKIN_PER_W_M2: 0.0285,
  /** The air film's still-air convection floor, W/m²K (ASHRAE: `8.3·v^0.6`, floor 3.1). */
  CONVECTIVE_FLOOR_W_M2K: 3.1,
  /** The linear radiative coefficient between skin and surroundings, W/m²K. */
  RADIATIVE_W_M2K: 4.7,
  /**
   * How much of the wind chill a fully close-woven, dry OUTER layer
   * removes (`0..1`). Not the whole of it: a coat is not a wall, and a
   * hard enough wind still finds you.
   */
  WINDPROOF_WEIGHT: 0.9,
  /** Lethal dwell (game-seconds) before hypo/hyperthermia kills. */
  THERMAL_LETHAL_SEC: 3 * 3600,
  /** Hysteresis: clear a thermal condition once core re-enters this margin (K). */
  CONDITION_CLEAR_MARGIN_K: 2,

  /**
   * Dying window (game-seconds) for hypo/hyperthermia: half a game hour.
   * Long on purpose: a body lost to cold is the classic case where someone
   * can still reach you.
   */
  DYING_WINDOW_SEC: 1800,
} as const;

/** Atmosphere medium tags a `barrier` override may carry. */
const KNOWN_MEDIA = new Set(["air", "water", "vacuum"]);

/**
 * The inner-host surface a Thermal object composes over — mass (the
 * `C` term) + containment (resolving the surrounding scope's ambient).
 * The `MetabolicHost` intersection-cast idiom: proxy dispatch routes
 * each call to the right inner implementation at runtime.
 */
type ThermalHost = Stuff & Tangible & Containable;

export interface Thermal {
  reconcilePhase(): void;
  /**
   * ⭐ The held liquor was stirred (matter-model-overlaps D14): a liquor
   * holding more than it can keep is started (`payload.nucleated`) and the
   * phase pass runs, so the crop sets now. Returns whether anything started.
   */
  noteAgitated(): boolean;
  /**
   * ⭐ How far the held liquor is past saturation — held/solubility at its
   * temperature — and whether anything has started it (stirred, seeded, on
   * a drying edge, or past its metastable ratio); `null` when it is not a
   * crystallizing solution, or too impure ever to grain.
   */
  supersaturation(): { ratio: number; started: boolean } | null;
  /** When a mould's spent liquor is through running out (D13), or `0`. */
  getLiquorWakeAtS(): number;
  /** Set (or clear, `0`) that moment, and arm its wake. */
  setLiquorWakeAtS(value: number): void;
  /**
   * When this body, lying in a lit chamber hotter than its material's
   * `vaporizesAboveK`, reaches that heat and goes to vapor (D16), or `0`.
   */
  getVaporWakeAtS(): number;
  /** Set (or clear, `0`) that moment, and arm its wake. */
  setVaporWakeAtS(value: number): void;
  reachableHeatK(): number;
  /**
   * The hottest lit burner in reach, or `null` — the fire, not its heat. With
   * a band, the hottest that sits in it when one does: what a cook works at.
   */
  reachableHeatSource(band?: { fromK: number; toK: number }): (Stuff & Burner) | null;
  /** The lit furnace this body is in or on, or `null` (sugar D2). */
  heatSource(): (Stuff & Burner) | null;
  /**
   * ⭐ This body's kinetic record — how far each change its material
   * undergoes has gone, and the heat history a firing reads — or `null`
   * when it has none: a body whose material declares no `kinetics` never
   * keeps one.
   */
  getKineticRecord(): Readonly<KineticRecordData> | null;
  /** `fire` stamps who held the firing — an unwatched rung credits them. */
  stampFiredBy(identity: string): void;
  /** The Disciplines this body's rungs have earned, handed over once. */
  drainKineticCredits(): string[];
  /**
   * How far change `key` has gone, `0..1` — reconciles on read; `0` when the
   * material has no such change.
   */
  getKineticExtent(key: string): number;
  /** Each change's words at its current extent, with the senses they are read through. */
  kineticPhrases(): { key: string; phrase: string; senses?: readonly string[] }[];
  /** Reconcile every change to now (and start a point curve's clock on its first read). */
  reconcileKinetics(): void;
  /** Set a change's extent outright — the mint, and the test seam. */
  setKineticExtent(key: string, value: number): void;
  /**
   * ⭐ Part-converted: a change with a ladder has begun and reached no rung
   * — *burnt to the skin and raw at the heart*.
   */
  isPartConverted(): boolean;
  /**
   * ⭐ How far evaporation pulls this body below its air, K (ceramics M8):
   * `wetness × (T_air − T_wetbulb) × thermal.evaporation.efficiency`. Air
   * only — `0` immersed, in a fire, in a cold box, or dry.
   */
  evaporativeDepressionK(airK: number): number;
  /** A cast continues the kinetic record of the piece it was poured from. */
  adoptKineticRecord(record: Readonly<KineticRecordData>): void;
  /**
   * Resolves when every cast a rung handed a mould has been minted — so a
   * firing's end can say what came out of it.
   */
  settleKinetics(): Promise<void>;
  /** Stamped temperature T0 (raw K) — the decomposed scalar. */
  stampedTemperatureK: number;
  /** Game-time (seconds) of the last reconcile / re-stamp; 0 = unseeded. */
  thermalClockStamp: number;
  /** Cached resolved ambient (raw K) the object is drifting toward. */
  lastAmbientK: number;
  /** Medium-tag override (`'air'`/`'water'`/`'vacuum'`); null = default. */
  barrier: string | null;

  setStampedTemperatureK(value: number): void;
  setThermalClockStamp(value: number): void;
  setLastAmbientK(value: number): void;
  setBarrier(value: string | null): void;
  getBarrier(): string | null;

  /** The lazy temperature read (SYNC) — reconcile-on-read against game-time. */
  getTemperature(): Quantity<"K">;
  /**
   * ⭐ Heat capacity `C = m·c` (J/K) — how much energy this thing takes to
   * move one kelvin. The public read of the protected
   * `thermalCapacity()`, added so a caller that needs to know *"what will
   * removing Q joules do to this?"* can ask rather than guess.
   *
   * First consumer: the heat-pump cost model, which prices a cooling
   * working by the temperature LIFT it works across — and cannot know
   * the lift without knowing where the target ends up.
   */
  thermalCapacityJPerK(): number;
  /** Exterior temperature — ≈ ambient for an insulated object, ≈ core for a bare one. */
  getSurfaceTemperature(): Quantity<"K">;
  /** Held-fluid temperature (vessels) — the object's own temperature in v1. */
  getContentsTemperature(): Quantity<"K">;
  /** Set the fluid temperature directly + re-anchor (bulk coupling). */
  setContentsTemperature(k: number): void;
  /**
   * ⭐ A pour lands: mix its heat with the vessel's — the incoming matter's
   * `m·c` at its temperature against what the vessel already holds AND its
   * own body (`mass × specific heat`), settling to the energy-weighted
   * temperature. Call BEFORE the litres land.
   */
  mixPour(litres: number, material: Material, temperatureK: number, how?: 'poured' | 'ladled'): void;
  /** Deposit `joules` of heat, raising temperature by ΔT = Q / C + re-anchor. */
  depositHeat(joules: number): void;
  /** Time constant τ = R·C. */
  getTau(): Quantity<"s">;
  /** Lazy reconcile — drift the stamped temperature over elapsed game-time. */
  reconcileThermal(): void;
  /**
   * ⭐ Bring it to now, and wait for whatever set in it to stand. A pool that sets
   * is empty at once and its lump is a moment behind, so whoever reads
   * a crock for what it HOLDS asks this first.
   */
  settled(): Promise<void>;
  /** Resolve fresh ambient, freeze current T under the old ambient, re-stamp. */
  restamp(): Promise<void>;
  /**
   * ⭐ It is about to be taken off the fire or out of the cold that holds it:
   * the heat it had there is read now. The curve is drawn from where a thing
   * stands, so once it is moved nothing knows it was ever on the fire.
   */
  settleBeforeMove(): void;
  /**
   * ⭐ **This body's temperature over `[fromS, toS]`, as a trajectory** —
   * reconstructed from the body's breakpoint ring (a {@link TemperatureTrajectory}
   * publisher). A gauge on this body (freshness, dose, contamination)
   * integrates over this instead of sampling the endpoint, so a body that
   * warmed and re-cooled during an unobserved gap is spoiled correctly.
   * Brings the body current first (records a breakpoint at `now`).
   */
  temperatureTrajectory(fromS: number, toS: number): Piecewise;
}

/**
 * ⭐ A thing whose temperature has a reconstructible past. Both a body
 * ({@link ThermalMixin}) and a scope's air (`AtmosphericMixin`) implement
 * it; a dependent gauge asks its publisher for the window and integrates.
 */
export interface TemperatureTrajectory {
  temperatureTrajectory(fromS: number, toS: number): Piecewise;
}

/**
 * ⭐ **What HOLDS this body** — one step, and only one.
 *
 * The body's enclosing placement host when it sits under a member that
 * encloses (a compartment with its own air), otherwise its container.
 * A body that is not `Containable` at all has no scope.
 *
 * ⚠⚠ **This is a different question from {@link airScopeOf}, and the
 * paragraph between them is the whole of the distinction:**
 *
 *  - *what holds you* — the immediate holder, used by
 *    {@link enclosingCoolbox}, because what you are IN outranks the room
 *    and an icebox two hops away is not holding you;
 *  - *what air reaches you* — the nearest scope outward that has any,
 *    used by both ambient paths, because a loaf in a bag is in the room's
 *    air and a bag has none.
 *
 * They were one function until the base-class narrowing build, when they
 * had to stop being: before it a bag WAS atmospheric (every `Vessel`
 * was), so one step always landed on something with air — it just had no
 * envelope, which is why a bagged loaf's ambient never moved. After it a
 * bag is honestly transparent, and the walk is what finds the air.
 */
function ambientScopeOf(host: Stuff): Stuff | null {
  if (!MixinApi.isContainable(host)) return null;
  return host.getEnclosingScope();
}

/**
 * ⚠⚠ Matches the `CONTAINMENT_DEPTH_CAP` the biome chain
 * (`BiomeLogic`), the address walk (`AddressLogic`) and the zone walk
 * (`ZoneLogic`) each declare privately at 32. Declared here for the same
 * reason they do: nothing is exported across those tiers, and a shared
 * constant would be an import that crosses one.
 */
const AIR_SCOPE_DEPTH_CAP = 32;

/**
 * ⭐⭐ **What AIR reaches this body** — the nearest enclosing scope
 * outward that has any.
 *
 * A perishable in a bag was frozen at whatever ambient it was stamped
 * with when it went in: a bag has no envelope, so the pull side returned
 * without updating and the push side asked the bag for a temperature it
 * could only answer from the raw biome. Carry a loaf from a cold street
 * into a warm bakery and it stayed street-cold indefinitely, and nothing
 * in the game said so.
 *
 * ⚠⚠ **One step outward would not have fixed it.** A worn bag's
 * container is the WEARER — a `Creature` is a `Container` — so
 * bag → carrier → room is two hops, and the carrier has no air either.
 * The case the repair exists for is a bag on somebody's back.
 *
 * So this walks, under the same depth cap and the same discipline the
 * biome chain already uses for every other atmospheric value: step
 * outward through `getEnclosingScope()` until something is
 * `Atmospheric`, or until there is nothing left to step to. It is not a
 * new mechanism; it is the chain's existing walk applied to the
 * envelope.
 *
 * Both ambient paths call it — the pull side
 * (`refreshAmbientFromEnvelope`) and the push side (`restamp`) — because
 * the day they disagree is the day a box keeps its cold in one path and
 * not the other.
 *
 * ⭐ A documented limit: **the holder read stays immediate**. A loaf in a
 * bag inside a shut icebox reads the ROOM, not the cold, because
 * {@link enclosingCoolbox} asks what holds you and a bag is what holds
 * it. Asserted in the tests so the limit is visible rather than hidden.
 */
/** At most this many weather samples across one reconcile's gap (#139). */
const OPEN_SKY_STRETCHES = 240;

function airScopeOf(host: Stuff): (Stuff & Atmospheric) | null {
  let cursor = ambientScopeOf(host);
  for (let depth = 0; cursor !== null && depth < AIR_SCOPE_DEPTH_CAP; depth++) {
    if (MixinApi.isAtmospheric(cursor)) return cursor;
    if (!MixinApi.isContainable(cursor)) return null;
    cursor = cursor.getEnclosingScope();
  }
  return null;
}

/**
 * ⭐ **A body relaxing toward a MOVING ambient** — the closed-form the
 * trajectory primitive needs where `Decay.toward` (constant target) no
 * longer suffices. Over one ambient stretch the ambient itself is a single
 * exponential `A(s) = A∞ + (A0 − A∞)e^{−s/τa}`, and the body's response to
 * it is the two-exponential solution of `dT/dt = (A(t) − T)/τb`:
 *
 *   T(t) = A∞ + (T0 − A∞)e^{−t/τb}
 *             + (A0 − A∞)·[τa/(τa − τb)]·(e^{−t/τa} − e^{−t/τb})
 *
 * Exact per stretch. Degenerate cases: a massless body (`τb ≤ 0`) lands on
 * the ambient's end value; a constant ambient (`τa ≤ 0`) is plain
 * `Decay.toward`; and the `τa ≈ τb` resonance takes the limit form
 * `(A0 − A∞)·(t/τb)·e^{−t/τb}`.
 */
function driftTowardMoving(
  t0: number,
  a0: number,
  aInf: number,
  tauA: number,
  tauB: number,
  dt: number,
): number {
  if (!(dt > 0)) return t0;
  if (!(tauB > 0)) {
    // Massless — lands on the ambient's own end value.
    return tauA > 0 ? Decay.toward(a0, aInf, dt, tauA) : aInf;
  }
  if (!(tauA > 0)) {
    // Constant ambient at aInf.
    return Decay.toward(t0, aInf, dt, tauB);
  }
  const eB = Math.exp(-dt / tauB);
  const settled = aInf + (t0 - aInf) * eB;
  if (Math.abs(tauA - tauB) < 1e-9) {
    // Resonance limit τa → τb.
    return settled + (a0 - aInf) * (dt / tauB) * eB;
  }
  const eA = Math.exp(-dt / tauA);
  return settled + (a0 - aInf) * (tauA / (tauA - tauB)) * (eA - eB);
}

/**
 * The shut `Coolbox` holding this body, or null: the nearest one outward, so a
 * thing in a jug in the icebox is in the icebox (food-and-drink W9: a cream that
 * set in its jug sat in the cold and warmed to the kitchen). It stops at the
 * first thing with air of its own, and at a holder with something poured in it,
 * whose heat is the bath's to say.
 *
 * ⚠⚠ Called from `effectiveR`, which runs on every reconcile of every
 * Thermal body in the game, so it must fail fast: the `isCoolbox` test
 * on the scope is the first real work, and for a body standing in a
 * room it is two mixin lookups that answer no.
 */
function enclosingCoolbox(host: Stuff): (Stuff & Coolbox & Thermal) | null {
  let scope = ambientScopeOf(host);
  for (let depth = 0; scope !== null && depth < AIR_SCOPE_DEPTH_CAP; depth++) {
    if (MixinApi.isCoolbox(scope)) return scope.isHoldingCold() ? scope : null;
    if (MixinApi.isAtmospheric(scope) || !MixinApi.isContainable(scope)) return null;
    if (MixinApi.isBulkable(scope) && scope.hasInteriorBulk() && scope.getBulkAmount('interior').rawValue() > 0) return null;
    scope = ambientScopeOf(scope);
  }
  return null;
}

/**
 * ⭐ **The vessel this body lies in**, or null — the second holder rung
 * (silk W4, food-and-drink W13a): a solid in a vessel made to hold a pour is at
 * the vessel's temperature, not the room's air. Under a bath that is the
 * bath's: a bolt of raw silk in a copper of simmering water, a wheel in brine,
 * a fish in a keepnet. In a dry one it is the vessel's own: a steak in a
 * skillet on the fire cooks, and burns if nobody takes it off. Off the
 * fire the pan cools, and what is in it with it.
 *
 * ⚠ Immediate holder only: a bag is no vessel for a pour, so a loaf in a bag is
 * still in the room's air. Fails fast for a body in a room — one
 * `isBulkable` lookup that answers no.
 */
function vesselAround(host: Stuff): (Stuff & Thermal) | null {
  const scope = ambientScopeOf(host);
  if (scope === null) return null;
  if (!MixinApi.isBulkable(scope) || !MixinApi.isThermal(scope)) return null;
  if (!MixinApi.isContainer(scope)) return null;
  return scope.hasInteriorBulk() ? scope : null;
}

function assertFiniteNonNeg(value: number, what: string): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new RangeError(
      `${what}: expected a finite number >= 0, got ${String(value)}`,
    );
  }
}

// mixin-order: outside RespirationMixin -- onMoved: this layer wraps the inner one's
// mixin-order: outside VitalsMixin -- rebaseClocks: this layer wraps the inner one's
export function ThermalMixin<TBase extends MixinConstructor>(Base: TBase) {
  // Declared-then-returned (the Meltable shape) so method decorators are
  // legal — a class EXPRESSION cannot carry them.
  class ThermalMixin extends Base implements Thermal {
    static _mixinName = "ThermalMixin";

    /** ⭐ `look` reads each kinetic change in words (staling, inversion). */
    static markupAugmenters: MarkupAugmenter[] = [kineticAugmenter];

    static fieldMeta: FieldMeta = {
      // ⭐ **Authorable since the placement build (D24), and the drive is
      // what asked for it.** A SPACE could always author its own
      // temperature (`Atmospheric._temperature` — the 279 K cold store);
      // a BODY could not, so a row that ships a block of ice minted one
      // at room temperature, which is not ice. It read as warm, it
      // satisfied no cold-storage check, and it began melting the
      // instant it existed. Every other route to a cold body is a
      // history the world has to play out (a freeze, a quench), and an
      // authored object has no history.
      //
      // ⚠ Authored, not overriding: this seeds the body's temperature
      // and the reconcile takes it from there — an authored 268 K block
      // in a 293 K room warms exactly as it should. Content that wants
      // a thing to STAY at a temperature authors the space, not this.
      stampedTemperatureK: {
        persistent: true,
        runtimeState: true,
        authorable: true,
      },
      thermalClockStamp: { persistent: true, runtimeState: true, clock: 's' },
      lastAmbientK: { persistent: true, runtimeState: true },
      barrier: { persistent: true, authorable: true },
      // ⭐ The body's own temperature breakpoint ring — a bounded history
      // so a gauge reading at its own stamp can reconstruct the body's
      // curve across an unobserved gap. Runtime state like the scalar
      // thermal fields: a reboot loses the history (the plan's F2), which
      // is acceptable — the next read re-seeds a flat segment.
      thermalLog: { persistent: true, runtimeState: true },
      // ⭐ The kinetic record: how far each change its material undergoes
      // has gone — a firing's heat-work, a loaf's staling. `null` until its
      // material declares a change — a plate on a shelf never keeps one.
      kineticRecord: { persistent: true, runtimeState: true },
      coatsCheckedS: { persistent: true, runtimeState: true, clock: 's' },
      shockCheckedS: { persistent: true, runtimeState: true, clock: 's' },
      // ⭐ The spent liquor's drain is through (D13) — re-armed on restore.
      liquorWakeAtS: { persistent: true, runtimeState: true, clock: 's' },
      // ⭐ A volatile body in a lit chamber goes to vapor on time (D16) —
      // re-armed on restore.
      vaporWakeAtS: { persistent: true, runtimeState: true, clock: 's' },
    };

    /**
     * ⭐ Game-seconds the spent liquor in this mould has run out (D13), or
     * `0`. Persisted and re-armed by {@link setLiquorWakeAtS}, so a restart
     * mid-drain empties the cone on time with nobody reading it.
     */
    public liquorWakeAtS = 0;
    /** The live wake — transient, re-armed by the setter. */
    private _liquorWake: ClockHandle | null = null;

    public getLiquorWakeAtS(): number {
      return this.liquorWakeAtS;
    }

    /** Set (or clear, `0`) when the spent liquor is through, and arm it. */
    public setLiquorWakeAtS(value: number): void {
      this._liquorWake?.cancel();
      this._liquorWake = null;
      this.liquorWakeAtS = Number.isFinite(value) && value > 0 ? value : 0;
      if (this.liquorWakeAtS === 0) return;
      this._liquorWake = WorldClockApi.at(
        Quantity.of(this.liquorWakeAtS, 's'),
        () => {
          this._liquorWake = null;
          // A wake on a body destroyed since it was armed does nothing (the
          // leak wake's rule — not host-bound).
          if ((this as unknown as Stuff).isDestroyed()) return;
          this.liquorWakeAtS = 0;
          this.reconcilePhase();
        },
        { tag: 'liquor-drain' },
      );
    }

    /**
     * ⭐ Game-seconds this body reaches its material's `vaporizesAboveK` in
     * the lit chamber it lies in (D16), or `0`. Persisted and re-armed by
     * {@link setVaporWakeAtS}: salt thrown into a kiln goes to vapor when it
     * gets hot, not when somebody next reads it (found by the drive — the
     * salt lay in a kiln at 1560 K for six hours, unread, and never fumed).
     */
    public vaporWakeAtS = 0;
    /** The live wake — transient, re-armed by the setter. */
    private _vaporWake: ClockHandle | null = null;

    public getVaporWakeAtS(): number {
      return this.vaporWakeAtS;
    }

    public setVaporWakeAtS(value: number): void {
      this._vaporWake?.cancel();
      this._vaporWake = null;
      this.vaporWakeAtS = Number.isFinite(value) && value > 0 ? value : 0;
      if (this.vaporWakeAtS === 0) return;
      this._vaporWake = WorldClockApi.at(
        Quantity.of(this.vaporWakeAtS, 's'),
        () => {
          this._vaporWake = null;
          // Not host-bound (the leak wake's rule): a body gone since does nothing.
          if ((this as unknown as Stuff).isDestroyed()) return;
          this.vaporWakeAtS = 0;
          // The read IS the act: it reconciles the body to now, and a body
          // past its point in a lit chamber vaporizes there.
          this.getTemperature();
        },
        { tag: 'vaporize' },
      );
    }

    /**
     * See {@link Thermal.noteAgitated}. ⚠ Ungated: a stir's completion runs
     * on the scheduler (a root frame), where a `FromMixin` gate never finds
     * its caller; and all it can do is start a liquor that is already past
     * saturation.
     */
    public noteAgitated(): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isBulkable(self) || !self.hasInteriorBulk()) return false;
      // ⭐ A cream worked while it sets (food-and-drink D37): the dasher breaks
      // the crystals as they form. Too early, and it does nothing for the grain.
      const held = self.getBulkPayload('interior');
      const mat = self.getBulkMaterial('interior');
      if (
        mat !== null && MixinApi.hasFusion(mat) && MixinApi.hasEdibility(mat) &&
        this.getTemperature().rawValue() <= mat.meltsAtK(held?.makeup ?? []) + SETTING_SLACK_K
      ) {
        self.setBulkPayload('interior', { ...(self.getBulkPayload('interior') ?? {}), nucleated: true });
      }
      const over = this.supersaturation();
      if (over === null || !(over.ratio > 1 + 1e-9)) return false;
      self.setBulkPayload('interior', { ...(self.getBulkPayload('interior') ?? {}), nucleated: true });
      this.reconcilePhase();
      return true;
    }

    public supersaturation(): { ratio: number; started: boolean } | null {
      const self = this as unknown as Stuff;
      if (!MixinApi.isBulkable(self) || !self.hasInteriorBulk()) return null;
      const mat = self.getBulkMaterial('interior');
      if (!mat || !MixinApi.hasSolution(mat) || !(self.getBulkAmount('interior').rawValue() > 0)) return null;
      const temp = this.getTemperature().rawValue();
      const hold = holdOf(self as Stuff & Bulkable & Thermal, 'interior', mat, temp);
      if (hold === null) return null;
      // Too impure to grain at all: it is not holding anything back.
      const purity = self.getBulkPayload('interior')?.purity ?? mat.getPurity();
      if (purity < mat.getMinCrystalPurity() - 1e-9) return null;
      const terms = nucleationOf(self as Stuff & Bulkable & Thermal, 'interior', mat, hold, false);
      return { ratio: hold.held / hold.solubility, started: terms.started };
    }

    /** See {@link Thermal.getKineticRecord}. */
    public kineticRecord: KineticRecordData | null = null;

    /**
     * The restore door for the kinetic record (load-on-use W8): the material
     * the good WAS when its record began keeps running its changes, so it
     * loads with the good.
     */
    public setKineticRecord(value: KineticRecordData | null): Promise<void> | undefined {
      this.kineticRecord = value ?? null;
      return MaterialApi.materials().ensureCited([this.kineticRecord?.origin]);
    }

    /** Game-second the coats were last looked at for a fuse (runtime). */
    public coatsCheckedS = 0;

    /** Game-second the heating was last judged for a shock (runtime). */
    public shockCheckedS = 0;

    /**
     * Reentry guard for the kinetic pass (the phase pass's precedent):
     * applying a rung reads the body, which reconciles it. TypeScript
     * `private` for the proxy reason above. Transient.
     */
    private _kineticsReconciling = false;

    public stampedTemperatureK: number = THERMAL_DEFAULTS.DEFAULT_TEMPERATURE_K;
    public thermalClockStamp = 0;
    public lastAmbientK: number = THERMAL_DEFAULTS.DEFAULT_TEMPERATURE_K;
    public barrier: string | null = null;
    /** The breakpoint ring backing {@link temperatureTrajectory}. */
    /** ⭐ The temperature log's breakpoints move by the time away (cast-in-winter D7). */
    public rebaseClocks(deltaS: number): void {
      const sup = (Base.prototype as { rebaseClocks?: (d: number) => void }).rebaseClocks;
      if (typeof sup === 'function') sup.call(this, deltaS);
      for (const b of this.thermalLog) b.atS += deltaS;
    }

    public thermalLog: Breakpoint[] = [];

    /**
     * Reentry guard for the reconcile. Case-1 per the CLAUDE.md hard
     * constraint: a TypeScript `private` flag (the call-security proxy
     * makes `#` unreachable from proxy-dispatched methods). Transient.
     */
    private _thermalReconciling = false;
    /** The drift the last reconcile integrated, until a phase pass consumes it (transient). */
    private _lastDrift: { seconds: number; tauS: number } | null = null;

    /**
     * Reentry guard for the PHASE pass that ends a reconcile. ⚠ The phase
     * pass reads the temperature (`getTemperature` → `reconcileThermal`)
     * after `_thermalReconciling` has been released, and on a scaled
     * real-time clock a few game-milliseconds pass between the outer read
     * and the inner one — so without this every nested read integrated
     * again and called the phase pass again, recursing until the stack
     * blew (the climate drive, under load, on a blood unit in a cold
     * camp). Same constraint as above: TypeScript `private`. Transient.
     */
    private _phaseReconciling = false;
    /**
     * When the phase pass last looked (game seconds) — where a pot that is
     * found boiling starts its boil clock (sugar D2). Transient: after a
     * restart it is seeded from the persisted thermal stamp on the first
     * reconcile, which is the last moment anything knew the body's state.
     */
    private _phaseCheckedS: number | null = null;

    /**
     * This host, typed for the sibling-mixin members the call-security
     * proxy resolves at runtime. The cast is **load-bearing, not
     * cosmetic**: siblings like `Containable` are composed *outer* of
     * this mixin on some stacks (the `Creature` body wraps `Container`/
     * `Containable` around `Thermal`), so they are not in the static
     * `Base` type — only the runtime proxy unifies them. Centralised here
     * so the assertion lives in exactly one place instead of per method.
     */
    private get thermalHost(): ThermalHost {
      return this as unknown as ThermalHost;
    }

    // ---------- setters (invariants on the setter) ----------

    public setStampedTemperatureK(value: number): void {
      assertFiniteNonNeg(value, "ThermalMixin.setStampedTemperatureK");
      this.stampedTemperatureK = value;
    }
    public setThermalClockStamp(value: number): void {
      assertFiniteNonNeg(value, "ThermalMixin.setThermalClockStamp");
      this.thermalClockStamp = value;
    }
    public setLastAmbientK(value: number): void {
      assertFiniteNonNeg(value, "ThermalMixin.setLastAmbientK");
      this.lastAmbientK = value;
    }
    public setBarrier(value: string | null): void {
      if (value !== null && !KNOWN_MEDIA.has(value)) {
        throw new RangeError(
          `ThermalMixin.setBarrier: unknown medium '${value}' ` +
            `(known: air, water, vacuum, or null)`,
        );
      }
      this.barrier = value;
    }
    public getBarrier(): string | null {
      return this.barrier;
    }

    // ---------- the lazy reads (SYNC) ----------

    /** The closed-form cooling step, read lazily (Newton's law of cooling 1.1, bound). */
    @law(LawClause.NewtonCooling)
    public getTemperature(): Quantity<"K"> {
      // ⭐ Inside the room's reading (crowded-rooms D9) nothing is stamped:
      // the body answers off its banked curve, read forward — a cooling pot
      // still smells cooler, and nothing about it has changed.
      if (ExecutionContextApi.worldHeldStill) {
        return Quantity.of(this.forwardTemperatureK(), "K");
      }
      if (!this._thermalReconciling) this.reconcileThermal();
      return Quantity.of(this.stampedTemperatureK, "K");
    }

    /**
     * The banked temperature carried forward to now along the last
     * reconcile's forward segment (toward the ambient it last saw), without
     * stamping anything.
     */
    private forwardTemperatureK(): number {
      const nowS = this.thermalNowSeconds();
      const T = this.stampedTemperatureK;
      if (nowS === null || this.isThermallyUntouched()) return T;
      const dt = nowS - this.thermalClockStamp;
      const tau = this._lastDrift?.tauS ?? this.getTau().rawValue();
      if (!(dt > 0) || !(tau > 0)) return T;
      return Decay.toward(T, this.lastAmbientK, dt, tau);
    }

    public getSurfaceTemperature(): Quantity<"K"> {
      const core = this.getTemperature().rawValue();
      const ambient = this.lastAmbientK;
      const k = this.mediumConductivity();
      // Exposure → 1 for a bare air-exposed object, → 0 for a shut flask
      // (a vacuum barrier) whose exterior reads ~ambient.
      const exposure = k / (k + THERMAL_DEFAULTS.SURFACE_EXPOSURE_K);
      return Quantity.of(ambient + (core - ambient) * exposure, "K");
    }

    public getContentsTemperature(): Quantity<"K"> {
      // A vessel whose Thermal IS its contents — the held-fluid
      // temperature is the object's own temperature in v1.
      return this.getTemperature();
    }

    // ---------- τ = R·C ----------

    public getTau(): Quantity<"s"> {
      return Quantity.of(this.effectiveR() * this.thermalCapacity(), "s");
    }

    /**
     * Heat capacity `C = mass × specificHeat` (J/K). For a vessel whose
     * Thermal IS its contents (`Bulkable` interior with fluid), `C` is the
     * held fluid's PLUS the vessel's own body — more contents → larger `C`
     * → slower cooling, free (a full thermos holds heat longer than a
     * near-empty one), and a near-empty pot is still a pot. The host's own
     * mass × material alone when empty / not a vessel.
     */
    public thermalCapacityJPerK(): number {
      return this.thermalCapacity();
    }

    protected thermalCapacity(): number {
      // `isBulkable` narrows the host in place for the contents path.
      // ⭐⭐ A vessel's heat capacity is its contents AND its own body (the
      // matter-model-overlaps drive, step 2): with the body uncounted, a
      // curing pot holding the first drip of molasses had the heat capacity
      // of the drip — a τ of a fraction of a second, so its first
      // reconcile stepped it toward the room at thousands of kelvin a second
      // and `reconcileShock` cracked a glazed pot that had not moved a
      // degree. The same reason `mixPour` counts the body.
      const self = this.thermalHost;
      const held = MixinApi.isBulkable(self) && self.hasInteriorBulk() ? this.contentsCapacity(self) : 0;
      return held + this.bodyCapacity();
    }

    /** Heat capacity (J/K) of a vessel's interior fluid, or 0 if empty. */
    protected contentsCapacity(vessel: Bulkable): number {
      const litres = vessel.getBulkAmount("interior").rawValue();
      const mat = vessel.getBulkMaterial("interior");
      if (litres <= 0 || mat === null) return 0;
      const massKg = (litres / 1000) * mat.getDensity().rawValue();
      let c = mat.getSpecificHeat().rawValue();
      if (c <= 0) c = THERMAL_DEFAULTS.DEFAULT_SPECIFIC_HEAT;
      return massKg * c;
    }

    /**
     * Set the fluid temperature directly and re-anchor the drift clock
     * — the bulk-coupling primitive (refill to incoming, calorimetric
     * mix blend, pour-preserve-at-reduced-C). Freezes the current
     * temperature to now under the existing ambient first, then adopts
     * the supplied value and restarts drift from it.
     */
    public setContentsTemperature(k: number): void {
      assertFiniteNonNeg(k, "ThermalMixin.setContentsTemperature");
      if (!this._thermalReconciling) this.reconcileThermal();
      // ⭐ A step is a shock (ceramics D9): boiling water poured into a
      // cold glazed mug. The plateau's own clamps are a few kelvin.
      const step = Math.abs(k - this.stampedTemperatureK);
      const body = this as unknown as Stuff;
      if (step > 5 && MixinApi.isIntegrity(body)) body.sufferThermalShock(step, 0);
      this.adoptTemperature(k);
    }

    /** Take `k` as the temperature from now on. */
    private adoptTemperature(k: number): void {
      this.stampedTemperatureK = k;
      const nowS = this.thermalNowSeconds();
      if (nowS !== null) this.thermalClockStamp = nowS;
    }

    /**
     * ⭐⭐ The calorimetric pour (matter-model-overlaps drive, step 2). A
     * drip of molasses into an empty curing pot used to set the pot to the
     * molasses' temperature outright — the pot's own clay was not counted,
     * so a few grams a few kelvin off were a full temperature step, and a
     * glazed pot cracked on every drip. Now the vessel's BODY counts: the
     * incoming `m·c` mixes with what is already held plus the wall's own
     * `mass × specificHeat`, and everything settles at
     *
     * ```
     * T = (C_in·T_in + (C_held + C_wall)·T_vessel) / (C_in + C_held + C_wall)
     * ```
     *
     * — so a drip barely moves a heavy pot, a kettle of boiling water still
     * shocks a cold mug (ceramics D9), and a cold mould CHILLS the metal
     * poured into it, as a founder's unheated mould does. The step the
     * wall feels is the step to that mixed temperature. Must run BEFORE the
     * litres land (`C_held` is the pre-pour contents).
     *
     * ⭐ Food is `ladled`, not poured: a spoonful at a time warms the wall as
     * it goes, so a hot stew settles at the same temperature and cracks no bowl.
     */
    public mixPour(
      litres: number,
      material: Material,
      temperatureK: number,
      how: 'poured' | 'ladled' = 'poured',
    ): void {
      assertFiniteNonNeg(temperatureK, "ThermalMixin.mixPour");
      if (!(litres > 0)) return;
      if (!this._thermalReconciling) this.reconcileThermal();
      let c = material.getSpecificHeat().rawValue();
      if (c <= 0) c = THERMAL_DEFAULTS.DEFAULT_SPECIFIC_HEAT;
      const incoming = (litres / 1000) * material.getDensity().rawValue() * c;
      const self = this.thermalHost;
      const held =
        MixinApi.isBulkable(self) && self.hasInteriorBulk() ? this.contentsCapacity(self) : 0;
      const resident = held + this.bodyCapacity();
      const total = incoming + resident;
      const mixedK =
        total > 0
          ? (incoming * temperatureK + resident * this.stampedTemperatureK) / total
          : temperatureK;
      if (how === 'ladled') this.adoptTemperature(mixedK);
      else this.setContentsTemperature(mixedK);
    }

    /** The vessel's own body — `mass × specificHeat` (J/K), its contents aside. */
    protected bodyCapacity(): number {
      const self = this.thermalHost;
      // A host with no matter of its own (no `Tangible`) has no body to count.
      if (!MixinApi.isTangible(self)) return 0;
      const massKg = self.getMass().rawValue();
      const mat = self.getMaterial();
      let c = mat ? mat.getSpecificHeat().rawValue() : 0;
      if (c <= 0) c = THERMAL_DEFAULTS.DEFAULT_SPECIFIC_HEAT;
      return massKg * c;
    }

    /**
     * Deposit `joules` of heat into the object, raising its temperature by
     * `ΔT = Q / C` (C = heat capacity, `mass × specificHeat`) and re-anchoring
     * the drift clock — the single heat-DELIVERY primitive the sync model
     * lacked (the shipped reconcile only cools *toward* ambient; nothing
     * *added* heat). **Thermal inertia gates it**: the same joules barely move
     * a heavy, high-`C` log but shove a match's flame temperature up sharply,
     * so ignition ("did the delivered heat cross autoignition?") becomes a
     * real, derivable energy balance. Reconciles the pending drift first, then
     * bumps the stamped temperature — the read stays SYNC. A negative `joules`
     * removes heat (a douse); the temperature floors at absolute zero. A host
     * with no heat capacity (massless / material-less) re-equilibrates to
     * ambient instantly, so a deposit is a no-op there.
     */
    @Final
    @Unshadowable
    public depositHeat(joules: number): void {
      if (typeof joules !== "number" || !Number.isFinite(joules)) {
        throw new RangeError(
          `ThermalMixin.depositHeat: expected a finite number, got ${String(joules)}`,
        );
      }
      if (!this._thermalReconciling) this.reconcileThermal();
      const capacity = this.thermalCapacity(); // J/K
      if (capacity > 0) {
        const deltaT = joules / capacity;
        this.stampedTemperatureK = Math.max(0, this.stampedTemperatureK + deltaT);
      }
      const nowS = this.thermalNowSeconds();
      if (nowS !== null) this.thermalClockStamp = nowS;
    }

    /**
     * ⭐ A thing that goes into a liquid-holding vessel starts its bath
     * clock (D8c) — the boil arm credits it from here, never from before
     * it went in.
     */
    public onContainableAdded(thing: Stuff & Containable, from?: Stuff | null): void {
      (Base.prototype as { onContainableAdded?: (t: unknown, f?: unknown) => void }).onContainableAdded?.call(this, thing, from);
      const self = this as unknown as Stuff;
      if (!MixinApi.isSoilable(thing) || !MixinApi.isBulkable(self) || !self.hasInteriorBulk()) return;
      const now = this.thermalNowSeconds();
      if (now !== null) thing.enterBath(now);
    }

    /** …and out of it, the clock stops. */
    public onContainableRemoved(thing: Stuff & Containable, to?: Stuff | null): void {
      (Base.prototype as { onContainableRemoved?: (t: unknown, f?: unknown) => void }).onContainableRemoved?.call(this, thing, to);
      if (MixinApi.isSoilable(thing) && thing.getBathHold() !== null) thing.leaveBath();
    }

    /**
     * Reconcile this object's phase (was the host's `reconcilePhase` —
     * the OO sweep): the solid→liquid latent-heat plateau and the
     * vessel freeze/boil transitions, keyed on real Material
     * properties. Sealed — owns the phase/temperature invariants.
     * Ungated: the callers are physics drivers (Burner, magic heat,
     * casting) — a trusted physical relationship.
     */
    @Final
    @Unshadowable
    public reconcilePhase(): void {
      // ⚠ Reentry-guarded HERE, for every caller: the boil arm reads the
      // body's trajectory (the purification clock), which reconciles the
      // body, which would otherwise run the phase pass again inside this
      // one against stale amounts.
      if (this._phaseReconciling) return;
      this._phaseReconciling = true;
      try {
        // The drift is CONSUMED by the phase pass that reads it — whichever
        // path that pass came by — so it is never banked twice.
        const drift = this._lastDrift;
        this._lastDrift = null;
        const nowS = this.thermalNowSeconds();
        reconcilePhaseImpl(this as unknown as Stuff, {
          nowS,
          horizonS: this.thermalRing().horizonS(),
          drift,
          lastS: this._phaseCheckedS,
        });
        if (nowS !== null) this._phaseCheckedS = nowS;
      } finally {
        this._phaseReconciling = false;
      }
    }

    /**
     * The maximum sustained temperature (K) reachable from where this
     * body stands — the hottest lit `Burner` in its scope (the
     * crafting emergent-reachability principle applied to heat: a
     * smith's control gate is "what's the hottest thing I can
     * reach?"). 0 when nothing hot is in reach. Ungated read.
     * (Homed HERE, not on a maker marker as first sketched: that was
     * augment-gated and players boiling a pot are not staff — but
     * every embodied creature is Thermal.)
     */
    public reachableHeatK(): number {
      return reachableHeatForImpl(this as unknown as Stuff);
    }

    /**
     * ⭐ **The fire itself, not just its temperature.** The hottest lit
     * burner in reach, or `null`.
     *
     * `reachableHeatK` answers a number, which was all a recipe needed
     * while a fire was a number. A fire knows what it is BURNING now, so
     * the thing worked over it can be peated by the peat — and the fuel
     * stops being anonymous the moment anything wants to ask.
     *
     * ⭐ Asked for a `band`, it is the fire that SUITS: green malt is kilned
     * at the kiln, though a still roars across the floor. With none in the
     * band it is the hottest again, and the working takes what that does.
     */
    public reachableHeatSource(
      band?: { fromK: number; toK: number },
    ): (Stuff & Burner) | null {
      return reachableHeatSourceImpl(this as unknown as Stuff, band);
    }

    /** What this body was immersed in at the last restamp, or null (air). */
    private immersedTag: string | null = null;

    /**
     * The dominant series conductivity (`W/(m·K)`): the `barrier`
     * override, else the immersion medium cached at the last restamp,
     * else `air` (the default surrounding medium for a bare Phase-1
     * object). ⭐ Being shut is NOT a barrier here: only a flask is
     * vacuum-insulated, and `Flask` overrides this to say so.
     */
    protected mediumConductivity(): number {
      let tag: string;
      if (this.barrier !== null) {
        tag = this.barrier;
      } else if (this.immersedTag !== null) {
        // In the water: the water's conductivity, cached at the restamp.
        tag = this.immersedTag;
      } else {
        tag = "air";
      }
      try {
        return BiomeApi.conductivityOf(tag).rawValue();
      } catch {
        return BiomeApi.conductivityOf("air").rawValue();
      }
    }

    /**
     * Series heat-exchange resistance `R` (K/W).
     *
     * ⚠⚠ **This runs on every reconcile of every Thermal body in the
     * game** — it is the hottest read in the model. The Coolbox clause
     * below must short-circuit before any other work, and it does: one
     * `isCoolbox` test on the enclosing scope, which for almost
     * everything is a plain room.
     */
    protected effectiveR(): number {
      const D = THERMAL_DEFAULTS;
      const self = this.thermalHost;
      const kMedium = this.mediumConductivity();
      const mat = MixinApi.isTangible(self) ? self.getMaterial() : null;
      const kWall =
        (mat && mat.getThermalConductivity().rawValue()) ||
        D.DEFAULT_WALL_CONDUCTIVITY;
      const rMedium = D.R_GEOMETRY_MEDIUM / Math.max(kMedium, 1e-12);
      const rWall = D.R_GEOMETRY_WALL / Math.max(kWall, 1e-12);
      const r = rMedium + rWall + this.lentInsulationR();
      // ⭐⭐ **A fire has power, not just a temperature** (sugar D2).
      const fireR = this.fireCouplingR();
      if (fireR <= 0) return r;
      // A pot SET ON a fire is in the flame: the flame, not still air, is
      // the medium, so the heat crosses the wall at the fire's delivered
      // watts. A 30 L copper on a hearth warms at the hearth's power.
      const placedOn = this.thermalHost.getPlacement()?.host as unknown as Stuff | undefined;
      if (placedOn !== undefined && placedOn === this.heatSource()) {
        return rWall + this.lentInsulationR() + fireR;
      }
      // A loaf IN an oven sits in the oven's hot air: the slower of the
      // two couplings limits — its own surface, or what the fire delivers.
      return Math.max(r, fireR);
    }

    /**
     * The resistance (K/W) a lit fire's power sets on whatever it heats:
     * `(T_fire − T_room) / P_delivered`, so a cold body takes the fire's
     * delivered watts and no more. `0` with no fire. A constant of the
     * fire, never of the body's own temperature — so the curve is one
     * exponential, and a watched pot heats exactly as an unwatched one.
     */
    private fireCouplingR(): number {
      const source = this.heatSource();
      if (source === null) return 0;
      const powerW = source.deliveredPowerW();
      const spanK =
        source.getHeldTemperatureK() - THERMAL_DEFAULTS.DEFAULT_TEMPERATURE_K;
      if (!(powerW > 0) || !(spanK > 0)) return 0;
      return spanK / powerW;
    }

    /**
     * ⭐ **Seam 2 — the box lends its walls to the thing making the
     * cold.** Extra R this body borrows from a shut `Coolbox` holding
     * it, when this body IS its coldest mass; 0 for everything else,
     * which is everything.
     *
     * Without it the ice would read its own temperature as its ambient
     * (seam 1 would hand it back to itself) and never melt — a box that
     * keeps its cold forever, which is the opposite of the object this
     * build is for. With it, the ice warms toward the ROOM, through the
     * walls, at `(T_room − 273) / (R_ice + insulationR)` — and the
     * `Meltable` plateau turns that leak into hours.
     */
    private lentInsulationR(): number {
      const self = this.thermalHost;
      const holder = enclosingCoolbox(self);
      if (holder === null) return 0;
      const coldest = holder.coldestMass() as unknown as Stuff | null;
      if (coldest === null || coldest.stuffId !== (self as Stuff).stuffId) {
        return 0;
      }
      return holder.getInsulationR();
    }

    // ---------- reconcile-on-read (lazy time drive) ----------

    /**
     * ⭐⭐ **A warming room reaches what is standing in it, with no
     * fan-out.**
     *
     * `lastAmbientK` is a cache, stamped at placement, movement and
     * ambient-shift events. A room whose own temperature drifts
     * continuously has no such event — it is simply different every
     * time you look — so a push model would need the room to restamp
     * everything it contains on a clock, for every room, forever.
     *
     * So this is the PULL side, which `weather.md` already recommends
     * (*"prefer the pull side, as wetness does"*): the moment anything
     * asks this object how warm it is, it asks its container. Three
     * lines, no scheduler, and a loaf in a warming kitchen follows the
     * kitchen without anybody telling it to.
     *
     * ⚠ Skipped when a furnace is holding this object — `heatSourceK`
     * wins, because being IN the fire is not being near it, and the
     * room's air has nothing to say about a workpiece in a forge.
     */
    protected refreshAmbientFromEnvelope(): void {
      const self = this.thermalHost;
      if (this.heatSourceK() !== null) return;
      // ⭐ A shut cold holder answers before the chain does, for the
      // same reason a lit furnace does: what holds you outranks the
      // room. Read in the same position on both the pull side and the
      // push side (`restamp`), because the day they disagree is the day
      // a box keeps its cold in one path and not the other.
      const holderCold = this.holderK();
      if (holderCold !== null) {
        this.lastAmbientK = holderCold;
        return;
      }
      const scope = airScopeOf(self);
      if (scope === null) return;
      const envelopeK = scope.envelopeTemperatureLast();
      if (envelopeK !== null) this.lastAmbientK = envelopeK;
    }

    /** The ring wrapper over this body's own breakpoint history. */
    private thermalRing(): TrajectoryLog {
      return new TrajectoryLog(this.thermalLog);
    }

    /**
     * ⭐ **The ambient this body drifts toward, as a trajectory over the
     * gap** — not a single sample. A lit furnace or a shut cold holder is
     * a constant stretch (what holds you outranks the room, as the scalar
     * path always said); otherwise the enclosing `Atmospheric` scope's
     * own published trajectory, so a fridge that warmed during a power cut
     * hands the body the warm-up curve, not just its endpoint.
     */
    private ambientTrajectory(fromS: number, toS: number): Piecewise {
      const self = this.thermalHost;
      const flat = (v: number): Piecewise =>
        new Piecewise([{ fromS, toS, startValue: v, target: v, tau: 0 }]);
      const heat = this.heatSourceK();
      if (heat !== null) return flat(heat);
      const holderCold = this.holderK();
      if (holderCold !== null) {
        // ⭐ A pan warms and cools while nobody looks, so its curve and not where
        // it got to: a steak put in a cold skillet did not spend the
        // first five minutes at a red heat.
        const vessel = enclosingCoolbox(self) === null ? vesselAround(self) : null;
        return vessel === null ? flat(holderCold) : vessel.temperatureTrajectory(fromS, toS);
      }
      const scope = airScopeOf(self);
      // ⚠ Only an APPLYING envelope publishes a trajectory the pull side
      // reads — the same split the scalar `refreshAmbientFromEnvelope`
      // kept. A scope with an authored `_temperature` (or no envelope at
      // all) is resolved by the PUSH side (`restamp` → the full biome
      // chain into `lastAmbientK`); pulling its authored temperature here
      // would double-own it and, for a pan pinned hot in a warm room,
      // cool it back down. Fall back to the cached ambient the push side
      // maintains.
      if (scope === null) return flat(this.lastAmbientK);
      // ⭐⭐ Under the open sky the air IS the weather, and the weather is a
      // pure function of the place and the time (`WeatherApi.temperatureAt`)
      // — so the pull side reads it over the whole gap (#139, the soak
      // lane). The push side alone restamps only the direct contents of an
      // OCCUPIED sky room at a weather boundary, so ice in a pit, or
      // anything in a yard nobody stood in, drifted toward the winter it
      // was last told about all summer and never thawed.
      const open = this.openSkyTrajectory(scope, fromS, toS);
      if (open !== null) return this.withEvaporation(open);
      if (!scope.envelopeApplies()) {
        return flat(this.lastAmbientK);
      }
      // ⭐ A wet body in AIR sits below the air by what evaporation carries
      // off (ceramics M8) — the weeping jar, cooler than its room.
      return this.withEvaporation(scope.temperatureTrajectory(fromS, toS));
    }

    /**
     * The open sky's air over `[fromS, toS]`, sampled from the weather — or
     * `null` where the sky is not this body's air: a scope that holds its
     * own air (an envelope), authors its own temperature, has not resolved
     * where on the world it is yet, or a body in WATER (the push side's
     * medium read owns that).
     */
    private openSkyTrajectory(scope: Stuff & Atmospheric, fromS: number, toS: number): Piecewise | null {
      if (this.immersedTag !== null) return null;
      if (scope.getOwnTemperatureK() !== null) return null;
      const exposure = BiomeApi.exposureOf(scope);
      if (exposure === null || exposure.holdsAir()) return null;
      if (!scope.isClimateSiteResolved() || !scope.isWeatherLocalityResolved()) return null;
      const site = scope.climateSite();
      const locality = scope.weatherLocality();
      // An hour a stretch, never more than OPEN_SKY_STRETCHES of them.
      const step = Math.max(3600, (toS - fromS) / OPEN_SKY_STRETCHES);
      const stretches = [];
      for (let a = fromS; a < toS; a += step) {
        const b = Math.min(toS, a + step);
        const v = WeatherApi.temperatureAt(site, locality, Quantity.of((a + b) / 2, "s")).rawValue();
        stretches.push({ fromS: a, toS: b, startValue: v, target: v, tau: 0 });
      }
      if (stretches.length === 0) {
        const v = WeatherApi.temperatureAt(site, locality, Quantity.of(toS, "s")).rawValue();
        stretches.push({ fromS, toS, startValue: v, target: v, tau: 0 });
      }
      return new Piecewise(stretches);
    }

    /** `pw`, less what evaporation carries off a wet body in air (ceramics M8). */
    private withEvaporation(pw: Piecewise): Piecewise {
      const last = pw.stretches[pw.stretches.length - 1];
      const d = this.evaporativeDepressionK(last ? pw.at(last.toS) : this.lastAmbientK);
      if (!(d > 0)) return pw;
      return new Piecewise(
        pw.stretches.map((st) => ({ ...st, startValue: st.startValue - d, target: st.target - d })),
      );
    }


    public evaporativeDepressionK(airK: number): number {
      const self = this.thermalHost;
      const body = self as Stuff;
      if (!MixinApi.isWet(body)) return 0;
      // Air only: what holds you outranks the room, and water evaporates
      // nothing off a thing that is in it.
      if (this.heatSource() !== null || this.holderK() !== null) return 0;
      const scope = airScopeOf(self);
      if (scope === null) return 0;
      let wetness = body.getWetness();
      // ⭐ A vessel WEEPING through its body keeps its outside wet for as
      // long as it weeps — the surface is the film, whatever the body's
      // average saturation (the weeping jar).
      if (wetness < 1 && MixinApi.isFaced(body) && body.weeps()) wetness = 1;
      if (!(wetness > 0.01)) return 0;
      const air = scope.getAir();
      const wb = new Evaporation(air.humidityPct, air.windMs, airK).wetBulbK();
      const gap = airK - wb;
      if (!(gap > 0)) return 0;
      return gap * wetness * thermalDial(AppSettingKeys.thermalEvaporationEfficiency, 0.8);
    }

    public temperatureTrajectory(fromS: number, toS: number): Piecewise {
      if (!this._thermalReconciling) this.reconcileThermal();
      return this.thermalRing().window(fromS, toS, this.stampedTemperatureK);
    }

    /**
     * Has nothing ever read this body? ⚠ A stamp of 0 alone does not say so:
     * a brand-new world's clock starts there. The first touch always leaves
     * a breakpoint, so an empty log does.
     */
    private isThermallyUntouched(): boolean {
      return this.thermalClockStamp === 0 && this.thermalLog.length === 0;
    }

    public async settled(): Promise<void> {
      this.getTemperature();
      await settingIn.get(this.thermalHost.stuffId);
    }

    public reconcileThermal(): void {
      if (this._thermalReconciling) return;
      // The room's reading holds the world still (crowded-rooms D9).
      if (ExecutionContextApi.worldHeldStill) return;
      const D = THERMAL_DEFAULTS;

      const nowS = this.thermalNowSeconds();
      if (nowS === null) return; // no world clock — idle

      // First touch: seed the stamp AND a flat breakpoint so a fresh
      // object doesn't integrate a giant gap from epoch, and a gauge that
      // reads immediately gets a constant at the current temperature.
      if (this.isThermallyUntouched()) {
        this.thermalClockStamp = nowS;
        this.thermalRing().record(
          nowS,
          this.stampedTemperatureK,
          this.stampedTemperatureK,
          0,
        );
        // ⭐ Its doneness starts counting here too. Begun at the first LOOK, a
        // loaf nobody checked for six hours in the oven read *raw*.
        const body = this as unknown as Stuff;
        if (MixinApi.isDosed(body)) body.reconcileDose();
        return;
      }

      // Linkdead freeze (only meaningful for an interactive body, but
      // cheap and uniform): re-stamp, integrate nothing.
      const self = this.thermalHost;
      if (MixinApi.isHasInteractive(self) && self.isLinkdead()) {
        this.thermalClockStamp = nowS;
        return;
      }

      if (this._phaseCheckedS === null) this._phaseCheckedS = this.thermalClockStamp;
      const elapsed = nowS - this.thermalClockStamp;
      if (elapsed <= 0) {
        this.thermalClockStamp = nowS;
        return;
      }
      // ⭐ No far-past guard (sleep D14, review of !756): every body integrates its whole gap.

      const driftFromS = this.thermalClockStamp;
      this._thermalReconciling = true;
      try {
        const tau = this.getTau().rawValue();
        const ambientPw = this.ambientTrajectory(this.thermalClockStamp, nowS);
        const ring = this.thermalRing();
        let T = this.stampedTemperatureK;
        // Integrate the body toward a MOVING ambient, stretch by stretch —
        // each is a single ambient decay, so the two-exponential closed
        // form is exact per stretch. Record a body breakpoint at each
        // stretch start so a gauge can reconstruct the body's own curve.
        for (const st of ambientPw.stretches) {
          const dur = st.toS - st.fromS;
          if (!(dur > 0)) continue;
          const aEnd =
            st.tau > 0
              ? Decay.toward(st.startValue, st.target, dur, st.tau)
              : st.target;
          ring.record(st.fromS, T, aEnd, tau);
          T = driftTowardMoving(T, st.startValue, st.target, st.tau, tau, dur);
        }
        this.stampedTemperatureK = T;
        this.lastAmbientK = ambientPw.at(nowS);
        // The forward segment: from now, drift toward the current ambient.
        ring.record(nowS, T, this.lastAmbientK, tau);
        this._lastDrift = { seconds: nowS - this.thermalClockStamp, tauS: tau };
        this.thermalClockStamp = nowS;
      } finally {
        this._thermalReconciling = false;
      }

      // ⭐⭐ **A solid melts because it is WARM, not because something
      // is heating it.** (Placement build, D22.)
      //
      // ⚠⚠ Until this line, `reconcilePhase()` had exactly three
      // callers in the whole tree: a lit `Burner`'s heat pass, two
      // spell endpoints, and tests. So nothing in the world melted
      // unless a fire or a wizard was pointed at it — a block of ice
      // left on a warm floor sat at its melting point forever, with
      // the latent accumulator never touched. The phase engine was
      // complete and had no ambient driver.
      //
      // The drift above is what makes a body warm, so the phase check
      // belongs immediately after it, on the same lazy read.
      //
      // ⭐⭐ **And a pool freezes because it is COLD** (the climate build,
      // D7). The `Bulkable` freeze rung had no ambient driver either —
      // only a cooler's contents pass and two spells — so a jug of water
      // left in a winter street never froze. It is the melt's exact
      // mirror: a plateau at the melting point while the latent heat is
      // banked, then the material's cast. Widening is safe twice over: a
      // second pass at `T == mp` banks nothing (the undershoot is zero),
      // and the slot is emptied before the cast mints, so it cannot mint
      // twice. (`CraftVessel` never called `reconcilePhase` — it drives
      // `absorbIntoIce` — so there is nothing here to double-run.)
      //
      // Outside the `try`, so the plateau's own `setContentsTemperature`
      // is not swallowed by the reentry guard.
      if (
        MixinApi.isMeltable(self) ||
        (MixinApi.isBulkable(self) && MixinApi.isThermal(self))
      ) {
        this.reconcilePhase();
      }

      // ⭐⭐ **And a body carries what heat and time did to it** — its
      // material's kinetics (ceramics M1; the sugar build's staling and
      // inversion). After the phase pass, on the same lazy read, outside
      // the reentry guard — so a brick in a clamp, a pot in a house fire,
      // a crucible in a furnace and a loaf on a shelf are ONE rule. One
      // lookup that answers no for every material that declares nothing.
      this.reconcileKineticRecord();
      // ⭐⭐ …and each PART of a food goes on changing while it is hot.
      this.reconcileParts(driftFromS, nowS);
      // ⭐ …and a wet coat on it fuses when the body reaches its heat
      // (ceramics M6) — a glaze laid on bisque, glost-fired.
      this.reconcileCoats();
      // ⭐ …and a brittle body heated or cooled too fast cracks (M5).
      this.reconcileShock();
    }

    /**
     * ⭐⭐ **What is hot goes on cooking** (food-and-drink D13): the parts of a
     * food, and of a food this vessel holds, change in flavor along the
     * stretch this reconcile has just drifted — a pan left on the hob, a loaf
     * left in the oven. Every hot second is billed once, by the body's own
     * clock, because this is the one place that clock moves; so nothing else
     * is stored. The making's own heat is the mint's (`Batch`).
     *
     * ⭐ A pool with water in it stops at the boil, whatever the fire under it
     * is: which is all of why nothing ever browned in a pot of soup.
     */
    private reconcileParts(fromS: number, toS: number): void {
      const self = this as unknown as Stuff;
      const curve = (): Piecewise => this.thermalRing().window(fromS, toS, this.stampedTemperatureK);
      if (MixinApi.isComposition(self) && MixinApi.isTangible(self)) {
        const material = self.getMaterial();
        if (material !== null && MixinApi.hasEdibility(material)) {
          const parts = MaterialApi.makeupOf(material, self.effectiveMakeup());
          const next = MaterialApi.advanceMakeup(parts, curve());
          if (next !== parts) self.setMakeup(next);
        }
      }
      if (!MixinApi.isBulkable(self) || !self.hasInteriorBulk() || self.isBulkEmpty('interior')) return;
      const held = self.getBulkMaterial('interior');
      if (held === null || !MixinApi.hasEdibility(held)) return;
      const payload = self.getBulkPayload('interior');
      const parts = MaterialApi.makeupOf(held, payload?.makeup);
      const next = MaterialApi.advanceMakeup(parts, curve(), boilingAmong(parts));
      if (next !== parts) self.setBulkPayload('interior', { ...payload, makeup: [...next] });
    }

    /**
     * Report the heating since the last look, off this body's own curve, to
     * the body — how a brittle body answers it is Integrity's (B105).
     */
    private reconcileShock(): void {
      const body = this as unknown as Stuff;
      if (!MixinApi.isIntegrity(body)) return; // an article cracks; a wall's heat damage is construction's
      if (!Number.isFinite(body.thermalShockToleranceK())) return;
      const nowS = this.thermalNowSeconds();
      if (nowS === null) return;
      const fromS = this.shockCheckedS > 0 ? this.shockCheckedS : nowS;
      this.shockCheckedS = nowS;
      if (!(nowS > fromS)) return;
      let rate = 0;
      for (const st of this.thermalRing().window(fromS, nowS, this.stampedTemperatureK).stretches) {
        if (st.tau > 0 && st.toS > st.fromS) {
          rate = Math.max(rate, Math.abs(st.target - st.startValue) / st.tau);
        }
      }
      body.sufferThermalShock(0, rate);
    }

    /**
     * ⭐ Fire the wet coats on a `Faced` body by HEAT-WORK since the last
     * look (B100): each coat's material's kinetic integrated over this
     * window — the same integral the body under it fires by, so a glaze
     * that only touches its heat for a moment does not fuse, and the cones
     * and the glaze agree. The window's, never the lifetime's: a bisque
     * fired hot once does not fuse a glaze laid on it afterwards. The
     * window's peak decides only how a fused coat came out (run past its
     * scorch).
     */
    private reconcileCoats(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isFaced(self) || !self.hasWetCoats()) return;
      const nowS = this.thermalNowSeconds();
      if (nowS === null) return;
      const fromS = this.coatsCheckedS > 0 ? this.coatsCheckedS : nowS;
      this.coatsCheckedS = nowS;
      if (!(nowS > fromS)) return;
      const window = this.thermalRing().window(fromS, nowS, this.stampedTemperatureK);
      let peak = this.stampedTemperatureK;
      for (const smp of window.samples(8)) if (smp.value > peak) peak = smp.value;
      self.heatCoats((c) => window.integrate((k) => c.rateAt(k), 8), peak);
      // ⭐ A coat the AIR sets (paint D4) — an oil on a chair, a size on a
      // board — sets by the room's air over the same window; an oil warms
      // the good as it does (`Faced.reconcileWeather` leaves a thermal
      // body's setting to this). A self-heating heap (oily rags) walks its
      // oil's oxidation as its own heat.
      if (!self.hasWetCoats() || MixinApi.isSelfHeating(self)) return;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (room === null) return;
      const ach = MixinApi.isAtmospheric(room) ? room.airChangesPerHour() : Infinity;
      const airChange = Number.isFinite(ach) ? Math.min(1, Math.max(0, ach / 4)) : 1;
      const air = BiomeApi.airSegmentsFor(room, fromS, nowS).map((seg) => ({
        seconds: seg.durationS,
        kelvin: seg.air.tempK,
        rh: Math.min(1, Math.max(0, seg.air.humidityPct / 100)),
        rain: seg.rainMmPerH > 0,
        airChange,
      }));
      const result = self.airCoats(air);
      if (result.heatJPerM2 > 0) this.depositHeat(result.heatJPerM2 * self.coatAreaM2());
    }

    // ---------- kinetics: what heat and time do to its material ----------

    public getKineticRecord(): Readonly<KineticRecordData> | null {
      return this.kineticRecord;
    }

    public stampFiredBy(identity: string): void {
      if (typeof identity !== "string" || identity === "") return;
      const rec = new KineticRecord(this.kineticRecord);
      rec.data.firedBy = identity;
      this.kineticRecord = rec.toData();
    }

    public drainKineticCredits(): string[] {
      if (this.kineticRecord === null || this.kineticRecord.uncredited.length === 0) return [];
      const rec = new KineticRecord(this.kineticRecord);
      const out = rec.drainCredits();
      this.kineticRecord = rec.toData();
      return out;
    }

    public adoptKineticRecord(record: Readonly<KineticRecordData>): void {
      this.kineticRecord = new KineticRecord(record).toData();
    }

    public async settleKinetics(): Promise<void> {
      while (PENDING_CASTS.size > 0) {
        await Promise.allSettled([...PENDING_CASTS]);
      }
    }

    public getKineticExtent(key: string): number {
      this.reconcileKinetics();
      return this.kineticRecord?.changes[key]?.extent ?? 0;
    }

    public kineticPhrases(): { key: string; phrase: string; senses?: readonly string[] }[] {
      // ⭐ Inertness BEFORE the clock: a body whose material declares no
      // change reads and writes nothing (a look at a chair costs a lookup).
      const kinetics = this.kineticsOf(this.kineticSource());
      if (kinetics === null) return [];
      this.reconcileKinetics();
      const rec = this.kineticRecord;
      return kinetics.changes().map((change) => {
        const senses = change.getSenses();
        return {
          key: change.getKey(),
          phrase: change.phrase(rec?.changes[change.getKey()]?.extent ?? 0),
          ...(senses ? { senses } : {}),
        };
      });
    }

    public reconcileKinetics(): void {
      // The temperature reconcile ends in the kinetic pass whenever time
      // has passed; a read that finds no elapsed temperature time (a first
      // touch, a body read this instant) still integrates its own record
      // to now — and starts a point curve's clock on its first read.
      if (!this._thermalReconciling) this.reconcileThermal();
      if (this._kineticsReconciling) return;
      this._kineticsReconciling = true;
      try {
        this.integrateKineticsToNow();
      } finally {
        this._kineticsReconciling = false;
      }
    }

    public setKineticExtent(key: string, value: number): void {
      if (!Number.isFinite(value)) return;
      const self = this.thermalHost;
      const source = this.kineticSource();
      const kinetics = this.kineticsOf(source);
      const change = kinetics?.change(key);
      const rec = new KineticRecord(this.kineticRecord);
      rec.beginOn(source?.getTemplatePath() ?? null);
      const conv: KineticProgress = {
        ...rec.progressOf(change, key),
        extent: Math.max(0, Math.min(1, value)),
      };
      rec.data.changes[key] = conv;
      const nowS = this.thermalNowSeconds();
      if (nowS !== null) rec.data.checkedS = nowS;
      const reached: { c: KineticChange; conv: KineticProgress }[] = [];
      if (change !== undefined) {
        const idx = change.rungIndexFor(conv.extent);
        if (idx > conv.rung) {
          conv.rung = idx;
          reached.push({ c: change, conv });
        }
      }
      this.kineticRecord = rec.toData();
      if (kinetics === null || change === undefined) return;
      if (MixinApi.isTangible(self)) {
        this.applyKineticConsequences(kinetics.changes(), reached, nowS ?? 0);
      }
    }

    public isPartConverted(): boolean {
      const rec = this.kineticRecord;
      if (rec === null) return false;
      const kinetics = this.kineticsOf(this.kineticSource());
      if (kinetics === null) return false;
      const laddered = kinetics
        .changes()
        .filter((c) => c.getLadder().length > 0)
        .map((c) => rec.changes[c.getKey()])
        .filter((p): p is KineticProgress => p !== undefined);
      if (laddered.length === 0) return false;
      const d = Math.max(...laddered.map((p) => p.extent));
      return d > 0 && d < 1 && laddered.every((p) => p.rung < 0);
    }

    /**
     * The material whose changes run on this body: the one it WAS when its
     * record began (the clay's, not the terracotta's it has already become),
     * so a piece keeps climbing its ladder through every rung — else its
     * own. `null` with no material.
     */
    private kineticsOf(source: Material | null) {
      const kinetics = source !== null && MixinApi.hasKinetic(source) ? source.getKinetics() : null;
      // A food's flavor changes run on its parts ({@link reconcileParts}); a
      // material with nothing else is inert here and keeps no record.
      return kinetics !== null && kinetics.changes().length > 0 ? kinetics : null;
    }

    private kineticSource(): Material | null {
      const self = this.thermalHost;
      if (!MixinApi.isTangible(self)) return null;
      const current = self.getMaterial();
      if (current === null) return null;
      const rec = this.kineticRecord;
      return rec !== null && rec.origin !== null && rec.origin !== current.getTemplatePath()
        ? MaterialApi.materials().need(rec.origin)
        : current;
    }

    /**
     * ⭐ A point curve's clock starts at the FIRST READ, not at the mint (the
     * honest limit `Freshness` shares: nothing records a good's making time
     * to integrate from). A dose law needs no start — it integrates from the
     * body's own temperature history, which begins when the body does.
     */
    private beginKineticClock(source: Material, changes: readonly KineticChange[], nowS: number): void {
      if (!changes.some((c) => !c.isDoseLaw())) return;
      const prior = this.kineticRecord;
      if (prior !== null && prior.checkedS !== null) return;
      const rec = new KineticRecord(prior);
      rec.beginOn(source.getTemplatePath());
      rec.data.checkedS = nowS;
      this.captureStartBand(rec, changes);
      this.kineticRecord = rec.toData();
    }

    /** The grade a `grade` table lowers from — taken once, as the clock starts. */
    private captureStartBand(rec: KineticRecord, changes: readonly KineticChange[]): void {
      const self = this.thermalHost as unknown as Stuff;
      if (MixinApi.isGraded(self)) rec.captureStartBand(changes, self.getGrade().getBand());
    }

    /**
     * ⭐ Bank what heat and time did since the last read and apply any rung
     * reached.
     *
     * Each change is integrated off this body's OWN temperature trajectory
     * (`Piecewise.integrate(rateAt)`, the thermal-dose shape), so a brick
     * nobody read for three days is credited for three days and a loaf
     * cooling out of the oven passes THROUGH the band where starch moves
     * fastest. The changes read are the ORIGIN material's
     * ({@link kineticSource}).
     */
    private reconcileKineticRecord(): void {
      if (this._kineticsReconciling) return;
      const self = this.thermalHost;
      if (!MixinApi.isTangible(self)) return;
      const current = self.getMaterial();
      if (current === null) return;
      this._kineticsReconciling = true;
      try {
        // A material that becomes vapor in a lit chamber (salt at peak
        // heat) leaves the piece and enters the chamber's air (ruling B).
        if (this.vaporizeIfHot(current)) return;
        // ⭐ Green ware reads its weather BEFORE the heat converts it (R2):
        // a wet piece in a kiln bursts as steam, and a rung would end the
        // green state before the burst was seen.
        const piece = this as unknown as Stuff;
        if (MixinApi.isGreenware(piece)) piece.reconcileGreen();
        this.integrateKineticsToNow();
      } finally {
        this._kineticsReconciling = false;
      }
    }

    /** Integrate the record to now — inert when the material declares nothing. */
    private integrateKineticsToNow(): void {
      const source = this.kineticSource();
      const kinetics = this.kineticsOf(source);
      if (source === null || kinetics === null) return;
      const nowS = this.thermalNowSeconds();
      if (nowS === null) return;
      this.integrateKinetics(source, kinetics.changes(), nowS);
    }

    /**
     * Vaporize into the chamber holding this body, if hot enough there: the
     * body becomes its material's VAPOR row (`vapourMaterial` — salt → salt
     * vapor), vented by the one route (D16), which keeps it as the lit
     * chamber's air. ⚠ A material that vaporizes and names no vapor (or a
     * vapor with no density) is a row defect and throws.
     */
    private vaporizeIfHot(mat: Material): boolean {
      if (!MixinApi.hasVolatility(mat)) return false;
      const above = mat.getVaporizesAboveK();
      if (!(above > 0)) return false;
      const self = this.thermalHost;
      const holder = self.getContainer() as unknown as Stuff | null;
      const litChamber = holder !== null && MixinApi.isBurner(holder) && holder.isLit();
      if (!(this.stampedTemperatureK >= above)) {
        // ⭐ Not there yet, but heading there: arm ONE wake at the computable
        // moment it arrives (Newton's approach to the chamber's heat, D9's
        // shape), so it vaporizes on time with nobody reading it.
        // The chamber's own held heat, when it is still climbing to it: a
        // wake that finds the body short re-arms from where it then is.
        const ambient = litChamber && MixinApi.isBurner(holder)
          ? Math.max(this.lastAmbientK, holder.getHeldTemperatureK())
          : this.lastAmbientK;
        const nowS = this.thermalNowSeconds();
        if (litChamber && ambient > above && nowS !== null) {
          const tau = this.getTau().rawValue();
          const dt = tau > 0 ? tau * Math.log((ambient - this.stampedTemperatureK) / (ambient - above)) : 0;
          // A second past the moment, so the read finds it over the line.
          const due = nowS + Math.max(1, Math.ceil(dt) + 1);
          if (Math.abs(due - this.vaporWakeAtS) > 1) this.setVaporWakeAtS(due);
        } else if (this.vaporWakeAtS !== 0) {
          this.setVaporWakeAtS(0);
        }
        return false;
      }
      if (!litChamber) return false;
      const litres = vaporLitres(mat, self.getMass().rawValue());
      if (litres === null) {
        throw new TypeError(
          `Thermal: ${mat.getTemplatePath() ?? mat.getName()} vaporizes above ${above} K but names no vapor with a density (vapourMaterial)`,
        );
      }
      BiomeApi.vent({ from: self as unknown as Stuff, material: mat.getVapourMaterial(), litres });
      if (this.vaporWakeAtS !== 0) this.setVaporWakeAtS(0);
      void StuffApi.destruct(self as unknown as Stuff);
      return true;
    }

    private integrateKinetics(
      source: Material,
      changes: readonly KineticChange[],
      nowS: number,
    ): void {
      const self = this.thermalHost;
      const ring = this.thermalRing();
      const prior = this.kineticRecord;
      // ⭐ A point curve accrues only once its clock is running (see
      // `beginKineticClock`); a dose law integrates from the body's history.
      const running = prior !== null && prior.checkedS !== null;
      const hasCurve = changes.some((c) => !c.isDoseLaw());
      const fromS = prior?.checkedS ?? ring.horizonS() ?? nowS;
      if (!(nowS > fromS)) {
        if (hasCurve && !running) this.beginKineticClock(source, changes, nowS);
        return;
      }
      const pw = ring.window(fromS, nowS, this.stampedTemperatureK);
      let peak = 0;
      for (const sample of pw.samples(8)) {
        if (sample.value > peak) peak = sample.value;
      }
      peak = Math.max(peak, this.stampedTemperatureK);
      const dosed = changes.filter((c) => c.isDoseLaw());
      // The coldest temperature any dose law accrues at; a curve has none.
      const floor = Math.min(...dosed.map((c) => c.floorK()));
      const hot = peak >= floor;
      if (!hot && !hasCurve) {
        // Cold: nothing accrues. A body with no record keeps none.
        if (prior !== null) this.kineticRecord = { ...prior, checkedS: nowS };
        return;
      }
      const rec = new KineticRecord(prior);
      rec.beginOn(source.getTemplatePath());
      // ⭐ A change that takes mass away needs the mass it started from: every
      // dose law (a firing), and a curve that names a retention or volatiles.
      const convertsMass = changes.some(
        (c) => !c.isDoseLaw() && (c.getMassRetained() < 1 || c.getVolatiles().length > 0),
      );
      if (rec.data.originMassKg === null && (hot || convertsMass)) {
        rec.data.originMassKg = self.getMass().rawValue();
      }
      let steepest = 0;
      for (const st of pw.stretches) {
        if (st.tau > 0 && st.toS > st.fromS) {
          steepest = Math.max(steepest, Math.abs(st.target - st.startValue) / st.tau);
        }
      }
      rec.noteHeat(peak, steepest);

      // ⭐ What holds the body decides whether a flame could burn here: a
      // body shut in a burner below the flaming dial is in STARVED air.
      const holder = self.getContainer() as unknown as Stuff | null;
      const chamber = holder !== null && MixinApi.isBurner(holder) ? holder : null;
      const completeness = chamber !== null ? chamber.completeness() : 1;
      const starved =
        chamber !== null &&
        completeness < thermalDial(AppSettingKeys.fireAirFlamingCompleteness, 0.6);
      const burning = MixinApi.isCombustible(self) && self.isBurning();

      const reached: { c: KineticChange; conv: KineticProgress }[] = [];
      for (const c of changes) {
        const key = c.getKey();
        const dose = c.isDoseLaw();
        const prev = rec.progressOf(c, key);
        // ⚠ A burning body is burning, not converting; pyrolysis happens
        // only where a flame could not; a dose law accrues only when hot
        // and a curve only once its clock runs.
        if (burning) continue;
        if (c.requiresStarvedAir() && !starved) continue;
        if (dose ? !hot : !running) continue;
        const integral = pw.integrate((k) => c.rateAt(k), 8);
        if (dose && !(integral > 0)) continue;
        const agentFraction = this.agentFractionFor(c);
        const conv = c.accrue(prev, integral, agentFraction);
        if (c.getAgent() !== null) conv.agentFraction = agentFraction;
        if (dose) {
          rec.weighAtmosphere(completeness, integral);
          for (const sample of pw.samples(8)) {
            if (sample.value >= c.floorK()) rec.data.aboveS += sample.durationS / dosed.length;
          }
        }
        // The third product: what leaves the piece as it converts.
        const dDegree = conv.extent - prev.extent;
        if (dDegree > 0) {
          for (const v of c.getVolatiles()) {
            BiomeApi.vent({
              from: self as unknown as Stuff,
              material: v.material,
              litres: v.litresPerKg * (rec.data.originMassKg ?? 0) * dDegree,
            });
          }
        }
        rec.data.changes[key] = conv;
        const idx = c.rungIndexFor(conv.extent);
        if (idx > conv.rung) {
          conv.rung = idx;
          reached.push({ c, conv });
        }
      }
      rec.data.checkedS = nowS;
      if (hasCurve && !running) this.captureStartBand(rec, changes);
      this.kineticRecord = rec.toData();
      this.applyKineticConsequences(changes, reached, nowS);
    }

    /** Mass, grade, and every rung reached — in that order. */
    private applyKineticConsequences(
      changes: readonly KineticChange[],
      reached: readonly { c: KineticChange; conv: KineticProgress }[],
      nowS: number,
    ): void {
      this.rescaleConvertedMass(changes);
      this.applyGradeLoss(changes);
      this.regradeCure(changes);
      for (const { c, conv } of reached) {
        if (this.applyRung(c, conv, nowS) === "cast") return;
      }
      if (reached.some(({ c, conv }) => conv.rung === c.getLadder().length - 1)) this.startOnWhatItBecame(nowS);
    }

    /**
     * ⭐ A piece that has finished becoming something ELSE goes on by that
     * matter's own changes, from now (food-and-drink W11): withered tea wants
     * firing, a dried coffee bean colors in the pan. Until the ladder is done,
     * and for ever when what it became has no changes of its own, the record
     * stays with what the piece was: a clay climbs three rungs as clay.
     */
    private startOnWhatItBecame(nowS: number): void {
      const now = MixinApi.isTangible(this.thermalHost) ? this.thermalHost.getMaterial() : null;
      const path = now?.getTemplatePath() ?? null;
      if (this.kineticRecord === null || path === null || path === this.kineticRecord.origin) return;
      if (this.kineticsOf(now) === null) return;
      this.kineticRecord = new KineticRecord(this.kineticRecord).succeededBy(path, nowS).toData();
    }

    /** The piece's own share of an agent (ruling B) — never its neighbours'. */
    private agentFractionFor(c: KineticChange): number {
      const agent = c.getAgent();
      if (agent === null) return 0;
      const self = this.thermalHost as unknown as Stuff;
      if (MixinApi.isComposition(self)) {
        return (self as Stuff & Composition).fractionOf(agent.material);
      }
      // ⭐ A cast carries no composition of its own; the record remembers
      // what the piece it was poured from carried.
      return this.kineticRecord?.changes[c.getKey()]?.agentFraction ?? 0;
    }

    /**
     * ⭐ Part-conversion is mass: `raw × Π(1 − extent × (1 − retained))` —
     * a half-burnt limestone has lost half its CO₂, and weighs it.
     */
    private rescaleConvertedMass(changes: readonly KineticChange[]): void {
      const data = this.kineticRecord;
      if (data === null || data.originMassKg === null) return;
      const kg = data.originMassKg * new KineticRecord(data).massFactor(changes);
      const self = this.thermalHost;
      const was = self.getMass().rawValue();
      if (Math.abs(was - kg) > 1e-9) {
        self.setMass(Quantity.of(kg, "kg"));
        // ⭐ (potash D12a) What STAYS concentrates: the water and the gas
        // leave, the constituents do not — black salts calcined to pearl ash
        // keep their potash in less cake. Capped at the whole.
        const piece = self as unknown as Stuff;
        if (kg > 0 && MixinApi.isComposition(piece)) {
          const alloying = piece.getMakeup();
          if (alloying.length > 0) {
            piece.setMakeup(
              alloying.map((e) => ({ ...e, fraction: Math.min(1, (e.fraction * was) / kg) })),
            );
          }
        }
      }
    }

    /**
     * ⭐ A change with a `grade` table lowers the grade from where the clock
     * started by every change's bands at its extent — cut cane loses a band
     * as it inverts.
     */
    private applyGradeLoss(changes: readonly KineticChange[]): void {
      const data = this.kineticRecord;
      const self = this.thermalHost as unknown as Stuff;
      if (data === null || !MixinApi.isGraded(self)) return;
      const graded = new KineticRecord(data).gradeAfterLoss(changes);
      if (graded !== null) self.setGrade(graded);
    }

    /**
     * ⭐ A cure with an agent grades the piece by how far it went — the
     * weaker of the piece's own grade before the cure and the cure's, re-read
     * as the degree rises. A kiln fault (scorched) is always poor.
     */
    private regradeCure(changes: readonly KineticChange[]): void {
      const self = this.thermalHost as unknown as Stuff;
      if (this.kineticRecord === null || !MixinApi.isGraded(self)) return;
      const rec = new KineticRecord(this.kineticRecord);
      for (const c of changes) {
        const p = rec.data.changes[c.getKey()];
        if (!p || p.rung < 0 || c.getAgent() === null) continue;
        if (p.rung < c.getLadder().length - 1) continue;
        if (rec.data.gradeCap === null) rec.data.gradeCap = self.getGrade().getBand();
        const out = c.outcomeAt(p.rung, {
          peakK: rec.data.peakK,
          agentFraction: this.agentFractionFor(c),
          reducing: false,
        });
        const cure = c.gradeOf(p.extent, this.agentFractionFor(c), out?.kind ?? "rung");
        self.setGrade(Grade.of(rec.data.gradeCap as never).min(cure));
      }
      this.kineticRecord = rec.toData();
    }

    /**
     * ⭐ A rung: the piece BECOMES the rung's material — or, standing in a
     * mould that is not its own cast, hands the mould a pool and the mould
     * mints the shape (the rubber charge becomes boots). Identity is kept
     * otherwise: the same jug comes out of the kiln it went in.
     */
    private applyRung(
      c: KineticChange,
      conv: KineticProgress,
      nowS: number,
    ): "swap" | "cast" | "none" {
      if (this.kineticRecord === null) return "none";
      const rec = new KineticRecord(this.kineticRecord);
      const self = this.thermalHost;
      const piece = self as Stuff;
      const out = c.outcomeAt(conv.rung, {
        peakK: rec.data.peakK,
        agentFraction: this.agentFractionFor(c),
        reducing: rec.isReducing(thermalDial(AppSettingKeys.thermalHeatWorkReducingBelow, 0.6)),
      });
      if (out === null) return "none";
      const mat = MaterialApi.materials().peek(out.materialPath);
      // ⚠ A rung naming a material that does not resolve is a CONTENT error,
      // and it throws (B105): it was logged and skipped, which left the piece
      // recorded as having reached the rung and never changed by it.
      if (!mat) {
        throw new TypeError(
          `Thermal: kinetic change '${c.getKey()}' names '${out.materialPath}', which does not resolve`,
        );
      }
      rec.data.lastTransitionAtS = nowS;
      const discipline = c.getDiscipline();
      if (discipline !== "") rec.data.uncredited.push(discipline);
      this.kineticRecord = rec.toData();
      if (out.kind === "scorched" && MixinApi.isGraded(piece)) piece.setGrade(Grade.of("poor"));

      // ⭐⭐ The mould seam (moulding-slate § 5): the shape is the mould's.
      const holder = self.getContainer() as unknown as Stuff | null;
      if (holder !== null && MixinApi.isMould(holder) && holder.castTemplateFor(mat) !== piece.getTemplatePath()) {
        const massKg = self.getMass().rawValue();
        const record = rec.toData();
        const maker = MixinApi.isCrafted(piece) ? piece.getMaker() : "";
        const grade = MixinApi.isGraded(piece) ? piece.getGrade() : null;
        // ⭐ An agent's cure grades the cast as it is minted — the weaker of
        // what the mould gives it and how far the cure went — and the record
        // keeps the cap, so the grade re-reads as the cure goes on.
        const cure =
          c.getAgent() !== null
            ? c.gradeOf(conv.extent, this.agentFractionFor(c), out.kind)
            : null;
        // ⭐ The charge is spent only once the cast EXISTS (B105): a cast that
        // cannot be made leaves the charge where it was, and is said.
        const minting: Promise<unknown> = holder
          .castInto({ material: mat, massKg, payload: null, stampMaterial: true })
          .then(async (cast) => {
            if (MixinApi.isCrafted(cast) && maker !== "" && cast.getMaker() === "") {
              cast.setMaker(maker);
            }
            if (grade !== null && MixinApi.isGraded(cast)) {
              cast.setGrade(cast.getGrade().min(grade));
            }
            if (cure !== null && MixinApi.isGraded(cast)) {
              record.gradeCap = cast.getGrade().getBand();
              cast.setGrade(cast.getGrade().min(cure));
            }
            if (MixinApi.isThermal(cast)) cast.adoptKineticRecord(record);
            if (out.kind !== "rung") describeOffRung(cast, mat);
            if (!piece.isDestroyed()) await StuffApi.destruct(piece);
          })
          .catch((err: unknown) => {
            console.error(`Thermal: '${c.getKey()}' could not cast in its mould`, err);
          })
          .finally(() => PENDING_CASTS.delete(minting));
        PENDING_CASTS.add(minting);
        return "cast";
      }
      const was = self.getMaterial();
      self.setMaterial(mat);
      // A food whose heat is on record is on record as what it WAS: that part of it
      // is the new matter now, with the new matter's own flavor.
      if (MixinApi.isComposition(piece) && was !== null) {
        const stale = was.getTemplatePath();
        const makeup = piece.getMakeup();
        if (makeup.some((e) => e.materialPath === stale)) {
          piece.setMakeup(
            makeup.map((e) => (e.materialPath === stale ? { materialPath: out.materialPath, fraction: e.fraction } : e)),
          );
        }
      }
      const rung = c.getLadder()[conv.rung];
      restampProse(piece, rec.data, was, mat, rung?.describes ?? "");
      // ⭐ A vapor in the chamber's air at the rung lays a fused coat on the
      // outside (ruling B): salt thrown into a kiln at peak heat glazes the
      // stoneware in it. The coat's material is the change's to name.
      const chamber = holder !== null && MixinApi.isBurner(holder) ? holder : null;
      if (chamber !== null && MixinApi.isFaced(piece)) {
        const vapors = chamber.getChamberVapors();
        for (const [vapor, coat] of Object.entries(c.getVapor())) {
          if (!((vapors[vapor] ?? 0) > 0)) continue;
          piece.layCoat("outside", coat, 0);
          piece.fuseCoats(rec.data.peakK);
          rec.data.atmosphere.vapors = [...new Set([...rec.data.atmosphere.vapors, vapor])];
        }
      }
      this.kineticRecord = rec.toData();
      return "swap";
    }

    /**
     * The held temperature (K) of a lit, fuelled `Burner` that is
     * heating this body — the furnace **holding** it (a loaf in an
     * oven) or the furnace it **rests on** (a pot on a campfire) — or
     * `null` when nothing does. Read only by {@link restamp}: the
     * furnace supplies the ambient, and the body's own `tau = R*C`
     * supplies the warm-up. The firebox is hot instantly; what climbs
     * is what is in it.
     */
    private heatSourceK(): number | null {
      // ⭐ The fire's heat FOR THIS BODY (ceramics D3): a clamp is hotter
      // in its fire channels than at its skin.
      return this.heatSource()?.heldTemperatureKFor(this as unknown as Stuff) ?? null;
    }

    /**
     * ⭐ The lit, fuelled furnace heating this body — the one it is IN (a
     * loaf in an oven) or ON (a pot on a campfire) — or `null`. The fire
     * itself, so a reader can ask its power as well as its temperature
     * (sugar D2). Distinct from {@link reachableHeatSource}, which is
     * what a recipe can reach from the room.
     */
    public heatSource(): (Stuff & Burner) | null {
      const self = this.thermalHost;
      // `isBurner` narrows the one cast to the container type.
      const lit = (candidate: Stuff | null): (Stuff & Burner) | null => {
        if (candidate === null || !MixinApi.isBurner(candidate)) return null;
        if (!candidate.isLit() || candidate.fuelRemaining() <= 0) return null;
        return candidate;
      };
      const holder = self.getContainer() as unknown as Stuff | null;
      return (
        lit(holder) ??
        lit((self.getPlacement()?.host ?? null) as unknown as Stuff | null) ??
        // ⭐ One hop through a MOULD (the mould seam, ceramics W0): a charge
        // standing in a boot mould in a lit oven is in the oven's heat. Only
        // a mould — a bag in a fire is somebody else's problem.
        (holder !== null && MixinApi.isMould(holder) && MixinApi.isContainable(holder)
          ? lit(holder.getContainer() as unknown as Stuff | null)
          : null)
      );
    }

    /**
     * ⭐ **Seam 1 — the cold twin of {@link heatSourceK}.** The interior
     * temperature (K) of a shut `Coolbox` holding this body, or `null`.
     *
     * `heatSourceK` is hot-only by construction — it asks for a lit
     * `Burner` — and the rule underneath it is not about heat at all:
     * *what HOLDS this body outranks the biome chain.* A shut icebox
     * holds its contents exactly as an oven does, and the chain cannot
     * answer for it, because a `Coolbox` is not `Atmospheric` (and must
     * not be: a cold box does not cool the kitchen).
     *
     * ⚠ The coldest mass is excluded. It is the thing MAKING the
     * interior cold, so handing it its own temperature as ambient would
     * be a body in equilibrium with itself: no drift, no melt, no
     * clock. It reads the room instead, through the walls
     * ({@link lentInsulationR}).
     */
    private holderK(): number | null {
      const self = this.thermalHost;
      const holder = enclosingCoolbox(self);
      if (holder === null) {
        // ⭐ Rung two: in a vessel, a body is at the vessel's temperature (see
        // `vesselAround`). Read in the same position on the pull and
        // the push side as the coolbox, for the same reason.
        const vessel = vesselAround(self);
        return vessel === null ? null : vessel.getContentsTemperature().rawValue();
      }
      const coldest = holder.coldestMass() as unknown as Stuff | null;
      if (coldest !== null && coldest.stuffId === (self as Stuff).stuffId) {
        return null;
      }
      return holder.getContentsTemperature().rawValue();
    }

    /**
     * Resolve the current scope's ambient, freeze the current
     * temperature under the *old* cached ambient, then adopt the new
     * ambient and re-stamp. The single async mutation every re-stamp
     * trigger (placement/move, ambient shift, seal toggle, bulk
     * transfer) calls — the one `await` in the model, kept off the read
     * path. Seeds `lastAmbientK` at first placement.
     *
     * ⚠ (#134, and the size-and-carrying soak boot) It never REJECTS: every
     * trigger fires it and forgets it (a move, a room's ambient shift, a
     * seal toggle), so one object's failed restamp — a freeze with no place,
     * a material read before it was loaded — rejected unhandled and exited
     * the whole world. A failure is said loudly (the server log and the
     * diagnostics store) and the body keeps its cached ambient.
     */
    public async restamp(): Promise<void> {
      try {
        await this.restampNow();
      } catch (err: unknown) {
        console.error(`ThermalMixin.restamp: ${this.thermalHost.stuffId} failed:`, err);
        void DiagnosticApi.record({
          path: null,
          message: `ThermalMixin.restamp: ${err instanceof Error ? err.message : String(err)}`,
          stack: err instanceof Error ? (err.stack ?? null) : null,
        }).catch(() => undefined);
      }
    }

    public settleBeforeMove(): void {
      if (this.heatSource() !== null || this.holderK() !== null) this.reconcileThermal();
    }

    /** {@link restamp}'s body — the only path that may throw. */
    private async restampNow(): Promise<void> {
      // Freeze current T under the OLD ambient first (drift up to now).
      this.reconcileThermal();

      // ⭐ A heat source that HOLDS this body outranks the biome chain:
      // the inside of a lit oven is not the room. `BiomeLogic` walks
      // `Atmospheric` ancestors and a `Burner` is not `Atmospheric`
      // (deliberately — a lit forge must not warm the room it stands
      // in), so the couple is read here, on the body being heated.
      let ambientK = this.lastAmbientK;
      const sourceK = this.heatSourceK();
      const holderCold = sourceK === null ? this.holderK() : null;
      const water = BiomeApi.mediumFor(this.thermalHost);
      this.immersedTag = water.immersed ? water.tag : null;
      const immersedK = water.immersed ? water.temperatureK : null;
      if (sourceK !== null) {
        ambientK = sourceK;
      } else if (holderCold !== null) {
        // ⭐ Seam 1, the push side — same position as `heatSourceK`.
        ambientK = holderCold;
      } else if (immersedK !== null) {
        // ⭐ In the water (underwater D29 seam 3): a thing on the bed or
        // carried down is at the water's temperature, and the water draws
        // heat ~25× faster than air (the conductivity below).
        ambientK = immersedK;
      } else {
        // Resolve the new scope's ambient. ⭐ The scope is the nearest
        // thing outward with air in it — an enclosing placement host
        // that has its own, else the first container up the chain that
        // is `Atmospheric`. A bag, a crate and a carrier are stepped
        // through, because none of them is weather.
        // ⭐ Any Atmospheric scope answers — since the `Atmospheric`
        // widening that includes a `Chamber`, which holds its occupants
        // by placement and is no Container.
        const scope = airScopeOf(this.thermalHost);
        if (scope !== null) {
          try {
            ambientK = (
              await BiomeApi.resolveTemperatureFor(scope)
            ).rawValue();
          } catch (err) {
            // Keep the cached ambient — but SAY it (failure-model W4; the
            // silent-write census's B105 item): a biome chain that cannot
            // resolve would leave this body drifting toward a stale room
            // forever, and nobody would know.
            void DiagnosticApi.record({
              path: null,
              message: `ThermalMixin.restamp: the room's temperature did not resolve: ${err instanceof Error ? err.message : String(err)}`,
              stack: err instanceof Error ? (err.stack ?? null) : null,
            }).catch(() => undefined);
          }
          // ⭐ The push side reads evaporation too (the Coolbox lesson:
          // the day the two sides disagree, a wet jar is cool in one and
          // not the other).
          ambientK -= this.evaporativeDepressionK(ambientK);
        }
      }
      this.lastAmbientK = ambientK;

      // Re-anchor the clock so drift toward the new ambient starts now.
      const nowS = this.thermalNowSeconds();
      if (nowS !== null) this.thermalClockStamp = nowS;
    }

    // ---------- re-stamp triggers ----------

    /**
     * Containment-move witness — the `onMoved` hook `ContainmentApi.move`
     * fires on every mover (carried items, dropped corpses, vessels,
     * bodies). Re-stamps so the object freezes its current temperature
     * under the old scope's ambient and starts drifting toward the new
     * scope's. **Load-bearing under the cached-ambient model** (Step 1.6
     * trigger 1): with a sync read there is no lazy re-resolve, so a
     * move that didn't re-stamp would drift toward a stale ambient
     * forever. This is the one event thermal listens to (the genuine
     * divergence from metabolism's pure-lazy model). Chains any inner
     * `onMoved` witness first.
     */
    public onMoved(
      from: (Stuff & Container) | null,
      to: (Stuff & Container) | null,
    ): void {
      const sup = (Base.prototype as {
        onMoved?: (
          f: (Stuff & Container) | null,
          t: (Stuff & Container) | null,
        ) => void;
      }).onMoved;
      if (typeof sup === "function") sup.call(this, from, to);
      // ⚠ (#134) Moved to NOWHERE: there is no ambient to drift toward, and
      // catching the clock up here would run a freeze with no place for what
      // sets (`DetachedError`). The next placement restamps where it stands.
      if (to === null) return;
      // Detached: `restamp` says its own failures loudly and never rejects
      // (#134); the handler is the belt to that.
      this.restamp().catch((err: unknown) => {
        console.error(`ThermalMixin.onMoved: the restamp of ${this.thermalHost.stuffId} failed:`, err);
      });
    }

    // ---------- internal reads ----------

    /**
     * In-session game-time (seconds), or `null` when no world clock is
     * bootstrapped — thermal stays idle (the metabolism now-source guard
     * verbatim). Production always has a clock; a unit test that hasn't
     * set one up reads `null` and never drifts.
     */
    protected thermalNowSeconds(): number | null {
      if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
        return null;
      }
      return WorldClockApi.getNow().rawValue();
    }
  }
  return ThermalMixin;
}


/* ────────────── the heat history (module-private) ────────────── */

/**
 * Casts a rung has handed a mould and not yet minted (`castInto` clones a
 * row, which is async; the reconcile that reached the rung is sync). A
 * firing's end awaits them so it can say what came out.
 */
const PENDING_CASTS = new Set<Promise<unknown>>();
/** The crop each vessel is minting, by stuff id (see `setCrystals`). */
const CROPS_MINTING = new Map<string, { kg: number }>();
/** Game-seconds in a game-day — a spent liquor's `drainDays`. */
const SECONDS_PER_GAME_DAY = 86_400;

/** The share of a pool a liquid must be before the pool boils at its boil. */
const WET_SHARE = 0.1;

/** The heat a pool of these parts cannot pass, K: the boil of the liquid in it. */
function boilingAmong(parts: readonly CompositionEntry[]): number {
  let ceilingK = Number.POSITIVE_INFINITY;
  for (const { materialPath, fraction } of parts) {
    if (fraction < WET_SHARE) continue;
    const m = MaterialApi.materials().peek(materialPath);
    const boils = m !== null && MixinApi.hasVolatility(m) ? m.getBoilingPoint().rawValue() : 0;
    if (boils > 0) ceilingK = Math.min(ceilingK, boils);
  }
  return ceilingK;
}

/** What a burnt dish says of itself: a burnt piece's own words (`ThermalDose`), of what is in the bowl. */
const BURNT_CONTENTS = "What is in it is burnt through, black and bitter.";

/** Is what stands in it burnt, by the changes heat has made in its parts? A working that scorched it made them too. */
function holdsBurnt(host: Stuff): boolean {
  if (!MixinApi.isBulkable(host) || !host.hasInteriorBulk() || host.isBulkEmpty("interior")) return false;
  return new BlendLabel(host.getBulkPayload("interior"), host.getBulkMaterial("interior")).isBurnt();
}

/** `look` reads each change in words, through the senses its row names; and what a vessel holds, when it is burnt. */
function kineticAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
  opts?: { filter?: readonly string[] },
): string {
  if (!MixinApi.isThermal(host) || host.isDestroyed()) return text;
  const lines = host
    .kineticPhrases()
    .filter((p) => !opts?.filter || !p.senses || p.senses.some((c) => opts.filter!.includes(c)))
    .map((p) => p.phrase)
    .filter((l) => l !== "");
  if ((!opts?.filter || opts.filter.includes("vision")) && holdsBurnt(host)) lines.push(BURNT_CONTENTS);
  if (lines.length === 0) return text;
  const block = lines.join(" ");
  return text && text.length > 0 ? `${text}\n\n${block}` : block;
}

/**
 * ⭐ A piece that kept its identity through a rung says what it is NOW —
 * without being re-classed (ruling C). Where its description names its old
 * material (*lump of limestone*), the name is swapped; where it does not
 * (*length of cordwood*), the rung's `describes` word is put in front. The
 * long description gains one sentence of the new material's appearance,
 * REPLACING the last rung's, so a clay climbing three rungs reads once.
 */
function restampProse(
  piece: Stuff,
  rec: KineticRecordData,
  from: Material | null,
  to: Material,
  describes: string,
): void {
  // Narrowed, never probed (B105): a piece that cannot be described keeps
  // no prose record.
  if (!MixinApi.isVisible(piece) || !MixinApi.isPerceptible(piece)) {
    rec.prose = { prefix: "", sentence: "" };
    return;
  }
  const v = piece;
  const toName = to.getName();
  const fromName = from?.getName() ?? "";
  let short = v.getShortDescription();
  if (rec.prose.prefix !== "" && short.startsWith(`${rec.prose.prefix} `)) {
    short = short.slice(rec.prose.prefix.length + 1);
  }
  let prefix = "";
  const named = fromName !== "" && new RegExp(`\\b${escapeRe(fromName)}\\b`, "i").test(short);
  if (named) {
    short = short.replace(new RegExp(`\\b${escapeRe(fromName)}\\b`, "i"), toName);
  } else if (describes !== "") {
    prefix = describes;
    short = `${describes} ${short}`;
  }
  if (short !== "") v.setShortDescription(short);
  const kw = new Set(v.getKeywords());
  for (const w of toName.split(/\s+/)) if (w) kw.add(w.toLowerCase());
  if (prefix) kw.add(prefix.toLowerCase());
  v.setKeywords([...kw]);
  const looks = to.getAppearance();
  let long = v.getLongDescription().trimEnd();
  if (rec.prose.sentence !== "" && long.endsWith(rec.prose.sentence)) {
    long = long.slice(0, long.length - rec.prose.sentence.length).trimEnd();
  }
  const sentence = looks ? `It is ${looks} now.` : "";
  v.setLongDescription(sentence ? (long ? `${long}\n\n${sentence}` : sentence) : long);
  rec.prose = { prefix, sentence };
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** One numeric dial read, falling back to the literal when unseeded. */
function thermalDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw == null || raw === "") return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * ⭐ Litres of `mat`'s VAPOR row that `kg` of it becomes (D16) — `kg` over the
 * vapor's density — or `null` when it names no vapor (or one with no
 * density). The vapor row loads with the material (`vapourMaterial` is a
 * constituent), so this is a sync read.
 */
function vaporLitres(mat: Material, kg: number): number | null {
  if (!MixinApi.hasVolatility(mat)) return null;
  const path = mat.getVapourMaterial();
  if (path === "") return null;
  const density = MaterialApi.materials().need(path).getDensity().rawValue();
  if (!(density > 0)) return null;
  return (Math.max(0, kg) / density) * 1000;
}

/**
 * ⭐ The STEAM of a boil goes somewhere (D16): `boiledL` litres of liquid
 * left the pot, at `kgPerL`, as a vapor row — into the chamber the pot is
 * in, else the room's air, by the one route. ⭐ A SOLUTION boiling (`solids
 * > 0`) gives off its SOLVENT — the plateau keeps the solids and discards
 * water — so one that names no vapor of its own vents its solvent's
 * (`Solution.getSolvent()`, loaded with the row): a copper of sugar liquor
 * steams like a kettle. A plain liquid that names no vapor gives the air
 * nothing it keeps (authored, not silent).
 */
function ventBoiled(v: Stuff, mat: Material, boiledL: number, kgPerL: number, solids: number): void {
  if (!(boiledL > 0) || !(kgPerL > 0)) return;
  const ownVapor = MixinApi.hasVolatility(mat) && mat.getVapourMaterial() !== '';
  const steamOf =
    !ownVapor && solids > 0 && MixinApi.hasSolution(mat)
      ? MaterialApi.materials().need(mat.getSolvent())
      : mat;
  const litres = vaporLitres(steamOf, boiledL * kgPerL);
  if (litres === null || !(litres > 0) || !MixinApi.hasVolatility(steamOf)) return;
  BiomeApi.vent({ from: v, material: steamOf.getVapourMaterial(), litres });
}

/**
 * A shape row is authored for the GOOD outcome (boots are rubber boots); a
 * piece that came out as something else says so in its own material's
 * words — found by the rubber drive: an under-cured boot read like a good one.
 */
function describeOffRung(cast: Stuff, mat: Material): void {
  const looks = mat.getAppearance() || mat.getName();
  if (!looks || !MixinApi.isVisible(cast)) return;
  cast.setLongDescription(`${cast.getLongDescription().trimEnd()}\n\nIt is ${looks}.`);
}

/* ────────────── the phase-change engine (module-private) ──────────────
 * Moved in whole from the retired ThermalLogic (the Api OO sweep): heat
 * drives phase change; the SHAPE (the latent-heat plateau, the
 * mass↔volume flow) is code; the magnitudes are all real `Material`
 * properties. Reached only through the mixin's `reconcilePhase()` /
 * `reachableHeatK()` methods below — nothing else may call in.
 */

/**
 * The maximum sustained temperature (K) reachable from `position` — the hottest
 * lit `Burner` in its scope (the crafting emergent-reachability principle
 * applied to heat: a smith's control gate is "what's the hottest thing I can
 * reach?"). Returns 0 when nothing hot is in reach. Consumed by
 * `CraftingLogic`'s heat gate (`recipe.requiresHeatK`) — the smithing/cooking
 * temperature-control read.
 */
function reachableHeatSourceImpl(
  position: Stuff,
  band?: { fromK: number; toK: number },
): (Stuff & Burner) | null {
  const scope = (position as unknown as { getContainer(): Stuff | null })
    .getContainer();
  if (scope === null || !MixinApi.isContainer(scope)) return null;
  let best: (Stuff & Burner) | null = null;
  let suited: (Stuff & Burner) | null = null;
  let hottest = 0;
  let suitedK = 0;
  for (const occ of (scope as Stuff & Container).getContents()) {
    const s = occ as unknown as Stuff;
    if (s.isDestroyed() || !MixinApi.isBurner(s)) continue;
    if (!s.isLit() || s.fuelRemaining() <= 0) continue;
    const t = s.getHeldTemperatureK();
    if (t > hottest) {
      hottest = t;
      best = s as unknown as Stuff & Burner;
    }
    if (band && t >= band.fromK && t <= band.toK && t > suitedK) {
      suitedK = t;
      suited = s as unknown as Stuff & Burner;
    }
  }
  return suited ?? best;
}

function reachableHeatForImpl(position: Stuff): number {
  const scope = (position as unknown as { getContainer(): Stuff | null })
    .getContainer();
  if (scope === null || !MixinApi.isContainer(scope)) return 0;
  let hottest = 0;
  for (const occ of (scope as Stuff & Container).getContents()) {
    const s = occ as unknown as Stuff;
    if (s.isDestroyed() || !MixinApi.isBurner(s)) continue;
    if (!s.isLit() || s.fuelRemaining() <= 0) continue;
    const t = s.getHeldTemperatureK();
    if (t > hottest) hottest = t;
  }
  return hottest;
}

// ---------- phase-change internals (module-private free functions) ----------
//
// Heat drives phase change; this is the bidirectional transition engine. The
// SHAPE (the latent-heat plateau, the mass↔volume flow) is code; the
// magnitudes are all real `Material` properties (meltingPoint / boilingPoint /
// latentHeatOfFusion). Off-class so there are no intra-singleton self-calls.

/** Heat capacity `C = mass × specificHeat` (J/K) — mirrors the mixin's own read. */
function thermalCapacityOf(stuff: Stuff, mat: Material | null): number {
  const massKg = (stuff as unknown as { getMass(): Quantity<'kg'> })
    .getMass()
    .rawValue();
  let c = mat ? mat.getSpecificHeat().rawValue() : 0;
  if (c <= 0) c = THERMAL_DEFAULTS.DEFAULT_SPECIFIC_HEAT;
  return massKg * c;
}

/** How near its setting point a cream is when a stir begins to matter to its grain, K. */
const SETTING_SLACK_K = 0.5;

/** Litres of liquid `massKg` of `mat` becomes (`volume = mass / density`). */
function massToLitres(massKg: number, mat: Material): number {
  const density = mat.getDensity().rawValue();
  if (density <= 0) return 0;
  return (massKg / density) * 1000; // m³ → L
}

/**
 * What the phase pass knows about time: now, and how far back the body's
 * own temperature record reaches (a purification clock may not credit
 * history the body never had).
 */
interface PhaseClock {
  nowS: number | null;
  horizonS: number | null;
  /**
   * The drift the reconcile just integrated (its seconds and the body's
   * τ), when the phase pass follows one — `null` from any other caller.
   */
  drift?: { seconds: number; tauS: number } | null;
  /** When the phase pass last looked, if known. */
  lastS?: number | null;
}

function reconcilePhaseImpl(stuff: Stuff, clock: PhaseClock): void {
  // A solid object melting: the latent-heat plateau, then the flow to bulk.
  // ⚠ A meltable VESSEL (a glass bottle — ceramics W0) melts only at its
  // own melting point; below it, it is a vessel, and its contents still
  // freeze and boil by the arm below.
  if (MixinApi.isMeltable(stuff) && MixinApi.isThermal(stuff)) {
    const asVessel = MixinApi.isBulkable(stuff) && stuff.hasInteriorBulk();
    const mp = (stuff as Stuff & Meltable).getMeltingPointK();
    if (!asVessel || (mp > 0 && stuff.getTemperature().rawValue() >= mp)) {
      reconcileMelt(stuff as Stuff & Meltable & Thermal, clock);
      return;
    }
  }
  // A liquid-holding vessel: freeze below its material's melting point (a
  // casting) or boil above its boiling point (steam).
  if (MixinApi.isBulkable(stuff) && MixinApi.isThermal(stuff)) {
    reconcileBulkPhase(stuff as Stuff & Bulkable & Thermal, clock);
  }
}

/**
 * The solid → liquid transition with a latent-heat plateau. While the object
 * sits at/above its melting point, the overshoot heat is absorbed into the
 * latent accumulator and the temperature is clamped back to the melting point
 * (the plateau); once `mass × latentHeatOfFusion` has been absorbed the solid
 * melts — it destructs and its mass flows to a `Bulkable` liquid pool in the
 * scope's `Floor`.
 */
function reconcileMelt(m: Stuff & Meltable & Thermal, clock: PhaseClock): void {
  const mp = m.getMeltingPointK();
  if (mp <= 0) return; // does not melt in the modelled range
  const temp = m.getTemperature().rawValue();
  if (temp < mp) return; // below the melting point — no transition yet

  const mat = MixinApi.isTangible(m) ? m.getMaterial() : null;
  const need = m.getLatentHeatToMeltJ();
  // ⭐ By time, as the freeze banks: a block left out all afternoon and looked
  // at once has melted, however seldom anybody looked.
  const overshootJ = plateauHeatJ(mp, temp, m.lastAmbientK, thermalCapacityOf(m as unknown as Stuff, mat), clock.drift ?? null);
  if (overshootJ > 0) {
    m._absorbLatent(Math.min(overshootJ, Math.max(0, need - m.getLatentAbsorbedJ())));
    m.setContentsTemperature(mp); // clamp — the plateau
  }
  if (need > 0 && m.getLatentAbsorbedJ() >= need) {
    doMelt(m, mat);
  }
}

/**
 * ⭐ Where a melt of `mat` goes (B105) — found BEFORE the solid is destroyed:
 *
 *  1. the vessel holding it, when it will take it (ice in a pail melts into
 *     the pail — it used to look for a floor IN the pail, find none, and
 *     vanish);
 *  2. a pot standing beside it (a bottle in a kiln pools into the
 *     glasshouse's pot — ceramics ruling C);
 *  3. the nearest floor outward (ice in a sack runs out onto the floor the
 *     sack stands on).
 *
 * `null` when the walk ends in a place with no floor (a water place, the
 * open air): the melt joins the place's own medium — a skip, the world's
 * answer. A solid standing NOWHERE has no answer at all: `DetachedError`.
 */
function meltDestination(
  m: Stuff,
  mat: Material,
): { into: Stuff & Bulkable; aff: BulkAffordance } | null {
  const holder = MixinApi.isContainable(m) ? (m.getContainer() as unknown as Stuff | null) : null;
  if (holder === null) {
    throw new DetachedError(`${m.getPresentation()} melted standing nowhere: its melt has no place`);
  }
  if (takesMelt(holder, mat)) return { into: holder as Stuff & Bulkable, aff: "interior" };
  if (MixinApi.isContainer(holder)) {
    const pot = poolVesselIn(holder as Stuff & Container, mat, m);
    if (pot !== null) return { into: pot, aff: "interior" };
  }
  let at: Stuff | null = holder;
  let depth = AIR_SCOPE_DEPTH_CAP;
  while (at !== null && depth-- > 0) {
    if (MixinApi.isContainer(at)) {
      const floor = findScopeFloor(at as Stuff & Container);
      if (floor !== null) return { into: floor, aff: "surface" };
    }
    at = MixinApi.isContainable(at) ? (at.getContainer() as unknown as Stuff | null) : null;
  }
  return null;
}

/** A vessel a melt of `mat` can pool into: not a mould, empty or holding it. */
function takesMelt(v: Stuff, mat: Material): boolean {
  if (!MixinApi.isBulkable(v) || !MixinApi.isThermal(v) || MixinApi.isMould(v)) return false;
  if (!v.hasInteriorBulk()) return false;
  const held = v.getBulkMaterial("interior");
  const amount = v.getBulkAmount("interior").rawValue();
  return !(amount > 0 && held !== null && held.getTemplatePath() !== mat.getTemplatePath());
}

/** The melt completion: destruct the solid and flow its mass where it goes. */
function doMelt(m: Stuff & Meltable, mat: Material | null): void {
  if (!mat) return;
  const solid = m as unknown as Stuff;
  const massKg = MixinApi.isTangible(solid) ? solid.getMass().rawValue() : 0;
  const litres = massToLitres(massKg, mat);
  // Checked first: a melt with no place throws before anything is destroyed.
  const dest = meltDestination(solid, mat);
  // ⭐ What was dissolved in the piece goes with it into the pool.
  const dissolved = MixinApi.isComposition(solid) ? [...solid.getMakeup()] : [];
  const food = meltedFoodRecord(solid);
  void StuffApi.destruct(solid);
  if (dest === null || litres <= 0) return;
  const { into, aff } = dest;
  const cur = into.getBulkAmount(aff).rawValue();
  const payload = into.getBulkPayload(aff);
  if (cur <= 0 || into.getBulkMaterial(aff) === null) into.setBulkMaterial(aff, mat);
  into.setBulkAmount(aff, Quantity.of(cur + litres, "L"));
  if (aff === "interior") {
    const folded = BulkableApi.blendPayloads(
      dissolved.length > 0 ? { ...food, makeup: dissolved } : food,
      litres,
      payload,
      cur,
    );
    if (cur <= 0) Object.assign(folded, { ...food, ...folded });
    else {
      const held = payload?.freshness?.load ?? 0;
      const load = Freshness.blendLoads(food.freshness?.load ?? 0, litres, held, cur);
      if (load > 0) folded.freshness = { load, stamp: food.freshness?.stamp ?? payload?.freshness?.stamp ?? 0 };
      const pathogens = Contamination.blend(food.pathogens ?? {}, litres, payload?.pathogens ?? {}, cur);
      if (!Contamination.isClean(pathogens)) {
        folded.pathogens = pathogens;
        folded.pathogenStamp = food.pathogenStamp ?? payload?.pathogenStamp;
      }
    }
    into.setBulkPayload(aff, Object.keys(folded).length > 0 ? folded : null);
  }
}

/**
 * ⭐ The boil clock: seconds the contents have spent at their boiling
 * point, integrated off the vessel's OWN temperature trajectory since the
 * last read (the cocoon's stifle idiom), banked on the payload. `heldS`
 * is the running total (the purification hold reads it); `sinceS` is
 * this read's share (the fire's power is spent over it, sugar D2). It
 * runs for every material on the plateau. `null` without a world clock (a
 * unit test, a spell with no clock): the hold cannot be timed, so it
 * never completes, and the boil falls back to the overshoot.
 */
function boilHeldSeconds(
  v: Stuff & Bulkable & Thermal,
  aff: BulkAffordance,
  bp: number,
  clock: PhaseClock,
): { heldS: number; sinceS: number } | null {
  const { nowS, horizonS } = clock;
  if (nowS === null) return null;
  const payload = v.getBulkPayload(aff) ?? {};
  const before = payload.boilHeldS ?? 0;
  let held = before;
  // ⚠ Never before the body's own record begins: the trajectory HOLDS its
  // oldest value backwards, which would credit a pot that arrived at the
  // boil with ten minutes of boiling it never did.
  // A pot found boiling for the first time starts its clock where the
  // phase pass last looked — before that nobody saw it boil, and after it
  // the trajectory says exactly when it reached the boil.
  const fromS =
    payload.boilCheckedS ??
    Math.max(
      clock.lastS ?? nowS - THERMAL_DEFAULTS.PURIFY_LOOKBACK_S,
      horizonS ?? nowS,
    );
  if (nowS > fromS) {
    // ⚠ Half a kelvin of slack: the plateau clamps the contents AT the
    // boiling point, and a curve that sits exactly on it is boiling.
    held += v.temperatureTrajectory(fromS, nowS).secondsAtOrAbove(bp - 0.5);
  }
  v.setBulkPayload(aff, { ...payload, boilHeldS: held, boilCheckedS: nowS });
  return { heldS: held, sinceS: held - before };
}

/**
 * ⭐ **What is IN the boiling liquid is held at the boil** (controllers-are-io
 * D8c): a bandage, a cloth, a tool dropped into a pot on the boil takes the
 * liquid's heat for as long as it is in it — the vessel's own reconcile
 * credits each Soilable occupant's clock (`holdAtHeatFor`), so boiling a
 * thing clean is no verb's business: it is what a pot of boiling water
 * does to what is in it. (`boil` was a temperature, not an act.)
 */
function holdOccupantsAtBoil(v: Stuff & Bulkable & Thermal, bp: number): void {
  if (!MixinApi.isContainer(v)) return;
  for (const c of v.getContents() as Stuff[]) {
    if (!c.isDestroyed() && MixinApi.isSoilable(c)) c.holdAtHeatFor(bp, v);
  }
}

/**
 * ⭐⭐ The heat spent on steam this read (sugar D2). Over a lit fire it is
 * the fire's delivered power at the boil — `(T_fire − bp) · C / τ`, the
 * same coupling that warmed the pot — times the seconds spent there. An
 * unread pot boils off what the fire actually gave it, not one
 * capacity's worth per gap, and a watched pot boils no faster for being
 * watched. With no fire, or no clock, the overshoot above the boil is
 * what there is (a pot taken off the fire boils on a moment, then
 * stops).
 */
function boilJoules(
  v: Stuff & Bulkable & Thermal,
  temp: number,
  bp: number,
  held: { heldS: number; sinceS: number } | null,
): number {
  const overshootJ = (temp - bp) * v.thermalCapacityJPerK();
  const source = v.heatSource();
  if (source === null || held === null) return overshootJ;
  const tau = v.getTau().rawValue();
  const spanK = source.getHeldTemperatureK() - bp;
  if (!(tau > 0) || !(spanK > 0)) return overshootJ;
  return ((spanK * v.thermalCapacityJPerK()) / tau) * held.sinceS;
}

/**
 * The thickest a boiling solution gets, kg of solids per litre — sugar
 * with the last of its water gone. A pan never boils past it.
 */
const SOLIDS_CEILING_KG_PER_L = 1.58;

/**
 * ⭐ The boil-down's stages (sugar D1): once the liquor's mass fraction
 * has reached an arrow's `fromW`, the highest such arrow fires — the
 * material swaps and the payload carries (minus the boil clock), the
 * `purifyIfHeld` shape. An arrow with `minPurity` reads the LIQUOR's
 * purity — its payload's (tempering and skimming write it, each crop
 * lowers it), else the row's — and below it fires `elseBecomes` instead:
 * what will not grain is blackstrap (matter-model-overlaps D12). An arrow
 * that names the material already in the pan, or a row nothing resolves,
 * leaves it alone.
 */
function concentrateIfReached(
  v: Stuff & Bulkable & Thermal,
  aff: BulkAffordance,
  mat: Material,
): void {
  if (!MixinApi.hasSolution(mat)) return;
  const arrows = mat.getConcentratesTo();
  if (arrows.length === 0) return;
  const payload = v.getBulkPayload(aff) ?? {};
  const w = mat.solidsMassFraction(
    payload.dissolvedSolidsKgPerL ?? mat.getSolidsKgPerL(),
  );
  let arrow: ConcentrationArrow | null = null;
  for (const a of arrows) if (a.fromW <= w) arrow = a;
  if (arrow === null) return;
  let into = arrow.becomes;
  if (arrow.minPurity !== undefined && arrow.elseBecomes) {
    const purity = payload.purity ?? mat.getPurity();
    if (purity < arrow.minPurity - 1e-9) into = arrow.elseBecomes;
  }
  if (into === mat.getTemplatePath()) return;
  const next = MaterialApi.materials().peek(into);
  if (!next) return;
  const { boilHeldS: _h, boilCheckedS: _c, ...rest } = payload;
  v.setBulkMaterial(aff, next);
  v.setBulkPayload(aff, Object.keys(rest).length > 0 ? rest : null);
}

/**
 * Held at the boil long enough: the contents become what their material
 * says boiling makes of them (fouled water → water, tar → pitch). An arrow
 * that resolves to nothing leaves them alone — you boiled it, and it is
 * unchanged, only hotter.
 */
function purifyIfHeld(
  v: Stuff & Bulkable & Thermal,
  aff: BulkAffordance,
  mat: Material,
  heldS: number | null,
): void {
  if (!MixinApi.hasSolution(mat) || mat.getPurifiedByBoiling() === '') return;
  if (heldS === null || heldS < THERMAL_DEFAULTS.PURIFY_HOLD_S) return;
  const into = MaterialApi.materials().peek(
    mat.getPurifiedByBoiling(),
  );
  if (!into) return;
  const payload = v.getBulkPayload(aff) ?? {};
  const { boilHeldS: _h, boilCheckedS: _c, ...rest } = payload;
  v.setBulkMaterial(aff, into);
  v.setBulkPayload(aff, Object.keys(rest).length > 0 ? rest : null);
}

/**
 * A liquid-holding vessel's onward transitions, keyed on its held bulk's
 * material + the vessel's own temperature: boil to gas above the boiling point
 * (steam — the bulk shrinks away), or solidify below the melting point (a cast
 * solid `Thing` drops into the vessel's scope). The reverse of the melt above,
 * driven by the same heat read — so ice → water → steam falls out for free.
 */
/**
 * ⭐ The heat a freezing pool gave up since it last sat at `mp`, or a melting
 * solid took in (the same sum with the air on the other side) — by TIME, not by
 * how often anybody looked. On the plateau a pool loses
 * `C·(mp − amb)/τ` a second; the reconcile has meanwhile drifted it, as if
 * nothing were freezing, to `T = amb + (mp − amb)·e^(−t/τ)`, so the time it
 * spent there is `τ·ln((mp − amb)/(T − amb))` and the heat is
 * `C·(mp − amb)·ln((mp − amb)/(T − amb))`. Short gaps reduce to the old
 * `(mp − T)·C`; a pool that drifted from above `mp` is credited only the
 * time after it reached it. ⚠ The old figure capped one read at
 * `(mp − amb)·C`, so a damp-blown flask left three hours and read once
 * never set (the ceramics drive, run 24). A pool that has reached ambient
 * has given up everything it ever will: `Infinity`, which the caller caps.
 */
function plateauHeatJ(
  mp: number,
  temp: number,
  ambientK: number,
  capacityJ: number,
  drift: { seconds: number; tauS: number } | null,
): number {
  if (temp === mp) return 0;
  // Which way it is going: down through `mp`, or up.
  const way = temp < mp ? 1 : -1;
  const past = way * (mp - temp) * capacityJ;
  const gap = way * (mp - ambientK);
  if (!(gap > 0)) return past;
  const above = way * (temp - ambientK);
  if (above <= 1e-9) {
    // ⚠ AT (or below) the air the drift cannot say how long the pool sat
    // there: below it, the air warmed over the gap — a sunrise, or a damp
    // mould's evaporative chill easing as it dried (run 29: a damp-blown
    // flask read once after three hours stayed liquid on the old figure).
    // So by the time the drift actually covered: on the plateau a pool loses
    // C·(mp − amb)/τ a second. No drift on record: the old figure.
    if (drift && drift.tauS > 0) return capacityJ * gap * (drift.seconds / drift.tauS);
    return past;
  }
  return capacityJ * gap * Math.log(gap / above);
}

function reconcileBulkPhase(
  v: Stuff & Bulkable & Thermal,
  clock: PhaseClock,
): void {
  const aff: BulkAffordance = v.hasInteriorBulk() ? 'interior' : 'surface';
  const amount = v.getBulkAmount(aff).rawValue();
  if (amount <= 0) return;
  const mat = v.getBulkMaterial(aff);
  if (!mat) return;
  const temp = v.getTemperature().rawValue();

  // ⭐ A mould's spent liquor runs out over its days (matter-model-overlaps
  // D13) — integrated first, so what is left is what the rest reads.
  if (drainSpentLiquor(v, aff, clock.nowS)) {
    if (!(v.getBulkAmount(aff).rawValue() > 0)) return;
  }

  // ⭐ The boil climbs as the solution thickens (sugar D1): the boiling
  // point is the material's at the liquor's own concentration. Water and
  // every other material that authors no elevation boil where they did.
  const solids =
    v.getBulkPayload(aff)?.dissolvedSolidsKgPerL ??
    (MixinApi.hasSolution(mat) ? mat.getSolidsKgPerL() : 0);
  const bp = MixinApi.hasSolution(mat)
    ? mat.boilingPointAt(mat.solidsMassFraction(solids))
    : MixinApi.hasVolatility(mat)
      ? mat.getBoilingPoint().rawValue()
      : 0;

  // ⭐⭐ **Crystallizing** (ceramics S17), the third arm — and the one that
  // fires at ANY temperature: a solution sets crystals when it holds more
  // than its material dissolves at its heat, whether the water left
  // (a salt pan in the sun) or the heat did (alum liquor cooling) — once
  // something STARTS it (D14; the boil plateau is one of the four).
  if (crystallizeIfOver(v, aff, mat, temp, bp > 0 && temp >= bp, clock.nowS)) return;

  if (bp > 0 && temp >= bp) {
    // ⭐⭐ **A gas does not boil away** — it is ALREADY above its boiling
    // point everywhere anybody stands, which is what makes it a gas, and
    // whether it stays put is CLOSURE's job and not temperature's.
    //
    // ⚠ Without this arm a lamp filled with coal gas would be destroyed
    // by its own flame on the first tick, and a gasometer standing in
    // the sun would empty itself. The derivation is the same comparison
    // `requiredClosureFor` makes, so there is one definition of "gas"
    // and it lives on the material.
    if (BulkableApi.requiredClosureFor(mat) === 'sealed') return;
    // ⭐⭐ **The latent-heat plateau** (silk W4) — the boil twin of
    // `reconcileMelt`, and what `Material.latentHeatOfVaporization` always
    // said it was for: the heat above the boiling point is spent turning
    // liquid to steam, and the liquid HOLDS at the boil while it lasts.
    // Before this the whole interior flashed to steam the instant it
    // reached the boiling point, so every pot on every fire in the game
    // boiled dry at 100 °C and nothing could be held at a simmer — which
    // made boiling cloth (and anything else) unrepresentable. A material
    // with no latent heat still flashes, as the doc promises (`0` = an
    // instantaneous transition).
    const latent = MixinApi.hasVolatility(mat) ? mat.getLatentHeatOfVaporization().rawValue() : 0;
    // What leaves is WATER: a solution loses a litre of it per kilogram,
    // and keeps every gram of what was dissolved in it.
    const kgPerL = solids > 0 ? 1 : mat.getDensity().rawValue() / 1000;
    if (latent > 0 && kgPerL > 0) {
      const held = boilHeldSeconds(v, aff, bp, clock);
      const boiledL = boilJoules(v, temp, bp, held) / latent / kgPerL;
      const left = amount - boiledL;
      // ⭐⭐ The STEAM is water: what was dissolved stays behind, so a boil
      // CONCENTRATES (the ceramics drive's salt pan held twelve-hour fires
      // and set no salt while the solids left with the volume). A solution
      // cannot boil past its own solids: it thickens toward them instead
      // (the arrows end it long before).
      const floorL = solids > 0 ? (amount * solids) / SOLIDS_CEILING_KG_PER_L : 0;
      if (left > floorL || solids > 0) {
        // A solution at its ceiling holds there, all solids and no water
        // left to give: it never boils away (its `burnt` arrow, if it
        // authors one, is what ends it).
        const keptL = Math.max(left, floorL);
        ventBoiled(v, mat, amount - keptL, kgPerL, solids);
        v.setBulkAmount(aff, Quantity.of(keptL, 'L'));
        if (solids > 0) {
          v.setBulkPayload(aff, {
            ...(v.getBulkPayload(aff) ?? {}),
            dissolvedSolidsKgPerL: (solids * amount) / keptL,
          });
        }
        v.setContentsTemperature(bp); // the plateau
        purifyIfHeld(v, aff, mat, held?.heldS ?? null);
        holdOccupantsAtBoil(v, bp);
        concentrateIfReached(v, aff, mat);
        return;
      }
    }
    // Boiled dry (or no plateau to hold) — the liquid is gone to steam.
    ventBoiled(v, mat, amount, kgPerL, solids);
    v.setBulkAmount(aff, Quantity.of(0, 'L'));
    v.setBulkMaterial(aff, null);
    return;
  }

  // ⭐ What is dissolved in it lowers it: a sweetened cream is still a cream at 273.
  const mp = MixinApi.hasFusion(mat) ? mat.meltsAtK(v.getBulkPayload(aff)?.makeup ?? []) : 0;
  if (MixinApi.hasFusion(mat) && mp > 0 && temp <= mp) {
    // ⭐⭐ **Freezing honours its latent heat, the mirror of melting.** A
    // pool below its melting point does not solidify on the instant: it
    // PLATEAUS at `mp` while the undershoot `(mp − T)·C` is banked into the
    // latent accumulator, and only when the bank reaches `mass ×
    // latentHeatOfFusion` does the pool actually solidify. (Boil above was
    // left a flip — no boiling feature rides this build; the asymmetry is
    // noted in thermal.md.)
    if (staysInIt(v, mat)) {
      // As cold as it gets while it is freezing, and still all there.
      if (temp < mp) v.setContentsTemperature(mp);
      return;
    }
    const massKg = (amount / 1000) * mat.getDensity().rawValue();
    const specificHeat = mat.getSpecificHeat().rawValue();
    const capacityJ = massKg * specificHeat;
    const undershootJ = plateauHeatJ(mp, temp, v.lastAmbientK, capacityJ, clock.drift ?? null);
    const payload = v.getBulkPayload(aff);
    const need = massKg * mat.getLatentHeatOfFusion().rawValue();
    let removed = payload?.latentRemovedJ ?? 0;
    if (undershootJ > 0) {
      // Capped at what the freeze needs: nothing banks past the whole.
      removed = need > 0 ? Math.min(need, removed + undershootJ) : removed + undershootJ;
      if (!Number.isFinite(removed)) removed = 0;
      v.setBulkPayload(aff, { ...(payload ?? {}), latentRemovedJ: removed });
      v.setContentsTemperature(mp); // clamp — the plateau
    }
    if (!(need > 0) || removed < need) return; // still on the plateau

    // ⭐ The ruin edge: a material freezing ruins (blood hemolyses) mints no
    // cast. The pool stays liquid at `mp`, its freshness load is stamped
    // ruined (reads *rotten*; `transfuse` refuses *spoiled*), and the
    // accumulator clears so a thaw does not re-trigger the ruin.
    if (mat.isRuinedByFreezing()) {
      const cleared = v.getBulkPayload(aff);
      v.setBulkPayload(aff, {
        ...(cleared ?? {}),
        latentRemovedJ: 0,
        freshness: { load: 1, stamp: freezeNowSeconds() },
      });
      return;
    }

    // ⭐ Where it sets, checked before the pool is touched (B105). A vessel
    // that holds things keeps the lump IN it — the pit's water freezes in
    // the pit and thaws back into it (the ceramics finalize drive: a temper
    // pit's 200 L froze out onto the yard and never came back). One that
    // holds no things drops it beside; standing nowhere, it has no beside.
    const scope = MixinApi.isContainer(v)
      ? (v as unknown as Stuff)
      : MixinApi.isContainable(v)
        ? (v.getContainer() as unknown as Stuff | null)
        : null;
    if (!MixinApi.isMould(v) && (scope === null || !MixinApi.isContainer(scope))) {
      throw new DetachedError(`${v.getPresentation()} froze standing nowhere: what set in it has no place`);
    }

    // Solidify — the liquid becomes a cast solid of the same material.
    // ⭐⭐ **The set site asks the CONTAINER first** (dairy D9): a mould
    // keeps what set in it, in its own shape (an ice pan → a block; an
    // ingot mould → an ingot); any other vessel falls back to the
    // material's `castTemplate` (water → a lump of ice; a metal → the
    // generic `/stuff/thing/casting/Casting`), in it or beside it (above).
    const setPayload = v.getBulkPayload(aff);
    v.setBulkAmount(aff, Quantity.of(0, 'L'));
    v.setBulkMaterial(aff, null);
    v.setBulkPayload(aff, null);
    if (MixinApi.isMould(v)) {
      // ⭐ A metal is the same material molten or set, so the pool stamps
      // the mould's shape row (one ingot row for copper, tin and iron); a
      // `liquid`-tagged pool (water) has its own solid row (ice), which the
      // shape row authors and keeps.
      const casting = v
        .castInto({
          material: mat,
          massKg,
          payload: setPayload,
          stampMaterial: !mat.hasTag('liquid'),
          // ⭐ (ceramics D22) The pool sets at its melting point; what heat
          // it was POURED with is the mould's record (`receivedPour`).
          temperatureK: mp,
        })
        // A cast that cannot be made throws (B104); a freeze runs inside a
        // read, so nothing waits on it — said here, not left unhandled.
        .catch((err: unknown) => {
          console.error('Thermal: what froze in the mould could not be cast', err);
        });
      noteSetting(v, casting);
      return;
    }
    const lump = setLump(scope as Stuff & Container, mat, massKg, setPayload, mp).catch((err: unknown) => {
      console.error('Thermal: what froze could not be set', err);
    });
    noteSetting(v, lump);
  }
}

/**
 * ⭐ A drink that freezes where no block of it could stand stays where it is:
 * in a closed bottle, a keg, a skin, which hold no things, and in a vat or a pan
 * that is at work on it, whose batch a block would be the end of. It goes no
 * colder than its freezing point, and nothing is lost: the bottle is as full in the
 * morning, and the ferment, which the cold had stopped long before, goes on. ⚠ It
 * is slush in there and says nothing of it. (Water, metal, wax and fat are as
 * they were: a lump, in the vessel or beside it.)
 */
function staysInIt(v: Stuff & Bulkable, mat: Material): boolean {
  if (!MixinApi.hasPerishability(mat) || !MixinApi.hasSolution(mat) || MixinApi.isMould(v)) return false;
  if (!MixinApi.isContainer(v) || MixinApi.isFractionating(v)) return true;
  return MixinApi.isMaturing(v) && v.getMaturationPhase() === "active";
}

/** What is setting out of a vessel's pool, until it stands: the pool is empty at once, and the lump is a clone away. */
const settingIn = new Map<string, Promise<unknown>>();

function noteSetting(v: Stuff, standing: Promise<unknown>): void {
  settingIn.set(v.stuffId, standing);
  const stood = (): void => {
    if (settingIn.get(v.stuffId) === standing) settingIn.delete(v.stuffId);
  };
  void standing.then(stood, stood);
}

/**
 * The lump a pool sets as in a vessel that is not a mould — the material's
 * own cast row, in the vessel when it holds things, else beside it. ⚠ A row that will not mint, or is not a
 * thing that can stand there, throws (B105 — it was swallowed and the pool,
 * already emptied, was lost).
 */
async function setLump(
  scope: Stuff & Container,
  mat: Material & Fusion,
  massKg: number,
  setPayload: BulkPayload | null,
  setsAtK: number,
): Promise<void> {
  const cast = await StuffApi.clone<Stuff>(mat.getCastTemplate());
  if (!(MixinApi.isTangible(cast) && MixinApi.isVisible(cast) && MixinApi.isPerceptible(cast) && MixinApi.isContainable(cast))) {
    await StuffApi.destruct(cast);
    throw new TypeError(`Thermal: '${mat.getCastTemplate()}' is not a thing a pool could set as`);
  }
  // Stamp material/prose/keywords only when the row authored no material of
  // its own (the generic cast, the generic frozen drink) — ice-block rows ship their own.
  const generic = cast.getMaterial() === null;
  if (generic) {
    const [shape, state, name] = MixinApi.isFresh(cast)
      ? ['block', 'frozen', `block of frozen ${mat.getName()}`]
      : ['lump', 'cast', `cast lump of ${mat.getName()}`];
    cast.setShortDescription(name);
    cast.setKeywords([shape, state, ...mat.getName().split(/\s+/)]);
    cast.setMaterial(mat);
  }
  cast.setMass(Quantity.of(massKg, 'kg'));
  // ⭐ The pool's composition sets into the lump (ceramics ruling C).
  const dissolved = setPayload?.makeup;
  if (dissolved && dissolved.length > 0 && MixinApi.isComposition(cast)) cast.setMakeup(dissolved);
  setFoodRecord(cast, setPayload, setsAtK, !generic);
  ContainmentApi.move(cast as Stuff & Containable, scope);
}

/**
 * ⭐⭐ **A food that sets is the same food** (food-and-drink D37): its cook, its
 * grade, what lives in it and what was in it that no ingredient names all go
 * with it, or a freezer would be a way to clean a bad cream. It comes out as
 * cold as it set. What a piece has no word for it keeps by, for the melt; and what
 * was somebody's is still theirs.
 *
 * ⭐ `eatenSet` is a food meant to be frozen (it has a frozen form of its own), and
 * the GRAIN of one is the hand's: worked while it was setting (`nucleated`) it is
 * fine; left alone it grows a few long crystals and comes out a band poorer. Milk
 * that froze in its pail is only milk that froze.
 */
function setFoodRecord(cast: Stuff, payload: BulkPayload | null, setsAtK: number, eatenSet: boolean): void {
  if (!MixinApi.isFresh(cast)) return;
  if (MixinApi.isThermal(cast)) cast.setContentsTemperature(setsAtK);
  if (payload === null) return;
  const { latentRemovedJ: _j, nucleated: _n, contentsOwner, ...rest } = payload;
  cast.setImparted(payload, rest);
  if (payload.freshness) cast.setMicrobialLoad(payload.freshness.load);
  if (payload.pathogens && MixinApi.isContaminable(cast)) cast.setPathogenLoads({ ...payload.pathogens });
  if (MixinApi.isGraded(cast)) {
    const made = Grade.of(payload.grade ?? 'fair');
    cast.setGrade(payload.nucleated || !eatenSet ? made : Grade.fromOrdinal(made.getOrdinal() - 1));
  }
  if (contentsOwner !== undefined && MixinApi.isMadeFrom(cast)) cast.recordMadeBy(contentsOwner);
  if (!MixinApi.isCrafted(cast)) return;
  if (payload.maker) cast.setMaker(payload.maker);
  if (payload.craftedAt !== undefined) cast.setCraftedAt(payload.craftedAt);
  if (payload.recipeId) cast.setRecipe(payload.recipeId);
}

/** …and one that melts is still that food: {@link setFoodRecord}, the other way. */
function meltedFoodRecord(solid: Stuff): BulkPayload {
  if (!MixinApi.isFresh(solid)) return {};
  const load = solid.getMicrobialLoad();
  const pathogens = MixinApi.isContaminable(solid) ? solid.getPathogenLoads() : {};
  const nowS = freezeNowSeconds();
  // What it was as a pour, first: whatever has changed since is said over it.
  const { freshness: _f, pathogens: _p, pathogenStamp: _s, makeup: _m, ...poured } = solid.getPoured() ?? {};
  const owner = MixinApi.isChattel(solid) ? solid.stampedOwner() : null;
  return {
    ...poured,
    ...(owner !== null ? { contentsOwner: owner } : {}),
    ...solid.getImparted(),
    ...(load > 0 ? { freshness: { load, stamp: nowS } } : {}),
    ...(Object.keys(pathogens).length > 0 ? { pathogens, pathogenStamp: nowS } : {}),
    ...(MixinApi.isGraded(solid) ? { grade: solid.getGrade().getBand() } : {}),
    ...(MixinApi.isCrafted(solid) && solid.getMaker() ? { maker: solid.getMaker() } : {}),
    ...(MixinApi.isCrafted(solid) && solid.getRecipe() ? { recipeId: solid.getRecipe() } : {}),
  };
}

/**
 * The hold a crystallizing liquor is in (D14): its dissolved solids (the
 * payload's, else the row's) against what it dissolves at `tempK`, and what
 * it sets — `null` when the material authors no solubility or no crop.
 */
function holdOf(
  v: Stuff & Bulkable & Thermal,
  aff: BulkAffordance,
  mat: Material,
  tempK: number,
): { held: number; solubility: number; into: CrystallizesTo } | null {
  if (!MixinApi.hasSolution(mat)) return null;
  const solubility = mat.solubilityAt(tempK);
  const into = mat.getCrystallizesTo();
  if (solubility === null || !(solubility > 0) || into === null) return null;
  const held = v.getBulkPayload(aff)?.dissolvedSolidsKgPerL ?? mat.getSolidsKgPerL();
  return { held, solubility, into };
}

/**
 * ⭐⭐ **What starts a crop** (D14) — four terms, one piece of state:
 *
 *  - a SEED — derived: the vessel holds a solid of the crop (a piece of
 *    sugar put in the cone, or the crop already set there);
 *  - a STIR — `payload.nucleated`, stamped by `noteAgitated` (and by every
 *    set, so a crop once started keeps growing as the liquor cools);
 *  - DEEP COOLING — derived: held/solubility at or past the material's
 *    `metastableRatio` (absent, 1: any excess starts at once, as shipped);
 *  - the DRYING EDGE — derived: the liquor is losing water in the open, on
 *    the boil plateau or in a maturing vessel with an active batch (a salt
 *    pan, a boiling brine).
 *
 * `coarse` — deep cooling was the only term: it started on its own, and a
 * crop that does is a coarse mass, a band lower.
 */
function nucleationOf(
  v: Stuff & Bulkable & Thermal,
  aff: BulkAffordance,
  mat: Material,
  hold: { held: number; solubility: number; into: CrystallizesTo },
  boiling: boolean,
): { started: boolean; coarse: boolean } {
  const host = v as unknown as Stuff;
  const stirred = v.getBulkPayload(aff)?.nucleated === true;
  const seeded = seedsOf(host, hold.into).length > 0;
  const drying = boiling || (MixinApi.isMaturing(host) && host.getMaturationPhase() === 'active');
  const ratio = MixinApi.hasSolution(mat) ? mat.getMetastableRatio() : 1;
  const deep = hold.held / hold.solubility >= ratio - 1e-9;
  const started = stirred || seeded || drying || deep;
  return { started, coarse: started && !stirred && !seeded && !drying };
}

/**
 * The solids of the crop a vessel HOLDS — its product, or what the product
 * sets as in a shape (`productAs`) — the seed term (D14).
 */
function seedsOf(host: Stuff, into: CrystallizesTo): Stuff[] {
  if (!MixinApi.isContainer(host)) return [];
  const crops = new Set([into.product, ...Object.values(into.productAs ?? {})]);
  return (host.getContents() as unknown as Stuff[]).filter(
    (c) => !c.isDestroyed() && MixinApi.isTangible(c) && crops.has(c.getMaterial()?.getTemplatePath() ?? ''),
  );
}

/**
 * ⭐⭐ **The crystallize arm** (ceramics S17, D32; matter-model-overlaps
 * D12–D14). A bulk whose material authors `solubility` and
 * `crystallizesTo`, holding more dissolved solids (`payload.
 * dissolvedSolidsKgPerL`, else the material's own `solidsKgPerL`) than
 * `solubilityAt(T)`, sets the EXCESS — **once something has started it**
 * ({@link nucleationOf}); until then it HOLDS, supersaturated. A liquor
 * whose purity is under the row's `minCrystalPurity` will not grain at all
 * (blackstrap). Where the crop goes:
 *
 *  - in a mold, kept in the mold's shape (`castInto`) — its material the
 *    shape's (`productAs`, else `product`) — and a crop already setting
 *    there GROWS rather than a second one minting;
 *  - in any other vessel, a lump of crystals beside it (the product's own
 *    `castTemplate`), grown the same way.
 *
 * Its grade is the batch's, `min`'d with the mould's (`carryPayload`), one
 * band lower when the liquor started on its own. The crystals take out
 * solute ONLY, so the liquor left is less pure — `(S·p − x)/(S − x)` for `x`
 * set out of `S` solids — and its grade is read off that purity by the
 * row's thresholds. What becomes of the saturated liquor is the one choice:
 *
 *  - ⭐ while the vessel is still concentrating it (a maturing host with an
 *    active batch — the pan the sun is working) it STAYS, its own
 *    material, so the crop keeps growing as the water keeps leaving and
 *    the total set is the same however often anybody looks;
 *  - otherwise the liquor is SPENT: its material swaps to
 *    `crystallizesTo.residue` (brine's bittern, a strike's molasses) and,
 *    in a mold, it runs off by the one drip (`BulkableApi.drip` — into the
 *    vessel the mold stands in or on, else to the ground) — at once, or
 *    over the row's `drainDays` ({@link drainSpentLiquor}). In any other
 *    vessel the residue stays, the mother liquor.
 *
 * Returns true when it changed the slot (the caller stops for this read).
 */
function crystallizeIfOver(
  v: Stuff & Bulkable & Thermal,
  aff: BulkAffordance,
  mat: Material,
  tempK: number,
  boiling: boolean,
  nowS: number | null,
): boolean {
  if (!MixinApi.hasSolution(mat)) return false;
  const hold = holdOf(v, aff, mat, tempK);
  if (hold === null) return false;
  const { held, solubility, into } = hold;
  const litres = v.getBulkAmount(aff).rawValue();
  if (!(litres > 0)) return false;
  const payload: BulkPayload = v.getBulkPayload(aff) ?? {};
  if (!(held > solubility + 1e-9)) {
    // Back under saturation: whatever started it has nothing left to start.
    if (payload.nucleated === true && held < solubility - 1e-9) {
      const { nucleated: _n, ...rest } = payload;
      v.setBulkPayload(aff, Object.keys(rest).length > 0 ? rest : null);
    }
    return false;
  }
  // ⭐ Too impure to grain at all — blackstrap holds whatever it holds.
  const purity = payload.purity ?? mat.getPurity();
  if (purity < mat.getMinCrystalPurity() - 1e-9) return false;
  const terms = nucleationOf(v, aff, mat, hold, boiling);
  if (!terms.started) return false; // ⭐ supersaturated, and HOLDING
  const product = MaterialApi.materials().peek(into.product);
  if (!product) return false;

  // ⭐ Where the crystals go, checked before the liquor changes (B105): a
  // mould keeps them; any other vessel sets them beside it, and one standing
  // nowhere has no beside — the solids used to leave the liquor and vanish.
  const host = v as unknown as Stuff;
  const concentrating = MixinApi.isMaturing(host) && host.getMaturationPhase() === 'active';
  const mould = MixinApi.isMould(host) ? host : null;
  if (mould === null) {
    const at = MixinApi.isContainable(v) ? (v.getContainer() as unknown as Stuff | null) : null;
    if (at === null || !MixinApi.isContainer(at)) {
      throw new DetachedError(`${v.getPresentation()} set crystals standing nowhere: they have no place`);
    }
  }
  // (A mold's spent liquor runs off to what is under it by the one drip —
  // over nothing at all, it runs away: `drip` reports it `lost`.)
  // The crop's shape, and what the crop IS in that shape (D13).
  const shape = mould ? mould.castTemplateFor(product) : MixinApi.hasFusion(product)
    ? product.getCastTemplate()
    : '';
  const crop = MaterialApi.materials().peek(mat.productFor(shape)) ?? product;

  // ⭐ The mass balance (D12): the crystals are solute only.
  const solidsKg = held * litres;
  const excessKg = Math.min((held - solubility) * litres, solidsKg * purity);
  const leftKg = solidsKg - excessKg;
  const leftPurity = purity < 1 && leftKg > 0 ? Math.max(0, (solidsKg * purity - excessKg) / leftKg) : purity;
  // ⚠ The liquor keeps its volume: a solute's share of a solution's volume
  // is small, and the volume is what the water does (the evaporative window
  // moves it) — subtracting the crystals' volume made a pan whose window
  // had run ahead of its reads lose its whole liquor to the crop.
  const liquorL = litres;
  const spentAs = concentrating ? mat : (MaterialApi.materials().peek(into.residue) ?? mat);
  const gradeLeft = purity < 1 && MixinApi.hasSolution(spentAs) ? spentAs.gradeAtPurity(leftPurity) : null;
  const liquorPayload: BulkPayload = {
    ...payload,
    dissolvedSolidsKgPerL: leftKg / liquorL,
    nucleated: true,
    ...(purity < 1 ? { purity: leftPurity } : {}),
    ...(gradeLeft !== null ? { grade: gradeLeft } : {}),
  };
  v.setBulkAmount(aff, Quantity.of(liquorL, 'L'));
  v.setBulkPayload(aff, liquorPayload);
  if (!concentrating) {
    if (spentAs !== mat && liquorL > 0) v.setBulkMaterial(aff, spentAs);
    if (mould !== null && liquorL > 0) {
      const days = into.drainDays ?? 0;
      if (days > 0 && nowS !== null && nowS > 0) {
        // ⭐ It runs out over its days (D13): two stamps and one wake.
        if (liquorPayload.liquorDrainDueS === undefined) {
          const due = nowS + days * SECONDS_PER_GAME_DAY;
          v.setBulkPayload(aff, { ...liquorPayload, liquorDrainStampS: nowS, liquorDrainDueS: due });
          v.setLiquorWakeAtS(due);
        }
      } else {
        // ⭐ A spent pan's bittern runs to what is under it, and with
        // nothing under the pan, to the ground (the one drip) — at once.
        BulkableApi.drip({ from: v.getBulk(aff), litres: liquorL });
      }
    }
    if (liquorL <= 0) {
      v.setBulkMaterial(aff, null);
      v.setBulkPayload(aff, null);
    }
  }
  // A set runs inside a read: nothing waits on the crop, so a failure is said.
  // ⭐ The crystals are the batch set solid: they take the liquor's payload
  // — its grade, maker and time made — as any pool sets into its cast (D3);
  // started on its own, they are a coarse mass a band lower (D13).
  const cropPayload = terms.coarse ? coarsened(payload, mould) : payload;
  void setCrystals(v, crop, shape, excessKg, cropPayload, into).catch((err: unknown) => {
    console.error('Thermal: the crystals could not be set', err);
  });
  return true;
}

/**
 * A crop that started on its own is a coarse mass (D13): its grade —
 * `min(batch, mould)` — one band lower. Neither graded: nothing to lower.
 */
function coarsened(payload: BulkPayload, mould: Stuff | null): BulkPayload {
  const batch = payload.grade !== undefined && Grade.isBand(payload.grade) ? Grade.of(payload.grade) : null;
  const own = mould !== null && MixinApi.isGraded(mould) ? mould.getGrade() : null;
  const grade = own === null ? batch : batch === null ? own : own.min(batch);
  if (grade === null) return payload;
  return { ...payload, grade: Grade.fromOrdinal(grade.getOrdinal() - 1).getBand() };
}

/**
 * ⭐ A mould's spent liquor running out over the row's `drainDays` (D13):
 * the share of what is left that the time since the last integration is of
 * the time still to go, dripped by the one drip — all of it at the due
 * time, when the stamps and the wake clear. Returns true when it moved
 * anything.
 */
function drainSpentLiquor(v: Stuff & Bulkable & Thermal, aff: BulkAffordance, nowS: number | null): boolean {
  if (!MixinApi.isMould(v as unknown as Stuff)) return false;
  const payload = v.getBulkPayload(aff);
  const due = payload?.liquorDrainDueS;
  if (payload === null || due === undefined || nowS === null || !(nowS > 0)) return false;
  const stamp = payload.liquorDrainStampS ?? nowS;
  if (!(nowS > stamp)) return false;
  const litres = v.getBulkAmount(aff).rawValue();
  const through = nowS >= due;
  const share = through ? 1 : (nowS - stamp) / (due - stamp);
  if (litres > 0) {
    // Over nothing at all it runs away (the drip reports it `lost`).
    BulkableApi.drip({ from: v.getBulk(aff), litres: litres * share });
  }
  const after = v.getBulkPayload(aff);
  if (through || !(v.getBulkAmount(aff).rawValue() > 1e-9)) {
    if (v.getBulkAmount(aff).rawValue() <= 1e-9) {
      v.setBulkAmount(aff, Quantity.of(0, 'L'));
      v.setBulkMaterial(aff, null);
      v.setBulkPayload(aff, null);
    } else if (after !== null) {
      const { liquorDrainStampS: _s, liquorDrainDueS: _d, ...rest } = after;
      v.setBulkPayload(aff, Object.keys(rest).length > 0 ? rest : null);
    }
    if (v.getLiquorWakeAtS() !== 0) v.setLiquorWakeAtS(0);
    return true;
  }
  if (after !== null) v.setBulkPayload(aff, { ...after, liquorDrainStampS: nowS });
  return true;
}

/**
 * Lay `kg` of `product` crystals where the vessel keeps them: a crop
 * already there (in the mold, or beside a plain vessel) of the same
 * material grows; otherwise one is set — `castInto` in a mold, the
 * product's own cast row beside anything else.
 */
async function setCrystals(
  v: Stuff & Bulkable & Thermal,
  product: Material,
  shape: string,
  kg: number,
  liquor: BulkPayload | null,
  into: CrystallizesTo,
): Promise<void> {
  if (!(kg > 0)) return;
  const self = v as unknown as Stuff;
  // ⭐ One crop in the making per vessel: while its cast is minting (async),
  // a later read's crystals join it rather than starting another. A boil
  // read a hundred times in one clock advance started a hundred casts, each
  // a full containment move, and the world stopped answering (the ceramics
  // drive D, run 30 — a live CPU profile, 87 % in `castInto`).
  const minting = CROPS_MINTING.get(self.stuffId);
  if (minting) {
    minting.kg += kg;
    return;
  }
  const mould = MixinApi.isMould(self) ? self : null;
  const outer = MixinApi.isContainable(self) ? (self.getContainer() as unknown as Stuff | null) : null;
  const scope = (mould ?? outer) as (Stuff & Container) | null;
  if (scope === null || !MixinApi.isContainer(scope as Stuff)) {
    throw new DetachedError(`${self.getPresentation()} has no place for its crystals`);
  }
  for (const c of scope.getContents()) {
    const s = c as unknown as Stuff;
    if (s === self || s.isDestroyed() || !MixinApi.isTangible(s)) continue;
    if (s.getTemplatePath() !== shape) continue;
    if (s.getMaterial()?.getTemplatePath() !== product.getTemplatePath()) continue;
    s.setMass(Quantity.of(s.getMass().rawValue() + kg, 'kg'));
    return;
  }
  // ⭐ The seed joins the first crop (D14): its mass is in the cast, and the
  // piece is gone into it.
  const seeds = seedsOf(self, into);
  for (const seed of seeds) if (MixinApi.isTangible(seed)) kg += seed.getMass().rawValue();
  const crop = { kg };
  CROPS_MINTING.set(self.stuffId, crop);
  try {
    let cast: Stuff;
    if (mould) {
      cast = await mould.castInto({ material: product, massKg: kg, payload: liquor, stampMaterial: true });
    } else {
      // ⚠ A row that will not mint, or cannot stand beside the vessel,
      // throws (B105 — it was swallowed, and the crop lost).
      cast = await StuffApi.clone<Stuff>(shape);
      if (!(MixinApi.isTangible(cast) && MixinApi.isVisible(cast) && MixinApi.isPerceptible(cast) && MixinApi.isContainable(cast))) {
        await StuffApi.destruct(cast);
        throw new TypeError(`Thermal: '${shape}' is not a thing crystals could set as`);
      }
      if (cast.getMaterial() === null) {
        cast.setMaterial(product);
        cast.setShortDescription(`${product.getName()} crystals`);
        cast.setKeywords(['crystals', 'crystal', ...product.getName().split(/\s+/)]);
      }
      ContainmentApi.move(cast as Stuff & Containable, scope);
    }
    // Whatever joined the crop while it was minting is in it now.
    if (MixinApi.isTangible(cast)) cast.setMass(Quantity.of(crop.kg, 'kg'));
    for (const seed of seeds) if (!seed.isDestroyed()) await StuffApi.destruct(seed);
  } finally {
    CROPS_MINTING.delete(self.stuffId);
  }
}

/** Game-seconds for a freeze-ruin freshness stamp, or 0 before boot. */
function freezeNowSeconds(): number {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return 0;
  return WorldClockApi.getNow().rawValue();
}

/**
 * ⭐ A vessel in `scope` that a melt of `mat` can pool into: `Bulkable &
 * Thermal`, not a mould, with an interior that is empty or already holds
 * this material — the smelt's `crucibleIn` rule, here because a melt is
 * the phase engine's.
 */
function poolVesselIn(
  scope: Stuff & Container,
  mat: Material,
  melting: Stuff,
): (Stuff & Bulkable & Thermal) | null {
  for (const c of scope.getContents()) {
    const v = c as unknown as Stuff;
    if (v === melting || v.isDestroyed() || !takesMelt(v, mat)) continue;
    return v as Stuff & Bulkable & Thermal;
  }
  return null;
}

/** The scope's puddle-bearing `Floor` — a surface-bulk fixture / content (the
 * WeatherLogic.findRoomFloor precedent). */
function findScopeFloor(scope: Stuff & Container): (Stuff & Bulkable) | null {
  const s = scope as unknown as Stuff;
  if (MixinApi.isAdornable(s)) {
    for (const fx of s.getFixtures()) {
      const f = fx as unknown as Stuff;
      if (MixinApi.isBulkable(f) && f.hasSurfaceBulk()) {
        return f as Stuff & Bulkable;
      }
    }
  }
  for (const c of scope.getContents()) {
    const co = c as unknown as Stuff;
    if (MixinApi.isBulkable(co) && co.hasSurfaceBulk()) {
      return co as Stuff & Bulkable;
    }
  }
  return null;
}
