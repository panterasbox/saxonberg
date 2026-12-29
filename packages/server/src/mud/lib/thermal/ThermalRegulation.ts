/**
 * ThermalRegulationMixin — the living body's Option-C thermoregulation:
 * the Phase-2 layer that finally **drives** `coreTemperature`. It
 * composes over `ThermalMixin`'s passive substrate (the body holds a
 * stamped temperature it drifts to when regulation fails) and over
 * `MetabolicMixin` (it spends metabolism's reserves to defend a
 * setpoint).
 *
 * **Mirrors MetabolicMixin.** Reconcile-on-read by overriding
 * `getVitalSign` for `coreTemperature` (the `getReserve` analogue) — and
 * it stays SYNC: the reconcile reads a **cached effective ambient**
 * (refreshed only at re-stamp events, never a live async biome call on
 * the read path), so `getVitalSign` keeps its sync signature and the
 * whole vitals read surface — `getConditionBand`, the cockpit poll, the
 * MQL re-resolve — is unaffected. The reconcile sub-steps elapsed
 * game-time like metabolism's, with the same first-touch and linkdead
 * guards (no far-past guard: sleep D14).
 *
 * ⭐⭐ **A heat budget, solved in closed form** (cast-in-winter D1, D2).
 * The body makes heat by what it is doing (`M`, rest plus the seat's
 * effort), loses a fixed share by breathing (`thermal.insensibleShare`),
 * and loses the rest through its tissue, its clothes and the air film
 * (wind and wetness widen the conductance; a sleeve narrows it). Five
 * honest regimes follow, each held constant over a SEGMENT that ends at
 * the next event (a reserve or the carried load reaching zero, the core
 * crossing a line the cascade reads, or now):
 *
 * - **neutral**: the loss at the coldest skin a body keeps without
 *   shivering (ISO 11079's neutral skin) is covered by what it makes;
 *   carried heat sheds for free up to the vasodilated loss, then by sweat;
 * - **shiver**: the shortfall is shivered for, at satiation's own price
 *   (a basal minute buys a resting minute's watts), up to
 *   `COLD_SPEND_MAX_BASAL_MULT`; carried work heat pays first;
 * - **losing**: shivering flat out is not enough and the core relaxes
 *   exactly toward `T_air + (usable + shiver) / G`;
 * - **sweat**: a surplus is sweated off at hydration's price, capped by
 *   the wet-bulb ceiling and what it wears;
 * - **overheating**: more surplus than sweat can carry, and the core
 *   climbs toward its own steady state.
 *
 * An **ectotherm**, or a body that runs no living processes, drifts
 * passively toward the air (cold → torpor, hot → death).
 *
 * Operational reference (graduated at sweep): `docs/subsystems/thermal.md`.
 */

import type { NestingConstructor, FieldMeta } from "../mixin";
import type { MarkupAugmenter } from "../../api/mml";
import type { Stuff } from "../stuff/Stuff";
import type { Containable } from "../spatial/Containable";
import type { Reserved } from "../reserve/Reserved";
import type { Vitals, VitalSign } from "../vitals/Vitals";
import type { Organism } from "../species/Organism";
import type { Thermal } from "./Thermal";
import type { AfflictionRecord, StabilizingAct } from "../../platform/idea/Condition";
import type { RoomHeatExchange } from "./RoomHeatExchange";
import type { Attended } from "../creature/Attended";
import { Evaporation } from '../material/Evaporation';
import { Quantity, M2K_PER_W_PER_CLO } from "../quantity";
import { MaterialApi } from "../../api/material";
import { CelestialApi } from "../../api/celestial";
import { K_AIR, K_WATER } from "../slot/Wearable";
import type { IntegumentLayer } from "../../platform/idea/species/BodyPlan";
import type { Unit } from "../quantity";
import { MixinApi } from "../../api/mixin";
import { ExecutionContextApi } from '../../api/execution-context';
import { StuffApi } from "../../api/stuff";
import { BiomeApi } from "../../api/biome";
import { WorldClockApi, type ClockHandle } from "../../api/worldclock";
import { MessageApi } from "../../api/message";
import { Mml } from "../../api/mml";
import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../config/AppSettings";
import { TemplatePaths } from "../paths";
import { THERMAL_DEFAULTS } from "./Thermal";
import { METABOLIC_DEFAULTS } from "../metabolism/Metabolic";
import { Decay } from "../Decay";


/** Numeric AppSetting read with a seeded-literal fallback (test/pre-warm safe). */
function readDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === "" || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The inner-host surface the regulation layer composes over — Thermal
 * (passive drift + cached ambient), Vitals (the driven `coreTemperature`
 * + conditions + death seam), Reserved (the fuel/water it spends),
 * Organism (species → bodyplan strategy), Containable (the scope whose
 * ambient it resolves). The `MetabolicHost` intersection-cast idiom.
 */
type RegulationHost = Stuff &
  Attended &
  Thermal &
  Vitals &
  Reserved &
  Organism &
  Containable;

/**
 * ⭐ The longest a living body waits between thermal wakes (organism-biology
 * D17) — one game hour, the mould's `MOULD_SET_STEP_S` shape. It bounds what
 * the crossing projection holds still (the room, the weather, the reserves).
 * A constant, not a dial.
 */
const THERMAL_WAKE_STEP_S = 3600;

/** The regimes a segment of the heat budget can be in (D1). */
export type ThermalRegime = "drift" | "neutral" | "shiver" | "losing" | "sweat" | "overheating";
type Regime = ThermalRegime;

/** ⭐ A body's heat budget as it stands — {@link ThermalRegulation.heatBudget}. */
export interface HeatBudgetReport {
  /** Body surface, m² (Meeh). */
  areaM2: number;
  /** What it wears plus its own coat, clo. */
  clo: number;
  /** The air it stands in, K (with a seat's warmth, a working, or the water's fold). */
  airK: number;
  /** Heat it makes, W (rest plus effort). */
  metabolicW: number;
  /** What of that it can put against the cold, W. */
  usableW: number;
  /** What it loses at the coldest skin it keeps without shivering, W. */
  needW: number;
  /** Core-to-air conductance, W/K. */
  conductanceWPerK: number;
  shiverW: number;
  sweatW: number;
  regime: ThermalRegime;
  /** Where the core is heading in this regime, K. */
  steadyCoreK: number;
  /** How fast, s. */
  tauS: number;
}

/** The inputs a reconcile holds still, folded (D1). */
interface Budget {
  A: number;
  C: number;
  airK: number;
  set: number;
  passive: boolean;
  M: number;
  usable: number;
  needCold: number;
  needWarm: number;
  gCold: number;
  gWarm: number;
  sMaxW: number;
  shiverPctPerJ: number;
  sweatCapW: number;
  sweatPctPerJ: number;
  tauPassive: number;
}

interface BodyState {
  core: number;
  load: number;
  sat: number;
  hyd: number;
}

/** Seconds a solve spent past each line the cascade reads. */
interface Dwell {
  belowMinS: number;
  aboveOnsetS: number;
  aboveMaxS: number;
}

interface Segment {
  start: BodyState;
  next: BodyState;
  regime: Regime;
  dt: number;
  shiverW: number;
  sweatW: number;
  crossed: boolean;
  steadyK: number | null;
}

interface SolveResult {
  state: BodyState;
  dwell: Dwell;
  last: Segment | null;
  firstCrossingS: number | null;
}

/**
 * ⭐ A watcher sees a body shiver (organism-biology D3): the third-person
 * twin of the self-only cue — how *the shorn sheep is colder* is something
 * a player can see. The body's own `look` stays the cue's.
 */
function shiverAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (host === viewer) return text;
  if (!MixinApi.isThermalRegulation(host) || !host.isShivering()) return text;
  const line = 'It is shivering.';
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

export interface ThermalRegulation {
  /** ⭐ Is this body shivering now (the cue's state, for a watcher's `look`)? */
  isShivering(): boolean;
  /** The body's insulation as it stands, clo — worn plus its own coat at fill; a read. */
  insulationClo(): number;
  /** ⭐ A held working's warmth on this body, K (underwater D18). */
  setWorkingOffsetK(deltaK: number): void;
  getWorkingOffsetK(): number;
  /** Setpoint (K) the body defends — the movable fever/magic seam. */
  setpointK: number;
  /** Cached effective ambient (raw K) — biome + warmth + clo + transforms. */
  effectiveAmbientK: number;
  /** Cached resolved humidity (%) for the wet-bulb read. */
  cachedHumidity: number;
  /** Game-time (seconds) of the last regulation reconcile; 0 = unseeded. */
  thermalRegStamp: number;
  /**
   * ⭐ The ONE immersion fold: what a body in water at `waterK` drifts
   * toward (and, with `dtS > 0`, re-anchoring the body on it for the next
   * `dtS`). Shared by a swim and a bath (storage-and-ice D10a).
   */
  exchangeWithWater(waterK: number, dtS: number): number;
  /**
   * ⭐⭐ **Heat the body is carrying that did not come from the weather** —
   * joules, absorbed by an internal source and not yet shed.
   *
   * The regulation model was ambient-only: a body within its comfort band
   * was pinned to the setpoint at zero cost, which meant heat put INTO it
   * was erased on the next slice. `Thermal.depositHeat` worked on objects
   * and did nothing at all to a person.
   *
   * ⚠ Its first consumer is magic (a frost caster absorbs everything the
   * heat pump moved, plus the work), but the field is not magic's: it is
   * the seam **exertion** wants next, which is why it is a plain load and
   * not a spell effect.
   */
  heatLoadJ: number;
  /**
   * Add joules to the internal load — see {@link heatLoadJ}. With `overS`,
   * the heat was made OVER that many seconds of work, and the body shed
   * what it could while working (sweat, at its water's cost); only the
   * rest is added.
   */
  absorbHeatLoad(joules: number, overS?: number): void;
  /**
   * ⭐ This body's skin against a reference person's (70 kg): area ∝
   * mass^⅔, the budget's own `A`. What it can sweat off scales by it, and so
   * does the work a fight asks of it (`Exerting.exertExchange`) — one read,
   * so every body's heat balance in a fight is a person's.
   */
  skinFactor(): number;

