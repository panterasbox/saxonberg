/**
 * MetabolicMixin — the body's intake-and-chemistry driver: the
 * consumer the `Reserve` substrate was built for and the first thing in
 * the engine to *drive* vitals conditions.
 *
 * It owns the **digestion buffer** (per-tag pools + two verb-determined
 * sub-volumes), the **lazy in-session reconcile** (basal drain, coupled
 * recovery, digestion absorption, toxin clearance), and the
 * **cascade-to-conditions** (a floored biological reserve instantiates
 * its `floorEffect`-named condition and clears it on recovery). It owns
 * the `ingest` seam that makes intake real.
 *
 * **Composition.** Composes on a `Creature`-shaped host: OUTER of
 * `Vitals` / `Reserved` / `Posed` (it drives all three) and INNER of
 * `LoadBearing` (the encumbrance gauge keeps reading the reserve
 * surface metabolism populates). It overrides `getReserve` /
 * `getReserves` to reconcile-on-read, so every reserve read — the
 * cockpit poll, the condition cascade, even `LoadBearing`'s `endurance`
 * read — sees a freshly-reconciled value. The reconcile is a cheap
 * no-op when too little game-time has elapsed (or no world clock runs).
 *
 * **What this is NOT.** Not a connection-policy actor — it only *reads*
 * presence (linkdead → freeze the clock); logout state rides the
 * existing Avatar save/restore. Not a general condition scheduler — it
 * drives only its own cascade + (Wave 2) toxicity conditions. Not an
 * Api — the clock now-source is the existing `WorldClockApi.getNow()`
 * and the tag-router is a private method (one caller).
 *
 * Operational reference (graduated at sweep):
 * `docs/subsystems/metabolism.md`.
 */

import { DirtKinds } from '../cleanliness/DirtKind';
import type { Containable } from '../spatial/Containable';
import type { NestingConstructor, FieldMeta } from "../mixin";
import type { CommandContributions } from "../../api/command";
import type { Stuff } from "../stuff/Stuff";
import { Quantity } from "../quantity";
import type { Unit } from "../quantity";
import type { Reserved } from "../reserve/Reserved";
import { Reserve, SLEEP_RESERVE_KEY } from "../reserve/Reserved";
import type { Vitals } from "../vitals/Vitals";
import type { Organism } from "../species/Organism";
import type { Posed } from "../character/Posed";
import { POSTURE_REST_BASE } from "../character/Posed";
import type { Tangible } from "../material/Tangible";
import type { AfflictionRecord, StabilizingAct } from "../../platform/idea/Condition";
import type Condition from "../../platform/idea/Condition";
import type Material from "../material/Material";
import type { Acidity } from "../material/Acidity";
import type { BulkPayload } from "../bulk/Bulkable";
import type { PathogenLoads } from "../material/Contaminable";
import { MixinApi } from "../../api/mixin";
import { ExecutionContextApi } from '../../api/execution-context';
import { BiomeApi } from "../../api/biome";
import { StuffApi } from "../../api/stuff";
import { WorldClockApi } from "../../api/worldclock";
import { TemplatePaths, TemplatePathPrefixes } from "../paths";
import { BlendLabel } from './BlendLabel';
import { DissolvedToxins } from './DissolvedToxins';
import { AccountabilityApi } from '../../api/accountability';
import AccountabilityEvent from '../accountability/AccountabilityEvent';
import { MaterialApi } from '../../api/material';
import { CraftingApi } from '../../api/crafting';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { BulkableApi } from '../../api/bulk';
import { CompetenceBand } from '../advancement/CompetenceBand';
import type { Prescription } from '../vitals/Prescription';
import type { ActPlan, ActRefusal } from '../craft/ActPlan';

/* ─────────────────────────── toxin model (types) ─────────────────────────── */
//
// The toxin-burden system's shapes live here on the owning mixin module
// (not a standalone file): `Toxin` is not an instantiable class, just the
// type vocabulary + the Widmark helper. Which toxins exist and how they
// behave is authored CONTENT — a toxin's per-body rate params live on its
// `Condition` seed's `toxinBehavior` block; a food declares only the
// per-consumable dose `amount`.

/** A per-consumable toxin dose authored on `Material.toxicity`. */
export interface ToxinTag {
  /** Toxin type — also the key of its `Condition` (e.g. `'alcohol'`). */
  type: string;
  /** Dose per serving (mg for solids / derived for liquids). */
  amount: number;
  /**
   * ⭐ **Heat-labile above this temperature (K)** — the working destroys
   * the dose. Absent (the default) ⇒ the toxin survives anything a kitchen
   * does to it.
   *
   * It rides the TAG the food authors, not the `Condition` seed, because
   * lability is a fact about the *substance*: a raw bean's lectin is
   * destroyed by boiling and a bean's cook needs to know at what
   * temperature, while nothing about the body's response to it changes.
   *
   * ⚠ **Alcohol authors none, and honestly survives the pot.** So does
   * the ptomaine a spoiled input already accumulated: cooking spoiled food
   * does not un-poison it. That is real microbiology — heat stops the
   * growth, it does not destroy the toxin the growth already produced —
   * and it is the reason the kill has to be selective rather than a
   * blanket "cooking makes food safe".
   */
  labileAtK?: number;
  /**
   * Whose hand put this dose in, by identity path, when it was not the food's
   * maker: a poison that came in with the salt is the salt's maker's and never
   * the cook's (food-and-drink D6). Absent ⇒ the food's own maker answers.
   */
  maker?: string;
  /**
   * ⭐ A population nobody can see made it (`Contamination.formedToxins`), so
   * nothing that describes the food says so: the body finds out.
   */
  silent?: true;
}

/** One severity rung of a toxin's banded condition. */
export interface ToxinBand {
  /** Burden (or BAC, for alcohol) at/above which this rung applies. */
  threshold: number;
  /** Severity index for the rung (ascending). */
  severity: number;
}

/**
 * Per-body rate params for a toxin — authored on its `Condition` seed
 * (`Condition.toxinBehavior`), NOT in a code table and NOT on the food.
 */
export interface ToxinBehavior {
  /** Joins to the food's `ToxinTag.type` (v1 keys condition === type). */
  toxinType: string;
  /** Pool → burden drain rate (dose-units per game-minute). */
  absorptionRate: number;
  /** Burden clearance rate (burden-units per game-minute; zero-order). */
  clearanceRate: number;
  /** `dose × potency / bodyMass` accumulation multiplier. */
  potency: number;
  /** Severity ladder the condition reads live off the burden / BAC. */
  bands: ToxinBand[];
  /**
   * Store-raw exception (alcohol): accumulate the absorbed dose into the
   * burden as-is (ethanol grams), with no `potency` / `bodyMass` factor —
   * the body normalization happens at the `getBAC()` read (Widmark).
   * Implies the condition's severity bands are read against the derived
   * **BAC** (`g/dL`), not the raw burden. Default `false`.
   */
  storeRaw?: boolean;
  /**
   * The dose in one thing below which it does nobody any harm, so a label says
   * nothing of it: a plate of brined roots is not sea water. Default 0.
   */
  harmlessUnder?: number;
}

/**
 * Widmark `r` factor by biological sex (volume-of-distribution ratio).
 * Read by `getBAC()` off `Organism.getSex()`; a neutral default
 * backstops unset / other values.
 */
const WIDMARK_R_BY_SEX: Record<string, number> = {
  male: 0.68,
  female: 0.55,
};

/** Neutral Widmark factor when sex is unset or unrecognized. */
const WIDMARK_R_DEFAULT = 0.6;

/** Resolve the Widmark `r` for a (possibly null) sex string. */
function widmarkR(sex: string | null): number {
  if (sex && sex in WIDMARK_R_BY_SEX) return WIDMARK_R_BY_SEX[sex]!;
  return WIDMARK_R_DEFAULT;
}

/**
 * The inner-mixin surface a Metabolic body composes over. The
 * call-security proxy means a mixin extending a generic base can't see
 * its base members through `this` at compile time; methods cast `this`
 * to this intersection for the inner reads/writes (the
 * `LoadBearing`/`Vitals` cast idiom). Proxy dispatch routes each call
 * to the right (un-overridden) inner implementation at runtime.
 */
type MetabolicHost = Stuff &
  Reserved &
  Vitals &
  Organism &
  Posed &
  Tangible;

/**
 * Per-nutrient-tag routing — the static dispatch the digestion buffer
 * fans intake through. Each entry says which reserve the tag refills,
 * how fast its pool absorbs (`%`-points per game-minute), and how much
 * `%`-fill a litre of it yields. The vocabulary is a curated handful,
 * extended in code as tags wire (NOT a handler registry). Wave 2 adds
 * `protein` (the inert healing seam) and the toxin path.
 */
interface NutrientRoute {
  /**
   * The reserve the tag refills — any biological reserve key the body
   * installs (`satiation`, `hydration`, `protein`, `vitamin-c`) — or
   * `null` for a **tracked-but-inert** tag: its pool still drains over
   * time (so it doesn't accumulate forever) but the absorbed amount goes
   * nowhere. ⭐ Open string, not a closed union: a new stock on the body
   * gets a route by adding a row here, never by widening a type.
   */
  reserve: string | null;
  /** Pool drain rate toward the reserve, in `%`-points per game-minute. */
  absorbPerMin: number;
  /** `%`-fill a liter yields when the food holds the reference amount. */
  yieldPerLitre: number;
  /**
   * ⭐ The amount, mg in a kilogram of food, at which a liter gives
   * {@link yieldPerLitre} (food-and-drink D7). Half as much feeds half as
   * well; see {@link METABOLIC_DEFAULTS.RICHNESS_CAP} for the other end.
   */
  referenceMgPerKg: number;
  /** A gram or two in a meal: it fills nothing, and says nothing of how fast a stomach empties. */
  trace?: true;
}

/**
 * Every metabolic dial as a module const-object (the
 * `LOAD_BEARING_DEFAULTS` precedent). All magnitudes are defensible
 * defaults tuned for "gentle by default" — normal play never thinks
 * about hunger; the structure is the deliverable, the rates are
 * playtest. Times are GAME-seconds / game-minutes.
 */
