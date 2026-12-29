/**
 * MoistureMixin — ⭐ **the water state of a particular piece of matter, and
 * the acts and the air that change it.** (It was `WaterActivityMixin` until
 * 2026-10-29: water activity — the share of its water a microbe can use —
 * is one READING of this state, the food one, and a brick, a board and a
 * bar of soap carry the state without being food. Review B96.)
 *
 * A Material tabulates a water activity: how much of its water a microbe
 * can actually use. That number is a fact about *stew meat*, and it was
 * the only water fact the engine had — so every cut of meat in the world
 * kept exactly as well as every other one, forever, and salting was a
 * seasoning.
 *
 * This mixin is the per-instance half. Two scalars describe the matter,
 * and between them they say everything drying and curing do:
 *
 *   - **`moisture`** `[0, 1]` — how much of the material's own water is
 *     still in it. `1` is as-harvested (and derives the Material's
 *     tabulated `a_w` exactly). Drying lowers it.
 *   - **`solute`** `[0, 1]` — how much of the remaining water is bound up
 *     by dissolved salt or sugar. `0` is untreated. Curing raises it.
 *
 * Water activity then derives, multiplicatively:
 *
 *   `a_w = a_w(material) · moisture · (1 − solute)`
 *
 * ⭐ **The multiplication is the whole design.** It is real hurdle
 * technology: drying and salting are the same lever seen twice, so they
 * **stack** rather than compete (salt cod is both, and keeps better than
 * either), and partial treatment earns partial benefit with nobody
 * enumerating "salt cod" anywhere. `moisture: 1, solute: 0` is the
 * identity, which is why nothing already in the world behaves differently.
 *
 * ⚠⚠ **This is NOT the spoilage gauge, and the split is deliberate.**
 * {@link FreshnessMixin} carries a *population living in the matter*; this
 * carries *the matter's own water state*. They coincide on `Provision`
 * today and they will not for long — leather, timber and grain are all
 * dried and none of them rot on a microbial curve. Folding water activity
 * into the spoilage gauge would make a tannery compose a microbial load in
 * order to express drying.
 *
 * **The asymmetry, and it is the lesson.** Curing does not reverse: salt
 * that went in stays in, and `solute` has no passive arm at all. Drying
 * does: a dried thing left somewhere damp slowly softens back toward the
 * ambient equilibrium. So a dry store is worth building and a steamy
 * kitchen is the worst place to hang a ham.
 *
 * ⭐ **What changes it without an act is the AIR, and only where the air
 * reaches** (`Wet.weatherReach()` — the one exposure rain and drying share):
 *
 *   - **exposed** — on a rack, a hack, the open ground, a drying room —
 *     it comes to terms with the air it is in: it DRIES toward that air's
 *     equilibrium at that air's rate (the host's `dryingRatePerHour` hook
 *     sets the base: a board seasons at its species' pace), and rain on it
 *     SOAKS back in — what lands (`cure.rewetPerMm` × exposure) at the
 *     body's rate × `cure.soakFactor`, up to full, none through a sealed
 *     outside (D19). Dried faster
 *     than it stands (`dryingCrackRisk` × the rate past `cure.crackRate`),
 *     it CHECKS — a visible `check` flaw on an article's integrity. This is
 *     what green ware, timber and soap read: the one model of a solid
 *     drying in air (review B79).
 *   - **enclosed** — in a sack, a chest, a pot, a body's inventory — the
 *     one-way arm only: a dried thing slowly takes damp back toward the
 *     ambient equilibrium, and nothing dries. A ham in a closed sack does
 *     not dry.
 *
 * ⚠ **Sparse by construction.** An untreated instance (`moisture: 1`)
 * that is enclosed reads and writes NOTHING: the reconcile returns before
 * it touches the clock, the same sparse-storage ordering `FreshnessMixin`
 * learned the hard way. (⚠ Until B96 this paragraph said *"the passive arm
 * only ever RAISES moisture — nothing dries on its own"*, which the exposed
 * arm had already made false.)
 *
 * See [docs/subsystems/spoilage.md].
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import { Mixins } from '../mixin';
import type { CompositionEntry } from './Mixture';
import type { AnyConstructor } from '../../api/mixin';
import type { Stuff } from '../stuff/Stuff';
import type { BulkPayload, BulkSlot } from '../bulk/Bulkable';
import { MixinApi } from '../../api/mixin';
import { BiomeApi } from '../../api/biome';
import { Evaporation } from './Evaporation';
import Place from '../stuff/Place';
import type { Container } from '../spatial/Container';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';
import type { MarkupAugmenter } from '../../api/mml';

/**
 * The per-instance water state: how much of the material's water is left,
 * and how much of what is left is bound by solute.
 */
export interface WaterState {
  /** `[0, 1]` — `1` is as-harvested; drying lowers it. */
  moisture: number;
  /** `[0, 1]` — `0` is untreated; curing raises it. */
  solute: number;
}