  setSetpointK(value: number): void;
  setEffectiveAmbientK(value: number): void;
  setCachedHumidity(value: number): void;
  setThermalRegStamp(value: number): void;
  getSetpoint(): Quantity<"K">;
  setSetpoint(value: Quantity<"K">): void;

  /** Lazy reconcile — drive coreTemperature over elapsed game-time. */
  reconcileThermalRegulation(): void;
  /** ⭐ How hard this body is working, a multiple of rest added to rest (D3). */
  sustainedEffort(): number;
  /** ⭐ The heat budget as it stands — a read (D1). */
  heatBudget(): HeatBudgetReport;
  /** Resolve the air this body meets (a seat's warmth included) without
   * moving its clock — a restored body's first read (sleep). */
  refreshAmbient(): Promise<void>;
}

/** A carried load below this, J, warms nothing (≈ 3 nK in a person) and is dropped. */
const NEGLIGIBLE_LOAD_J = 1e-3;

function assertFiniteNonNeg(value: number, what: string): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new RangeError(
      `${what}: expected a finite number >= 0, got ${String(value)}`,
    );
  }
}

// mixin-order: outside VitalsMixin -- firstAidFor, giveFirstAid: this layer wraps the inner one's; getVitalSign: this layer's answer stands over the inner one's
// mixin-order: outside AttendedMixin -- comeIntoView: this layer wraps the inner one's
// mixin-order: outside ThermalMixin -- restamp: this layer wraps the inner one's
// mixin-order: outside RespirationMixin -- firstAidFor, giveFirstAid: this layer wraps the inner one's; findAffliction: this layer's answer stands over the inner one's
// mixin-order: outside MetabolicMixin -- firstAidFor, giveFirstAid: this layer wraps the inner one's; findAffliction, reserveCurrent: this layer's answer stands over the inner one's
export function ThermalRegulationMixin<TBase extends NestingConstructor<Stuff & Vitals>>(
  Base: TBase,
) {
  return class ThermalRegulationMixin extends Base implements ThermalRegulation {
    static _mixinName = "ThermalRegulationMixin";

    /** A watcher sees a body shiver (D3). */
    static markupAugmenters: MarkupAugmenter[] = [shiverAugmenter];

    static fieldMeta: FieldMeta = {
      setpointK: { persistent: true, authorable: true },
      effectiveAmbientK: { persistent: true, runtimeState: true },
      cachedHumidity: { persistent: true, runtimeState: true },
      cachedWindMs: { persistent: true, runtimeState: true },
      thermalRegStamp: { persistent: true, runtimeState: true, clock: 's' },
      heatLoadJ: { persistent: true, runtimeState: true },
      // ⭐ The body's next wake on the game clock (organism-biology D17):
      // persisted, re-armed by its setter — a restart re-arms it and a
      // wake already past fires at once.
      thermalWakeAtS: { persistent: true, runtimeState: true, clock: 's' },
    };

    /** Game-seconds of this body's next thermal wake, or 0 (D17). */
    public thermalWakeAtS = 0;
    /** The live wake — transient, re-armed by the setter. */
    private _thermalWake: ClockHandle | null = null;
    /**
     * ⭐ True while the read PROJECTS the core (D17): the projection and the
     * reconcile run the ONE solver and only the reconcile keeps what it
     * computes. A projection must not read a coat tap live (a write).
     */
    private _projecting = false;

    public setpointK: number = THERMAL_DEFAULTS.SETPOINT_K;
    public effectiveAmbientK: number = THERMAL_DEFAULTS.SETPOINT_K;
    public cachedHumidity = 50;
    /** Cached wind at the body (m/s), resolved at re-stamp with the air. */
    public cachedWindMs = 0;
    public thermalRegStamp = 0;
    /** Internal heat not yet shed (J) — see the interface. */
    public heatLoadJ = 0;

    public absorbHeatLoad(joules: number, overS = 0): void {
      if (!Number.isFinite(joules) || joules <= 0) return;
      // A made body keeps no heat budget (see `regulatesHeat`).
      if (!this.regulatesHeat()) return;
      // ⭐⭐ A body sheds its work's heat WHILE it works. A durative act is
      // charged as ONE exertion, so all of a nine-hour moulding day's heat
      // used to land at once — some 7 MJ, over 20 K of core in an instant —
      // and the brickmaker died of hyperthermia in mild spring fog (the
      // ceramics drive A, run 23). Over `overS` the body sweats off what it
      // could have in that time, by the same rule as the slice (the
      // wet-bulb ceiling, the water it has, what it wears), and only the
      // rest is carried.
      const shed = overS > 0 ? this.shedWhileWorking(joules, overS) : 0;
      const kept = Math.max(0, joules - shed);
      this.heatLoadJ = Math.max(0, this.heatLoadJ + kept);
      // ⭐ The core READS what the body carries (`ΔT = Q / m·c`), at once:
      // the stored core always includes the load, which is what the
      // budget's solver takes it to mean.
      if (kept > 0) this.setCore(this.readCore() + kept / this.bodyHeatCapacityJPerK());
    }

    /**
     * ⭐ The most this body can sweat off, W, in `clo` of insulation: a
     * person's `HEAT_SHED_W` scaled by its skin (area ∝ mass^⅔, the budget's
     * own `A`), then damped by what it wears. Found by the organism-sleep
     * drive: a draft horse shed a person's 400 W against four times a
     * person's resting heat, and a mild yard cooked it.
     */
    private heatShedCapW(clo: number): number {
      const D = THERMAL_DEFAULTS;
      return D.HEAT_SHED_W * this.skinFactor() * (D.SHED_BODY_CLO / (D.SHED_BODY_CLO + Math.max(0, clo)));
    }

    public skinFactor(): number {
      const D = THERMAL_DEFAULTS;
      const mass = this.bodyHeatCapacityJPerK() / D.DEFAULT_SPECIFIC_HEAT;
      return Math.pow(Math.max(0, mass) / D.HEAT_SHED_REFERENCE_KG, 2 / 3);
    }

    /** What `overS` seconds of sweating sheds of `joules`, paid in water. */
    private shedWhileWorking(joules: number, overS: number): number {
      const host = this.regHost;
      const D = THERMAL_DEFAULTS;
      const wetBulb = this.wetBulbK(this.effectiveAmbientK, this.cachedHumidity);
      if (wetBulb > D.WET_BULB_CEILING_K) return 0;
      const capacity = this.heatShedCapW(this.wornClo()) * overS;
      // The water it costs, on the slice's scale; a body runs out of sweat.
      const perJ = D.HEAT_SPEND_PER_DEGREE / this.bodyHeatCapacityJPerK();
      const water = this.reserveCurrent("hydration");
      const affordable = perJ > 0 ? water / perJ : Infinity;
      const shed = Math.max(0, Math.min(joules, capacity, affordable));
      if (shed > 0 && perJ > 0) {
        host.adjustReserve("hydration", Quantity.of(-shed * perJ, "%"));
        this.sweatOutSalt(shed);
      }
      return shed;
    }

    /**
     * ⭐ Sweat is not only water (food-and-drink D63): a person's takes salt too,
     * by the heat it carried off, which is what a liter of sweat is for; and food
     * is what puts it back. ⚠ An animal's costs it none yet.
     */
    private sweatOutSalt(joules: number): void {
      const host = this.regHost;
      if (!MixinApi.isOrganism(host) || !host.isPerson() || !host.hasReserve("salt")) return;
      const perL = readDial(AppSettingKeys.bodySweatSaltPerL, 12);
      host.adjustReserve("salt", Quantity.of(-(joules / THERMAL_DEFAULTS.SWEAT_LATENT_J_PER_KG) * perL, "%"));
    }

    /** Reentry guard (TypeScript `private` per the proxy constraint). */
    private _thermalRegReconciling = false;
    /**
     * ⭐ What the body wears, read ONCE per reconcile (crowded-rooms D16):
     * nothing it wears can change inside one synchronous reconcile, and the
     * three readers below walked every exterior part × its worn stack up to
     * three times a slice. Transient; `null` outside a reconcile.
     */
    private _reconcileClo: number | null = null;
    /** Each coat tap's fill as of the last reconcile (B23) — transient, re-banked at every re-stamp. */
    private _tapFillBanked: Record<string, number> = {};

    /**
     * ⭐ The body's insulation as it stands (clo): what it wears plus its own
     * coat at its fill — a read, never a reconcile. What a shorn sheep has
     * less of than one in its fleece, whatever the weather does next.
     */
    public insulationClo(): number {
      return this.wornClo();
    }

    /** The body's worn insulation (clo) — the reconcile's one read, else live. */
    private wornClo(): number {
      if (this._reconcileClo !== null) return this._reconcileClo;
      const host = this.regHost;
      // ⭐ Held with the rest read (found by the organism-sleep drive): a
      // metabolic reconcile holds one rest read for every slice, and every
      // slice's heat projection read the clothes again — fit, stretch and
      // wetness, thousands of times for a person woken after a day — and a
      // jump's drain stalled for half an hour. The clothes do not change
      // inside one reconcile; the hold's own read object keys the cache.
      const self = this as unknown as Stuff;
      const hold = MixinApi.isVitals(self) && self.isRestHeld() ? self.restRead() : null;
      if (hold !== null && this._heldCloFor === hold && this._heldClo !== null) return this._heldClo;
      const clo = (MixinApi.isAttired(host) ? host.bodyInsulation().rawValue() : 0) + this.coatInsulation();
      this._heldCloFor = hold;
      this._heldClo = hold !== null ? clo : null;
      return clo;
    }
    /** The clothes read for one held rest read (runtime cache, keyed by the hold). */
    private _heldClo: number | null = null;
    private _heldCloFor: object | null = null;

    /**
     * ⭐⭐ **What the body's own coat is worth, in clo** (organism-biology
     * D3) — counted beside what it wears, never inside `Attired` (a body
     * with clothes on it). Every exterior part's coat and underlayer, by
     * the garment's own law (`thickness / k_eff / R_CLO`, the void filled
     * by the BODY's wetness), weighted by that part's share of the skin.
     * A coat tied to a tap (the sheep's fleece) is as deep as the fleece
     * has grown: shear her and it falls to nothing. Bare skin is worth 0,
     * so no person's numbers move.
     */
    private coatInsulation(): number {
      const host = this.regHost;
      const body = MixinApi.isOrganism(host) ? host.getBody() : null;
      if (!body) return 0;
      const wetness = MixinApi.isWet(host) ? host.getWetness() : 0;
      const day = this.dayFractionHere();
      let clo = 0;
      for (const part of body.getParts()) {
        const outside = part.integument;
        if (!outside || (!outside.coat && !outside.under)) continue;
        const share = body.getPartSurfaceFraction(part.key);
        if (!(share > 0)) continue;
        for (const layer of [outside.under, outside.coat]) {
          if (!layer?.depthM) continue;
          clo += share * this.layerClo(layer, wetness) * body.coatFactor(layer, day);
        }
      }
      return clo;
    }

    /** The length of the day where this body stands, as a fraction — the coat's year (D7). */
    private dayFractionHere(): number | null {
      return CelestialApi.daylightHere(this.regHost as unknown as Stuff);
    }

    /**
     * ⭐ How full a coat's tap stands, 0…1, as BANKED at the last reconcile
     * (B23). Reading the tap live reconciles production — a write — so the
     * projection must not, and the reconcile integrates its span with the
     * coat the body wore across it, then banks the new fill for the next
     * span: one input for both, so the projection still equals the
     * reconcile. A fleece grows over months; a wake is never an hour off.
     */
    private tapFill(tap: string): number {
      const banked = this._tapFillBanked[tap];
      if (banked !== undefined) return banked;
      // Nothing banked yet (before the first reconcile or re-stamp): a
      // reconcile may read it live; a projection takes the coat as grown.
      return this._projecting ? 1 : this.bankTapFill(tap);
    }

    /** Read one coat tap live and bank its fill (a reconcile's write, never a read's). */
    private bankTapFill(tap: string): number {
      const host = this.regHost;
      if (!MixinApi.isProducing(host)) return 1;
      const cap = host.taps().find((t) => t.key === tap)?.capUnits ?? 0;
      const fill = cap > 0 ? Math.max(0, Math.min(1, host.standingIn(tap) / cap)) : 1;
      this._tapFillBanked[tap] = fill;
      return fill;
    }

    /** Re-bank every coat tap's fill — at the end of a reconcile, and at every re-stamp. */
    private bankCoatTaps(): void {
      const host = this.regHost;
      const body = MixinApi.isOrganism(host) ? host.getBody() : null;
      if (!body || !MixinApi.isProducing(host)) return;
      for (const part of body.getParts()) {
        for (const layer of [part.integument?.under, part.integument?.coat]) {
          if (layer?.tap) this.bankTapFill(layer.tap);
        }
      }
    }

    /** One coat layer's clo — the garment's law, the body's wetness. */
    private layerClo(layer: IntegumentLayer, wetness: number): number {
      const host = this.regHost;
      let depth = layer.depthM ?? 0;
      if (layer.tap && MixinApi.isProducing(host)) depth *= this.tapFill(layer.tap);
      if (!(depth > 0)) return 0;
      const material = MaterialApi.materials().peek(layer.material);
      if (!material) return 0;
      const loft = layer.loft ?? 0;
      const kFibre = material.getThermalConductivity().rawValue();
      const kVoid = MixinApi.hasPorosity(material) ? material.wetProperty(K_AIR, K_WATER, wetness) : K_AIR;
      const kEff = kFibre * (1 - loft) + kVoid * loft;
      return kEff > 0 ? depth / kEff / M2K_PER_W_PER_CLO : 0;
    }

    /** ⭐ Is this body shivering now (the cue's state, for a watcher's `look`)? */
    public isShivering(): boolean {
      return this._shiverNoted;
    }
    /** Debounce flags so the reconcile doesn't spam cues per slice. */
    private _shiverNoted = false;
    private _sweatNoted = false;

    /**
     * This host, typed for the sibling-mixin members the call-security
     * proxy resolves at runtime. The cast is **load-bearing, not
     * cosmetic**: the body composes `ThermalRegulation` over
     * `Thermal`/`Metabolic`/`Vitals`/`Reserved` (inner) while `Container`/
     * `Containable` wrap it from *outside*, so no single static `Base`
     * type captures the full intersection — only the runtime proxy
     * unifies it. Centralised here so the assertion lives in one place.
     */
    private get regHost(): RegulationHost {
      return this as unknown as RegulationHost;
    }

    // ---------- setters ----------

    public setSetpointK(value: number): void {
      assertFiniteNonNeg(value, "ThermalRegulationMixin.setSetpointK");
      this.setpointK = value;
    }
    public setEffectiveAmbientK(value: number): void {
      assertFiniteNonNeg(value, "ThermalRegulationMixin.setEffectiveAmbientK");
      this.effectiveAmbientK = value;
    }
    public setCachedHumidity(value: number): void {
      assertFiniteNonNeg(value, "ThermalRegulationMixin.setCachedHumidity");
      this.cachedHumidity = value;
    }
    public setThermalRegStamp(value: number): void {
      assertFiniteNonNeg(value, "ThermalRegulationMixin.setThermalRegStamp");
      this.thermalRegStamp = value;
    }
    public getSetpoint(): Quantity<"K"> {
      return Quantity.of(this.setpointK, "K");
    }
    public setSetpoint(value: Quantity<"K">): void {
      if (!(value instanceof Quantity) || value.unit !== "K") {
        throw new TypeError(
          "ThermalRegulationMixin.setSetpoint: expected Quantity<'K'>",
        );
      }
      this.setpointK = value.rawValue();
    }

    // ---------- reconcile-on-read (drives coreTemperature) ----------

    /**
     * The seam that makes thermal *drive* `coreTemperature`. For that one
     * sign, reconcile first (guarded), then return the freshly-driven
     * value from inner Vitals storage. Stays SYNC — reads the cached
     * effective ambient, never a live biome call. Other signs pass
     * straight through.
     */
    public getVitalSign(sign: VitalSign): Quantity<Unit> {
      // ⭐⭐ Reading is PURE (organism-biology D17): the core this body
      // would have NOW, projected from its stamp by the same slice
      // arithmetic — nothing stored, no reserve drawn, nothing afflicted.
      // A still body is brought current by its own wake, not by a look.
      if (sign === "coreTemperature" && !this._thermalRegReconciling) {
        return Quantity.of(this.projectedCoreK(), "K") as Quantity<Unit>;
      }
      return this.innerVitalSign(sign);
    }

    /**
     * ⭐ The core the reconcile WOULD store now (D17): the same guards and
     * the same solver, run on a copy of the state — nothing kept.
     */
    private projectedCoreK(): number {
      const stored = this.innerVitalSign("coreTemperature").rawValue();
      const nowS = this.regNowSeconds();
      if (nowS === null || this.thermalRegStamp === 0) return stored;
      const elapsed = nowS - this.thermalRegStamp;
      if (!this.wouldIntegrate(elapsed)) return stored;
      // ⭐ Held with the rest read (#357/#211): a metabolic reconcile reads
      // the core every slice, up to 720 for one gap, all at the same instant
      // and over the same stored state — and the projection solves the whole
      // gap since this body's thermal stamp, which for a body nobody watched
      // is hours. Inside the reconcile's hold the instant and the state are
      // the key; any write to the core, the load or the stamp misses it.
      const held = this.regHost.isRestHeld();
      const memo = this._projectedCore;
      if (held && memo !== null && memo.nowS === nowS && memo.stampS === this.thermalRegStamp &&
          memo.storedK === stored && memo.loadJ === this.heatLoadJ) {
        return memo.coreK;
      }
      const coreK = this.regProject(() => this.regSolve(elapsed, this.regBodyState()).state.core);
      this._projectedCore = held
        ? { nowS, stampS: this.thermalRegStamp, storedK: stored, loadJ: this.heatLoadJ, coreK }
        : null;
      return coreK;
    }
    /** The last projection made under a rest hold, and what it was made from (runtime). */
    private _projectedCore: { nowS: number; stampS: number; storedK: number; loadJ: number; coreK: number } | null = null;

    /** Would a reconcile now integrate `elapsed` (the reconcile's own guards)? */
    private wouldIntegrate(elapsed: number): boolean {
      const D = THERMAL_DEFAULTS;
      const self = this.regHost;
      if (ExecutionContextApi.worldHeldStill) return false;
      if (MixinApi.isHasInteractive(self) && self.isLinkdead()) return false;
      if (self.awayFromStorySinceS() > 0) return false; // nowhere has no clock (D7)
      if (elapsed <= 0) return false;
      return !(elapsed < D.REG_MIN_GAP_SEC && !(this.heatLoadJ > 0));
    }


    /** Run `fn` as a projection: the clothes read once, no tap read live, nothing kept. */
    private regProject<T>(fn: () => T): T {
      const guard = this._thermalRegReconciling;
      const projecting = this._projecting;
      const clo = this._reconcileClo;
      this._thermalRegReconciling = true;
      this._projecting = true;
      if (clo === null) this._reconcileClo = this.wornClo();
      try {
        return fn();
      } finally {
        this._thermalRegReconciling = guard;
        this._projecting = projecting;
        this._reconcileClo = clo;
      }
    }

    /** Set (or clear, `0`) this body's next wake, and arm it on the game clock (D17). */
    public setThermalWakeAtS(value: number): void {
      this._thermalWake?.cancel();
      this._thermalWake = null;
      this.thermalWakeAtS = Number.isFinite(value) && value > 0 ? value : 0;
      if (this.thermalWakeAtS === 0) return;
      this._thermalWake = WorldClockApi.at(
        Quantity.of(this.thermalWakeAtS, "s"),
        () => this.thermalWake(),
        { host: this as unknown as Stuff, tag: "thermal-regulation" },
      );
    }

    /**
     * ⭐ Somebody arrived (cast-in-winter D9): bring the body current and
     * arm its wake again.
     */
    public comeIntoView(): void {
      const sup = (Base.prototype as { comeIntoView?: () => void }).comeIntoView;
      if (typeof sup === 'function') sup.call(this);
      this.reconcileThermalRegulation();
      this.armThermalWake();
    }

    /** The wake: bring the body current, then arm the next (D17). */
    private thermalWake(): void {
      this._thermalWake = null;
      this.reconcileThermalRegulation();
      if (this._thermalWake === null) this.armThermalWake();
    }

    /**
     * ⭐ Arm the next wake (D17): at the next crossing of a threshold the
     * cascade reads, never more than one game hour away (the cap bounds
     * what the solve holds still — the room, the weather). Disarmed for a
     * body that runs no living processes, and while linkdead (frozen until
     * the reconnect's re-stamp).
     */
    private armThermalWake(): void {
      const self = this.regHost;
      const nowS = this.regNowSeconds();
      if (nowS === null) return;
      // A world with a clock but no event bus (a unit world) cannot hold a
      // host-bound wake: idle, as the reconcile idles with no clock.
      // A presence check that never throws: a test world may stand several.
      if (StuffApi.findAllByTemplatePath('/platform/idea/registry/EventRegistry').length === 0) return;
      const frozen = MixinApi.isHasInteractive(self) && self.isLinkdead();
      // ⭐ A body nobody watches holds no wake (cast-in-winter D9): it is
      // brought current when somebody arrives, by the same solve.
      const unwatched = !self.isWatched() && !self.isAlwaysSimulated();
      if (frozen || unwatched || !this.regulatesHeat()) {
        if (this.thermalWakeAtS !== 0) this.setThermalWakeAtS(0);
        return;
      }
      this.setThermalWakeAtS(nowS + this.secondsToNextCrossing());
    }

    /** Seconds until the core crosses a threshold the cascade reads, capped at one game hour. */
    private secondsToNextCrossing(): number {
      const cap = THERMAL_WAKE_STEP_S;
      const hit = this.regProject(() => this.regSolve(cap, this.regBodyState(), true));
      return Math.max(THERMAL_DEFAULTS.REG_MIN_GAP_SEC, Math.min(cap, hit.firstCrossingS ?? cap));
    }

    /** The lines the cascade reads, K — a segment ends where the core crosses one. */
    private regCascadeLines(): number[] {
      const band = this.regHost.getVitalBand("coreTemperature");
      return [band.survivableMin, band.survivableMax, this.setpointK + THERMAL_DEFAULTS.HYPERTHERMIA_ONSET_K, ...this.extraColdLines()];
    }

    /** More cold thresholds the cascade reads — an ectotherm's near cold line (D9). */
    protected extraColdLines(): number[] {
      return this.strategy() === "ectotherm" ? [this.setpointK - THERMAL_DEFAULTS.SLUGGISH_ONSET_K] : [];
    }

    /**
     * Read a vital straight from the inner `VitalsMixin` storage,
     * bypassing this override (so the cascade / core helpers don't
     * re-trigger the reconcile). The `super.getVitalSign` cast is the
     * mixin-super idiom — `Base` is generic, so the inherited method
     * isn't visible to the type system; it resolves to `VitalsMixin`'s
     * implementation at runtime. Centralised here so it lives in exactly
     * one place.
     */
    private innerVitalSign(sign: VitalSign): Quantity<Unit> {
      return (super.getVitalSign as (s: VitalSign) => Quantity<Unit>).call(
        this,
        sign,
      );
    }

    /**
     * How far the effective-ambient transforms sat above or below the
     * room's raw temperature at the last re-stamp. Transient by
     * intent: it is a derived convenience, and a wrong one after a
     * reload is corrected by the next re-stamp.
     */
    private _ambientOffsetK = 0;

    /** In the water at the last re-stamp: the film is still and the fold chose the ambient. */
    private _immersed = false;

    /** A held working's warmth, K (runtime; set by the sustained arm). */
    private _workingOffsetK = 0;

    /** The room's own raw temperature, before any body-side transform. */
    protected async baseAmbientK(): Promise<number> {
      const scope = this.regHost.getContainer();
      if (scope === null) return this.setpointK;
      try {
        return (await BiomeApi.resolveTemperatureFor(scope)).rawValue();
      } catch {
        return this.setpointK;
      }
    }

    /**
     * ⭐⭐ **A body feels its room cooling, with no fan-out.**
     *
     * `effectiveAmbientK` is resolved asynchronously at re-stamp events
     * — placement, movement, donning a coat — and a room whose own
     * temperature drifts continuously produces no such event. So the
     * raw number is re-read here, synchronously off the room's
     * envelope, and the cached offset (wind chill, a warming seat, a
     * soaking) is carried forward on top of it.
     *
     * The pull side again, and the same three lines as `ThermalMixin`'s.
     * Without it a body could stand in a room going from warm to
     * freezing and pay nothing until it happened to walk.
     */
    protected refreshEffectiveAmbientFromEnvelope(): void {
      const scope = this.regHost.getContainer();
      if (scope === null || !MixinApi.isAtmospheric(scope)) return;
      const envelopeK = scope.envelopeTemperatureLast();
      if (envelopeK === null) return;
      this.effectiveAmbientK = Math.max(0, envelopeK + this._ambientOffsetK);
    }

    public reconcileThermalRegulation(): void {
      if (this._thermalRegReconciling) return;
      // ⭐ Out of the story is out of time (cast-in-winter D7): a read while
      // this is nowhere integrates nothing and leaves the stamp alone — the
      // move's walker shifts it by the whole absence on the way back. (A
      // read that integrated here would bill the absence the shift cannot
      // undo: the drive's clerk lost a night's satiation to it.)
      if (MixinApi.isContainable(this as unknown as Stuff) && (this as unknown as Stuff & Containable).awayFromStorySinceS() > 0) return;
      // ⭐ The room's reading holds the world still (crowded-rooms D15): a
      // card's projection of a body reads it as its last reconcile left it.
      if (ExecutionContextApi.worldHeldStill) return;
      const D = THERMAL_DEFAULTS;

      const nowS = this.regNowSeconds();
      if (nowS === null) return; // no world clock — idle

      if (this.thermalRegStamp === 0) {
        this.thermalRegStamp = nowS;
        this.bankCoatTaps();
        return;
      }

      const self = this.regHost;
      if (MixinApi.isHasInteractive(self) && self.isLinkdead()) {
        this.thermalRegStamp = nowS;
        // Frozen: no wake until the reconnect's re-stamp (D17).
        if (this.thermalWakeAtS !== 0) this.setThermalWakeAtS(0);
        return;
      }

      const elapsed = nowS - this.thermalRegStamp;
      if (elapsed <= 0) {
        this.thermalRegStamp = nowS;
        return;
      }
      // ⭐ No far-past guard (sleep D14): a player's gap is the night its
      // return bills; every other body integrates the whole gap (D8).
      // ⭐ Below the model's least gap, do nothing YET and do not re-stamp
      // (the `reconcileMetabolism` shape, crowded-rooms D18): the elapsed
      // time accumulates and the next read past it integrates all of it.
      // A pending heat load is the body's own event and is integrated at
      // once (a fireball's heat shows on the next read, not a minute on).
      if (elapsed < D.REG_MIN_GAP_SEC && !(this.heatLoadJ > 0)) return;

      this._thermalRegReconciling = true;
      try {
        this._reconcileClo = (MixinApi.isAttired(self) ? self.bodyInsulation().rawValue() : 0) + this.coatInsulation();
        this.refreshEffectiveAmbientFromEnvelope();
        const before = this.regBodyState();
        const out = this.regSolve(elapsed, before);
        this.regApplyState(before, out.state);
        this.regNoteCues(out.last);
        this.reconcileThermalCascade(out.dwell);
        // ⭐ The body's seasons ride the same reconcile (D9): a living body
        // wakes at least hourly (D17), so phenology needs no wake of its own.
        if (MixinApi.isVitals(self)) self.reconcilePhenology();
        this.thermalRegStamp = nowS;
        this.bankCoatTaps();
        this._roomConductanceWPerK = this.regConductance();
      } finally {
        this._thermalRegReconciling = false;
        this._reconcileClo = null;
      }
      this.armThermalWake();
    }

    // ---------- ⭐⭐ the heat budget (cast-in-winter D1–D3) ----------

    /**
     * ⭐ How hard this body is working, as a multiple of rest ADDED to rest
     * (D3): `0` at rest, `1` a light trade, `2` heavy work. A sustained
     * post has no discrete acts to deposit heat, so the seat says it —
     * `EmployedMixin` answers the on-shift seat's `effort`.
     *
     * @hook Override (and call `super`) to say what this body is doing;
     *   the larger answer wins.
     */
    public sustainedEffort(): number {
      return 0;
    }

    /**
     * ⭐ **The body's heat budget as it stands**, a read (D1): what the
     * staging tools print, what the bench measures and what a room reads
     * the body's conductance from. Nothing is reconciled or spent.
     */
    public heatBudget(): HeatBudgetReport {
      const b = this.regProject(() => this.regBudget());
      const s = this.regBodyState();
      const seg = this.regProject(() => this.regSegment(b, { ...s }, 60, []));
      const gK = this.regConductance();
      return {
        areaM2: b.A,
        clo: this.wornClo(),
        airK: b.airK,
        metabolicW: b.M,
        usableW: b.usable,
        needW: Math.max(0, b.needCold),
        conductanceWPerK: gK,
        shiverW: seg.shiverW,
        sweatW: seg.sweatW,
        regime: seg.regime,
        steadyCoreK: seg.steadyK ?? this.setpointK,
        tauS: b.C / Math.max(1e-9, gK),
      };
    }

    /**
     * ⭐⭐ **A body warms the room it stands in** (cast-in-winter D5) — the
     * room-heat protocol's third implementer: the room's air is pulled
     * toward the core through the conductance the body loses heat by, so
     * the room gains exactly what the body's budget loses, and a crowd can
     * never heat a room above skin. A corpse answers its drift conductance
     * and cools into the room. The conductance is the one cached at the
     * body's last reconcile or re-stamp (no slot walk on the room's loop).
     */
    public roomHeatExchange(): RoomHeatExchange {
      if (this._roomConductanceWPerK === null) this._roomConductanceWPerK = this.regProject(() => this.regConductance());
      const core = this.innerVitalSign("coreTemperature").rawValue();
      return { fixedW: 0, conductanceWperK: this._roomConductanceWPerK, anchorK: core };
    }

    /** The conductance the room reads, W/K — cached; `null` until first read (D5). Transient. */
    private _roomConductanceWPerK: number | null = null;

    /** The conductance this body loses heat through, W/K. */
    private regConductance(): number {
      const b = this.regBudget();
      return b.passive ? b.C / b.tauPassive : b.gCold;
    }

    /** The inputs held constant over a reconcile, folded into one budget. */
    private regBudget(): Budget {
      const D = THERMAL_DEFAULTS;
      const host = this.regHost;
      const C = this.bodyHeatCapacityJPerK();
      const mass = C / D.DEFAULT_SPECIFIC_HEAT;
      const A = 0.1 * Math.pow(mass, 2 / 3);
      const airK = this.effectiveAmbientK;
      const set = this.setpointK;
      const passive = !this.regulatesHeat() || this.strategy() !== "endotherm";
      const clo = Math.max(0, this.wornClo());
      // The air film: ASHRAE's still-air convection floor and the linear
      // radiative coefficient, the wind through whatever the outer layer
      // does not stop. In the water the immersion fold already chose the
      // ambient, and the film is still.
      const windproof = MixinApi.isAttired(host) ? host.windproofing() : 0;
      const shelter = 1 - windproof * readDial(AppSettingKeys.textilesWindproofWeight, D.WINDPROOF_WEIGHT);
      const v = this._immersed ? 0 : Math.max(0, this.cachedWindMs) * Math.max(0, shelter);
      const hc = Math.max(D.CONVECTIVE_FLOOR_W_M2K, 8.3 * Math.pow(v, 0.6));
      const fcl = 1 + 0.31 * clo;
      const wet = 1 + this.wetHeatLossAmplifier();
      const rCa = (M2K_PER_W_PER_CLO * clo + 1 / (hc + D.RADIATIVE_W_M2K) / fcl) / wet;
      const rTissueMin = M2K_PER_W_PER_CLO * readDial(AppSettingKeys.thermalTissueCloMin, 0.15);
      const metRest = D.MET_W_PER_M2 * A;
      const M = metRest * (1 + Math.max(0, this.sustainedEffort()));
      const usable = (1 - readDial(AppSettingKeys.thermalInsensibleShare, 0.15)) * M;
      // ISO 11079's neutral skin: the coldest a body lets its skin run
      // before it has to shiver, lower the harder it works.
      const skinK = D.NEUTRAL_SKIN_K - D.NEUTRAL_SKIN_PER_W_M2 * (M / A);
      const needCold = (A * (skinK - airK)) / rCa;
      const needWarm = (A * (set - airK)) / (rCa + rTissueMin);
      const gCold = set > airK && needCold > 0 ? needCold / (set - airK) : A / (rCa + rTissueMin);
      const gWarm = A / (rCa + rTissueMin);
      const wetBulb = this.wetBulbK(airK, this.cachedHumidity);
      const sweatCapW = wetBulb > D.WET_BULB_CEILING_K ? 0 : this.heatShedCapW(clo);
      return {
        A, C, airK, set, passive, M, usable, needCold, needWarm, gCold, gWarm,
        sMaxW: (D.COLD_SPEND_MAX_BASAL_MULT - 1) * metRest,
        // A basal minute of satiation buys a resting minute's watts.
        shiverPctPerJ: METABOLIC_DEFAULTS.BASAL_SATIATION_PER_MIN / (metRest * 60),
        sweatCapW,
        sweatPctPerJ: D.HEAT_SPEND_PER_DEGREE / C,
        tauPassive: this.bodyTau(),
      };
    }

    /** The state the solver advances: core, carried load, the two reserves it spends. */
    private regBodyState(): BodyState {
      return {
        core: this.innerVitalSign("coreTemperature").rawValue(),
        load: Math.max(0, this.heatLoadJ),
        sat: this.reserveCurrent("satiation"),
        hyd: this.reserveCurrent("hydration"),
      };
    }

    /** Keep what a reconcile's solve computed: the core, the load, the reserves spent. */
    private regApplyState(before: BodyState, after: BodyState): void {
      this.setCore(after.core);
      this.heatLoadJ = Math.max(0, after.load);
      const sat = after.sat - before.sat;
      const hyd = after.hyd - before.hyd;
      if (sat < 0) this.regHost.adjustReserve("satiation", Quantity.of(sat, "%"));
      if (hyd < 0) {
        this.regHost.adjustReserve("hydration", Quantity.of(hyd, "%"));
        this.sweatOutSalt((-hyd * this.bodyHeatCapacityJPerK()) / THERMAL_DEFAULTS.HEAT_SPEND_PER_DEGREE);
      }
    }

    /**
     * ⭐⭐ **Advance the body over `elapsedS` by segments** (D2). Each
     * segment holds one regime and ends at the first event: a reserve or
     * the load reaching zero, the core crossing a cascade line, or the end.
     * Every step is closed-form, so a winter night is a handful of steps.
     * Reports the time spent past each line (the cascade's dwell).
     */
    private regSolve(elapsedS: number, start: BodyState, stopAtFirstCrossing = false): SolveResult {
      const b = this.regBudget();
      const lines = this.regCascadeLines();
      const band = this.regHost.getVitalBand("coreTemperature");
      const onset = this.setpointK + THERMAL_DEFAULTS.HYPERTHERMIA_ONSET_K;
      const dwell: Dwell = { belowMinS: 0, aboveOnsetS: 0, aboveMaxS: 0 };
      let s = { ...start };
      let t = 0;
      let last: Segment | null = null;
      let firstCrossingS: number | null = null;
      // ⭐ A load shed to a float's last digits is no load (found by the
      // organism-sleep drive): a subnormal joule made every segment
      // `load / rate` long — zero — and the solve never advanced.
      const settle = (x: BodyState): BodyState =>
        x.load > 0 && x.load < NEGLIGIBLE_LOAD_J ? { ...x, core: x.core - x.load / b.C, load: 0 } : x;
      for (let n = 0; t < elapsedS; n++) {
        s = settle(s);
        if (n > 400) {
          throw new Error(
            `ThermalRegulation.solve: ${n} segments for ${elapsedS} s — the solver is not advancing (core ${s.core}, load ${s.load})`,
          );
        }
        const seg = this.regSegment(b, s, elapsedS - t, lines);
        // The side of each line held over the whole segment, read at its middle.
        const mid = (seg.start.core + seg.next.core) / 2;
        if (mid < band.survivableMin) dwell.belowMinS += seg.dt;
        if (mid > onset) dwell.aboveOnsetS += seg.dt;
        if (mid > band.survivableMax) dwell.aboveMaxS += seg.dt;
        t += seg.dt;
        s = seg.next;
        last = seg;
        if (seg.crossed && firstCrossingS === null) {
          firstCrossingS = t;
          if (stopAtFirstCrossing) break;
        }
      }
      return { state: settle(s), dwell, last, firstCrossingS };
    }

    /**
     * One segment: the regime the state is in, how long it holds (at most
     * `maxDt`), and the state at its end. Cut short where the core crosses
     * one of `lines`.
     */
    private regSegment(b: Budget, s0: BodyState, maxDt: number, lines: number[]): Segment {
      // ⚠ The stored core already READS the carried load (`set + load/C`):
      // work on the core without it, or the load is counted twice.
      const s: BodyState = { ...s0, core: s0.core - s0.load / b.C };
      const EPS = 1e-6;
      const INF = Number.POSITIVE_INFINITY;
      const reserveDt = (pct: number, w: number, perJ: number): number => (w > 0 && perJ > 0 ? pct / (w * perJ) : INF);

      // A relaxation toward `ssK` with time constant `tau`, held `dt`.
      const relax = (regime: Regime, ssK: number, tau: number, dt: number, shiverW: number, sweatW: number): Segment => {
        const at = (x: number): number => Decay.toward(s.core, ssK, x, tau);
        let cut = dt;
        let crossed = false;
        for (const L of lines) {
          if ((s.core - L) * (ssK - L) >= 0 || s.core === L) continue;
          const x = -tau * Math.log((L - ssK) / (s.core - ssK));
          if (x > 0 && x < cut) {
            cut = x;
            crossed = true;
          }
        }
        const core = crossed ? at(cut) + Math.sign(ssK - s.core) * EPS : at(cut);
        return this.regFinish(b, s0, { ...s, core }, regime, cut, shiverW, sweatW, crossed, ssK);
      };

      if (b.passive) {
        // A body that defends nothing drifts with what it carries.
        s.core += s.load / b.C;
        s.load = 0;
        return relax("drift", b.airK, b.tauPassive, maxDt, 0, 0);
      }

      // Below the setpoint: what it carries warms it first.
      if (s.core < b.set - EPS && s.load > 0) {
        s.core += s.load / b.C;
        s.load = 0;
      }
      // Still below: rewarm on whatever is spare, shivering for it.
      if (s.core < b.set - EPS) {
        const shiver = s.sat > 0 ? b.sMaxW : 0;
        const spare = b.usable + shiver - b.needCold;
        if (spare > 0) {
          const rate = spare / b.C;
          let dt = Math.min(maxDt, (b.set - s.core) / rate, reserveDt(s.sat, shiver, b.shiverPctPerJ));
          let crossed = false;
          for (const L of lines) {
            if (L > s.core && L < b.set) {
              const x = (L - s.core) / rate;
              if (x < dt) {
                dt = x;
                crossed = true;
              }
            }
          }
          const core = Math.min(b.set, s.core + rate * dt + (crossed ? EPS : 0));
          return this.regFinish(b, s0, { ...s, core, sat: s.sat - shiver * dt * b.shiverPctPerJ }, "shiver", dt, shiver, 0, crossed, b.set);
        }
        return this.regLosing(b, s, s0, maxDt, relax, reserveDt);
      }
      // Above it: what it carries is heat to shed, at the setpoint.
      if (s.core > b.set + EPS) {
        s.load += (s.core - b.set) * b.C;
        s.core = b.set;
      }

      // Holding the setpoint: the core reads the setpoint plus the load.
      const held = (regime: Regime, loadRate: number, dtIn: number, shiverW: number, sweatW: number): Segment => {
        let dt = dtIn;
        let crossed = false;
        // The core is `set + load/C`; a line is crossed when the load passes it.
        for (const L of lines) {
          const loadAtL = (L - b.set) * b.C;
          if (loadRate === 0 || loadAtL <= 0) continue;
          if ((s.load - loadAtL) * (s.load + loadRate * dt - loadAtL) < 0) {
            const x = (loadAtL - s.load) / loadRate;
            if (x > 0 && x < dt) {
              dt = x;
              crossed = true;
            }
          }
        }
        const load = Math.max(0, s.load + loadRate * dt + (crossed ? Math.sign(loadRate) * EPS * b.C : 0));
        const next: BodyState = {
          core: b.set,
          load,
          sat: s.sat - shiverW * dt * b.shiverPctPerJ,
          hyd: s.hyd - sweatW * dt * b.sweatPctPerJ,
        };
        // The load reads as a core offset (ΔT = Q / m·c), as it always has.
        next.core = b.set + next.load / b.C;
        const seg = this.regFinish(b, s0, next, regime, dt, shiverW, sweatW, crossed, null);
        return { ...seg, start: { ...s0, core: s.core + s.load / b.C } };
      };

      const deficit = b.needCold - b.usable;
      if (deficit > 0) {
        // ⭐ Work heat counts while you are losing: it pays first.
        if (s.load > 0) return held("neutral", -deficit, Math.min(maxDt, s.load / deficit), 0, 0);
        if (s.sat > 0 && deficit <= b.sMaxW) {
          return held("shiver", 0, Math.min(maxDt, reserveDt(s.sat, deficit, b.shiverPctPerJ)), deficit, 0);
        }
        return this.regLosing(b, s, s0, maxDt, relax, reserveDt);
      }

      const cap = s.hyd > 0 ? b.sweatCapW : 0;
      const surplus = b.usable - b.needWarm;
      if (surplus <= 0) {
        if (s.load <= 0) return held("neutral", 0, maxDt, 0, 0);
        const rate = -surplus + cap;
        if (rate <= 0) return held("neutral", 0, maxDt, 0, 0);
        const dt = Math.min(maxDt, s.load / rate, reserveDt(s.hyd, cap, b.sweatPctPerJ));
        return held(cap > 0 ? "sweat" : "neutral", -rate, dt, 0, cap);
      }
      if (surplus <= cap) {
        const shed = s.load > 0 ? cap - surplus : 0;
        const sweat = surplus + shed;
        const dt = Math.min(maxDt, shed > 0 ? s.load / shed : INF, reserveDt(s.hyd, sweat, b.sweatPctPerJ));
        return held("sweat", -shed, dt, 0, sweat);
      }
      // More than sweat can carry: the core climbs toward its own steady state.
      s.core += s.load / b.C;
      s.load = 0;
      const ss = b.airK + (b.usable - cap) / b.gWarm;
      return relax("overheating", ss, b.C / b.gWarm, Math.min(maxDt, reserveDt(s.hyd, cap, b.sweatPctPerJ)), 0, cap);
    }

    /** Shivering flat out (while there is satiation) and still losing. */
    private regLosing(
      b: Budget,
      s: BodyState,
      s0: BodyState,
      maxDt: number,
      relax: (regime: Regime, ssK: number, tau: number, dt: number, shiverW: number, sweatW: number) => Segment,
      reserveDt: (pct: number, w: number, perJ: number) => number,
    ): Segment {
      s.core += s.load / b.C;
      s.load = 0;
      const shiver = s.sat > 0 ? b.sMaxW : 0;
      const ss = b.airK + (b.usable + shiver) / b.gCold;
      const dt = Math.min(maxDt, reserveDt(s.sat, shiver, b.shiverPctPerJ));
      const seg = relax("losing", ss, b.C / b.gCold, dt, shiver, 0);
      return { ...seg, next: { ...seg.next, sat: s.sat - shiver * seg.dt * b.shiverPctPerJ } };
    }

    /** Assemble a segment. */
    private regFinish(
      b: Budget,
      s0: BodyState,
      next: BodyState,
      regime: Regime,
      dt: number,
      shiverW: number,
      sweatW: number,
      crossed: boolean,
      steadyK: number | null,
    ): Segment {
      void b;
      return {
        start: s0,
        next: { ...next, sat: Math.max(0, next.sat), hyd: Math.max(0, next.hyd) },
        regime,
        dt: Math.max(0, dt),
        shiverW,
        sweatW,
        crossed,
        steadyK,
      };
    }

    /** The cues of the regime a reconcile ended in: shivering, sweating, neither. */
    private regNoteCues(last: Segment | null): void {
      if (!last) return;
      if (last.shiverW > 0) this.noteShiver();
      else this._shiverNoted = false;
      if (last.sweatW > 0) this.noteSweat();
      else this._sweatNoted = false;
    }

    /** `m · c` for this body (J/K); the specific heat defaults to water. */
    protected bodyHeatCapacityJPerK(): number {
      const host = this.regHost as unknown as { getMass?: () => Quantity<'kg'> };
      const mass =
        typeof host.getMass === 'function' ? host.getMass().rawValue() : 70;
      const m = mass > 0 ? mass : 70;
      return m * THERMAL_DEFAULTS.DEFAULT_SPECIFIC_HEAT;
    }

    // ---------- effective ambient (re-stamp-time resolver) ----------

    /**
     * Resolve the body's effective ambient — biome ambient + occupied
     * warming-slot `warmth` + a held working's warmth, or the water's
     * immersion fold; and cache the humidity and wind beside it. `async`
     * and run only at re-stamp events (placement/move, ambient shift,
     * don/doff); the reconcile reads the cache synchronously. Worn `clo`,
     * the wind and the wet are the budget's conductance (D1), not a shift
     * of the air.
     */
    protected async effectiveAmbient(): Promise<Quantity<"K">> {
      const host = this.regHost;
      // `getContainer()` already returns `(Stuff & Container) | null`, so
      // the resolved scope needs no narrowing cast.
      const scope = host.getContainer();
      let ambientK = this.setpointK;
      let humidity = 50;
      let windMs = 0;
      let mediumTag = "air";
      if (scope !== null) {
        try {
          ambientK = (await BiomeApi.resolveTemperatureFor(scope)).rawValue();
        } catch {
          /* keep default */
        }
        try {
          humidity = (await BiomeApi.resolveHumidityFor(scope)).rawValue();
        } catch {
          /* keep default */
        }
        try {
          windMs = (await BiomeApi.resolveWindFor(scope)).rawValue();
        } catch {
          /* keep default */
        }
        try {
          mediumTag = await BiomeApi.resolveAtmosphereFor(scope);
        } catch {
          /* keep default */
        }
      }
      this.cachedHumidity = humidity;
      this.cachedWindMs = windMs;
      this._immersed = false;

      // ⭐⭐ IN THE WATER (storage-and-ice D10, underwater D3): the one
      // medium read says whether this body is in a water and how cold it
      // is; the body then takes the water's exchange, not the air's.
      if (scope !== null) {
        const medium = BiomeApi.mediumFor(host as unknown as Stuff);
        if (medium.immersed && medium.tag === "water" && medium.temperatureK !== null) {
          this._immersed = true;
          return Quantity.of(Math.max(0, this.exchangeWithWater(medium.temperatureK, 0) + this._workingOffsetK), "K");
        }
      }

      // Occupied warming-slot warmth (a campfire log-seat). Read like
      // metabolism reads restQuality — `isSlottable` narrows in place.
      let warmth = 0;
      const self = this.regHost;
      if (MixinApi.isSlottable(self)) {
        const seat = self.getOccupiedHost();
        if (seat && MixinApi.isPostured(seat)) warmth = seat.getWarmth();
      }
      ambientK += warmth;

      // ⭐ Wind and wetness are NOT folded into the air here any more
      // (cast-in-winter D2): they widen the body's conductance in the
      // budget, where a sleeve and a close weave can answer them.
      void mediumTag;
      return Quantity.of(Math.max(0, ambientK + this._workingOffsetK), "K");
    }

    /**
     * ⭐ A working that keeps the cold off (underwater D18): while held,
     * this body meets its surroundings `deltaK` warmer. Set by the
     * sustained realization; `0` when nothing is held. Its own field —
     * `_ambientOffsetK` is the re-stamp's cache and must stay derived.
     */
    public setWorkingOffsetK(deltaK: number): void {
      const next = Number.isFinite(deltaK) ? deltaK : 0;
      if (next === this._workingOffsetK) return;
      this._workingOffsetK = next;
      void this.restamp();
    }

    public getWorkingOffsetK(): number {
      return this._workingOffsetK;
    }

    /**
     * ⭐⭐ **The ONE immersion fold** (storage-and-ice D10a): what a body in
     * water at `waterK` drifts toward — water conducts ~23× better than
     * air, so the gap below the water a swimmer is comfortable in
     * (`thermal.waterNeutralK`, 297 K) is counted again. Returns the
     * effective ambient, K.
     *
     * Called by the body's own ambient read when its place says it is in
     * the water, and by anything that puts a body in water for a step (a
     * bath, a river shore): with `dtS > 0` the core is brought current
     * under the old ambient and re-anchored on the water's, so the next
     * `dtS` the body integrates is spent in the water. No second formula
     * anywhere.
     */
    public exchangeWithWater(waterK: number, dtS: number): number {
      const immersion =
        BiomeApi.conductivityOf("water").rawValue() /
        BiomeApi.conductivityOf("air").rawValue();
      // ⭐ The gap below the water a swimmer is comfortable in, counted
      // AGAIN for a medium that conducts this much better than air. No wet
      // amplifier: the water IS the wetness — that term is a wet body's
      // extra loss in AIR. A summer swim (water at or above neutral) costs
      // nothing; a near-freezing pool reads far colder than the same air.
      const neutralK = readDial(AppSettingKeys.thermalWaterNeutralK, 297);
      let ambientK = waterK;
      if (immersion > 2 && waterK < neutralK) ambientK -= neutralK - waterK;
      ambientK = Math.max(0, ambientK);
      if (dtS > 0) {
        this.reconcileThermalRegulation();
        this.effectiveAmbientK = ambientK;
        const nowS = this.regNowSeconds();
        if (nowS !== null) this.thermalRegStamp = nowS;
      }
      return ambientK;
    }

    /**
     * The wet heat-loss amplifier (weather Wave 2): `saturation *
     * thermal.wetHeatLossFactor`, or `0` when the body is dry / carries no
     * wetness gauge. Read synchronously off the stored gauge at re-stamp.
     */
    private wetHeatLossAmplifier(): number {
      const self = this.regHost as unknown as Stuff;
      if (!MixinApi.isWet(self)) return 0;
      const sat = self.getWetness();
      if (sat <= 0) return 0;
      const factor = readDial(AppSettingKeys.thermalWetHeatLossFactor, 1.5);
      return sat * factor;
    }

    /**
     * Re-stamp the regulation cache: freeze the driven core to now under
     * the OLD effective ambient, resolve the new effective ambient, and
     * re-anchor. Chains the passive `ThermalMixin.restamp` (the corpse-
     * drift substrate) first.
     */
    /**
     * ⭐ Resolve the effective ambient and its offset (a seat's warmth, the
     * wind, the wet) WITHOUT reconciling or moving the clock. The offset is
     * runtime, so a body just restored meets its room bare until something
     * re-stamps it — and the night a return bills reads the air before
     * anything has (found by the sleep finalize drive: a bed's quilt was
     * missing from every logout night). A body in the water is left to
     * {@link restamp}, which owns the soak.
     */
    public async refreshAmbient(): Promise<void> {
      const eff = await this.effectiveAmbient();
      if (eff === undefined || this._immersed) return;
      this.effectiveAmbientK = eff.rawValue();
      this._ambientOffsetK = eff.rawValue() - (await this.baseAmbientK());
    }

    public async restamp(): Promise<void> {
      const sup = (Base.prototype as { restamp?: () => Promise<void> }).restamp;
      if (typeof sup === "function") await sup.call(this);
      // Freeze the regulated core to now under the current cache.
      this.reconcileThermalRegulation();
      const eff = await this.effectiveAmbient();
      // The host can be destructed *during* the awaits above — a guest is
      // reaped the instant it goes linkdead, which can race an in-flight
      // re-stamp. A destroyed Stuff is inert: every method (here
      // `effectiveAmbient`, and the mixin's own host accessors) returns
      // `undefined`. The re-stamp is moot for a gone object, so bail on
      // the first `undefined` rather than read `.rawValue()` off nothing.
      if (eff === undefined) return;
      this.effectiveAmbientK = eff.rawValue();
      // ⭐ Still in the water: still soaked — the drain does not dry a
      // swimmer (storage-and-ice D11).
      // ⚠ A host destructed during the awaits above answers `undefined`
      // to every method (see the bail just above) — read it by shape.
      const regHost = this.regHost as unknown as { getContainer?: () => unknown } | undefined;
      const getContainer = regHost?.getContainer;
      const place = typeof getContainer === 'function' ? (getContainer.call(regHost) as Stuff | null) : null;
      if (place) {
        const host = this.regHost as unknown as Stuff;
        const medium = BiomeApi.mediumFor(host);
        if (medium.immersed && medium.tag === "water" && MixinApi.isAttired(host)) host.immerse();
      }
      // ⭐⭐ Remember how far the transforms moved the raw room
      // temperature — the warming slot, the wind chill, the immersion,
      // the wetness. That OFFSET is what lets a room whose own
      // temperature drifts continuously reach a standing body without a
      // fan-out: the raw number is re-read on every slice and the
      // offset is carried forward, rather than the whole async resolve
      // being run on the vitals hot path. See
      // `refreshEffectiveAmbientFromEnvelope`.
      this._ambientOffsetK = eff.rawValue() - (await this.baseAmbientK());
      const nowS = this.regNowSeconds();
      if (nowS !== null) this.thermalRegStamp = nowS;
      this.bankCoatTaps();
      this._roomConductanceWPerK = this.regProject(() => this.regConductance());
      // ⭐ Every re-stamp arms the next wake (D17).
      this.armThermalWake();
    }

    // ---------- the cascade → conditions ----------

    /**
     * After the solve, spawn / clear the thermal conditions off the
     * driven core (hypothermia / torpor below `survivableMin`,
     * hyperthermia above `survivableMax`), accrue dwell, and fire the
     * death seam on lethal accrual. Mirrors metabolism's cascade.
     */
    protected reconcileThermalCascade(dwell: Dwell): void {
      const host = this.regHost;
      const D = THERMAL_DEFAULTS;
      const band = host.getVitalBand("coreTemperature");
      const core = this.readCore();
      // ⚠⚠ A body that runs no living processes takes no thermal harm. Its
      // core drifts to the air (the slice above), and a corpse cooling is
      // algor mortis, not hypothermia; but a SHADE (`undead`) that drifted
      // below the line was put in the dying window, and the death it reached
      // divided the identity again — the ceramics potter's chronicle read
      // "died of hypothermia" twelve times (run 31). Metabolism draws the
      // same line (`isLivingBody()`, not `!isDead()`) — and so does a made
      // body (`regulatesHeat`): a steel frame in a cold room is cold steel.
      if (!this.regulatesHeat()) {
        for (const path of [
          TemplatePaths.thermalHypothermia,
          TemplatePaths.thermalTorpor,
          TemplatePaths.thermalSluggish,
          TemplatePaths.thermalHyperthermia,
        ]) {
          const rec = this.findAffliction(path);
          if (rec) host.relieve(rec);
        }
        return;
      }
      const ecto = this.strategy() === "ectotherm";

      // Cold edge.
      if (core < band.survivableMin) {
        const coldPath = ecto
          ? TemplatePaths.thermalTorpor
          : TemplatePaths.thermalHypothermia;
        const rec = this.ensureAffliction(coldPath);
        rec.elapsed += dwell.belowMinS;
        // Ectotherm cold → torpor (immobilize, NOT lethal); endotherm cold
        // → hypothermia (lethal dwell).
        // ⭐ Neglect kills anybody since cast-in-winter W9: no rule spares the
        // world's cast. A post that cannot keep a body is reported (D16).
        if (!ecto && rec.elapsed >= D.THERMAL_LETHAL_SEC) {
          host.beginDying("hypothermia", THERMAL_DEFAULTS.DYING_WINDOW_SEC);
          return;
        }
      } else {
        this.clearAffliction(TemplatePaths.thermalHypothermia, core, band.survivableMin);
        this.clearAffliction(TemplatePaths.thermalTorpor, core, band.survivableMin);
      }

      // ⭐ The cold edge's near line, for an ectotherm (D9): sluggish below
      // `setpoint − SLUGGISH_ONSET_K` and above the floor; torpor takes over
      // past it (one expression band, not two). Cleared on rewarming by the
      // hysteresis margin.
      if (ecto) {
        const sluggishLine = this.setpointK - D.SLUGGISH_ONSET_K;
        if (core < sluggishLine && core >= band.survivableMin) {
          this.ensureAffliction(TemplatePaths.thermalSluggish);
        } else if (core < band.survivableMin) {
          const rec = this.findAffliction(TemplatePaths.thermalSluggish);
          if (rec) host.relieve(rec);
        } else {
          this.clearAffliction(TemplatePaths.thermalSluggish, core, sluggishLine);
        }
      }

      // ⭐⭐ Hot edge. The ROW spawns at `setpoint + HYPERTHERMIA_ONSET_K`
      // (+2.5 K) and the LETHAL DWELL still reads `survivableMax` — two
      // facts an author should be able to tune independently. 315 K is
      // heat STROKE; clinical hyperthermia is a core above ~38.3 °C, so
      // the shipped constant named the condition at the wrong temperature.
      const hyperthermiaOnset = this.setpointK + D.HYPERTHERMIA_ONSET_K;
      if (core > hyperthermiaOnset) {
        const rec = this.ensureAffliction(TemplatePaths.thermalHyperthermia);
        rec.elapsed += dwell.aboveOnsetS;
        // ⚠ The dwell accrues from the ONSET but only KILLS past the
        // survivable maximum — being ill is not the same as dying of it,
        // and a body that sits at 313 K indefinitely is miserable rather
        // than doomed.
        if (core > band.survivableMax && rec.elapsed >= D.THERMAL_LETHAL_SEC) {
          host.beginDying("hyperthermia", THERMAL_DEFAULTS.DYING_WINDOW_SEC);
          return;
        }
      } else {
        this.clearAffliction(
          TemplatePaths.thermalHyperthermia,
          hyperthermiaOnset,
          core,
        );
      }
    }

    protected ensureAffliction(path: string): AfflictionRecord {
      const host = this.regHost;
      const existing = this.findAffliction(path);
      if (existing) return existing;
      const rec: AfflictionRecord = {
        kind: "affliction",
        templatePath: path,
        stage: 0,
        elapsed: 0,
      };
      host.afflict(rec);
      return rec;
    }

    /** Clear `path` once `value` re-enters `threshold` by the hysteresis margin. */
    protected clearAffliction(path: string, value: number, threshold: number): void {
      const host = this.regHost;
      const existing = this.findAffliction(path);
      if (existing && value >= threshold + THERMAL_DEFAULTS.CONDITION_CLEAR_MARGIN_K) {
        host.relieve(existing);
      }
    }

    /**
     * A body dying of the cold is warmed, of the heat cooled (one-clock D2).
     *
     * @hook Chains `VitalsMixin.firstAidFor` for every other cause.
     */
    public override firstAidFor(cause: string | null): StabilizingAct | null {
      if (cause === "hypothermia") return "warmth";
      if (cause === "hyperthermia") return "cooling";
      return super.firstAidFor(cause);
    }

    /**
     * `warmth` / `cooling`: the affliction lets go (`warm`/`cool` already
     * relieved it — this makes the act whole on its own), which restarts
     * its lethal dwell, and the record is dropped. A body left in the cold
     * comes back to the window only after the whole dwell again.
     *
     * @hook Chains `VitalsMixin.giveFirstAid` for every other act.
     */
    public override giveFirstAid(act: StabilizingAct, by: Stuff): boolean {
      const path =
        act === "warmth"
          ? TemplatePaths.thermalHypothermia
          : act === "cooling"
            ? TemplatePaths.thermalHyperthermia
            : null;
      if (path === null) return super.giveFirstAid(act, by);
      const host = this.regHost;
      const rec = this.findAffliction(path);
      if (rec) host.relieve(rec);
      host.stabilize();
      return true;
    }

    protected findAffliction(path: string): AfflictionRecord | null {
      const host = this.regHost;
      for (const c of host.getConditions()) {
        if (c.kind === "affliction" && c.templatePath === path) return c;
      }
      return null;
    }


    // ---------- helpers ----------

    protected readCore(): number {
      return this.innerVitalSign("coreTemperature").rawValue();
    }
    protected setCore(k: number): void {
      const host = this.regHost;
      host.setVitalSign("coreTemperature", Quantity.of(Math.max(0, k), "K"));
    }

    protected reserveCurrent(key: string): number {
      return this.regHost.reserves[key]?.currentValue ?? 0;
    }

    /**
     * ⭐ Does this body regulate its heat at all? A living body that is not
     * a made one (`Organism.isMadeBody` — a machine's lifecycle, the
     * constructed people's). A made body keeps no setpoint: its core drifts
     * to the air like any made thing, it never shivers or sweats (so it
     * spends no food or water on the weather), and it takes no thermal harm
     * (sanitation W10b).
     */
    protected regulatesHeat(): boolean {
      const host = this.regHost;
      return host.isLivingBody() && !host.isMadeBody();
    }

    protected strategy(): "endotherm" | "ectotherm" {
      const host = this.regHost;
      const species = host.getSpecies();
      return MixinApi.hasPhysiology(species) ? species.getThermalStrategy() : "endotherm";
    }

    /**
     * Passive-drift time constant (R·C) for the body — the rate the core
     * floats toward effective ambient when regulation is off. Reuses
     * `ThermalMixin.getTau` (the body's mass × material × medium/wall
     * resistance); a heavier body drifts slower.
     *
     * ⭐⭐ **And what you are WEARING is part of that resistance.**
     * Until the envelope build it was not: a body in a parka cooled at
     * exactly the rate a naked one did the moment its fuel ran out,
     * which is backwards — insulation is most obviously worth something
     * precisely when you have stopped being able to generate heat. Worn
     * `clo` scales the resistance by `1 + clo / SHED_BODY_CLO`, the same
     * reference the shedding term already uses, so one garment number
     * does both jobs: it slows heat OUT while you are alive and warm,
     * and it slows heat out while you are unconscious in a doorway.
     */
    protected bodyTau(): number {
      const base = this.regHost.getTau().rawValue();
      const clo = this.wornClo();
      if (!(clo > 0)) return base;
      return base * (1 + clo / THERMAL_DEFAULTS.SHED_BODY_CLO);
    }

    /** Wet-bulb temperature (K) — the ONE formula, `Evaporation.wetBulbK`. */
    protected wetBulbK(ambientK: number, humidityPct: number): number {
      return new Evaporation(humidityPct, 0, ambientK).wetBulbK();
    }

    protected noteShiver(): void {
      if (this._projecting || this._shiverNoted) return;
      this._shiverNoted = true;
      this.emitCue("You're shivering.");
    }
    protected noteSweat(): void {
      if (this._projecting || this._sweatNoted) return;
      this._sweatNoted = true;
      this.emitCue("You're sweating.");
    }
    protected emitCue(text: string): void {
      const host = this.regHost;
      try {
        MessageApi.scene(host)
          .topic("self.body")
          .toSelf(Mml.compose`${text}`)
          .send();
      } catch {
        // A bare body (no Sensor / not interactive) has no cue surface —
        // the reconcile still drives the core; the cue is best-effort.
      }
    }

    protected regNowSeconds(): number | null {
      if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
        return null;
      }
      return WorldClockApi.getNow().rawValue();
    }
  };
}