export const METABOLIC_DEFAULTS = {
  /**
   * Where a mouthful burns. ⚠ A body plan has no mouth part yet, so it sits at
   * the head; one constant, for the day mouths are real anatomy.
   */
  MOUTH_SITE: 'body.head',
  /** The mouthful a caustic's burn is measured against. */
  SIP_LITRES: 0.03,
  /** Integration slice (game-seconds). One game-minute. */
  STEP_SEC: 60,
  /** Max fixed slices before collapsing the remainder into one step. */
  MAX_STEPS: 720,

  /** Digestion buffer sub-capacities (litres), verb-determined. */
  SOLID_CAP_LITRES: 1.5,
  LIQUID_CAP_LITRES: 2.0,
  /** The most one `eat` takes: out of a dish, or as the room a bite takes up. */
  EAT_PORTION_LITRES: 0.4,
  /**
   * The most a liter of rich food can count for, as a multiple of the plain
   * one. A stomach holds what it holds: butter is not fourteen stews.
   */
  RICHNESS_CAP: 2,

  /**
   * Basal drain (`%`-points per game-minute at the reference mass), set by
   * the one-clock build from a body's day in GAME time. Satiation: three
   * plain meals a game day (a 0.4 L portion ≈ 25 points) ≈ 79 points, so
   * eight game hours cost about 26 — one meal — and a full bar empties in
   * about 30 game hours. Hydration: about 1.8 L drunk a game day at 120
   * points a liter, so eight game hours cost 72 — from full, *thirsty* — and
   * a full bar empties in about 11.
   */
  BASAL_SATIATION_PER_MIN: 0.055,
  BASAL_HYDRATION_PER_MIN: 0.15,

  /**
   * ⭐⭐ **Plasma restoration** — the answer to "you can stop a bleed but
   * never undo one", bounded so it stays an answer to that and not to
   * everything.
   *
   * Drinking restores plasma VOLUME, not red cells. A body that has lost
   * a lot of blood and taken on water has its volume back and its
   * oxygen-carrying capacity still gone — dilutional anaemia, which is
   * precisely why transfusion exists.
   *
   * ⚠⚠ `PLASMA_RESTORE_CEILING_FRAC` being **below 1.0 is a shape
   * decision, not tuning.** At baseline this would give the world a way
   * to replace blood by drinking and waiting, which deletes the premise
   * of the blood build (transfusion as the only route back to whole).
   * Raising it is arguing that; see `Metabolic.restorePlasma`.
   */
  PLASMA_RESTORE_HYDRATION_PCT: 40,
  PLASMA_RESTORE_L_PER_HOUR: 0.12,
  PLASMA_RESTORE_CEILING_FRAC: 0.85,
  /** Reference body mass (kg) — basal scales linearly off this. */
  REFERENCE_MASS_KG: 70,

  /** Coupled recovery (endurance `%`-points/game-min, before scaling). */
  MAX_RECOVERY_PER_MIN: 2.0,
  /**
   * Posture base multipliers — lying > sitting > standing. ⭐ Hoisted to
   * the posture vocabulary (`POSTURE_REST_BASE` in `lib/character/Posed`)
   * so the wound driver's convalescence reads the same table without
   * importing this module. This is a re-reference, byte-identical.
   */
  POSTURE_BASE: POSTURE_REST_BASE,
  /** Fuel cost of recovery: satiation + hydration spent per `%` endurance. */
  RECOVERY_SATIATION_COST: 0.5,
  /** Hydration is the tighter leash — a larger draw than satiation. */
  RECOVERY_HYDRATION_COST: 0.7,
  /**
   * Recovery throttles linearly once hydration falls below this `%`
   * (the tighter leash gates harder as the body dries out).
   */
  RECOVERY_HYDRATION_THROTTLE_PCT: 30,

  /** Cascade hysteresis: spawn at/below floor, clear at/above this `%`. */
  CONDITION_CLEAR_PCT: 15,
  /** Endurance above this `%` clears `collapse` (acute, reversible). */
  COLLAPSE_CLEAR_PCT: 10,

  /**
   * Lethal accrual (game-seconds floored) before the death seam fires.
   * Death by hunger takes weeks: 21 game days at the floor.
   */
  STARVATION_LETHAL_SEC: 21 * 24 * 3600,

  /**
   * ⭐⭐ **The partition leg** (farmstead D24/P7) — how fast the body
   * banks and spends its own flesh.
   *
   * `satiation` is HOURS and `flesh` is MONTHS, and these two numbers are
   * what make that sentence true. A body living at nothing loses its
   * whole fat cover in about **90 game days** (three game months); a body living in surplus puts it back in
   * about **150**. ⚠ Losing is faster than gaining, which is both
   * physiologically true and the honest way round for a game: you can
   * ruin an animal in a hard winter far quicker than you can fatten it.
   */
  FLESH_LOSS_PER_MIN: 100 / (90 * 24 * 60),
  FLESH_GAIN_PER_MIN: 100 / (150 * 24 * 60),

  /**
   * The satiation level above which intake is genuinely surplus, and the
   * level at/below which the body is drawing on itself.
   *
   * ⚠ The gap between them is not hysteresis — it is **maintenance**. A
   * body between 25 and 70 is eating what it needs and doing neither, so
   * the ordinary state of an adequately fed animal is *no change*, which
   * is what stops flesh drifting in one direction forever.
   */
  FLESH_SURPLUS_AT: 70,
  FLESH_DEFICIT_AT: 25,
  /**
   * Dehydration kills faster than starvation: 61 game hours at the floor,
   * so with a full bar emptying in about 11, death comes about three game
   * days after the last drink.
   */
  DEHYDRATION_LETHAL_SEC: 61 * 3600,

  /**
   * Fraction of a toxin burden an antidote removes in one shot (the
   * accelerated-clearance crash) — far faster than natural clearance.
   */
  ANTIDOTE_CRASH_FRACTION: 0.9,

  /**
   * Q10 temperature coefficient for basal metabolic rate — the factor
   * by which the rate changes per 10 K of core-temperature shift. ~2.5
   * is the typical biological range (2–3). Consumed by
   * `thermalMultiplier`; the dial lives here (metabolism owns its
   * rates) even though the thermal build lights it up.
   */
  Q10_COEFFICIENT: 2.5,
  /** Reference core temperature (K) at which the Q10 multiplier is 1. */
  Q10_REFERENCE_TEMP_K: 310,
  /**
   * Dying window (game-seconds) for starvation / dehydration / toxin.
   * Generous: these are slow deaths, and the last stretch of one should be
   * long enough that help is a real possibility: one game hour.
   */
  DYING_WINDOW_SEC: 3600,

  /**
   * ⭐ **Marrow regrowth** (blood build D11) — how fast the donation
   * reserve makes good blood the body has given. Tuned so a drawn unit's
   * cost (`MARROW_COST_PCT_PER_L` × `UNIT_LITRES` ≈ 27 %) comes back in
   * about **two game-weeks** of adequately-fed play: 27 / (14 × 24) ≈
   * 0.08 %/game-hour. Tight, not free — you cannot bank blood daily.
   * Gated on nutrition: a starving or protein-poor body makes no blood.
   */
  MARROW_REGEN_PCT_PER_HOUR: 0.08,
  /** Satiation at/below which the body makes no new blood (drawing on
   * itself, not building). Reuses the flesh-deficit line. */
  MARROW_REGEN_MIN_SATIATION: 25,
  /** Protein-pool floor below which marrow regrowth stalls (no amino
   * substrate for red cells). */
  MARROW_REGEN_MIN_PROTEIN: 40,
} as const;

/**
 * One floored reserve's watch across a reconcile (#364): the condition it
 * names, the seconds its slices spent at zero since it last stood at or
 * above its clear line, and whether any slice did.
 */
export interface FloorDwell {
  effect: string;
  floorSec: number;
  cleared: boolean;
}

/**
 * Floor-effect string → the authored `Condition` Idea templatePath
 * (sourced from the central `TemplatePaths` index — paths are data, not
 * per-file literals).
 */
const CONDITION_PATHS: Record<string, string> = {
  starvation: TemplatePaths.metabolismStarvation,
  dehydration: TemplatePaths.metabolismDehydration,
  collapse: TemplatePaths.metabolismCollapse,
  emaciation: TemplatePaths.metabolismEmaciation,
  scurvy: TemplatePaths.metabolismScurvy,
};

/** The quick act each lethal floor-effect wants (one-clock D2). */
const FIRST_AID_BY_EFFECT: Readonly<Record<string, StabilizingAct>> = {
  starvation: "food",
  dehydration: "water",
};

/** Lethal accrual per floor-effect (game-seconds); absent = non-lethal. */
const LETHAL_SEC: Record<string, number> = {
  starvation: METABOLIC_DEFAULTS.STARVATION_LETHAL_SEC,
  dehydration: METABOLIC_DEFAULTS.DEHYDRATION_LETHAL_SEC,
};

/**
 * What each nutrient feeds, and how much of it is a plain food's worth.
 *
 * ⭐ **One reference per route, fitted once** (food-and-drink D7), to the
 * plated stew: 49 g of carbohydrate, 18 g of fat and 45 g of protein in a
 * kilogram. `BASAL_SATIATION_PER_MIN` was set from it (three plain 0.4 L meals a
 * game day), so its portion still gives 24 points of satiation and 28 of
 * protein. ⭐ The three fuels are one ladder by their energy: 60 points per
 * 90 g at 4 kcal is 90 points per 60 g at 9, so a food fills by what it
 * would burn, whichever fuel holds it.
 */
const NUTRIENT_ROUTING: Record<string, NutrientRoute> = {
  // Water is its own reference: what basal hydration was set from.
  water: { reserve: "hydration", absorbPerMin: 2.0, yieldPerLitre: 120, referenceMgPerKg: 1_000_000 },
  carb: { reserve: "satiation", absorbPerMin: 1.0, yieldPerLitre: 60, referenceMgPerKg: 90_000 },
  sugar: { reserve: "satiation", absorbPerMin: 1.5, yieldPerLitre: 60, referenceMgPerKg: 90_000 },
  fat: { reserve: "satiation", absorbPerMin: 0.3, yieldPerLitre: 90, referenceMgPerKg: 60_000 },
  // ⭐ Protein has a home: the `protein` reserve — the amino pool muscle
  // gain spends and turnover drains. (It was tracked-but-inert until the
  // nutrition build; healing may read the same pool later.)
  protein: { reserve: "protein", absorbPerMin: 0.5, yieldPerLitre: 70, referenceMgPerKg: 45_000 },
  // ⭐ The years clock, by the orange: one (180 g, 530 mg in a kilogram)
  // restores ~29 %, which clears scurvy at the cascade's shipped 15 %
  // hysteresis. The stew has none, so half an orange's richness is plain.
  "vitamin-c": { reserve: "vitamin-c", absorbPerMin: 2.0, yieldPerLitre: 75, referenceMgPerKg: 265 },
  // ⭐ Salt (food-and-drink D63), by the salted dish: 8 g in a kilogram. A gram
  // is about 24 points, what two liters of a person's sweat took. No row states it:
  // it is what the food tastes salty with ({@link MetabolicMixin.richnessOf}).
  // It goes in with the water, so a salted broth is kept better than plain.
  salt: { reserve: "salt", absorbPerMin: 2.0, yieldPerLitre: 192, referenceMgPerKg: 8_000, trace: true },
  // ⭐ Caffeine is tracked and inert (sanitation): it fills no reserve, and
  // what is absorbed of it is a diuretic the bladder reads
  // (`EliminationMixin.absorbDigestion`). By the cup of coffee: 0.25 L
  // pools 25 points.
  caffeine: { reserve: null, absorbPerMin: 1.0, yieldPerLitre: 100, referenceMgPerKg: 400 },
};

/** Numeric AppSetting read, falling back to the seeded literal (the
 * `Freshness.ts` shape). Per-read, so a `config` change is seen by the
 * next slice — what lets a wizard turn a season up inside one session. */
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

/** Game-minutes in a game-day — the unit the stock dials are quoted in. */
const MIN_PER_DAY = 24 * 60;

/** The phase a unit of intake fills — the verb decides, not the Material. */
export type IngestPhase = "solid" | "liquid";

/**
 * One reserve the coupled-recovery keystone rebuilds by spending the
 * body's satiation and hydration.
 *
 * The keystone's whole content is *nothing regenerates for free*, and
 * this is what "a thing that regenerates" looks like to it. Endurance
 * was the only one until magic-items made mana the second (D10) —
 * closing a live first-law hole, since mana previously refilled from
 * nothing while `arcane-science.md` prices its recovery at ~300 W of
 * metabolic work.
 */
export interface CoupledConsumer {
  /** The reserve key to refill. */
  readonly key: string;
  /** That reserve's own unit (`'%'` for the biological pools, `'pt'` for mana). */
  readonly unit: Unit;
  /** Ceiling gain per game-minute at full rest, in the reserve's unit. */
  readonly maxPerMin: number;
  /** Satiation (%) spent per unit gained. */
  readonly satiationCost: number;
  /** Hydration (%) spent per unit gained. */
  readonly hydrationCost: number;
  /**
   * ⭐ This consumer's own rate, `[0, 1]`, multiplied into its gain beside
   * the chain's body-wide throttles (mind D6, D7) — equanimity's hunger,
   * pain, cold and filth; mana's equanimity. Absent is 1.
   */
  readonly throttle?: number;
}

export interface Metabolic {
  /**
   * ⭐ Can this body take anything in by mouth now (underwater D29 seam
   * 6)? Under the water an air-breather would take in the water with it
   * — refused before anything is moved, in the body's words.
   */
  canIngest(): { ok: true } | { ok: false; reason: 'airway'; line: string };
  /** The materials in a mouthful that burn on the way down. */
  corrosivesIn(material: Material, payload: BulkPayload | null): (Material & Acidity)[];
  /** The live level a toxin's severity bands are read against (BAC for a
   * `storeRaw` toxin, the raw burden otherwise). */
  toxinLevelFor(type: string): number;
  /** The severity ladder a toxin's condition reads, or null. */
  toxinBandsFor(type: string): readonly ToxinBand[] | null;
  /**
   * The reserves this body rebuilds by spending its tanks, in fuel
   * priority order (body before gift). Override and `super`-append to
   * add one; see the implementation's `@hook`.
   */
  coupledConsumers(): readonly CoupledConsumer[];
  /** The digestion-buffer per-tag pools (`%`-fill to deliver per tag). */
  digestionPools: Record<string, number>;
  /** Solid sub-volume (litres) — filled by `eat`. */
  solidVolume: number;
  /** Liquid sub-volume (litres) — filled by `drink` / `sip`. */
  liquidVolume: number;
  /** Sparse per-toxin body burdens (Wave 2; created on first exposure). */
  toxinBurdens: Record<string, number>;
  /** Game-time (seconds) of the last reconcile; 0 = unseeded. */
  metabolicClockStamp: number;
  /** Last-eaten material name — for vomit prose only (no accounting). */
  lastMealLabel: string | null;

  setDigestionPools(value: Record<string, number>): void;
  setSolidVolume(value: number): void;
  setLiquidVolume(value: number): void;
  setToxinBurdens(value: Record<string, number>): void;
  addToxinBurden(type: string, amount: number): void;
  setMetabolicClockStamp(value: number): void;
  setLastMealLabel(value: string | null): void;