/**
 * Salt in a kilogram of food cured as far as a cure goes (`solute` 1), g. A
 * salted ham (0.55) holds about 33, sea water's salt, which is what one tastes of.
 */
export const CURE_SALT_G_PER_KG = 60;

/** Seeded-literal fallbacks — pre-warm / test safe. */
const WATER_DEFAULTS = {
  SECONDS_PER_HOUR: 3600,
  /** Fraction of the moisture gap closed per game-hour while rehydrating. */
  REHYDRATION_PER_HOUR: 0.02,
  /** Fraction of the gap closed per game-hour while drying, before the
   * air's evaporation factor and the support's exposure scale it. */
  DRYING_PER_HOUR: 0.04,
  /** Exposure of a thing lying on bare ground, against a rack's 1.0. */
  GROUND_EXPOSURE: 0.35,
  /** Air temperature (K) assumed where no scope answers — 15 °C. */
  AMBIENT_TEMP_K: 288,
  /** Relative humidity (%) assumed where nothing authors one. */
  AMBIENT_HUMIDITY_PCT: 60,
  /** Dryness gained per hour × crack risk past which a drying solid checks. */
  CRACK_RATE: 0.05,
  /** Moisture offered per mm of rain (what lands), before exposure scales it. */
  REWET_PER_MM: 0.002,
  /** The soak's rate over the body's drying rate (`cure.soakFactor`). */
  SOAK_FACTOR: 4,
  /** Moisture at/below which a thing reads thoroughly dried. */
  BAND_DRIED_AT: 0.5,
  /** Moisture below which a thing reads partly dried. */
  BAND_DRYING_AT: 0.85,
  /** Solute at/above which a thing reads heavily cured. */
  BAND_CURED_AT: 0.35,
  /** Solute above which a thing reads lightly cured. */
  BAND_CURING_AT: 0.05,
} as const;

/** Numeric AppSetting read, falling back to the seeded literal. */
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

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/**
 * Game-seconds now, or `null` when no world clock (pre-boot / tests).
 *
 * ⚠ Deliberately a local twin of `nowSeconds()` rather than a
 * call to it. `Freshness` reads the water state (that is the whole point of
 * this file), so importing it back would close a cycle inside
 * `lib/material` for six lines of clock guard. The dependency runs one
 * way: spoilage reads the water state, the water state reads the clock.
 */
function nowSeconds(): number | null {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return null;
  return WorldClockApi.getNow().rawValue();
}

/**
 * The senses a treatment answers to. ⭐ Deliberately the same pair the
 * spoilage band uses — you SEE that a ham is dry and salt-crusted and you
 * SMELL the smoke — but a **separate line**, never a fifth freshness band.
 * The population and the water state are different facts, and one gauge
 * reporting both is how the split gets quietly undone at render time.
 */
const WATER_CHANNELS: readonly string[] = ['vision', 'smell'];

/**
 * ⭐ **The water state's own field on the blend payload, declared here.** Same
 * move `Freshness` makes one file over: the gauge has to hang on something
 * per-instance, and the payload's own module has no business knowing what
 * a water activity is.
 */
declare module '../bulk/Bulkable' {
  interface BulkPayload {
    /** The per-instance water state of this matter (absent ⇒ untreated). */
    water?: WaterState;
    /** Game-seconds the blend's `water` was last reconciled. */
    waterStamp?: number;
  }
}