  /** Liters this body can still take in by that road, right now. */
  roomFor(phase: IngestPhase): number;
  /** Make intake real — route consumed material into the buffer. A
   * blend's {@link BulkPayload} overrides the material's identity +
   * macro face (derived mixtures — the material row is the generic
   * substance, the payload the actual meal). `hostKg` is the mass of
   * the whole host the intake is taken from — a glass's contents, a loaf
   * — which a blend's makeup fractions are read against (absent = the
   * swallow is its own host). ⭐ `share` is how much of ONE helping this
   * mouthful is, for a helping eaten a bite at a time: a poison dosed by the
   * serving and a germ are met by that share, so the bites of a helping come to
   * what it would have done swallowed whole. `hostKg` is then the helping's. */
  ingest(
    material: Material,
    amount: Quantity<"L">,
    phase?: IngestPhase,
    payload?: BulkPayload | null,
    hostKg?: number,
    share?: number,
  ): number;
  /** Lazy reconcile — integrate elapsed in-session game-time. */
  reconcileMetabolism(): void;
  /** Basal food and water past a night, down to a floor (sleep D11). */
  drainFallow(sec: number, floorPct: number): void;
  /** The starvation and dehydration dwell cleared (sleep D11). */
  clearNeglectDwell(): void;
  /** Derived blood-alcohol concentration (Widmark) from the ethanol burden. */
  getBAC(): Quantity<"g/dL">;
  /** Last-eaten material name — for vomit prose (read surface). */
  getLastMealLabel(): string | null;
  /** Flush the un-absorbed digestion pools (vomit) — absorbed state stays. */
  vomit(): void;
  /**
   * A pathogen population handed to this body (a meal's, a dirty hand's in
   * treatment): each `infect` organism at or past its infectious dose
   * starts or worsens an infection (sanitation D19).
   */
  takeInPathogens(loads: PathogenLoads, payload?: BulkPayload | null): void;
  /** Accelerated clearance — crash a toxin burden (the antidote seam). */
  applyAntidote(toxinType: string): void;
  /**
   * Inject a toxin dose **directly into the body burden**, past digestion
   * — the bloodstream seam a poisoned dart / needle uses (a hazard's
   * `delivery.toxin`, {@link HazardMixin.resolveTraversal}). Unlike
   * `ingest`, there is no digestion pool + absorption curve: the resolved
   * dose lands on the burden immediately. The banded `Condition` then
   * reads live off the burden (reconcile-on-read), exactly as an eaten
   * toxin's does — this is *how the dose arrives*, not a new toxin model.
   */
  introduceToxin(type: string, amount: number): void;
  /**
   * ⭐ `dose` (controller-liquidity W7c): what a dose from `remedy` does
   * to this body, given by `by`. **The substance decides** — an
   * `antidote:<toxin>` tag on its matter crashes each matching burden, an
   * `active` tag is administered as a burden (a controlled active needs a
   * licensed giver or a matching `Prescription` among `prescriptions`).
   * An instant act: a plan of `durationMs: 0` whose completion spends the
   * dose and changes the body. The controller words the answer.
   */
  dosePlanFor(by: Stuff, remedy: Stuff, prescriptions: readonly Stuff[]): Promise<DoseAnswer>;
}

/**
 * ⭐ Why a dose could not be given — the `dose` verb words each.
 *  - `no-remedy` — the vessel's matter names no antidote and no active.
 *  - `empty-vial` — less than a dose left in it.
 *  - `nothing-to-counter` — an antidote for toxins this body does not carry.
 *  - `wrong-patient` — the prescriptions in reach are for somebody else.
 *  - `not-licensed` — a controlled active, no prescription, an unlicensed giver.
 */
export type DoseRefusal =
  | ActRefusal<'no-remedy'>
  | ActRefusal<'empty-vial'>
  | ActRefusal<'nothing-to-counter', { counters: readonly string[] }>
  | ActRefusal<'wrong-patient', { active: string }>
  | ActRefusal<'not-licensed', { active: string }>;

/** What a given dose did: an antidote's cures, or the active administered. */
export type DoseFacts =
  | { kind: 'antidote'; remedy: Stuff; cured: readonly string[] }
  | { kind: 'active'; remedy: Stuff; active: string };

/** What `dosePlanFor` answers. */
export type DoseAnswer = ActPlan<DoseFacts, DoseFacts, DoseRefusal> | DoseRefusal;

/** Litres of a remedy one dose spends. */
const DOSE_LITRES = 0.05;
const ANTIDOTE_PREFIX = 'antidote:';
const ACTIVE_TAG = 'active';