/** Append a cured-state line to a host's long description — never a number. */
function waterAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
  opts?: { filter?: readonly string[] },
): string {
  if (opts?.filter && !opts.filter.some((c) => WATER_CHANNELS.includes(c))) {
    return text;
  }
  if (!MixinApi.isMoist(host)) return text;
  if (host.isDestroyed()) return text;
  // The host says it: a reading that speaks for its own water (a board's
  // seasoning) overrides the hook to say nothing here.
  const line = host.waterPhrase();
  if (!line) return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * A compartment with its own air that is not a place you go inside — a
 * drying loft, a smoke chamber (size and carrying W9: its occupants are its
 * contents).
 */
function isChamber(where: Stuff): boolean {
  return MixinApi.isAtmospheric(where) && !MixinApi.isExitable(where);
}

/**
 * The `Place` a host is exposed in, or `null` when it is enclosed —
 * the scope the air is read from.
 */
function exposedScopeOf(host: Stuff): (Stuff & Container) | null {
  if (!MixinApi.isContainable(host)) return null;
  const where = host.getContainer();
  // ⭐ A place — or a compartment with its own air (a drying chamber: a
  // stack put `in` the loft is the loft's contents since size and carrying
  // W9, and it is the chamber's air that dries it).
  if (where === null || (!(where instanceof Place) && !isChamber(where))) return null;
  // ⭐ The ENCLOSING scope's air, not the container's, for a placed thing.
  // Off a placement — or under one that does not enclose (`on` a rack) —
  // the enclosing scope IS the container. (Seasoning's walk, kept when it
  // folded in here.)
  let scope: Stuff | null = host.getEnclosingScope();
  while (scope !== null && !MixinApi.isContainer(scope) && !MixinApi.isAtmospheric(scope)) {
    scope = MixinApi.isContainable(scope) ? scope.getEnclosingScope() : null;
  }
  return (scope ?? where) as unknown as Stuff & Container;
}

/**
 * The water-activity arithmetic, in ONE place — the {@link Freshness} shape, for the
 * same reason: a discrete cut and a blend in a pot must not drift.
 *
 * ⚠ Everything here is pure over its arguments EXCEPT the two slot methods
 * at the end, which read and write a `BulkSlot`'s payload. Same documented
 * exception, same reasoning: this is water-activity POLICY, and `lib/bulk` should
 * carry the `water` field the way it carries `freshness`, as data.
 */
export class Moisture {
  /**
   * A gauge bound to the slot it measures. ⭐ The model lives in this
   * class's statics (pure, shared); the READS and WRITES of one slot's
   * payload live on an instance of it — the `Lock` shape, where
   * `opensFor`/`issueKeyTo` are instance methods beside the type-level
   * `mintKeyway`.
   *
   * ⚠ Deliberately NOT methods on `BulkSlot`: `bulk.md` has the bulk
   * substrate carry only what subsystems declare onto `BulkPayload`, so
   * the slot must not learn what spoilage is. Spoilage holding a
   * reference to a slot keeps that direction intact while putting the
   * verb on an object.
   */
  constructor(private readonly slot: BulkSlot) {}

  /** The untreated state — the identity of the water-activity derivation. */
  public static untreated(): WaterState {
    return { moisture: 1, solute: 0 };
  }

  /** Whether a state is the untreated identity (nothing to say, nothing to store). */
  static isUntreated(water: WaterState | null | undefined): boolean {
    if (!water) return true;
    return water.moisture >= 1 && water.solute <= 0;
  }

  /** A payload's water state, or `null` when it carries none. */
  private static stateOf(payload: BulkPayload | null | undefined): WaterState | null {
    const water = payload?.water;
    if (!water) return null;
    return {
      moisture: clamp01(water.moisture),
      solute: clamp01(water.solute),
    };
  }

  /**
   * Apply a treatment: the STRONGER of what the matter already had and
   * what the act does to it. A second, weaker cure never un-cures — which
   * is the asymmetry stated as arithmetic rather than as a guard, and what
   * makes hurdles stack across two separate acts (salt it, then dry it).
   */
  public static applyTreatment(
    water: WaterState | null,
    treatment: { moisture?: number; solute?: number },
  ): WaterState {
    const base = water ?? Moisture.untreated();
    const moisture =
      treatment.moisture === undefined
        ? base.moisture
        : Math.min(base.moisture, clamp01(treatment.moisture));
    const solute =
      treatment.solute === undefined
        ? base.solute
        : Math.max(base.solute, clamp01(treatment.solute));
    return { moisture, solute };
  }

  /**
   * Blend two water states by mass — the pour rule, matching
   * `MaterialApi.blendSpoilageLoads`. Tipping half a jar of brine into fresh
   * stock partly cures the stock; it does not launder the brine.
   */
  public static blend(
    a: WaterState | null,
    amountA: number,
    b: WaterState | null,
    amountB: number,
  ): WaterState {
    const left = a ?? Moisture.untreated();
    const right = b ?? Moisture.untreated();
    const total = amountA + amountB;
    if (!(total > 0)) return { ...left };
    return {
      moisture: clamp01(
        (clamp01(left.moisture) * amountA + clamp01(right.moisture) * amountB) /
          total,
      ),
      solute: clamp01(
        (clamp01(left.solute) * amountA + clamp01(right.solute) * amountB) /
          total,
      ),
    };
  }

  /**
   * The moisture a thing settles at in air of this relative humidity — the
   * equilibrium a dried thing climbs back toward. A dry store holds a ham
   * dry; a steamy kitchen softens it.
   */
  public static equilibriumMoisture(humidityPct: number): number {
    return clamp01(humidityPct / 100);
  }


  /**
   * Integrate the exchange of water with the surrounding air over
   * `elapsedS` game-seconds. Exponential approach to the equilibrium,
   * closed-form in both directions so a season costs the same as a minute.
   *
   * ⭐⭐ **Two-way, and the asymmetry moved.** It used to be one-way — the
   * prohibition read *"nothing dries on its own"*, on the fear that a
   * passive drying arm would quietly preserve every ration in the pantry.
   * Run the shipped numbers and the fear answers itself: equilibrium
   * moisture **is** ambient humidity and the microbial floor sits at
   * `a_w` 0.60 against a default 0.97, so passive drying only crosses the
   * floor below about **62 % ambient humidity**. A damp cellar preserves
   * nothing; a dry loft preserves slowly; an arid place preserves well.
   * All three are correct, and the preserving trades' product becomes
   * *making air drier than the weather* rather than being the only way to
   * take water out.
   *
   * ⭐ **The asymmetry that survives is exposure, not direction.** Drying
   * needs the air to reach the water, so it is gated by `drying` being
   * supplied at all: omit it and this is exactly the shipped one-way arm,
   * which is what a ham in a closed sack, a chest or a pack gets. That is
   * what keeps the store sparse.
   *
   * @param rate the **rehydration** rate, as a parameter with the dial as
   *   its default — so the body is a function of its arguments and the
   *   signature names the setting the answer moves with.
   * @param drying the drying half: the air ({@link Evaporation}, which
   *   carries the vapour deficit, the wind and the heat) and how much of
   *   the matter that air reaches. ⚠ `drying.air.humidityPct` and
   *   `humidityPct` describe the same air; the argument is kept separate so
   *   the enclosed callers' signature is untouched.
   */
  public static advanceMoisture(
    moisture: number,
    elapsedS: number,
    humidityPct: number,
    rate = dial(
      AppSettingKeys.cureRehydrationPerHour,
      WATER_DEFAULTS.REHYDRATION_PER_HOUR,
    ),
    drying?: { air: Evaporation; exposure: number; ratePerHour?: number },
  ): number {
    const from = clamp01(moisture);
    if (!(elapsedS > 0)) return from;
    const target = Moisture.equilibriumMoisture(humidityPct);
    const hours = elapsedS / WATER_DEFAULTS.SECONDS_PER_HOUR;

    if (target > from) {
      // Re-wetting. Always available — a dried thing left somewhere damp
      // softens back whether it is in a sack or on a rack.
      if (!(rate > 0)) return from;
      return clamp01(from + (target - from) * (1 - Math.exp(-rate * hours)));
    }
    if (target >= from) return from; // at equilibrium: nothing moves

    // Drying. Enclosed matter has no `drying` half and does not lose water.
    if (drying === undefined) return from;
    const exposure = clamp01(drying.exposure);
    if (!(exposure > 0)) return from;
    const base =
      drying.ratePerHour ??
      dial(AppSettingKeys.cureDryingPerHour, WATER_DEFAULTS.DRYING_PER_HOUR);
    const k = base * exposure * drying.air.evaporationFactor();
    if (!(k > 0)) return from;
    return clamp01(from - (from - target) * (1 - Math.exp(-k * hours)));
  }


  /**
   * The relative humidity (%) a host's surroundings hold — the cheap,
   * SYNCHRONOUS read (`BiomeApi.localHumidityFor`), because the reconcile
   * runs off a getter and cannot await. It walks the containment chain's
   * authored overrides and biome defaults exactly as the full resolve
   * does, and skips only the zone tier and the weather deviation.
   * @internal read by this module only — ambient humidity behind the water clock.
   *
   */
  static ambientHumidityOf(host: Stuff): number {
    if (MixinApi.isContainable(host)) {
      const where = host.getContainer();
      if (where !== null && MixinApi.isContainer(where)) {
        const pct = BiomeApi.localHumidityFor(where);
        if (pct !== null) return pct;
      }
    }
    return dial(
      AppSettingKeys.cureAmbientHumidity,
      WATER_DEFAULTS.AMBIENT_HUMIDITY_PCT,
    );
  }

  /**
   * The player-facing line for a treated thing — two axes, band words, no
   * number anywhere. `null` for untreated matter, which says nothing at
   * all rather than saying "fresh".
   */
  public static phraseFor(
    water: WaterState | null,
    /**
     * ⭐ The four band edges, **as one parameter defaulting to the
     * dials.** An object rather than four positional numbers because
     * four bare numbers at a call site say nothing about which is which —
     * and the point of the change is that the dependency be READABLE, not
     * merely present.
     */
    bands: {
      driedAt: number;
      dryingAt: number;
      curedAt: number;
      curingAt: number;
    } = {
      driedAt: dial(AppSettingKeys.cureBandDriedAt, WATER_DEFAULTS.BAND_DRIED_AT),
      dryingAt: dial(AppSettingKeys.cureBandDryingAt, WATER_DEFAULTS.BAND_DRYING_AT),
      curedAt: dial(AppSettingKeys.cureBandCuredAt, WATER_DEFAULTS.BAND_CURED_AT),
      curingAt: dial(AppSettingKeys.cureBandCuringAt, WATER_DEFAULTS.BAND_CURING_AT),
    },
  ): string | null {
    if (!water) return null;
    const dried =
      water.moisture <= bands.driedAt
        ? 'thoroughly dried'
        : water.moisture < bands.dryingAt
          ? 'partly dried'
          : null;
    const cured =
      water.solute >= bands.curedAt
        ? 'heavily salted'
        : water.solute > bands.curingAt
          ? 'lightly salted'
          : null;
    if (dried && cured) return `It has been ${dried} and ${cured}.`;
    if (dried) return `It has been ${dried}.`;
    if (cured) return `It has been ${cured}.`;
    return null;
  }

  // ───────────────────── the slot seam (impure) ─────────────────────

  /**
   * A blend's water state, **reconciled on read** against the holder's
   * surroundings — the bulk twin of `MoistureMixin.getWaterState()`.
   *
   * ⭐ **Sparse by construction.** A slot whose matter is untreated has no
   * `water` record and never gets one: there is nothing to integrate, so
   * nothing is written. Only a treated blend (which something had to
   * treat) carries the two scalars and the stamp.
   */
  state(): WaterState | null {
    const payload = this.slot.getPayload();
    const water = Moisture.stateOf(payload);
    if (!water || !payload) return null;
    const nowS = nowSeconds();
    if (nowS === null) return water;
    const stamp = payload.waterStamp ?? 0;
    if (stamp === 0 || nowS <= stamp) {
      this.slot.setPayload({ ...payload, waterStamp: nowS });
      return water;
    }
    const moisture = Moisture.advanceMoisture(
      water.moisture,
      nowS - stamp,
      Moisture.ambientHumidityOf(this.slot.getHolder()),
    );
    const next: WaterState = { moisture, solute: water.solute };
    this.slot.setPayload({ ...payload, water: next, waterStamp: nowS });
    return next;
  }

  /**
   * Stamp a blend's water state outright — the craft's treatment step and
   * the pour's blend. A slot holding nothing has no matter to be a state
   * OF, so that is a no-op; and stamping the untreated identity clears the
   * record rather than storing two default scalars forever.
   */
  stampState(water: WaterState | null): void {
    if (this.slot.getMaterial() === null) return;
    const payload = this.slot.getPayload() ?? {};
    if (Moisture.isUntreated(water)) {
      if (payload.water === undefined) return;
      const { water: _drop, waterStamp: _drops, ...rest } = payload;
      this.slot.setPayload(rest);
      return;
    }
    const nowS = nowSeconds() ?? 0;
    this.slot.setPayload({
      ...payload,
      water: { moisture: clamp01(water!.moisture), solute: clamp01(water!.solute) },
      waterStamp: nowS,
    });
  }
}

export interface Moist {
  /** The current water state (reconciles rehydration on read). */
  getWaterState(): WaterState;
  /** How much of the material's own water is left, `[0, 1]`. */
  getMoisture(): number;
  /** How much of the remaining water is bound by solute, `[0, 1]`. */
  getSolute(): number;
  /**
   * ⭐ This piece's `makeup` with the salt it was cured in counted, for a dish it
   * is cooked into: the water state stays behind with the piece, and a
   * stew of salt beef is salt.
   */
  withSaltTakenUp(makeup: readonly CompositionEntry[]): readonly CompositionEntry[];
  /** Set both axes outright — the treatment step and the test seam. */
  setWaterState(water: WaterState): void;
  /** Apply a treatment, taking the stronger of each axis. */
  treat(treatment: { moisture?: number; solute?: number }): void;
  /** Reconcile the elapsed rehydration (sync). */
  reconcileWater(): void;
  /**
   * ⭐ The relative humidity (%) of the air this thing last came to terms
   * with — the air its water was integrated against, weather and locality
   * included — or the quick ambient read when it has not been reconciled
   * against moving air. "As dry as this air will let it" is measured
   * against THIS air, never a second read of it (ceramics drive).
   */
  getAirHumidityPct(): number;
  /**
   * `0` as-harvested … `1` as dry as THIS air will let it get — moisture
   * read against the air's equilibrium. What green clay's leather-hard and
   * bone-dry, and a board's seasoning, are bands of.
   */
  dryness(): number;
  /**
   * @hook How readily this cracks when it dries too fast, `≥ 0` — the
   * multiplier on its dryness gained per hour that `cure.crackRate` is
   * measured against. `0` (the default) never checks; a fat clay is near
   * `1`; a slow-seasoning wood is scaled to its own species' rate.
   */
  dryingCrackRisk(): number;
  /**
   * @hook The base rate this dries at — the fraction of its gap to the air
   * closed per game-hour before the air and the exposure scale it — or
   * `undefined` for the `cure.dryingPerHour` dial. A board says its
   * species' (`SeasoningMixin`).
   */
  dryingRatePerHour(): number | undefined;
  /**
   * ⭐ How long, in game-hours, until this reaches the `dried` band in the
   * air it is exposed to NOW — `0` when it is dry already, `null` when it
   * will not dry here (enclosed, or the air will not take the water). A
   * forecast: the closed form of the same exponential the clock integrates,
   * at this moment's air (controller-liquidity W7c: `dry`'s prospect, which
   * the verb used to compute itself).
   */
  hoursToDry(): number | null;
  /**
   * @hook The sentence `look` adds about this thing's water (cured, dried,
   * soaked), or `null` for none. Default: the cure state's own phrase. A
   * host whose own reading speaks for its water (a board's seasoning)
   * overrides it to `null` — so this mixin never has to know who that is.
   */
  waterPhrase(): string | null;

  // Public so the applier can reflect into them; in-class code reads them
  // directly. Not the inter-Stuff contract (that's the method surface).
  _moisture: number;
  _solute: number;
  waterClockStamp: number;
}

// mixin-order: outside StackableMixin -- __validateComposition__: likewise, the moisture rule reports first
// mixin-order: outside AssembledMixin, FractionatingMixin -- __validateComposition__: the framework walks this layer first
export function MoistureMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class MoistureMixin extends Base implements Moist {
    static _mixinName = 'MoistureMixin';

    /**
     * ⭐ A host that holds water must be `Wet` — the weather reaches it
     * through `Wet.weatherReach()` (D19: rain and drying ask one exposure).
     * Checked once per concrete class at composition, the codebase's
     * composition-fault door (`MixinApi.assertComposable`), not at a read.
     */
    static __validateComposition__(ctor: AnyConstructor): void {
      const name = (ctor as { name?: string }).name ?? 'class';
      if (!MixinApi.hasMixin(ctor, Mixins.Wet)) {
        throw new Error(
          `${name} composes MoistureMixin without WetMixin; the water it holds ` +
            `has no exposure to the weather (Wet.weatherReach).`,
        );
      }
    }

    static fieldMeta: FieldMeta = {
      _moisture: { persistent: true },
      _solute: { persistent: true },
      waterClockStamp: { persistent: true, clock: 's' },
      // ⭐⭐ **`dryness` — the one authoring route into water state, and it
      // is a SEED rather than a property.**
      //
      // `_moisture` is deliberately not authorable: water state is
      // runtime state produced by drying and curing, a dried good is
      // something the WORLD made, and a `dry-turf` row written to paper
      // over that was correctly deleted (`lint:instanceable` invariant
      // 12 refuses a key the applier discards).
      //
      // ⚠ But a PROP has no production act. Charcoal comes out of a
      // three-day fire bone dry and coke out of a retort drier still,
      // and both ship as authored props — so with the sparse default
      // (`_moisture = 1`, as-harvested) they read as SODDEN. ⛔ The fire
      // build's drive found it on its third checkpoint: `stoke charcoal
      // into forge` was refused *"It is too sodden to catch."*, which is
      // both absurd and exactly the shape of defect only a live world
      // reports.
      //
      // ⭐ `seed` is the sanctioned mechanism for the initial runtime
      // state of a minted object (applier phase 3), which is precisely
      // what this is — not an authored property, and not a second stored
      // copy of one. A row that says nothing still starts as-harvested.
      dryness: { authorable: true, seed: true },
    };

    /** Derived water-state line appended to the host's long description. */
    static markupAugmenters: MarkupAugmenter[] = [waterAugmenter];

    /** `[0, 1]`; `1` = as-harvested (the sparse default). */
    public _moisture = 1;
    /** `[0, 1]`; `0` = untreated (the sparse default). */
    public _solute = 0;
    /** Game-seconds stamp of the last reconcile; `0` = never treated. */
    public waterClockStamp = 0;

    /** Reentry guard — a reconcile must never recurse through a read. */
    private _reconcilingCure = false;

    /** The humidity of the last air segment integrated (transient). */
    private _airHumidityPct: number | null = null;

    /**
     * Seed how DRY this thing arrives, `0` (as-harvested) … `1` (bone
     * dry). ⭐ Read as `1 − moisture`, because *dry* is the word a row
     * wants: a basket of charcoal says `dryness: 0.95` and a freshly cut
     * turf says nothing at all.
     *
     * ⚠ Seeded ONCE, at mint, and never on a restore — re-seeding a live
     * object would throw away whatever the weather has done to it since.
     * That is the seed contract, and it is why this is not a setter.
     */
    public seedDryness(value: number): void {
      if (typeof value !== 'number' || !Number.isFinite(value)) return;
      this._moisture = clamp01(1 - value);
      // ⭐ It is this dry NOW: the water clock starts here. Without the
      // stamp the next read integrated the drying of every hour since the
      // thing was made, and a jug seeded leather-hard read bone-dry (the
      // ceramics drive). At mint the stamp is fresh either way.
      const nowS = nowSeconds();
      if (nowS !== null) this.waterClockStamp = nowS;
    }

    // ---------- reads ----------

    public getWaterState(): WaterState {
      if (!this._reconcilingCure) this.reconcileWater();
      return { moisture: clamp01(this._moisture), solute: clamp01(this._solute) };
    }

    public getMoisture(): number {
      return this.getWaterState().moisture;
    }

    public getAirHumidityPct(): number {
      this.getWaterState();
      return this._airHumidityPct ?? Moisture.ambientHumidityOf(this as unknown as Stuff);
    }

    public getSolute(): number {
      return this.getWaterState().solute;
    }

    public withSaltTakenUp(makeup: readonly CompositionEntry[]): readonly CompositionEntry[] {
      const salt = (this.getSolute() * CURE_SALT_G_PER_KG) / 1000;
      if (!(salt > 0)) return makeup;
      return [
        ...makeup.map((e) => ({ ...e, fraction: e.fraction * (1 - salt) })),
        { materialPath: TemplatePaths.salt, fraction: salt },
      ];
    }

    public dryness(): number {
      const m = this.getMoisture();
      // ⭐ Against the air the water was actually integrated in (locality and
      // weather included). A second, quicker read of the air (the biome's
      // bare default) disagreed with it: a brick dried to the Delight's real
      // ~75 % was judged against 50 % and stayed leather-hard for ten weeks
      // on the hack (the ceramics drive).
      const eq = Moisture.equilibriumMoisture(this.getAirHumidityPct());
      if (!(eq < 1)) return 0;
      return clamp01((1 - m) / (1 - eq));
    }

    public dryingCrackRisk(): number {
      return 0;
    }

    public dryingRatePerHour(): number | undefined {
      return undefined;
    }

    public waterPhrase(): string | null {
      return Moisture.phraseFor(this.getWaterState()) || null;
    }

    public hoursToDry(): number | null {
      const self = this as unknown as Stuff;
      const driedAt = dial(AppSettingKeys.cureBandDriedAt, WATER_DEFAULTS.BAND_DRIED_AT);
      const moisture = this.getMoisture();
      if (moisture <= driedAt) return 0;
      const scope = exposedScopeOf(self);
      const exposure = this.reach();
      if (scope === null || exposure <= 0) return null;
      const air = BiomeApi.airFor(scope);
      const factor = air.evaporationFactor();
      const equilibrium = Moisture.equilibriumMoisture(air.humidityPct);
      if (factor <= 0 || equilibrium >= driedAt) return null;
      const base = this.dryingRatePerHour() ?? dial(AppSettingKeys.cureDryingPerHour, WATER_DEFAULTS.DRYING_PER_HOUR);
      const k = base * exposure * factor;
      if (!(k > 0)) return null;
      const hours = Math.log((moisture - equilibrium) / (driedAt - equilibrium)) / k;
      if (!Number.isFinite(hours) || hours <= 0) return 0;
      return hours;
    }

    /**
     * How much of this the weather reaches — the host's `Wet.weatherReach()`
     * (D19: rain and drying ask one exposure). Every Thing is Wet; a host
     * that is not has no exposure model, and says so.
     */
    private reach(): number {
      const self = this as unknown as Stuff;
      // Composition guarantees it (`__validateComposition__`); the narrow is for the type.
      return MixinApi.isWet(self) ? self.weatherReach() : 0;
    }

    // ---------- writes ----------

    public setWaterState(water: WaterState): void {
      if (!Number.isFinite(water.moisture) || !Number.isFinite(water.solute)) return;
      this._moisture = clamp01(water.moisture);
      this._solute = clamp01(water.solute);
      const nowS = nowSeconds();
      if (nowS !== null) this.waterClockStamp = nowS;
    }

    public treat(treatment: { moisture?: number; solute?: number }): void {
      this.setWaterState(Moisture.applyTreatment(this.getWaterState(), treatment));
    }

    // ---------- reconcile-on-read ----------

    /**
     * Exchange water with the surrounding air over elapsed game-time —
     * both ways.
     *
     * ⭐⭐ **The sparse-storage guarantee, restated rather than lost.** The
     * rule used to be *untreated matter returns before it reads the clock*,
     * which worked because nothing dried. Now something does, so the rule
     * becomes: **a read that would change nothing writes nothing.** Two
     * cases satisfy it, and between them they cover every good in the
     * world that is not being deliberately dried:
     *
     *   - **enclosed and untreated** — a ration in a pack, a cut in a
     *     chest, a sack in a pantry. `exposure` is `0` and `moisture` is
     *     `1`: nothing to lose, nothing to regain, no stamp written. This
     *     is the common case by a wide margin.
     *   - **exposed at equilibrium** — a cut in saturated air, or a thing
     *     already sitting at the moisture its air holds. The air is read
     *     (cheap and sync), neither direction can move, and the clock is
     *     left alone.
     *
     * ⚠ **The bounded approximation, said out loud.** The gate consults the
     * air *as it reads now*. So matter still at full moisture that sat
     * through a dry spell and is first looked at during a wet one loses
     * that spell: its clock had never started. Anything already below
     * `1` has a stamp and integrates the whole window exactly, segment by
     * segment. The trade is deliberate — the alternative is stamping every
     * fresh Provision in every open room on every `look`.
     *
     * ⭐ **The window is WALKED, not sampled.** A dry day and a wet one do
     * opposite things and their average does neither, so an absence is
     * integrated through `BiomeApi.airSegmentsFor` — the same exactness the
     * soil's rain integral has, for the same reason.
     */
    public reconcileWater(): void {
      if (this._reconcilingCure) return;

      const self = this as unknown as Stuff;
      const exposure = this.reach();

      // Enclosed and untreated: nothing to lose, nothing to regain.
      if (exposure <= 0 && this._moisture >= 1) return;

      const scope = exposure > 0 ? exposedScopeOf(self) : null;
      const airNow =
        scope === null
          ? new Evaporation(
              Moisture.ambientHumidityOf(self),
              0,
              WATER_DEFAULTS.AMBIENT_TEMP_K,
            )
          : BiomeApi.airFor(scope);
      const target = Moisture.equilibriumMoisture(airNow.humidityPct);
      const canWet = target > this._moisture;
      const canDry =
        exposure > 0 &&
        target < this._moisture &&
        airNow.evaporationFactor() > 0;
      if (!canWet && !canDry) return; // nothing would change; write nothing

      const nowS = nowSeconds();
      if (nowS === null) return;

      if (this.waterClockStamp === 0) {
        this.waterClockStamp = nowS;
        return;
      }
      const elapsed = nowS - this.waterClockStamp;
      if (elapsed <= 0) {
        this.waterClockStamp = nowS;
        return;
      }
      // ⭐ Sealed on every face (glazed inside and out), its body meets no
      // air and no rain: its water neither leaves nor comes (D19's sealed
      // outside, carried to the air it shares with the rain). Found by the
      // drive: a pot glazed both sides took in a wet hour's humidity as fast
      // as the bare terracotta beside it.
      if (MixinApi.isFaced(self) && self.isSealed('outside') && self.isSealed('inside')) {
        this.waterClockStamp = nowS;
        return;
      }

      this._reconcilingCure = true;
      try {
        if (exposure <= 0 || scope === null) {
          // Enclosed: the one-way arm, unchanged. No `drying` half.
          this._moisture = Moisture.advanceMoisture(
            this._moisture,
            elapsed,
            Moisture.ambientHumidityOf(self),
          );
          this.waterClockStamp = nowS;
          return;
        }

        let moisture = this._moisture;
        const ratePerHour = this.dryingRatePerHour();
        const risk = this.dryingCrackRisk();
        const crackRate = dial(AppSettingKeys.cureCrackRate, WATER_DEFAULTS.CRACK_RATE);
        const rewetPerMm = dial(AppSettingKeys.cureRewetPerMm, WATER_DEFAULTS.REWET_PER_MM);
        // ⭐ The soak (D19): what lands soaks in at the body's own rate —
        // its drying rate × `cure.soakFactor` toward full — never more than
        // landed, and NOTHING through a sealed outside (a glazed pot takes no
        // rain into its body). Carried by the rain record alone: it never
        // debits the Wet film, which is fed by the same rain through the same
        // reach and face (`Wet.takeRain`), so no water moves between them.
        const soakPerHour =
          (ratePerHour ?? dial(AppSettingKeys.cureDryingPerHour, WATER_DEFAULTS.DRYING_PER_HOUR)) *
          dial(AppSettingKeys.cureSoakFactor, WATER_DEFAULTS.SOAK_FACTOR);
        const sealed = MixinApi.isFaced(self) && self.isSealed('outside');
        let checked = false;
        for (const seg of BiomeApi.airSegmentsFor(
          scope,
          this.waterClockStamp,
          nowS,
        )) {
          if (!(seg.durationS > 0)) continue;
          const before = moisture;
          moisture = Moisture.advanceMoisture(
            moisture,
            seg.durationS,
            seg.air.humidityPct,
            undefined,
            { air: seg.air, exposure, ratePerHour },
          );
          // ⭐ Dried faster than it stands, it CHECKS — read per segment, so
          // one hot dry afternoon is not averaged away by the cool night.
          const span = 1 - Moisture.equilibriumMoisture(seg.air.humidityPct);
          if (risk > 0 && moisture < before && span > 0) {
            const perHour = (before - moisture) / span / (seg.durationS / 3600);
            if (perHour * risk > crackRate) checked = true;
          }
          // ⭐ Rain soaks back in (a segment's rain is 0 under a roof).
          if (seg.rainMmPerH > 0 && !sealed) {
            const hours = seg.durationS / 3600;
            const landed = seg.rainMmPerH * hours * rewetPerMm * exposure;
            const room = (1 - moisture) * (1 - Math.exp(-soakPerHour * hours));
            moisture = clamp01(moisture + Math.min(landed, Math.max(0, room)));
          }
          this._airHumidityPct = seg.air.humidityPct;
        }
        this._moisture = moisture;
        this.waterClockStamp = nowS;
        if (checked && MixinApi.isIntegrity(self) && !self.getFlaws().some((f) => f.kind === 'check')) {
          self.addFlaw('check', true, nowS);
        }
      } finally {
        this._reconcilingCure = false;
      }
    }
  };
}