function assertFiniteNonNeg(value: number, what: string): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${what}: expected a finite number >= 0, got ${String(value)}`);
  }
}

function assertRecordOfNonNeg(value: Record<string, number>, what: string): void {
  if (value === null || typeof value !== "object") {
    throw new TypeError(`${what}: expected a Record<string, number>`);
  }
  for (const [k, v] of Object.entries(value)) {
    assertFiniteNonNeg(v, `${what}['${k}']`);
  }
}

// mixin-order: outside VitalsMixin -- firstAidFor, giveFirstAid: this layer wraps the inner one's
// mixin-order: outside ReservedMixin -- getReserve, getReserves: this layer's answer stands over the inner one's
export function MetabolicMixin<TBase extends NestingConstructor<Stuff & Vitals>>(Base: TBase) {
  return class MetabolicMixin extends Base implements Metabolic {
    static _mixinName = "MetabolicMixin";

    /**
     * ⭐⭐ **`eat` and `vomit` live on the BODY**, because a body with a
     * digestion buffer is exactly what can do either. `drink`/`sip` are
     * the vessel's (you drink from a thing), and eating is the same act
     * from the other side: the target is chosen at dispatch, the
     * capability is yours.
     *
     * ⚠⚠ **Both verbs shipped with NO affordance at all.** The views
     * existed, the controllers existed, the tests instantiated the
     * controllers directly — and no player could ever type `eat`, in any
     * room, at any food, because nothing anywhere contributed them. A
     * live drive typed `eat stew` at a bowl of stew and the world said
     * *"I don't understand 'eat'"*. This is the `feel`/`taste` failure of
     * the libations build repeating exactly: missing enabling data fails
     * CLOSED and SILENT, and a controller test skips the binder that
     * would have caught it.
     */
    static commandContributions: CommandContributions = {
      self: ["platform/cmd/bulk/vomit.yaml"],
    };

    static fieldMeta: FieldMeta = {
      digestionPools: { persistent: true, runtimeState: true },
      solidVolume: { persistent: true, runtimeState: true },
      liquidVolume: { persistent: true, runtimeState: true },
      toxinBurdens: { persistent: true, runtimeState: true },
      metabolicClockStamp: { persistent: true, runtimeState: true, clock: 's' },
      lastMealLabel: { persistent: true, runtimeState: true },
      toxinMakers: { persistent: true, runtimeState: true },
    };

    public digestionPools: Record<string, number> = {};
    public solidVolume = 0;
    public liquidVolume = 0;
    public toxinBurdens: Record<string, number> = {};
    public metabolicClockStamp = 0;
    public lastMealLabel: string | null = null;

    /**
     * ⭐⭐ **Who made the doses this body is still carrying** — toxin type
     * → the durable ids of the hands whose MAKING put a dose there, in the
     * order the doses arrived.
     *
     * ⚠ It records the making, never the substance. A bartender who pours
     * you whiskey is not a poisoner because whiskey is alcoholic; a
     * distiller who kept the foreshots is one because the methanol is a
     * fact about how they worked, carried on the payload as a
     * concentration they chose. So only `dissolvedToxins` and
     * `formedToxins` — the per-instance fields — record a maker, and a
     * Material's own authored `toxicity` records nobody.
     *
     * Cleared with the burden (`clearBurdens`): the ledger row is written
     * once at the band crossing, and after the body is clean there is
     * nobody left to name.
     */
    public toxinMakers: Record<string, string[]> = {};

    /**
     * Reentry guard for the reconcile. Case-1 (`#`-private would be
     * ideal — a malicious subclass corrupting state) but the
     * call-security proxy makes `#` unreachable from proxy-dispatched
     * methods, so a TypeScript `private` flag per CLAUDE.md hard
     * constraint 2. Transient — not persisted.
     */
    private _reconciling = false;

    // ---------- per-field setters (invariants on the setter) ----------

    public setDigestionPools(value: Record<string, number>): void {
      assertRecordOfNonNeg(value, "MetabolicMixin.setDigestionPools");
      this.digestionPools = { ...value };
    }
    public setSolidVolume(value: number): void {
      assertFiniteNonNeg(value, "MetabolicMixin.setSolidVolume");
      this.solidVolume = value;
    }
    public setLiquidVolume(value: number): void {
      assertFiniteNonNeg(value, "MetabolicMixin.setLiquidVolume");
      this.liquidVolume = value;
    }
    public setToxinBurdens(value: Record<string, number>): void {
      assertRecordOfNonNeg(value, "MetabolicMixin.setToxinBurdens");
      this.toxinBurdens = { ...value };
    }
    /**
     * Add `amount` (>= 0) to the `type` toxin burden directly — the
     * **inhaled / injected** entry point, bypassing the digestion pool that
     * `ingest` fills (the respiration contaminant read is the first caller: a
     * body breathing a contaminated medium takes on the toxin without eating
     * it). Clearance still runs off the toxin's `Condition` seed.
     */
    public addToxinBurden(type: string, amount: number): void {
      if (!Number.isFinite(amount) || amount <= 0) return;
      this.toxinBurdens[type] = (this.toxinBurdens[type] ?? 0) + amount;
    }
    public setMetabolicClockStamp(value: number): void {
      assertFiniteNonNeg(value, "MetabolicMixin.setMetabolicClockStamp");
      this.metabolicClockStamp = value;
    }
    public setLastMealLabel(value: string | null): void {
      if (value !== null && typeof value !== "string") {
        throw new TypeError("MetabolicMixin.setLastMealLabel: expected string | null");
      }
      this.lastMealLabel = value;
    }

    // ---------- reconcile-on-read (the lazy time drive) ----------
    //
    // These override the inner `ReservedMixin` accessors. Because the
    // proxy dispatches `this.getReserve` to this outermost override,
    // they read the inner decomposed-scalar storage (`reserves`)
    // directly via `Reserve.fromStored` rather than recursing — the same
    // reconstruction `ReservedMixin.getReserve` performs.

    public getReserve(key: string): Reserve | undefined {
      if (!this._reconciling) this.reconcileMetabolism();
      const s = (this as unknown as Reserved).reserves[key];
      return s ? Reserve.fromStored(key, s) : undefined;
    }

    public getReserves(): ReadonlyMap<string, Reserve> {
      if (!this._reconciling) this.reconcileMetabolism();
      const map = new Map<string, Reserve>();
      for (const [key, s] of Object.entries(
        (this as unknown as Reserved).reserves,
      )) {
        map.set(key, Reserve.fromStored(key, s));
      }
      return map;
    }

    /**
     * Integrate elapsed in-session game-time since the last reconcile.
     * Sub-steps the gap into fixed slices so the coupled flows (basal
     * drain, digestion absorption, recovery, burden clearance) stay
     * honest over a long mixed-activity gap. Freezes while linkdead; a
     * logout is billed as one night at the return (sleep D11 — there is no
     * far-past guard). Cheap no-op when too little time has passed or the
     * world clock isn't running.
     */
    public reconcileMetabolism(): void {
      if (this._reconciling) return;
      // ⭐ Out of the story is out of time (cast-in-winter D7): a read while
      // this is nowhere integrates nothing and leaves the stamp alone — the
      // move's walker shifts it by the whole absence on the way back. (A
      // read that integrated here would bill the absence the shift cannot
      // undo: the drive's clerk lost a night's satiation to it.)
      if (MixinApi.isContainable(this as unknown as Stuff) && (this as unknown as Stuff & Containable).awayFromStorySinceS() > 0) return;
      // ⭐ The room's reading holds the world still (crowded-rooms D15): a
      // card's projection of a body reads it as its last reconcile left it.
      if (ExecutionContextApi.worldHeldStill) return;
      const D = METABOLIC_DEFAULTS;

      // Read the in-session game-time. When no world clock is running
      // (pre-boot, or a unit test that hasn't bootstrapped one),
      // `getNow` throws — metabolism is simply idle, no time source.
      const nowS = this.metabolicNowSeconds();
      if (nowS === null) return;

      // First touch: seed the stamp so a fresh body doesn't integrate a
      // giant gap from epoch.
      if (this.metabolicClockStamp === 0) {
        this.metabolicClockStamp = nowS;
        return;
      }

      // Linkdead freeze: the body lingers in-world but its clock is
      // paused — re-stamp so the away-gap never accumulates. Narrow via
      // the predicate so `isLinkdead` is a typed call, not a duck-type.
      const self = this as unknown as Stuff;
      if (MixinApi.isHasInteractive(self) && self.isLinkdead()) {
        this.metabolicClockStamp = nowS;
        return;
      }

      // A body that does not run living processes does not metabolize.
      // There was no lifecycle guard here at all, so a corpse went on
      // burning fuel and an `undead` body (a shade) would starve. The test
      // is `isLivingBody()` — neither `!isDead()` (which misses undead) nor
      // `isAlive()` (which would switch metabolism off for every body whose
      // state was never hydrated). Re-stamp so a body that returns to life
      // doesn't then integrate the whole gap it spent not living.
      const organism = this as unknown as MetabolicHost;
      if (!organism.isLivingBody()) {
        this.metabolicClockStamp = nowS;
        return;
      }

      const elapsed = nowS - this.metabolicClockStamp;
      if (elapsed <= 0) {
        this.metabolicClockStamp = nowS;
        return;
      }
      // ⭐ No far-past guard (sleep D14): every body integrates its whole gap.
      // A player's absence is bounded by the night its return is billed as
      // (`Avatar.wakeFromAbsence`), with a floor; every other body's by being
      // out of the story (cast-in-winter D7) or, in the story, by the honest gap.

      // ⭐⭐ Below the model's own resolution, do nothing YET — and
      // deliberately do not re-stamp, so the elapsed time accumulates
      // and the next read past a full step integrates all of it. No
      // game-time is lost; it is batched to the granularity this model
      // already declares (`STEP_SEC` — "one game-minute").
      //
      // ⚠ Without this, reconcile-on-read integrated a sliver on EVERY
      // read. `getConditionBand` reconciles, `getCarryCapacity` reads
      // the band, and `wouldExceedCeiling` reads the capacity — so every
      // single `get` ran a full metabolic integration, at a slice up to
      // 600× finer than the declared step. A live profile put 28% of the
      // whole server in `wouldExceedCeiling`, nearly all of it here.
      if (elapsed < D.STEP_SEC) return;

      this._reconciling = true;
      // ⭐ The rest read once for the whole reconcile, held for every slice
      // and every read the slices make (convalescence included) — unless a
      // night already holds one (sleep; found by the finalize drive: per
      // slice it was the heat budget, the clothes and their wetness, 480
      // times a night, for every NPC back on shift).
      const vitals = MixinApi.isVitals(self) ? self : null;
      const holding = vitals !== null && !vitals.isRestHeld();
      if (holding) vitals.holdRest(vitals.restRead());
      try {
        // ⭐⭐ The shiver and the sweat spend THESE reserves (#317, sanitation
        // D30): bring the heat budget current first, so a read of the food
        // a body has left includes what the cold cost it. Before this, only
        // the body's own wake landed the shiver spend, and a satiation read
        // between wakes billed the cold body basal alone — at a Q10 cut
        // read off its projected cold core — so it read better fed than a
        // warm one. It also stores the core, so the slices below read it
        // rather than re-solving the regulation once per slice.
        if (MixinApi.isThermalRegulation(self)) self.reconcileThermalRegulation();
        let remaining = elapsed;
        let steps = 0;
        const dwell = this.floorDwellWatch();
        while (remaining > 0 && steps < D.MAX_STEPS) {
          const slice = Math.min(D.STEP_SEC, remaining);
          this.integrateSlice(slice);
          this.noteFloorDwell(dwell, slice);
          remaining -= slice;
          steps++;
        }
        // Beyond the step cap, collapse the remainder into one step —
        // long gaps are steady-state-dominated so the error is bounded
        // and conservative.
        if (remaining > 0) {
          this.integrateSlice(remaining);
          this.noteFloorDwell(dwell, remaining);
        }
        this.reconcileCascade(dwell);
        this.metabolicClockStamp = nowS;
      } finally {
        this._reconciling = false;
        if (holding) vitals.holdRest(null);
      }
      this.sweatTheNight();
      this.onMetabolismReconciled();
    }

    /**
     * @hook The reserves have just been integrated over a real gap — the
     * moment a body's BANDS may have turned over by nothing but time
     * (breath coming back, hunger arriving). A no-op terminal; a mixin
     * composed outer of this one (`ExertingMixin`) overrides it to note
     * the body's state to the player. Compose via `super`.
     */
    protected onMetabolismReconciled(): void {
      // no-op terminal — overriders compose via super
    }


    /**
     * One integration slice (game-seconds), flows in fixed order:
     * (1) digestion absorption, (2) basal drain, (3) coupled recovery.
     * (Wave 2 inserts toxin clearance at step 4.) Each slice is small
     * enough that the per-flow linear approximation is honest and the
     * coupling is respected slice-to-slice.
     */
    protected integrateSlice(sliceSec: number): void {
      const stepMin = sliceSec / 60;
      // The feet mend by the hours lived, whatever the body runs on.
      const me = this as unknown as Stuff;
      if (MixinApi.isFooting(me)) me.restFeet(stepMin);
      // ⭐ A body that runs on no food (`runsOnFood`) still tires and gets its
      // breath back; nothing it eats, burns or lays down moves.
      if (!this.runsOnFood()) {
        this.coupledRecovery(stepMin);
        this.clearBurdens(stepMin);
        this.decayWind(stepMin);
        this.decayTolerance(stepMin);
        this.countSleptSlice(sliceSec);
        return;
      }
      this.absorbDigestion(stepMin);
      this.basalDrain(stepMin);
      this.coupledRecovery(stepMin);
      this.clearBurdens(stepMin);
      this.partitionFlesh(stepMin);
      // Steps 6–9: the slow stocks. Each is a no-op on a host lacking its
      // reserve (the `partitionFlesh` rule), and each rides THIS clock —
      // so the linkdead freeze and the far-past guard make "never tax
      // absence" true for all of them with no wiring of their own.
      this.partitionLean(stepMin);
      this.decayWind(stepMin);
      this.decayTolerance(stepMin);
      this.drainMicronutrients(stepMin);
      this.regrowMarrow(stepMin);
      this.countSleptSlice(sliceSec);
    }

    /**
     * A slice slept counts toward the night's sweat (sleep D10). The stock
     * itself keeps its own clock (`SleepRegulation.reconcileSleep`, organism-sleep
     * D2); this only notes that the slice was spent asleep.
     */
    private countSleptSlice(sliceSec: number): void {
      const self = this as unknown as MetabolicHost;
      if (!self.hasReserve(SLEEP_RESERVE_KEY)) return;
      const me = this as unknown as Stuff;
      if (MixinApi.isVitals(me) && me.doesSleep() && me.isSleeping()) this._sleptSec += sliceSec;
    }

    /** Game-seconds slept since the last reconcile's sweat — runtime
     * only; the night's sweat reads it (sleep D10). */
    private _sleptSec = 0;

    /**
     * ⭐ **The night's sweat** (sleep D10) — the hours slept across the
     * last reconcile deposit sweat into the innermost layer at the trunk
     * (the producer `exert` uses: `soilBodyPart(trunk, SWEAT, …, 'inner')`)
     * and a share of it on the bed, when the bed keeps dirt. Logged in or
     * out, the same slices run, so the same sweat lands. One night marks a
     * clean shirt; about four unwashed nights soil a bed.
     */
    private sweatTheNight(): void {
      const sec = this._sleptSec;
      this._sleptSec = 0;
      if (sec <= 0) return;
      const self = this as unknown as Stuff;
      // A sweating heat regime doubles it (sleep D10).
      const regime = MixinApi.isThermalRegulation(self) ? self.heatBudget().regime : 'neutral';
      const hot = regime === 'sweat' || regime === 'overheating' ? 2 : 1;
      const load = (sec / 3600) * dial(AppSettingKeys.sleepSweatLoadPerH, 0.02) * hot;
      if (load <= 0) return;
      if (MixinApi.isHygienic(self)) {
        const trunk = self.trunkSite();
        if (trunk) self.soilBodyPart(trunk, DirtKinds.SWEAT, load, null, 'inner');
      }
      const host = MixinApi.isVitals(self) ? self.restRead().host : null;
      if (host && MixinApi.isSoilable(host)) {
        host.soil(DirtKinds.SWEAT, load * dial(AppSettingKeys.sleepBedShare, 0.7), null);
      }
    }


    /**
     * ⭐ Exhaustion slows recovery and nothing else (sleep S7): the coupled-
     * recovery gain is multiplied by 1 above *weary*, `wearyRecovery` at
     * weary and `exhaustedRecovery` at exhausted. 1 with no reserve.
     */
    protected sleepThrottle(): number {
      const self = this as unknown as MetabolicHost;
      if (!self.hasReserve(SLEEP_RESERVE_KEY)) return 1;
      const me = this as unknown as Stuff;
      if (MixinApi.isVitals(me) && !me.doesSleep()) return 1;
      const pct = this.reserveCurrent(SLEEP_RESERVE_KEY);
      if (pct < dial(AppSettingKeys.sleepExhaustedPct, 10)) return dial(AppSettingKeys.sleepExhaustedRecovery, 0.5);
      if (pct < dial(AppSettingKeys.sleepWearyPct, 40)) return dial(AppSettingKeys.sleepWearyRecovery, 0.75);
      return 1;
    }

    /**
     * Step 10 — ⭐ **the marrow makes good given blood** (D11). A slow
     * regrowth of the donation reserve toward full, gated on nutrition:
     * a starving or protein-poor body has no substrate to build red
     * cells and so makes none. Rides THIS clock, so absence is never
     * taxed and a long gap collapses into one step exactly as the other
     * slow stocks do. No-op on a host lacking the reserve.
     */
    protected regrowMarrow(stepMin: number): void {
      const self = this as unknown as MetabolicHost;
      if (!self.hasReserve("marrow")) return;
      const D = METABOLIC_DEFAULTS;
      if (this.reserveCurrent("marrow") >= 100) return;
      if (this.reserveCurrent("satiation") <= D.MARROW_REGEN_MIN_SATIATION)
        return;
      if (this.reserveCurrent("protein") < D.MARROW_REGEN_MIN_PROTEIN) return;
      const delta = (D.MARROW_REGEN_PCT_PER_HOUR * stepMin) / 60;
      if (delta !== 0) self.adjustReserve("marrow", Quantity.of(delta, "%"));
    }

    /**
     * Step 6 — ⭐ **muscle relaxes toward its seed, and a starving body
     * burns it.** Newton relaxation with time constant
     * `body.leanDetrainDays`: what overload built, idleness slowly
     * unbuilds — but only toward the ordinary middle, never below it,
     * because a body that never trained is not "detrained". Catabolism is
     * the other leg: at or below the flesh-deficit line the body is
     * drawing on itself, and it draws on lean as well as fat.
     * The GAIN lives in `ExertingMixin.exert` (the producer); this is
     * the sink.
     */
    protected partitionLean(stepMin: number): void {
      const self = this as unknown as MetabolicHost;
      if (!self.hasReserve("lean")) return;
      const D = METABOLIC_DEFAULTS;
      const lean = this.reserveCurrent("lean");
      const seed = Reserve.defaultBiological().lean!.currentValue;
      let delta = 0;
      if (lean > seed) {
        // Exact exponential relaxation, not the linear slope: the
        // reconcile collapses a long gap's remainder into ONE step, and
        // a linear step longer than the time constant would overshoot
        // the seed.
        const tauMin = dial(AppSettingKeys.bodyLeanDetrainDays, 45) * MIN_PER_DAY;
        if (tauMin > 0) delta += (lean - seed) * (Math.exp(-stepMin / tauMin) - 1);
      }
      if (this.reserveCurrent("satiation") <= D.FLESH_DEFICIT_AT) {
        delta -=
          (dial(AppSettingKeys.bodyLeanCatabolismPerDay, 1) * stepMin) /
          MIN_PER_DAY;
      }
      if (delta !== 0) self.adjustReserve("lean", Quantity.of(delta, "%"));
    }

    /**
     * Step 7 — wind fades by half-life while you play. Absence is not
     * taxed: the slice never runs across a logout (the far-past guard) or
     * a linkdead body (the freeze). The gain is `ExertingMixin`'s.
     */
    protected decayWind(stepMin: number): void {
      this.decayByHalfLife("wind", AppSettingKeys.bodyWindHalfLifeDays, 30, stepMin);
    }

    /** Step 8 — alcohol tolerance fades the same way; fed in `absorbToxin`. */
    protected decayTolerance(stepMin: number): void {
      this.decayByHalfLife(
        "alcohol-tolerance",
        AppSettingKeys.bodyToleranceHalfLifeDays,
        20,
        stepMin,
      );
    }

    /**
     * Step 9 — the years clock and the amino pool. `vitamin-c` drains
     * linearly, full to empty over `body.vitaminCDrainDays` of active
     * play; its floor is scurvy, spawned by the cascade like any other
     * floored reserve. `protein` turns over at a basal rate — a body that
     * eats none runs the pool down and then cannot build muscle.
     */
    protected drainMicronutrients(stepMin: number): void {
      const self = this as unknown as MetabolicHost;
      if (self.hasReserve("vitamin-c")) {
        const days = dial(AppSettingKeys.bodyVitaminCDrainDays, 30);
        if (days > 0) {
          self.adjustReserve(
            "vitamin-c",
            Quantity.of((-100 * stepMin) / (days * MIN_PER_DAY), "%"),
          );
        }
      }
      if (self.hasReserve("protein")) {
        self.adjustReserve(
          "protein",
          Quantity.of(
            (-dial(AppSettingKeys.bodyProteinTurnoverPerDay, 8) * stepMin) /
              MIN_PER_DAY,
            "%",
          ),
        );
      }
    }

    /** Exponential decay of a stock by a dialled half-life (game-days). */
    protected decayByHalfLife(
      key: string,
      dialKey: string,
      fallbackDays: number,
      stepMin: number,
    ): void {
      const self = this as unknown as MetabolicHost;
      if (!self.hasReserve(key)) return;
      const current = this.reserveCurrent(key);
      if (current <= 0) return;
      const halfLifeMin = dial(dialKey, fallbackDays) * MIN_PER_DAY;
      if (halfLifeMin <= 0) return;
      const kept = Math.pow(0.5, stepMin / halfLifeMin);
      self.adjustReserve(key, Quantity.of(current * (kept - 1), "%"));
    }

    /**
     * Step 5 — ⭐⭐ **the bottom line of the partitioning cascade.**
     *
     * Intake is spent in priority order — maintenance, thermoregulation,
     * growth, production, reproduction — and what is left over is the
     * only thing that can be banked. So this runs LAST in the slice, on
     * whatever satiation survived the four steps above it, and that
     * ordering is the mechanism rather than a convention: **production
     * dies before condition does**, because production is spent earlier
     * and the store is what remains.
     *
     * > **`satiation` is hours; `flesh` is months.** Satiation is the
     * > flow; flesh is the stock the flow deposits into.
     *
     * ⚠ It deliberately does **not** feed back into satiation. A body
     * with fat on it still starves in a day of nothing at all — the
     * acute arc is untouched, and its lethal clock is unchanged. What
     * chronic shortfall buys you is `emaciation`, which is not lethal
     * and is far worse: `VitalsMixin`'s derived condition band already
     * adds load for every floored biological reserve, so a wasted body
     * is a degraded body **with no new wiring at all**.
     *
     * ⚠ A body carrying no `flesh` reserve (anything that predates this,
     * anything not alive) is a no-op, not a zero.
     */
    protected partitionFlesh(stepMin: number): void {
      const self = this as unknown as MetabolicHost;
      if (!(this as unknown as Reserved).hasReserve("flesh")) return;
      const D = METABOLIC_DEFAULTS;
      const satiation = this.reserveCurrent("satiation");
      if (satiation >= D.FLESH_SURPLUS_AT) {
        // Surplus deposits — and only in proportion to how much surplus
        // there is, so a body that is merely comfortable gains nothing.
        const surplus =
          (satiation - D.FLESH_SURPLUS_AT) / (100 - D.FLESH_SURPLUS_AT);
        self.adjustReserve(
          "flesh",
          Quantity.of(D.FLESH_GAIN_PER_MIN * stepMin * surplus, "%"),
        );
        return;
      }
      if (satiation <= D.FLESH_DEFICIT_AT) {
        // A shortfall withdraws, and the deeper the shortfall the faster
        // — an animal on half rations wastes slowly and one on nothing
        // wastes fast.
        const deficit =
          D.FLESH_DEFICIT_AT <= 0
            ? 1
            : (D.FLESH_DEFICIT_AT - satiation) / D.FLESH_DEFICIT_AT;
        self.adjustReserve(
          "flesh",
          Quantity.of(-D.FLESH_LOSS_PER_MIN * stepMin * deficit, "%"),
        );
      }
      // Between the two: maintenance. Nothing happens, which is the
      // ordinary state of an adequately fed animal.
    }

    /**
     * Step 1 — drain each pooled tag toward its reserve at its own
     * rate, and shrink the sub-volumes proportionally so the stomach
     * empties as it digests (reopening the cap). Wave 2 routes toxin
     * pools into burdens here.
     */
    protected absorbDigestion(stepMin: number): void {
      const self = this as unknown as MetabolicHost;
      const pools = this.digestionPools;
      // Stomach-emptying tracks the NUTRIENT pools only (their %-fill
      // magnitudes); toxin doses are trace and unit-incommensurable, so
      // they don't drive the volume heuristic.
      let nutrientBefore = 0;
      let nutrientDrained = 0;
      for (const tag of Object.keys(pools)) {
        const pool = pools[tag] ?? 0;
        if (pool <= 0) {
          delete pools[tag];
          continue;
        }
        const route = NUTRIENT_ROUTING[tag];
        if (route) {
          const delta = Math.min(pool, route.absorbPerMin * stepMin);
          pools[tag] = pool - delta;
          if (!route.trace) {
            nutrientBefore += pool;
            nutrientDrained += delta;
          }
          // A null-reserve tag drains but delivers nowhere (tracked-but-
          // inert); a routed tag lands on its reserve when the body has
          // one (a body predating a stock simply does not fill it).
          if (route.reserve !== null && self.hasReserve(route.reserve)) {
            const kept = route.reserve === "hydration" ? delta * this.waterKept() : delta;
            self.adjustReserve(route.reserve, Quantity.of(kept, "%"));
          }
        } else {
          // A toxin tag: drain the un-absorbed dose into the burden at
          // the seed's absorptionRate. Unknown tags (no route, no toxin
          // behavior) are left untouched (no-op).
          const behavior = this.resolveToxinBehavior(tag);
          if (behavior) this.absorbToxin(tag, behavior, stepMin);
        }
        if ((pools[tag] ?? 0) <= 1e-9) delete pools[tag];
      }
      // Empty the stomach in proportion to how much nutrient pool was
      // absorbed (reopening the cap as digestion proceeds).
      if (nutrientBefore > 1e-9 && nutrientDrained > 0) {
        const keep = Math.max(0, 1 - nutrientDrained / nutrientBefore);
        this.solidVolume = this.solidVolume * keep;
        this.liquidVolume = this.liquidVolume * keep;
      }
    }

    /**
     * ⭐ How much of the water it takes in a body holds on to (food-and-drink
     * D63): all of it while it has its salt, half with none. The rest runs
     * through. Nobody is told; the thirst just goes more slowly.
     */
    private waterKept(): number {
      const self = this as unknown as MetabolicHost;
      if (!self.hasReserve("salt")) return 1;
      return 0.5 + 0.5 * Math.max(0, Math.min(1, this.reserveCurrent("salt") / 100));
    }

    /**
     * Drain a toxin's un-absorbed pool dose into its body burden. Alcohol
     * (storeRaw) accumulates the raw absorbed grams; every other toxin
     * accumulates `absorbed × potency / bodyMass` (dose-response). The
     * burden entry is created on first exposure and never widened.
     */
    protected absorbToxin(
      type: string,
      behavior: ToxinBehavior,
      stepMin: number,
    ): void {
      const self = this as unknown as MetabolicHost;
      const pools = this.digestionPools;
      const pool = pools[type] ?? 0;
      if (pool <= 0) return;
      const absorbed = Math.min(pool, behavior.absorptionRate * stepMin);
      if (absorbed <= 0) return;
      pools[type] = pool - absorbed;
      const massKg =
        self.getMass().rawValue() || METABOLIC_DEFAULTS.REFERENCE_MASS_KG;
      const gain = behavior.storeRaw
        ? absorbed
        : (absorbed * behavior.potency) / massKg;
      this.toxinBurdens[type] = (this.toxinBurdens[type] ?? 0) + gain;
      // ⭐ Tolerance is fed where alcohol is absorbed — a stock on the
      // body, banded by the `alcohol-tolerance` Discipline, fading on the
      // active clock (step 8). Its consumer (widening the `bac` bands) is
      // a metabolism-tail seam; the requirement here is that it exists
      // and fades honestly.
      if (type === "alcohol" && self.hasReserve("alcohol-tolerance")) {
        self.adjustReserve(
          "alcohol-tolerance",
          Quantity.of(
            dial(AppSettingKeys.bodyToleranceGainPerGram, 0.5) * absorbed,
            "%",
          ),
        );
      }
    }

    /**
     * Step 4 — burden clearance. Each live burden falls at its seed's
     * (zero-order) `clearanceRate`; the entry is deleted at zero.
     */
    protected clearBurdens(stepMin: number): void {
      for (const type of Object.keys(this.toxinBurdens)) {
        const behavior = this.resolveToxinBehavior(type);
        if (!behavior) continue;
        const next =
          (this.toxinBurdens[type] ?? 0) - behavior.clearanceRate * stepMin;
        if (next <= 0) {
          delete this.toxinBurdens[type];
          // The makers go with the burden: once the body is clean there
          // is nobody left to name, and the row for this episode has
          // already been written.
          delete this.toxinMakers[type];
        } else this.toxinBurdens[type] = next;
      }
    }

    /** Resolve a toxin's authored rate params off its `Condition` seed. */
    protected resolveToxinBehavior(type: string): ToxinBehavior | null {
      // A peek: the roster stood with the body (`VitalsMixin.onCreate`), so
      // a toxin with no row is an honest "no authored behavior".
      const cond = StuffApi.findByTemplatePath<Condition>(
        TemplatePathPrefixes.metabolismCondition + type,
      );
      return cond?.getToxinBehavior() ?? null;
    }

    /** ⭐ A night's floor clears the neglect dwell (sleep D11): a body raised
     * to the floor starts its hunger and thirst clocks again from zero. */
    public clearNeglectDwell(): void {
      for (const effect of Object.keys(LETHAL_SEC)) {
        const path = CONDITION_PATHS[effect];
        const record = path ? this.findAffliction(path) : undefined;
        if (record) record.atFloorSec = record.elapsed = 0;
      }
    }

    /**
     * ⭐ **The time past a night** (sleep D11): a player's absence longer
     * than the night its return bills costs basal food and water at the
     * resting rate, down to `floorPct` and never below — and nothing else
     * (no recovery, no slow stock). One caller: `Character.sleepThroughAbsence`.
     */
    public drainFallow(sec: number, floorPct: number): void {
      if (!(sec > 0) || !this.runsOnFood()) return;
      const self = this as unknown as MetabolicHost;
      const D = METABOLIC_DEFAULTS;
      const stepMin = sec / 60;
      const massFactor = self.getMass().rawValue() / D.REFERENCE_MASS_KG || 1;
      for (const [key, perMin] of [['satiation', D.BASAL_SATIATION_PER_MIN], ['hydration', D.BASAL_HYDRATION_PER_MIN]] as const) {
        const cur = this.reserveCurrent(key);
        if (cur <= floorPct) continue;
        const want = perMin * stepMin * massFactor;
        const take = Math.min(want, cur - floorPct);
        if (take > 0) self.adjustReserve(key, Quantity.of(-take, '%'));
      }
    }

    /**
     * ⭐ Does this body run on food? Every body but a made one
     * (`Organism.isMadeBody` — a machine's lifecycle, the constructed
     * people's). A made body eats and drinks nothing: no basal drain, no
     * digestion, no flesh or lean laid down, no micronutrient clock, and its
     * recovery costs no fuel, so it neither starves nor thirsts however long
     * it works (sanitation W10b; Stew kept the lounge round the clock and read
     * *the body of Steward 6* in two game days).
     */
    protected runsOnFood(): boolean {
      return !(this as unknown as MetabolicHost).isMadeBody();
    }

    /**
     * Step 2 — basal metabolic drain on satiation + hydration, scaled
     * by body mass and the (inert v1) thermal-strategy multiplier.
     */
    protected basalDrain(stepMin: number): void {
      const self = this as unknown as MetabolicHost;
      const D = METABOLIC_DEFAULTS;
      const massFactor = self.getMass().rawValue() / D.REFERENCE_MASS_KG || 1;
      const thermal = this.thermalMultiplier();
      const sat = D.BASAL_SATIATION_PER_MIN * stepMin * massFactor * thermal;
      const hyd = D.BASAL_HYDRATION_PER_MIN * stepMin * massFactor * thermal;
      self.adjustReserve("satiation", Quantity.of(-sat, "%"));
      self.adjustReserve("hydration", Quantity.of(-hyd, "%"));
      this.restorePlasma(stepMin);
    }

    /**
     * ⭐⭐ **Fluid restores VOLUME, never red cells** — and the ceiling
     * being below baseline is a SHAPE decision, not a dial.
     *
     * Nothing in this engine regenerated `bloodVolume`. The only writers
     * outside tests were the bleed and the species-baseline reset, so a
     * bled fraction was permanent until death: you could stop a bleed,
     * and never undo one. That is the real "hospital problem" — and it
     * is what makes a burn's plasma weep a permanent debit rather than a
     * consequence.
     *
     * ⚠⚠ **But a FULL restore would delete another build's reason to
     * exist.** The blood slate's whole gap is *"nothing replaces the
     * blood… the treatment for a big one is a thing the world has no way
     * to produce"*. Drink-and-wait is exactly that way, and it demotes
     * transfusion from a treatment to a convenience.
     *
     * ⭐ It is also physiologically wrong, and the correct model is the
     * one that preserves the other build. Drinking restores **plasma
     * volume, not red cells**: a body that has lost a lot of blood and
     * taken on water has its volume back and its oxygen-carrying capacity
     * still gone — dilutional anaemia, which is precisely *why*
     * transfusion exists. So volume climbs, on hydration, to a
     * **fraction** of baseline and no further. Enough to walk a body back
     * out of immediate danger; never enough to make it whole.
     *
     * ⚠ A future change that raises `PLASMA_RESTORE_CEILING_FRAC` to 1.0
     * is deleting a build's premise and must be argued as such.
     */
    protected restorePlasma(stepMin: number): void {
      const self = this as unknown as MetabolicHost;
      const D = METABOLIC_DEFAULTS;
      if (!MixinApi.isVitals(self as unknown as Stuff)) return;
      const body = self as unknown as Vitals;
      // No blood, nothing to restore — a construct absorbs this the same
      // way it absorbs a bleed (D22).
      if (!body.hasVitalSign("bloodVolume")) return;
      const hydration = self.getReserve("hydration")?.current.rawValue() ?? 0;
      if (hydration < D.PLASMA_RESTORE_HYDRATION_PCT) return;
      const baseline = body.getVitalBand("bloodVolume").baseline;
      const ceiling = baseline * D.PLASMA_RESTORE_CEILING_FRAC;
      const have = body.getVitalSign("bloodVolume").rawValue();
      if (have >= ceiling) return;
      const gain = (D.PLASMA_RESTORE_L_PER_HOUR * stepMin) / 60;
      body.setVitalSign(
        "bloodVolume",
        Quantity.of(Math.min(ceiling, have + gain), "L"),
      );
    }

    /**
     * Step 3 — coupled recovery: at rest the body rebuilds `endurance`
     * by spending `satiation` + `hydration` (hydration the tighter
     * leash), rate-limited and scaled by posture × `restQuality` ×
     * spo2-throttle (the last inert in v1). This is the keystone — why
     * recovery lives in metabolism, not encumbrance.
     */
    /**
     * **The consumers this body rebuilds by spending its tanks**, in
     * priority order — **body before gift**.
     *
     * @hook Override and `super`-append to make a reserve a second
     * consumer of the coupled-recovery keystone. `CasterMixin` appends
     * `mana` when the faculty is active, which is what closes a live
     * first-law hole: mana previously refilled from nothing, and
     * `arcane-science.md` prices recovery at ~300 W of metabolic work.
     * Composition order matters — an appending mixin must sit OUTSIDE
     * `MetabolicMixin` for the super-chain to reach here.
     *
     * Order is the fuel priority: earlier entries eat first, so a body
     * that can only afford one of the two rebuilds itself before it
     * rebuilds the gift. That is the honest ordering — you do not
     * recover your magic while starving.
     */
    public coupledConsumers(): readonly CoupledConsumer[] {
      const D = METABOLIC_DEFAULTS;
      return [
        {
          key: "endurance",
          unit: "%",
          maxPerMin: D.MAX_RECOVERY_PER_MIN,
          satiationCost: D.RECOVERY_SATIATION_COST,
          hydrationCost: D.RECOVERY_HYDRATION_COST,
        },
      ];
    }

    /**
     * Step 3 — **the keystone: nothing regenerates for free.** Each
     * declared consumer is refilled by spending satiation and hydration,
     * posture-gated, rest-scaled, hydration-throttled, SpO2-throttled,
     * and hard-limited by what the tanks can actually pay for.
     *
     * Generalized from one consumer to N (magic-items D10). The single-
     * consumer behaviour is preserved exactly — with only `endurance`
     * declared this reduces line-for-line to what shipped — and the
     * characterization suite in
     * `__tests__/Metabolic.coupled.characterization.test.ts` is what
     * holds that claim honest.
     *
     * **Fuel is consumed in list order**, so an earlier consumer really
     * does starve a later one rather than both being scaled down. That
     * is deliberate: a shared pool split pro-rata would mean a caster
     * recovers endurance *slower* than a non-caster, which is a
     * penalty for having a gift and nobody asked for one.
     */
    protected coupledRecovery(stepMin: number): void {
      const self = this as unknown as MetabolicHost;
      const D = METABOLIC_DEFAULTS;
      const base = D.POSTURE_BASE[self.getPosture()] ?? D.POSTURE_BASE.stand!;
      if (base <= 0) return;

      const restQuality = this.currentRestQuality();
      const spo2 = this.spo2Throttle();
      const sleep = this.sleepThrottle();

      // Tank state is read once and decremented locally, so consumers
      // later in the list see what earlier ones left them — within one
      // slice, not just slice-to-slice.
      let satiation = this.reserveCurrent("satiation");
      let hydration = this.reserveCurrent("hydration");
      // A body that runs on no food recovers at no cost in it.
      const fueled = this.runsOnFood();

      for (const consumer of this.coupledConsumers()) {
        // The throttle re-reads the running hydration, so a consumer
        // that drank the tank dry throttles the next one too.
        const throttle = fueled
          ? Math.max(0, Math.min(1, hydration / D.RECOVERY_HYDRATION_THROTTLE_PCT))
          : 1;
        const own = Math.max(0, Math.min(1, consumer.throttle ?? 1));
        let gain =
          consumer.maxPerMin * stepMin * base * restQuality * throttle * spo2 * sleep * own;
        if (gain <= 0) continue;

        // Don't recover what the body can't hold. Capacity is read off
        // the reserve rather than assumed to be 100 — a mana pool's
        // capacity derives from the species depth band.
        const stored = (this as unknown as Reserved).getReserve(consumer.key);
        if (!stored) continue;
        const room =
          stored.capacity.rawValue() - stored.current.rawValue();
        gain = Math.min(gain, room);
        if (gain <= 0) continue;

        // Fuel-limit to what both tanks can still pay for.
        const maxBySat =
          fueled && consumer.satiationCost > 0
            ? satiation / consumer.satiationCost
            : Infinity;
        const maxByHyd =
          fueled && consumer.hydrationCost > 0
            ? hydration / consumer.hydrationCost
            : Infinity;
        gain = Math.min(gain, maxBySat, maxByHyd);
        if (gain <= 0) continue;

        const satCost = fueled ? gain * consumer.satiationCost : 0;
        const hydCost = fueled ? gain * consumer.hydrationCost : 0;
        self.adjustReserve(consumer.key, Quantity.of(gain, consumer.unit));
        self.adjustReserve("satiation", Quantity.of(-satCost, "%"));
        self.adjustReserve("hydration", Quantity.of(-hydCost, "%"));
        satiation -= satCost;
        hydration -= hydCost;
      }
    }

    /**
     * The floored-reserve watch for one reconcile: one entry per biological
     * reserve whose `floorEffect` names a condition, each starting with no
     * time at the floor and no pass over its clear line.
     */
    private floorDwellWatch(): Map<string, FloorDwell> {
      const watch = new Map<string, FloorDwell>();
      for (const [key, stored] of Object.entries(
        (this as unknown as Reserved).reserves,
      )) {
        if (stored.theme !== "biological") continue;
        const effect = stored.floorEffect;
        if (!effect || !CONDITION_PATHS[effect]) continue;
        watch.set(key, { effect, floorSec: 0, cleared: false });
      }
      return watch;
    }

    /**
     * ⭐ **The dwell is time AT the floor, slice by slice** (#364, sanitation
     * D29). After each slice: a reserve at zero adds the slice to its dwell;
     * one at or above its clear line marks the condition relieved and
     * starts the dwell over. Between the two (the hysteresis band) neither.
     */
    private noteFloorDwell(watch: Map<string, FloorDwell>, sliceSec: number): void {
      const D = METABOLIC_DEFAULTS;
      const reserves = (this as unknown as Reserved).reserves;
      for (const [key, w] of watch) {
        const current = reserves[key]?.currentValue ?? 0;
        if (current <= 0) {
          w.floorSec += sliceSec;
          continue;
        }
        const clearAt =
          w.effect === "collapse" ? D.COLLAPSE_CLEAR_PCT : D.CONDITION_CLEAR_PCT;
        if (current >= clearAt) {
          w.cleared = true;
          w.floorSec = 0;
        }
      }
    }

    /**
     * The cascade — metabolism is the first condition-driver. After the
     * sub-stepped integration, ensure each floored biological reserve's
     * `floorEffect`-named condition exists, clear it on recovery
     * (hysteresis), and progress the lethal ones toward the death seam.
     *
     * ⭐⭐ The dwell a lethal condition accrues is only the time the slices
     * spent AT the floor (`noteFloorDwell`), never the whole gap (#364): a
     * body refilled and then jumped hours ahead used to be charged the
     * whole jump each time it ended dry, and since no reconcile ever saw
     * the refill, nothing cleared it — six such jumps killed a body that
     * had been at the floor for a few hours.
     */
    protected reconcileCascade(watch: Map<string, FloorDwell>): void {
      const self = this as unknown as MetabolicHost;
      const D = METABOLIC_DEFAULTS;
      const reserves = (this as unknown as Reserved).reserves;
      for (const [key, w] of watch) {
        const effect = w.effect;
        const path = CONDITION_PATHS[effect];
        if (!path) continue;
        const current = reserves[key]?.currentValue ?? 0;
        let existing = this.findAffliction(path);
        const clearAt =
          effect === "collapse" ? D.COLLAPSE_CLEAR_PCT : D.CONDITION_CLEAR_PCT;
        // Relieved if any slice (or the end) stood at or above the clear
        // line; a body that then ran dry again starts a fresh dwell below.
        if (existing && (w.cleared || current >= clearAt)) {
          self.relieve(existing);
          existing = null;
        }

        if (current <= 0) {
          let record = existing;
          if (!record) {
            record = {
              kind: "affliction",
              templatePath: path,
              stage: 0,
              elapsed: 0,
            };
            self.afflict(record);
          }
          // Accrue dwell-time; progress the lethal ones to the death seam.
          const dwell = (record.atFloorSec = (record.atFloorSec ?? 0) + w.floorSec);
          const lethal = LETHAL_SEC[effect];
          // ⭐ Hunger and thirst kill anybody (cast-in-winter W9: the rule
          // that spared the world's cast is gone). A post that cannot feed
          // a body is reported where a person reads it (D16).
          if (lethal !== undefined && dwell >= lethal) {
            (this as unknown as MetabolicHost).beginDying(
              effect,
              METABOLIC_DEFAULTS.DYING_WINDOW_SEC,
            );
            return;
          }
        } else {
          // A body that touched the floor and climbed only into the
          // hysteresis band still spent that time at the floor.
          if (existing) existing.atFloorSec = (existing.atFloorSec ?? 0) + w.floorSec;
          // ⭐ Fed or watered, a body dying of THIS hunger is out of the
          // window (one-clock D2) — drinking stops a thirst clock with no
          // verb involved, whoever poured it.
          if (self.getDyingCause() === effect) self.stabilize();
        }
      }
      this.reconcileToxinConditions();
    }

    /**
     * For each live toxin burden, ensure its **one banded condition**
     * exists and recompute its severity live — from the derived BAC for
     * alcohol (storeRaw), or the raw burden otherwise — against the
     * seed-authored `bands`. Cleared when the level falls below the
     * lowest band (no per-band spawn/clear churn; one condition per
     * toxin, severity is a live read on `stage`).
     */
    protected reconcileToxinConditions(): void {
      const self = this as unknown as MetabolicHost;
      for (const type of Object.keys(this.toxinBurdens)) {
        const behavior = this.resolveToxinBehavior(type);
        if (!behavior || behavior.bands.length === 0) continue;
        const path = TemplatePathPrefixes.metabolismCondition + type;
        const level = behavior.storeRaw
          ? this.getBAC().rawValue()
          : (this.toxinBurdens[type] ?? 0);
        const lowest = Math.min(...behavior.bands.map((b) => b.threshold));
        const existing = this.findAffliction(path);

        if (level >= lowest) {
          const severity = behavior.bands.reduce(
            (acc, b) => (level >= b.threshold ? Math.max(acc, b.severity) : acc),
            0,
          );
          // ⭐⭐ **This no longer writes `stage` on an existing record.**
          //
          // It used to, and that made this method the eighth mechanism in
          // the condition census: state kept OUTSIDE the condition
          // collection and mirrored in, so two owners wrote one field and
          // `Vitals.progressAffliction` had to carry an explicit "skip
          // anything with a `toxinBehavior`" to stop them fighting. Since
          // the consequence build the row declares `law: burden` and the
          // condition's own arm derives the stage from
          // `Metabolic.toxinLevelFor`, live, at read time.
          //
          // ⚠ Absorption, the spawn/relieve lifecycle and the purge all
          // still live here — this gave up the STAGE, and only the stage.
          // The seeded severity below is the initial value the arm then
          // owns.
          if (!existing) {
            self.afflict({
              kind: "affliction",
              templatePath: path,
              stage: severity,
              elapsed: 0,
            });
            // ⭐ The FIRST crossing is where the chemical harm row goes —
            // this body has become ill, and the maker who put the dose
            // there is named for it. A second bad bottle worsens the same
            // condition rather than starting a second illness, and writes
            // no second row (the `!existing` gate).
            this.noteToxinAccountability(type);
          }
          // Involuntary vomit: reaching a toxin's top (acute) band while
          // un-absorbed dose remains dumps the pools — the body purges
          // what it can, capping further absorption. The purge mechanic,
          // fired by the reconcile (no verb, no validators) so it works
          // on an incapacitated body.
          const topSeverity = Math.max(...behavior.bands.map((b) => b.severity));
          if (
            severity >= topSeverity &&
            (this.digestionPools[type] ?? 0) > 0
          ) {
            this.vomit();
          }
        } else if (existing) {
          self.relieve(existing);
        }
      }
      // Clear any toxin condition whose burden has fully cleared (the
      // key was deleted, so the loop above never saw it). Gated on the
      // condition having a `toxinBehavior` seed so the biological
      // cascade conditions (starvation / dehydration / collapse) are
      // never touched here.
      for (const cond of [...self.getConditions()]) {
        if (cond.kind !== "affliction") continue;
        if (!cond.templatePath.startsWith(TemplatePathPrefixes.metabolismCondition)) continue;
        const type = cond.templatePath.slice(TemplatePathPrefixes.metabolismCondition.length);
        if (type in this.toxinBurdens) continue;
        if (this.resolveToxinBehavior(type)) self.relieve(cond);
      }
    }


    /**
     * ⭐⭐ **The live level a toxin's severity bands are read against** —
     * the BAC for a `storeRaw` toxin (alcohol, normalized at the read by
     * Widmark), the raw burden for everything else.
     *
     * Public because the condition machinery needs it: since the
     * consequence build a toxin condition's `stage` is derived by the
     * `burden` law inside `Vitals.progressAffliction`, from here, instead
     * of being **mirrored in from outside the condition collection** by
     * `reconcileToxinConditions`. That mirror was the eighth mechanism
     * the arm census counted, and the reason `progressAffliction` used to
     * carry an explicit skip for anything with a `toxinBehavior`: two
     * owners of one field.
     *
     * ⚠ Absorption, spawn/relieve and the purge all still live in
     * `reconcileToxinConditions` — this moves the STAGE, and only the
     * stage.
     */
    public toxinLevelFor(type: string): number {
      const behavior = this.resolveToxinBehavior(type);
      if (!behavior) return 0;
      return behavior.storeRaw
        ? this.getBAC().rawValue()
        : (this.toxinBurdens[type] ?? 0);
    }

    /** The severity ladder a toxin's condition reads, or null. */
    public toxinBandsFor(type: string): readonly ToxinBand[] | null {
      return this.resolveToxinBehavior(type)?.bands ?? null;
    }

    /**
     * A body dying of thirst wants water, of hunger food (one-clock D2) —
     * brought by `treat --with`, a cup, a meal; never by hand.
     *
     * @hook Chains `VitalsMixin.firstAidFor` for every other cause.
     */
    public override firstAidFor(cause: string | null): StabilizingAct | null {
      const act = cause === null ? undefined : FIRST_AID_BY_EFFECT[cause];
      return act ?? super.firstAidFor(cause);
    }

    /**
     * `water` / `food`: nothing of its own to change — the intake already
     * raised the reserve. The record drops when the reserve its cause
     * floored is above zero again, and not before.
     *
     * @hook Chains `VitalsMixin.giveFirstAid` for every other act.
     */
    public override giveFirstAid(act: StabilizingAct, by: Stuff): boolean {
      if (act !== "water" && act !== "food") return super.giveFirstAid(act, by);
      const self = this as unknown as MetabolicHost;
      const cause = self.getDyingCause();
      if (cause === null || FIRST_AID_BY_EFFECT[cause] !== act) return !self.isDying();
      const me = this as unknown as Stuff;
      if (MixinApi.isReserved(me)) {
        for (const stored of Object.values(me.reserves)) {
          if (stored.floorEffect === cause && stored.currentValue <= 0) return false;
        }
      }
      self.stabilize();
      return true;
    }

    protected findAffliction(path: string): AfflictionRecord | null {
      const self = this as unknown as MetabolicHost;
      for (const c of self.getConditions()) {
        if (c.kind === "affliction" && c.templatePath === path) return c;
      }
      return null;
    }

    // ---------- ingestion (the digestion buffer) ----------

    /**
     * Make `ingest` real: route the consumed material into the
     * digestion buffer. Picks the sub-volume by `phase` (the verb
     * decides — `eat` solid, `drink`/`sip` liquid), caps intake at the
     * remaining sub-capacity (the bulk partial-transfer shape — refuse
     * the excess), and fans the food's nutrients into per-tag pools by
     * the amount of each it holds.
     *
     * Returns the litres actually accepted, so a caller can hold to
     * `result.applied`-style semantics (the `eat` verb consumes a
     * discrete item only on full acceptance).
     */
    public canIngest(): { ok: true } | { ok: false; reason: 'airway'; line: string } {
      const self = this as unknown as Stuff;
      const medium = BiomeApi.mediumFor(self);
      if (!medium.immersed || medium.atSurface) return { ok: true };
      const breathes = MixinApi.isRespiration(self) ? self.getBreathableMedia() : ['air'];
      if (breathes.includes(medium.substance) || breathes.includes(medium.tag)) return { ok: true };
      return { ok: false, reason: 'airway', line: 'You would take in water.' };
    }

    public roomFor(phase: IngestPhase): number {
      this.reconcileMetabolism();
      return phase === "solid"
        ? Math.max(0, METABOLIC_DEFAULTS.SOLID_CAP_LITRES - this.solidVolume)
        : Math.max(0, METABOLIC_DEFAULTS.LIQUID_CAP_LITRES - this.liquidVolume);
    }

    public ingest(
      material: Material,
      amount: Quantity<"L">,
      phase: IngestPhase = "liquid",
      payload: BulkPayload | null = null,
      hostKg?: number,
      share = 1,
    ): number {
      const requested = amount.rawValue();
      if (requested <= 0) return 0;

      const accepted = Math.min(requested, this.roomFor(phase));
      if (accepted <= 0) return 0; // too full — refuse the excess

      if (phase === "solid") this.solidVolume += accepted;
      else this.liquidVolume += accepted;

      this.routeIntake(material, accepted, payload, hostKg, share);
      this.lastMealLabel = CraftingApi.blendName(payload, material);
      return accepted;
    }

    /**
     * Fan the accepted intake through the per-tag router into the
     * digestion pools. Wave 1 routes the energy tags; Wave 2 extends
     * `routeTag` to the full macro set + toxins. A static switch over
     * the curated vocabulary, NOT a registry — unknown tags are a
     * no-op so authoring a novel tag never crashes intake.
     */
    protected routeIntake(
      material: Material,
      litres: number,
      payload: BulkPayload | null = null,
      hostKg?: number,
      share = 1,
    ): void {
      const pools = this.digestionPools;
      // ⭐ By amount (D7): what the mouthful holds of each nutrient, against a
      // plain food's worth of it. A blend payload speaks for the actual meal;
      // the material row is its generic base.
      for (const [tag, richness] of Object.entries(this.richnessOf(material, payload))) {
        const route = this.routeTag(tag);
        if (!route) continue;
        pools[tag] = (pools[tag] ?? 0) +
          route.yieldPerLitre * litres * Math.min(METABOLIC_DEFAULTS.RICHNESS_CAP, richness);
      }
      // Toxin tags add their per-serving dose to the pool (each ingest
      // is one serving). The dose absorbs into the burden over time — so
      // the un-absorbed dose is what `vomit` can still dump.
      // ⭐ A blend's dose is its parts' servings in the HOST it is drunk
      // from (ceramics re-plan R1-D1): a full martini glass gives 26 a
      // sip, a half-drunk one 13. No host named, the swallow is its own.
      // ⭐ What spoiling FORMED goes by what was swallowed: a bite of a bad
      // loaf is a bite's worth, and all of them together are the loaf's.
      const kg =
        hostKg ?? (litres * material.getDensity().rawValue()) / 1000;
      const swallowedKg = (litres * (material.getDensity().rawValue() || 1000)) / 1000;
      for (const tox of MaterialApi.blendToxicity(payload, material, kg, swallowedKg / share)) {
        if (tox.amount <= 0) continue;
        pools[tox.type] = (pools[tox.type] ?? 0) + tox.amount * share;
      }
      // ⭐⭐ **And the dissolved half, which scales with how much you
      // drank.** An authored tag is a dose per serving, so one
      // ingest adds it once however large the sip. A dissolved tag is a
      // CONCENTRATION, so the dose is the concentration times the litres —
      // which is the whole reason a badly-cut bottle hurts the person who
      // finishes it and not the person who tastes it.
      for (const tox of DissolvedToxins.surviving(
        payload?.dissolvedToxins,
        payload?.cookedAtK ?? 0,
      )) {
        if (tox.amount <= 0) continue;
        pools[tox.type] = (pools[tox.type] ?? 0) + tox.amount * litres;
        this.recordToxinMaker(tox.type, tox.maker ?? payload?.maker);
      }
      // ⭐ The formed arm records a maker too — a cook who served a
      // spoiled batch that had already made its poison. It never did
      // before: `noteMealAccountability` is called from inside the
      // PATHOGEN loop, so the `intoxicate` organisms (staph, botulinum)
      // harmed people and the ledger named nobody.
      for (const tox of payload?.formedToxins ?? []) {
        if (tox.amount <= 0) continue;
        this.recordToxinMaker(tox.type, tox.maker ?? payload?.maker);
      }
      // ⭐ A caustic burns on the way down, by the same path for every mouth:
      // `taste`, `eat`, `drink` and `sip` all arrive here. It is already
      // inside, so no covering sheds it.
      for (const caustic of this.corrosivesIn(material, payload)) {
        caustic.corrodeOnContact(this as unknown as Stuff, {
          site: METABOLIC_DEFAULTS.MOUTH_SITE,
          energy: Math.min(1, litres / share / METABOLIC_DEFAULTS.SIP_LITRES) * share,
          bare: true,
        });
      }
      this.noteIllnessFrom(material, payload);
      // ⚠⚠ **And the living half.** A toxin is a dose that routes into a
      // pool; a pathogen is a population that has to be handed to the body
      // as something that GROWS. Same seam, one line apart, because this
      // is the one place food becomes body.
      this.exposeToPathogens(payload, share);
    }

    public corrosivesIn(material: Material, payload: BulkPayload | null): (Material & Acidity)[] {
      const parts = new BlendLabel(payload, material).parts().map((p) => p.material);
      return parts.filter(
        (m): m is Material & Acidity =>
          MixinApi.hasAcidity(m) &&
          m.getCorrosiveTo().some((t) => t === 'tissue' || t === 'protein'),
      );
    }

    /**
     * ⭐ Food poisoning leaves an aversion that reads once symptoms arrive: a
     * load past its infectious dose, or a poison the food had already made.
     * Written here because this is the moment the dose is known to hurt.
     */
    private noteIllnessFrom(material: Material, payload: BulkPayload | null): void {
      const self = this as unknown as Stuff;
      if (!payload || !MixinApi.isPalate(self)) return;
      const now = StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)
        ? WorldClockApi.getNow().rawValue()
        : 0;
      const key = payload.recipeId ?? material.getTemplatePath() ?? '';
      if (!key) return;
      if ((payload.formedToxins ?? []).some((t) => t.amount > 0)) {
        self.recordAversion(key, now);
      }
      for (const [organism, load] of Object.entries(payload.pathogens ?? {})) {
        const behavior = MaterialApi.pathogenBehaviorOf(organism);
        if (!behavior || behavior.reach !== 'infect' || load < behavior.infectiousDose) continue;
        self.recordAversion(key, now + (behavior.incubationSec ?? 0));
      }
    }

    /**
     * ⭐⭐ **Where an infection starts.** Every route from food into a
     * body — the discrete arm of `eat`, the dish arm, `drink`, `sip` —
     * arrives at `ingest`, so this is the one place the pathogen loads on
     * the payload become a thing happening inside somebody.
     *
     * Two arms, and only one of them needs anything here:
     *
     *   - **`infect`** — the population is handed to the body as an
     *     `AfflictionRecord` carrying a live `pathogenLoad`, incubating
     *     until `symptomsAt`. `VitalsMixin` grows it from there.
     *   - **`intoxicate`** — nothing to do. The poison was made in the
     *     FOOD before you ever picked it up, and it has already ridden in
     *     as a formed toxin through the loop above. Killing the population
     *     does not unmake it, which is why cooking is not a universal
     *     answer.
     *
     * ⚠ A load under the organism's `infectiousDose` does nothing at all.
     * That is not leniency — it is the difference between "there are some
     * on it" and "you have eaten enough of them", and it is what makes
     * cooking-then-eating-promptly a real answer rather than a hope.
     */
    protected exposeToPathogens(payload: BulkPayload | null, share = 1): void {
      const loads = payload?.pathogens;
      if (!loads) return;
      this.takeInPathogens(loads, payload, share);
    }

    /**
     * ⭐ A population handed to this body by any route (sanitation D19): the
     * meal's (`exposeToPathogens`, with its payload for the record), and a
     * dirty hand's in treatment (none). Each `infect` organism at or past its
     * infectious dose starts (or worsens) an infection. `share` is how much of
     * a helping was swallowed: what is IN the food decides whether it infects,
     * and how much of it went down decides how much of them there are.
     */
    public takeInPathogens(loads: PathogenLoads, payload: BulkPayload | null = null, share = 1): void {
      const self = this as unknown as MetabolicHost;
      const nowS = StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)
        ? WorldClockApi.getNow().rawValue()
        : 0;
      for (const [key, load] of Object.entries(loads)) {
        const behavior = MaterialApi.pathogenBehaviorOf(key);
        if (!behavior || behavior.reach !== 'infect') continue;
        if (load < behavior.infectiousDose) continue;
        const path = TemplatePathPrefixes.pathogenCondition + key;
        const existing = this.findAffliction(path);
        if (existing) {
          // Already carrying it: a second bad meal makes it worse rather
          // than starting a second illness.
          existing.pathogenLoad = Math.min(
            1,
            (existing.pathogenLoad ?? 0) + load * share,
          );
          continue;
        }
        // ⭐ Whose hands carried it into the meal, when somebody's did (D19):
        // never yourself — your own hands in your own food is your own gamble.
        const carrier = payload?.handCarried?.[key]?.from;
        const carriedFrom = carrier && carrier !== self.getIdentityPath() ? carrier : undefined;
        self.afflict({
          kind: 'affliction',
          templatePath: path,
          stage: 0,
          elapsed: 0,
          pathogenLoad: Math.min(1, load * share),
          symptomsAt: nowS + (behavior.incubationSec ?? 0),
          ...(carriedFrom ? { carriedFrom } : {}),
        });
        this.noteMealAccountability(payload);
      }
    }

    /**
     * ⭐⭐ **The record names the cook (criterion 18).**
     *
     * ⚠ Only when the cook is somebody else. Eating your own risky food is
     * a private gamble; putting it in front of a paying customer is a
     * choice about another person, and D8 exists precisely so the two are
     * different acts. A row against yourself would flatten them back
     * together.
     *
     * The producer shape is the trap's, verbatim (`Hazard.
     * noteHarmAccountability`): the ledger records the FACTS and derives
     * blame on read. Nothing here decides whether it was a crime.
     */
    protected noteMealAccountability(payload: BulkPayload | null): void {
      const maker = payload?.maker;
      if (!maker) return;
      this.noteConsumptionHarm(maker, (stuffId) => `meal:${stuffId}:${maker}`);
    }

    /**
     * Remember the hand behind a per-instance dose, so the row can be
     * written at the moment the harm actually begins rather than at the
     * swallow. Sparse: nothing is stored for an unmarked payload, and a
     * maker is never recorded twice for one type.
     */
    protected recordToxinMaker(type: string, maker: string | undefined): void {
      if (!maker) return;
      const makers = this.toxinMakers[type] ?? [];
      if (makers.includes(maker)) return;
      this.toxinMakers[type] = [...makers, maker];
    }

    /**
     * ⭐⭐ **The chemical row, written where the pathogen row is written:
     * at the moment the harm begins.**
     *
     * The alternative was a row at every ingest carrying a non-zero dose,
     * and it fails the requirements outright (AC8): a well-cut bottle
     * carries trace congeners, so every honest distiller in the realm
     * would be accruing harm rows for selling good whiskey. A band
     * crossing is the first moment somebody is actually ill — which is
     * where the pathogen arm effectively sits too, incubation being the
     * harm beginning rather than the meal.
     */
    protected noteToxinAccountability(type: string): void {
      const makers = this.toxinMakers[type];
      if (!makers || makers.length === 0) return;
      for (const maker of makers) {
        this.noteConsumptionHarm(
          maker,
          (stuffId) => `toxin:${stuffId}:${type}:${maker}`,
        );
      }
    }

    /**
     * ⭐ **One function for harm that came out of somebody's hands**,
     * whatever the mechanism — a microbe they let grow, a poison they
     * failed to cut off. Both arms call it; the only difference is the
     * moment and the session key.
     */
    protected noteConsumptionHarm(
      maker: string,
      sessionIdFor: (stuffId: string) => string,
    ): void {
      const self = this as unknown as Stuff;
      // `partyIdOf` IS `getIdentityPath()`; the second half of the old
      // expression was dead (identity already falls back to the template
      // path) and read as though the two were different keys.
      const victimId = AccountabilityEvent.partyIdOf(self);
      if (!victimId || victimId === maker) return;
      const person = MixinApi.isOrganism(self) && self.isPerson();
      AccountabilityApi.record({
        kind: 'harm',
        sessionId: sessionIdFor(self.stuffId),
        initiator: maker,
        opponent: victimId,
        victim: victimId,
        killer: maker,
        // Same as the trap: the maker is a durable id carried on the
        // payload, not a live Stuff to ask.
        victimFor: AccountabilityEvent.partyForOf(self),
        consented: false,
        person,
      });
    }

    /**
     * How rich this food is in each routed nutrient, as a multiple of the
     * route's reference: every part's amount at its share of the mass. A row
     * that lists a nutrient and states no amount reads as a plain one's worth;
     * no shipped row may (`lint:producers` arm N).
     */
    private richnessOf(material: Material, payload: BulkPayload | null): Record<string, number> {
      const out: Record<string, number> = {};
      for (const { material: part, fraction } of new BlendLabel(payload, material).parts()) {
        if (!MixinApi.hasEdibility(part)) continue;
        const amounts = part.getNutrientAmounts();
        for (const tag of new Set([...part.getNutrients(), ...Object.keys(amounts)])) {
          const route = this.routeTag(tag);
          if (!route) continue;
          const held = (amounts[tag] ?? route.referenceMgPerKg) / route.referenceMgPerKg;
          out[tag] = (out[tag] ?? 0) + fraction * held;
        }
        // What a tongue calls salty is the salt itself, in grams a kilogram.
        const saltG = part.getTastes().find((t) => t.type === 'salty')?.amount ?? 0;
        if (saltG > 0) out.salt = (out.salt ?? 0) + (fraction * saltG * 1000) / NUTRIENT_ROUTING.salt!.referenceMgPerKg;
      }
      return out;
    }

    /**
     * The static tag dispatch — one caller (the ingest decomposition),
     * so a private method, not a security-gated Api. Maps a known
     * nutrient tag to its routing; unknown tags return null (no-op).
     */
    protected routeTag(tag: string): NutrientRoute | null {
      return NUTRIENT_ROUTING[tag] ?? null;
    }

    // ---------- alcohol exemplar / toxin treatment ----------

    /**
     * Blood-alcohol concentration via Widmark — the `alcohol` burden
     * stores ethanol mass (grams), normalized at the read by body mass
     * and the sex-derived `r`. `BAC (g/L) = grams / (mass_kg × r)`;
     * converted to `g/dL` (the `'bac'` scale unit). Storing mass keeps
     * the read state-dependent (a lighter / dryer body reads higher).
     */
    public getBAC(): Quantity<"g/dL"> {
      const self = this as unknown as MetabolicHost;
      const grams = this.toxinBurdens["alcohol"] ?? 0;
      const massKg =
        self.getMass().rawValue() || METABOLIC_DEFAULTS.REFERENCE_MASS_KG;
      const r = widmarkR(self.getSex());
      const gPerL = grams / (massKg * r);
      return Quantity.of(gPerL / 10, "g/dL");
    }

    /**
     * Vomit — flush the **un-absorbed** digestion pools (those tags
     * never reach their handlers) and empty both sub-volumes. Leaves
     * absorbed state intact: reserves already filled and `toxinBurdens`
     * already accumulated stay. That asymmetry IS the purge mechanic —
     * inducing it early (pools un-absorbed) saves you; late doesn't.
     * Called by the `vomit` verb and by the involuntary cascade trigger.
     */
    public getLastMealLabel(): string | null {
      return this.lastMealLabel;
    }

    public vomit(): void {
      this.digestionPools = {};
      this.solidVolume = 0;
      this.liquidVolume = 0;
    }

    /**
     * Antidote = accelerated clearance. Crashes a toxin burden in one
     * shot (far faster than natural clearance would), so its banded
     * condition clears on the next reconcile. The minimal consumer of
     * the vitals `ResolutionSpec` treatment seam (no treatment verb is
     * required by this build — the callable seam + crash mechanism is).
     */
    public applyAntidote(toxinType: string): void {
      const cur = this.toxinBurdens[toxinType];
      if (cur === undefined) return;
      const next = cur * (1 - METABOLIC_DEFAULTS.ANTIDOTE_CRASH_FRACTION);
      if (next <= 1e-9) delete this.toxinBurdens[toxinType];
      else this.toxinBurdens[toxinType] = next;
    }

    /** @hook See {@link Metabolic.dosePlanFor}. */
    public async dosePlanFor(by: Stuff, remedy: Stuff, prescriptions: readonly Stuff[]): Promise<DoseAnswer> {
      const body = this as unknown as Stuff & Metabolic;
      const slot = MixinApi.isBulkable(remedy) ? BulkableApi.slotFor(remedy, undefined) : null;
      const matter = slot && !slot.isEmpty() ? slot.getMaterial() : null;
      if (!slot || !matter) return { ok: false, reason: 'no-remedy' };
      const tags = matter.getTags();
      const counters = tags.filter((t) => t.startsWith(ANTIDOTE_PREFIX)).map((t) => t.slice(ANTIDOTE_PREFIX.length));
      const active = tags.includes(ACTIVE_TAG) && MixinApi.hasToxicity(matter) ? matter.getToxicity()[0] : undefined;
      if (counters.length === 0 && !active) return { ok: false, reason: 'no-remedy' };
      if (slot.getAmount().rawValue() < DOSE_LITRES) return { ok: false, reason: 'empty-vial' };
      const spend = (): void => {
        slot.setAmount(Quantity.of(slot.getAmount().rawValue() - DOSE_LITRES, 'L'));
      };

      if (counters.length > 0) {
        const cured = counters.filter((t) => (this.toxinBurdens[t] ?? 0) > 0);
        if (cured.length === 0) return { ok: false, reason: 'nothing-to-counter', facts: { counters } };
        const facts: DoseFacts = { kind: 'antidote', remedy, cured };
        return {
          ok: true, durationMs: 0, effortW: 0, facts,
          onComplete: () => {
            for (const t of cured) body.applyAntidote(t);
            spend();
            return { ok: true, facts };
          },
        };
      }

      const type = active!.type;
      // ⭐ The prescription gate — the active's Condition row says whether
      // it is controlled; a licensed giver, or a slip for THIS body.
      const row = StuffApi.findByTemplatePath<Condition>(TemplatePathPrefixes.metabolismCondition + type);
      let slip: (Stuff & Prescription) | null = null;
      if (row?.isPrescriptionOnly() === true) {
        const licensed =
          MixinApi.isAdvancing(by) &&
          CompetenceBand.atOrAbove(await by.competenceBandFor('medicine'), 'competent');
        if (!licensed) {
          const slips = prescriptions.filter(
            (p): p is Stuff & Prescription => MixinApi.isPrescription(p) && p.getActive() === type,
          );
          const bodyId = body.getIdentityPath();
          slip = bodyId === null ? null : (slips.find((p) => p.isFor(bodyId, type)) ?? null);
          if (slip === null) {
            return slips.length > 0
              ? { ok: false, reason: 'wrong-patient', facts: { active: type } }
              : { ok: false, reason: 'not-licensed', facts: { active: type } };
          }
        }
      }
      const facts: DoseFacts = { kind: 'active', remedy, active: type };
      const amount = active!.amount;
      return {
        ok: true, durationMs: 0, effortW: 0, facts,
        onComplete: async () => {
          slip?.spendDose();
          // The toxicity amount IS the per-dose amount for a remedy.
          body.introduceToxin(type, amount);
          spend();
          if (MixinApi.isAdvancing(by)) {
            await by.creditDeed({ discipline: 'nursing', difficulty: 'easy', outcome: 'success' });
          }
          return { ok: true, facts };
        },
      };
    }

    public introduceToxin(type: string, amount: number): void {
      assertFiniteNonNeg(amount, "MetabolicMixin.introduceToxin");
      if (amount === 0) return;
      // ⭐ Bring the body current FIRST (the `ingest` rule), or the next
      // read integrates the whole gap since the last one AFTER the dose —
      // clearing it at once. Found by the pain drive: `dose me with pot`
      // said "You take a dose" and left no condition behind.
      if (!this._reconciling) this.reconcileMetabolism();
      // Straight to the burden — the injected route skips digestion. The
      // burden entry is created on first exposure (the `absorbToxin` idiom).
      this.toxinBurdens[type] = (this.toxinBurdens[type] ?? 0) + amount;
      // ⭐ …and it takes effect NOW: the condition is derived here, not at
      // whatever next reconciles metabolism (nothing incidental does — the
      // pain drive's dose of willow tea never appeared as a condition).
      if (!this._reconciling) this.reconcileToxinConditions();
    }

    // ---------- inert seams (wired, return identity in v1) ----------

    /**
     * Respiration read — low `spo2` would throttle recovery. v1 reads
     * the sign for the seam's presence but returns 1.0 unconditionally;
     * lights up when respiration drives `spo2`.
     */
    protected spo2Throttle(): number {
      void (this as unknown as MetabolicHost).getVitalSign("spo2");
      return 1.0;
    }

    /**
     * Q10 temperature coefficient on basal metabolic rate. Reads the
     * driven `coreTemperature` (the thermal build's `getVitalSign`
     * override drives it) and scales basal drain by
     * `Q10 ^ ((core − reference) / 10)` for an ectotherm, whose core
     * floats to the weather — a cold reptile burns far less fuel. An
     * endotherm reads 1 down to its hypothermic line and Q10 below it
     * (#317: the strategy no longer falls out of where the core sits — a
     * cold mammal's core sits low BECAUSE it is losing heat). The dials
     * live in `METABOLIC_DEFAULTS` (metabolism owns its rates).
     */
    protected thermalMultiplier(): number {
      const self = this as unknown as MetabolicHost;
      const D = METABOLIC_DEFAULTS;
      const coreK = self.getVitalSign("coreTemperature").rawValue();
      // ⭐⭐ Q10 slows a body whose chemistry runs at the weather's
      // temperature (#317, sanitation D30). An ectotherm's core IS the
      // weather's; an endotherm defends its own, and a cold one spends
      // MORE (the shiver) — its metabolism slows only once the defense has
      // failed, below its band's hypothermic line, and from that line, so
      // the rate does not step where the line is crossed.
      const species = self.getSpecies();
      const ectotherm =
        MixinApi.hasPhysiology(species) && species.getThermalStrategy() === "ectotherm";
      if (ectotherm) {
        return Math.pow(D.Q10_COEFFICIENT, (coreK - D.Q10_REFERENCE_TEMP_K) / 10);
      }
      const line = self.getVitalBand("coreTemperature").survivableMin;
      if (coreK >= line) return 1;
      return Math.pow(D.Q10_COEFFICIENT, (coreK - line) / 10);
    }

    // ---------- internal reads ----------

    /**
     * In-session game-time (seconds), or `null` when no world clock is
     * present in the world. Metabolism ticks only when a `WorldClock`
     * registry is bootstrapped (indexed by templatePath) — production
     * always has one; a unit test that hasn't set one up reads `null`
     * and stays idle (no `getNow` lazy-create with a wall-clock anchor).
     */
    protected metabolicNowSeconds(): number | null {
      if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
        return null;
      }
      return WorldClockApi.getNow().rawValue();
    }

    /** Reserve current, read directly off storage (no reconcile). */
    protected reserveCurrent(key: string): number {
      return (this as unknown as Reserved).reserves[key]?.currentValue ?? 0;
    }

    /**
     * The `restQuality` of the host whose posture slot this body
     * occupies, or 1.0 (the floor / standing with no host). Only an
     * actor that can occupy slots (`Slottable`) has a host; a bare
     * Creature reads the default.
     */
    protected currentRestQuality(): number {
      // ⭐ The body's one rest read (sleep D9): the surface it rests on, what
      // it wears and the heat. A body standing on nothing reads the ground.
      // Held once per reconcile (see reconcileMetabolism).
      const self = this as unknown as Stuff;
      return MixinApi.isVitals(self) ? self.restRead().quality : 1.0;
    }
  };
}
