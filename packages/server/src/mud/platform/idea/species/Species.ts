/**
 * Species — taxonomic leaf carrying biological capability.
 *
 * Body plan (anatomy) lives on `BodyPlan`; capability (lifespan,
 * circadian band, vision profile, sex-determination system,
 * reproductive mode) lives on `Species`. Two species sharing a body
 * plan still differ on perception/lifecycle/breeding behavior — that's
 * the load-bearing reason capability isn't on the body plan.
 *
 * **Cross-references** (LOCKED — see implementation plan):
 *   - `_bodyPlanPath` → BodyPlan singleton
 *   - `kingdom` → the kingdom Clade — stated by the family kinds
 *     (`/stuff/idea/species/kind/animal` · `plant` · `fungus`), so a species
 *     inherits it and its folder decides nothing (idea-rows D8)
 *   - `_defaultMaterialPath` → bulk Material for a default member
 *
 * Each persists as a path string; the getter resolves on each call via
 * `StuffApi.findByTemplatePath`. No instance caching, no marshaller —
 * HMR-safe by construction.
 *
 * Singleton-by-templatePath: every `/stuff/idea/species/.../<species>`
 * template resolves to one instance via `StuffApi.singleton(path)`.
 */

import type { Body, BodyDelta } from '../../../lib/species/Body';
import { type OdorTag } from '../../../lib/perception/Aroma';
import type { PalateProfile } from '../../../lib/metabolism/Palate';
import { Idea } from '../../../lib/stuff/Idea';
import { SingletonMixin } from '../../../lib/stuff/Singleton';
import { VisibleMixin } from '../../../lib/description/Visible';
import { StuffApi } from '../../../api/stuff';
import type BodyPlan from './BodyPlan';
import type { BreathingSpec } from './BodyPlan';
import Clade from './Clade';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type Material from '../../../lib/material/Material';
import type { VisionProfile } from '../../../lib/perception/Light';
import type { FacultyProfile } from '../../../lib/magic/Faculty';
import { Faculty } from '../../../lib/magic/Faculty';
import type { NaturalAttackSpec } from '../../../lib/combat/NaturalAttack';
import { NaturalAttack } from '../../../lib/combat/NaturalAttack';
import type { FieldMeta } from '../../../lib/mixin';
import { SleepHabit, SLEEP_DEPTHS, type SleepDepth } from '../../../lib/sleep/SleepHabit';
import type { Season } from '../../../lib/time/CelestialProfile';
import { ConditionApi } from '../../../api/condition';
import { SpeciesApi } from '../../../api/species';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { PerceptionApi } from '../../../api/perception';
import { MaterialApi } from '../../../api/material';
import { MIND_FEEDS, type MindFeed } from '../../../lib/mind/MindFeed';
/** A suggested character name (given + optional surname). */
/**
 * ⭐ One line to dress (organism-biology D5): a row the body's materials
 * came off as, what it CLAIMS (a cut its muscles; any other row the
 * materials that named it), how many parts carry it, and its piece size.
 */
export interface DressLine {
  row: string;
  claims: readonly string[];
  /** The present parts carrying the claim — the floor on the piece count. */
  parts: number;
  /** One piece's size (a cut row's `portionKg`), or null. */
  portionKg: number | null;
  /** Does condition scale it? A hide and a skeleton are the size the animal IS. */
  conditioned: boolean;
  /** A coat's own mass, kg (`Body.coatMassKg`) — it has depth, not a tissue share. Kept at any weight. */
  coatKg?: number;
}

/**
 * One line of a dressed-out carcass: what to clone, how many, and what
 * each piece weighs. `null` mass = the counted shape — the caller clones
 * `units` of it and leaves the row's own mass alone.
 */
export interface DressedLine {
  /** Template path of the Provision to clone. */
  cut: string;
  /** How many pieces. At least 1 whenever the line yields anything. */
  units: number;
  /** Kilograms per piece, or `null` for a counted line. */
  kgEach: number | null;
  /**
   * ⭐ The tissues this line took off the carcass, so the caller can mark
   * them as gone. Empty for a line that claims none (a hide, the offal) —
   * those are taken once and tracked by the line rather than the tissue.
   */
  tissues: readonly string[];
}

/**
 * ⭐ **The dressing percentage, and it is the shipped curve.** Lifted
 * verbatim out of `trade-ranching`'s retired `ButcherController`, where
 * it was a module constant beside a hardcoded yield table: *a beast in
 * poor flesh is bone and hide and not much else.* `flesh` runs `[0,100]`
 * and sits at 55 for an unremarkable animal, so an unremarkable animal
 * dresses at ~0.83 and a finished one at ~1.0.
 *
 * It lives here rather than in a controller because it is a fact about
 * carcasses, and because both the kitchen and anything else that ever
 * weighs a dead animal must agree about it.
 */
function finishFactor(fleshPct: number): number {
  const v = 0.55 + (fleshPct - 30) / 90;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export interface SuggestedName {
  name: string;
  surname?: string;
}

function pick<T>(arr: readonly T[]): T | undefined {
  if (arr.length === 0) return undefined;
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Pick a given name, preferring one that shares the real name's first
 * letter (the phonetic-riff bias). Falls back to any bank name, then to
 * the real name itself, then a neutral default. Module-level (not a
 * `#`-private method) because Species instances dispatch through the
 * call-security proxy, where `this.#x` throws.
 */
function pickGiven(pool: readonly string[], realName?: string): string {
  if (pool.length === 0) return realName?.trim() || 'Newcomer';
  const initial = realName?.trim()?.[0]?.toLowerCase();
  if (initial) {
    const sameInitial = pool.filter((n) => n[0]?.toLowerCase() === initial);
    if (sameInitial.length > 0) return pick(sameInitial)!;
  }
  return pick(pool)!;
}

/**
 * Per-species smell capability descriptor.
 *
 * v1 ships a single coarse `acuity` scalar — there's no propagation
 * walk yet (smell stays contact-only this build), so the field's
 * shape is the deliverable; no math consumes the value. When the
 * `PerceptionChannel` substrate lands (Wave 2+ per the senses
 * slate) and smell gains a propagation walk, this extracts to a
 * `lib/perception/Smell.ts` value-object module following the
 * `Light.ts` precedent (Quantity-based fields, parallel to
 * `VisionProfile`).
 *
 * Acuity values:
 *   - `'keen'`   — dog-class. Picks up faint trails.
 *   - `'normal'` — human-class baseline.
 *   - `'dull'`   — covid-recovery / hyposmic.
 *   - `'none'`   — anosmic / smell-less (a rock, a sea cucumber).
 */
export interface OlfactoryProfile {
  acuity: 'keen' | 'normal' | 'dull' | 'none';
}

const OLFACTORY_ACUITY_VALUES = ['keen', 'normal', 'dull', 'none'] as const;

/**
 * One vital sign's healthy baseline + survivable band, per species
 * (Vitals substrate). Values are plain numbers in the sign's
 * canonical unit (K / bpm / mmHg / % / L). Leaving the band is what
 * eventually flips the lifecycle state (a future driver consumes it).
 * Shaped to admit a later age-curve without reshaping.
 */
export interface VitalBand {
  baseline: number;
  survivableMin: number;
  survivableMax: number;
  // reserved: a per-sign age curve — still an empty seam. The
  // WHOLE-ORGANISM age curve is {@link AgeCurveSpec} below; this one
  // would be "how does a lamb's resting heart rate differ from a ewe's",
  // which nothing asks yet.
}

/**
 * ⭐⭐ **The maturation curve — how long this species takes to become
 * itself** (farmstead D23).
 *
 * `Organism.age` and `lifecycleState` have been persistent fields with
 * **no driver** since the race build: `setAge` had zero non-test callers
 * and the age curve was a comment. This is the shape that driver walks.
 *
 * ## ⚠ Compress the absolute scale; preserve the inter-species RATIOS
 *
 * A true cattle generation interval — two and a half years — is 900 game
 * days, about seven real months on the one clock.
 * The term that makes animal breeding interesting is the term that would
 * make it unplayable. So the numbers here are compressed, and what is
 * held exactly is the *proportion between species*: what teaches
 * `R = h²·S / L` is that **sheep improve faster than cattle because
 * their generation interval is shorter**, and that survives compression
 * intact.
 *
 * Every figure is per-species authored and none is hardcoded anywhere.
 */
/**
 * What a newborn weighs as a fraction of its grown self.
 *
 * ⭐ One number for every species on purpose: across mammals and birds a
 * neonate runs a few per cent of adult mass and the spread between a
 * lamb and a calf is far smaller than the spread in what they grow INTO
 * — which the species' own `adultMass` already carries. A per-species
 * birth weight would be a second authored number saying almost the same
 * thing.
 */
const BIRTH_MASS_FRACTION = 0.07;

/**
 * ⭐ The von Bertalanffy constants (organism-biology D8), derived — no row
 * authors them. The raw curve reaches 95 % of its asymptote at `matureAt`
 * (`k·matureAt = GROWTH_K_T`), and `b` puts the NORMALIZED curve (raw over
 * raw-at-maturity) at {@link BIRTH_MASS_FRACTION} at birth:
 * `(1 − b)³ / 0.95 = 0.07` and `b·e^(−kT) = 1 − 0.95^(1/3)`.
 */
const GROWTH_B = 1 - Math.cbrt(BIRTH_MASS_FRACTION * 0.95);
const GROWTH_K_T = Math.log(GROWTH_B / (1 - Math.cbrt(0.95)));

export interface AgeCurveSpec {
  /** Game-days from birth to weaning — off the mother, on solid feed. */
  weanedAt: number;
  /** Game-days to breeding age. ⭐ The generation interval's numerator. */
  matureAt: number;
  /** Game-days at which the animal is past its best. */
  agedAt: number;
  /** Game-days at which it is at the end of its life. */
  senescentAt: number;
}

/**
 * ⭐⭐ **How far this species can be won over, and how far it slides back.**
 *
 * The handling axis (`HandlingMixin`) has always decayed to one module
 * constant and clamped to one ceiling, for every animal alike. Those two
 * numbers are the species' business: a farm collie ends up biddable and
 * stays that way; a cat can be won a long way and *slides back further*
 * when you stop; a wolf is not in this conversation at all.
 *
 * ⭐ Three states, and the third is the point of making it nullable:
 *
 *   - **absent** — the species does not participate. A wolf.
 *   - `{ floor: 0, ceiling: 0.2 }` — declared **unwinnable**, out loud.
 *     An author said so; nobody has to guess from a missing field.
 *   - a real range — **winnable**, this far, sliding back to here.
 *
 * ⚠ `floor` is where neglect stops, not zero: an animal that has known
 * people does not become a wild one. *It becomes harder, not feral.*
 */
/**
 * ⭐⭐ **How food reaches this animal** — the rungs its species has, and
 * the ones it simply does not.
 *
 * Three of these are ways food arrives with no vessel at all, and three
 * name a KIND of feeding vessel. An animal eats by the ways its species
 * lists and by no others:
 *
 * | rung | what it means |
 * |---|---|
 * | `hand` | it will take food from an offered hand. ⭐ The rung that earns REGARD, and the only one that does |
 * | `ground` | it will eat what is lying on the floor |
 * | `graze` | it feeds off the land itself — declared, and nothing reads it yet |
 * | `bowl` · `trough` · `hopper` | it eats from a feeding vessel **of that kind** |
 *
 * ⚠⚠ **A canary has no `hand` rung, and that is not a shortfall.** It is
 * why the axis exists: a cat can be hand-fed and a canary cannot, ever,
 * however devoted. Before this, every animal fed identically and the
 * difference between a bird and a cat was nothing at all.
 *
 * ⚠ Absent means **not in this conversation**, exactly as the other two
 * species dials do — not "eats everything". A wolf declares none.
 */
export const FEEDING_STYLES = [
  'hand',
  'ground',
  'graze',
  'bowl',
  'trough',
  'hopper',
  /** an animal in water that comes up to the hand — a rung, not a vessel */
  'surface',
] as const;

export type FeedingStyle = (typeof FEEDING_STYLES)[number];

/** The vessel kinds — the subset of {@link FEEDING_STYLES} a `Feeder` is. */
export const FEEDER_KINDS = ['bowl', 'trough', 'hopper'] as const;
export type FeederKind = (typeof FEEDER_KINDS)[number];

/**
 * ⭐ The closed vocabulary of what a body of water REPORTS. A reach
 * derives every word of it (the water pack's `waterStateAt`); a tank
 * will one day ledger the same words; a species authors tolerances
 * against them and nothing else. Adding a word here is a kernel MR —
 * that is the point: the wild water and the home tank speak one
 * language, so the tank build never reopens the river.
 *
 * `contamination` is the shipped contamination LEVEL (watershed.md),
 * carried in the same record so a species' sensitivity to it is one
 * more tolerance and not a second mechanism.
 */
export const WATER_PARAMETERS = [
  'temperatureK',
  'currentMps',
  'salinityPpt',
  'oxygenMgL',
  'pH',
  'hardnessDgh',
  'nitrateMgL',
  'ammoniaMgL',
  'nitriteMgL',
  'contamination',
] as const;
export type WaterParameter = (typeof WATER_PARAMETERS)[number];

/** One reading of a water — every parameter, always. */
export type WaterState = Record<WaterParameter, number>;

/**
 * A tolerance on one parameter: `1` inside `[min, max]`, falling
 * linearly to `0` across `margin` beyond either bound. An absent bound
 * is unbounded; an absent margin is a cliff. A toxin is a `max` with a
 * margin — that IS a dose response, and there is no second shape.
 */
export interface Tolerance {
  min?: number;
  max?: number;
  margin?: number;
}

/** Where a species sits in a water's food web. */
export const HABITAT_ROLES = ['bait', 'forage', 'predator', 'apex'] as const;
export type HabitatRole = (typeof HABITAT_ROLES)[number];

/**
 * Where in the column a species feeds — what a float rig, a free line
 * and a ledger rig each put a bait in front of (fishing B8). Absent =
 * anywhere (unmodelled is not zero).
 */
export const WATER_LAYERS = ['surface', 'mid', 'bottom'] as const;
export type WaterLayer = (typeof WATER_LAYERS)[number];

/**
 * What a species needs of a water, and what it is worth in one. A
 * species authors ONLY what distinguishes it: an absent parameter is
 * factor 1 (soil's rule — *unmodelled is not zero*).
 */
export interface Habitat {
  tolerances: Partial<Record<WaterParameter, Tolerance>>;
  /** The seasons it is in the water at all; absent = all year. */
  seasons?: Season[];
  role: HabitatRole;
  /** Individuals per km of reach at perfect fit. */
  abundance: number;
  /** `0..1` — what a hooked one does; drives the contest and the size band. */
  fightRating: number;
  /** Where in the column it feeds; absent = anywhere. */
  feedsAt?: WaterLayer;
}

/** What `fitIn` answers: the fit, and the one thing that limits it. */
export interface HabitatFit {
  /** `0..1`. */
  fit: number;
  /** The parameter at the minimum, `'season'` out of season, `null` at a perfect fit. */
  limiting: WaterParameter | 'season' | null;
}

export interface HandlingRange {
  /** Handling never decays below this. The species' memory of people. */
  floor: number;
  /** Handling never rises above this, however much you work at it. */
  ceiling: number;
}

/**
 * ⭐⭐ **One tap — a renewable product, and how it FAILS** (farmstead
 * D25, D93).
 *
 * Three renewable products, three genuine consequences, and no invented
 * punishments. The behaviour is the whole spec:
 *
 * | | behaviour | neglect |
 * |---|---|---|
 * | **milk** | `expire` — taken twice a **game** day | she **dries off** for that lactation. ⚠ A large **slope**, not a cliff: the next lactation is unaffected |
 * | **eggs** | `accrue` — collect whenever | they **spoil** in the nest past what a clutch will hold |
 * | **wool** | `continuous` — grows, harvested once | a worse fleece, and a hot sheep |
 *
 * ⭐ **Accrual for the on-ramp, expiry for the committed** (D93). The
 * forgiving end of the roster accrues and expiry is what you take on
 * when you commit — which is why hens are the on-ramp and a dairy cow is
 * a tyrant, and why that is a choice a player makes honestly rather than
 * a gate.
 *
 * ⚠⚠ **A tap fills from the PRODUCTION SLICE of the energy budget** and
 * mints nothing. Copy `Stock`'s reset *sweep*; never its `par`
 * semantics, which is a faucet shape and would make matter from nothing.
 *
 * ## ⭐⭐⭐ The feedback law — what the taps build found (2026-09-30)
 *
 * The three behaviours say what NEGLECT costs. They do not say the thing
 * that actually distinguishes these products, which is **whether the act
 * of taking feeds back on the RATE**:
 *
 * | | does the take change the rate? | the judgment that follows |
 * |---|---|---|
 * | **milk** | ⭐ **yes, directly** — lactation is demand-driven, so removal stimulates synthesis and residual suppresses it | ⚠ and therefore **nothing to decide at the act**: a take always empties her. The trade is **attendance against her rate** — i.e. labour — which is why the relief is milk's whole answer, and why milk adds no field here |
 * | **eggs** | ⭐ **yes, through a state the act PREVENTS** — a hen is an indeterminate layer, so a clutch left standing makes her brood and stop | the choice is *take the clutch or let her sit on it* |
 * | **wool · honey · sap** | **no** | nothing to decide at the act; what varies is the QUALITY the year put in, read at the take |
 *
 * ⚠ An earlier draft of this design asserted the opposite — that all
 * three were one mechanism with different dials ("make it work like
 * honey"). They are not, and the biology is what says so. The fields
 * below exist because of that table, and each one is read by exactly
 * one behaviour.
 */
export interface TapSpec {
  /** What comes out — the key the verbs and the register speak. */
  key: string;
  /** The row a take mints. */
  yieldRow: string;
  /** Units per GAME day at full production (D89 — never "daily"). */
  perGameDay: number;
  /** How it behaves when nobody comes. */
  behaviour: 'accrue' | 'expire' | 'continuous';
  /**
   * Game-days after which an untaken `expire` tap gives up for the
   * season, or an `accrue` tap starts losing what is standing.
   */
  windowDays: number;
  /**
   * ⭐ **When the tap is OPEN at all.** Absent means
   * `{kind: 'always'}` — a legal opener, and what every shipped row
   * meant before this field existed. A closed window stops the fill;
   * ⚠ it never discards what is already standing, and it is never a
   * failure (see `TapClosedReason`).
   */
  window?: TapWindowSpec;
  /**
   * ⭐⭐ **The condition the body must carry for this tap to run**
   * (organism-biology D9) — `/platform/idea/Condition/reproduction/
   * lactating` on an udder, `…/laying` on an oviduct. ONE schedule says a
   * body is in milk: the species' phenology (or the freshening act) brings
   * the condition on, and the tap reads it. Shut: `not-lactating` /
   * `not-laying`. (The `photoperiod` and `event` window kinds it replaced
   * are gone.)
   */
  activeIn?: string;
  /**
   * What a take produces, and therefore **whether a vessel is needed** —
   * derived from the shape, never a second flag.
   *
   * - `mass` (the default) — one object, its mass set from the units.
   * - `volume` — litres poured into a bound vessel; the take refuses
   *   without one. ⚠ For a `volume` tap `yieldRow` names the
   *   **material**, not a thing row: the vessel is the object.
   * - `count` — `floor(standing)` clones of `yieldRow`, the fraction
   *   left standing. The Rob frame precedent.
   */
  yieldShape?: 'mass' | 'volume' | 'count';
  /**
   * ⭐ The tool capability that OPENS the tap (paint build D17): an auger
   * bores a maple (`boring`, the default — every row before this field), a
   * blade cuts the face of a pine for its gum (`cutting`). The tree reads
   * it; the refusal names the tool.
   */
  instrument?: string;
  /**
   * ⭐ A ceiling on a `continuous` tap's standing. Past it the growth is
   * simply lost (a fleece that has shed), and `look` says so. Absent
   * means unbounded, which is what wool meant before the cap existed.
   */
  capUnits?: number;
  /**
   * ⭐ **Eggs only, and the whole of the clutch choice.** Game-days a
   * full `accrue` tap may sit at its ceiling before the bird goes
   * broody: accrual stops, the window answers `brooding`, and taking the
   * clutch clears it. Absent means the tap never broods — honey authors
   * none and is unaffected.
   */
  broodAfterDays?: number;
  /**
   * How long the take itself occupies the hands, in real milliseconds.
   * Absent means by shape (see `TapActController`). ⚠ `0` is a
   * meaningful value — an instant take.
   */
  takeMs?: number;
  /**
   * ⭐ Game-days a dried-off `expire` tap RESTS before it may come back
   * (dairy D12) — a cow's dry period. Absent ⇒ no rest modelled.
   */
  restDays?: number;
}

/**
 * ⭐⭐ **When a tap is open** — declared data, evaluated by
 * `ProducingMixin`, so a new season is a row and not a code path.
 *
 * ⚠ The tri-state rule: a term this world does not model yet reads as
 * OPEN rather than closed. A birch whose host answers no temperature is
 * gated by daylength alone — not silently dead.
 */
export type TapWindowSpec =
  /** Always open. The default when `window` is absent. */
  | { kind: 'always' }
  /** The HOST answers — a hive's forage radius. `biomeWindowOpen`. */
  | { kind: 'biome' }
  /**
   * Daylength AND the host's own temperature — the sap opener. ⭐
   * `rising` discriminates spring from autumn, which cross the same
   * daylength band and are not the same season for a tree.
   */
  | {
      kind: 'weather';
      daylightFrom: number;
      daylightTo: number;
      rising?: boolean;
      minK: number;
      maxK: number;
    }
  /**
   * ⭐ **The sugar maple's opener** (the climate build): open iff the AIR
   * at the host's place crossed `freezeK` (default 273.15) both ways over
   * the last game day — frozen at night, thawed by day. That cycle is
   * what drives sap in a real maple: ice forming and melting in the
   * xylem. Read from the climate's daily range at the host's site, never
   * the host's own cached temperature (a tree's xylem follows the air).
   * The daylength band and `rising` are optional and behave as in
   * `weather`. Shut: `cold` (it never thawed), `warm` (it never froze).
   */
  | {
      kind: 'freeze-thaw';
      freezeK?: number;
      daylightFrom?: number;
      daylightTo?: number;
      rising?: boolean;
    };

/**
 * Why a tap is shut. ⭐ **None of these is a failure** — the first four
 * are the calendar and the weather, `dried-off` is a consequence already
 * spent, and `brooding` is a bird's own decision. The controller notes
 * them as information, never in the rejected voice.
 */
export type TapClosedReason =
  | 'before-season'
  | 'after-season'
  | 'cold'
  | 'warm'
  | 'dried-off'
  | 'brooding'
  | 'no-forage'
  /** ⭐ The body does not carry the tap's `activeIn` condition (D9): not in milk. */
  | 'not-lactating'
  /** ⭐ …nor in lay. */
  | 'not-laying'
  /**
   * ⭐ Not a season at all (dairy D12): the tap is the other sex's. Never
   * answered by `tapWindow` — `planTap` asks it first, so the host's own
   * voice can say *a bull does not milk*.
   */
  | 'wrong-sex';

/**
 * ⭐ **Breeding: a photoperiod SEASON, not a date** (D26, D11).
 *
 * Ewes are short-day breeders and lamb in late winter; cattle are
 * near-aseasonal; horses are long-day. **Lambing in spring is a
 * consequence of the calendar rather than a flavour decision anybody
 * authors** — the window is stated in daylength, and the calendar
 * decides when that happens.
 */
/**
 * ⭐⭐ When a body carries a condition on a schedule (organism-biology D9):
 * a conjunction of the terms it authors. A term the world does not model
 * (no clock, no sex recorded, no age curve) reads as HOLDING — the taps'
 * tri-state rule. `stage` is *at or past* that stage (an aged cow still
 * milks). `season: breeding` is the species' own `breeding` band, never
 * re-authored. `event: true` is brought on and off by an ACT (freshening,
 * drying off), never by the reconcile.
 */
export interface PhenologyTrigger {
  daylightFrom?: number;
  daylightTo?: number;
  rising?: boolean;
  season?: 'breeding';
  coreBelowK?: number;
  coreAboveK?: number;
  sex?: string;
  stage?: LifeStage;
  /** Entire (not neutered) — a steer has no rut. */
  entire?: boolean;
  event?: boolean;
}

/** One scheduled condition: carried while its trigger holds, relieved when it stops. */
export interface PhenologyEntry {
  condition: string;
  trigger: PhenologyTrigger;
}

export interface BreedingSpec {
  /**
   * The daylength band, as a fraction of the rotation, in which this
   * species will conceive. A short-day breeder authors a LOW band; a
   * near-aseasonal one authors `[0, 1]` and is never out of season.
   */
  daylightFrom: number;
  daylightTo: number;
  /** Gestation, in game days. */
  gestationDays: number;
  /** Young per birth. */
  litter: number;
}

/** The life stages the curve resolves into, young to old. */
export const LIFE_STAGES = [
  'newborn',
  'juvenile',
  'adult',
  'aged',
  // ⭐ `senescent` closes a curve that has always had four points and
  // only ever reported three: `AgeCurveSpec.senescentAt` shipped with
  // the curve, five species rows author it, and nothing in the tree ever
  // read it. An animal past this point is at the end of its life — which
  // is a thing a keeper can SEE before it is a thing that happens.
  'senescent',
] as const;

export type LifeStage = (typeof LIFE_STAGES)[number];

/**
 * ⭐ Which form of a species one body is (organism-biology D8): its sex and
 * its life stage. The key every variant-aware read takes — `bodyFor`,
 * `getCommonNames`, the handling dials, `massAt`. Absent members mean
 * *the species' own*, so `{}` is the plan's body with the species' words.
 */
export interface BodyVariant {
  sex?: string | null;
  stage?: LifeStage | null;
  /**
   * ⭐ Castrated before maturity (D8, W7) — derived on the body (male, its
   * gonads lost before `matureAt`), never authored: a steer, an ox.
   */
  neutered?: boolean;
}

/**
 * ⭐ How one form of a species differs from the species (D8): it overrides
 * the species' own fields BY THEIR OWN NAMES — so no reader learns a second
 * vocabulary — and changes the body.
 */
export interface VariantSpec {
  /** Words this form answers to, most specific first (`bull`, `calf`). */
  commonNames?: string[];
  /** This form's own biddability (an ox is steadier than a bull). */
  biddability?: number;
  /** This form's own handling range. */
  handlingRange?: HandlingRange;
  /** This form's adult mass as a factor of the species' (a bull outweighs a cow). */
  massFactor?: number;
  /** Modules this form adds and scales on the plan (an udder; a calf's big head). */
  body?: BodyDelta;
}

/**
 * The neutered form (D8, W7): a male's form overridden once more, its own
 * words by life stage (a steer grows into an ox), its sex form's words
 * replaced rather than added to (an ox is not a bull).
 */
export interface NeuteredSpec extends VariantSpec {
  stage?: Partial<Record<LifeStage, VariantSpec>>;
}

/**
 * ⭐⭐ One stage of a species that changes its body (organism-biology D10):
 * the plan the stage is built on, and its mass as a factor of the curve's
 * (≤ 1 across a change — mass is never created). A tadpole, a froglet, a
 * frog; a larva, a pupa, a moth. The stage's names are
 * `variants.stage.<stage>.commonNames` (D8).
 */
export interface DevelopmentStage {
  plan: string;
  massFactor?: number;
}

/** A species' forms: by sex, castration, and life stage. */
export interface SpeciesVariants {
  sex?: Record<string, VariantSpec>;
  neutered?: NeuteredSpec;
  stage?: Partial<Record<LifeStage, VariantSpec>>;
}

/**
 * Per-species vital baselines + survivable bands. Keyed by the
 * `VitalSign` field names as literal keys deliberately — so `Species`
 * needs no import from `lib/vitals` (`VitalsMixin` maps its `VitalSign`
 * union onto these keys internally). Flat nested record → default
 * JSON serialization, no marshaller (same as `visionProfile`).
 */
export interface VitalProfile {
  coreTemperature: VitalBand; // K
  heartRate: VitalBand; // bpm
  respiratoryRate: VitalBand; // bpm
  bloodPressureSystolic: VitalBand; // mmHg
  bloodPressureDiastolic: VitalBand; // mmHg
  spo2: VitalBand; // %
  bloodVolume: VitalBand; // L
}

export default class Species extends SingletonMixin(
// ⭐⭐ **NOT `PropertiedMixin`, and it was here until the base-class
// narrowing (2026-09-30).** `Propertied` is a per-INSTANCE bag of
// runtime state — a quest flag, a buff, a circle membership — and this
// class is a `Singleton`: one instance for the whole world, shared by
// every holder of the thing it describes. A prop set on `oak` would be
// a prop on every oak there has ever been, which is not a per-instance
// store; it is a global with extra steps.
//
// ⭐ The tell was already written down. `race.md:280-290` records that
// it was composed for *"per-material damage resistance as
// content-defined prop keys … accessors removed until combat lands"* —
// and when combat landed, materials-response shipped resistance as
// FIRST-CLASS FIELDS instead. The mixin outlived the design that asked
// for it by two builds.
//
// ⚠ Verified empty, not merely unauthored: every `setProp` / `getProp`
// / `initProp` / `maskProp` receiver in the tree is a person
// (`BankingLogic`), an actor (`Climbable`/`Flyable`/`Swimmable`), a
// slot occupant (`Drivable`) or `EventRegistry` itself. None is a
// reference singleton.
  VisibleMixin(Idea),
) {
  /**
   * a body must be able to read its own species or it is not animate.
   *
   * See `lib/security/BoundaryRole.ts` — this replaces a
   * hand-maintained list in `api/security.ts` /
   * `BootstrapManager`, and `lint:boundary-roles` holds the
   * `commons` census at its measured ceiling.
   */
  static boundaryRole: BoundaryRole = 'commons';

  /** Latin binomial nomenclature (e.g. `'Homo sapiens'`). */
  protected binomial: string = '';

  /** Vernacular synonyms (e.g. `['human', 'man']`). */
  protected commonNames: string[] = [];

  /**
   * ⭐ This species' forms (organism-biology D8): what a male, a female, a
   * newborn is called, how it handles, what it weighs, how its body
   * differs. Words under one sex are that sex's alone — a cow is not a
   * bull, and `milk bull` must not find her — which retired `maleNames`.
   */
  protected variants: SpeciesVariants = {};

  /** One `Body` per variant key, built on first read; reset when the plan's body changes. */
  private bodies: { of: Body | null; byKey: Map<string, Body> } = { of: null, byKey: new Map() };

  /** ⭐ Its development (D10): a stage that changes the body names its own plan. */
  protected development: Partial<Record<LifeStage, DevelopmentStage>> = {};

  /** Path to the BodyPlan singleton. */
  public _bodyPlanPath: string | null = null;

  /**
   * ⭐ The path of this species' **kingdom** Clade
   * (`/stuff/idea/species/animalia`) — stated by the family kind every
   * species extends (`kind/animal`, `kind/plant`, `kind/fungus`), so a row
   * states none and its folder decides nothing (idea-rows D8). A path, not a
   * word: the Clade is a constituent and loads with the species, loud when
   * cold. `isAnimate` reads it; a shade, a cat or a trout outside the
   * taxonomy folders is an animal because of what it inherits.
   */
  protected kingdom: string | null = null;

  /**
   * Path to the default bulk Material for a member of this species.
   * v1 sufficient: a Tangible Stuff cloned from a species template can
   * stamp itself with this Material at clone-time. (Tissue / per-Detail
   * authoring is deferred.)
   */
  public _defaultMaterialPath: string | null = null;

  /**
   * Lifecycle states this species recognizes. Animalia: typically
   * `['alive', 'dead', 'undead']`. Constructa:
   * `['powered', 'unpowered', 'destroyed']`. Plantae: `['alive', 'dead']`.
   * Drives `OrganismMixin.setLifecycleState`'s validity (when validation
   * lands; v1 accepts any string per slate).
   */
  protected lifecycleStates: string[] = [];

  /**
   * `'xy'`, `'zw'`, `'environmental'`, `'haplodiploid'`,
   * `'hermaphroditic-simultaneous'`, `'hermaphroditic-sequential'`,
   * `'dioecious'`, `'monoecious'`, `'none'`. `OrganismMixin`'s sex surface
   * looks up the valid sex set from this field.
   */
  protected sexDeterminationSystem: string = '';

  /**
   * `'sexual'`, `'parthenogenetic'`, `'asexual'`,
   * `'hermaphroditic-self'`, `'manufactured'`, `'spawned'`, `'none'`.
   * v1 has no consumer; the field is authored for completeness so
   * future breeding/genetics work has data to draw on.
   */
  protected reproductiveMode: string = 'sexual';

  /** Lifespan band (years). v1 is descriptive only. */
  protected lifespanMin: number = 0;
  protected lifespanMax: number = 0;

  /**
   * Thermoregulatory strategy — physiology, so the species' (idea-rows D10;
   * it was the body plan's). `endotherm` (the default) defends a setpoint by
   * spending metabolism's reserves (the mammal/bird path); `ectotherm` lets
   * its core float to the effective ambient (the reptile/amphibian path —
   * cold → torpor, hot → critical-thermal-max death). The fish, amphibian
   * and arthropod kinds state `ectotherm`. Read by `ThermalRegulationMixin`'s
   * strategy branch and metabolism's Q10 `thermalMultiplier`.
   */
  protected thermalStrategy: 'endotherm' | 'ectotherm' = 'endotherm';

  /**
   * ⭐⭐ **What a grown one of these weighs, in kg** — the species'
   * answer, and the one the body plan cannot give.
   *
   * `BodyPlan.baseMass` is a body-SHAPE default: every quadruped shares
   * it, so it cannot tell a cow from a collie, and a plan authoring none
   * leaves the body at **zero** — which is what `quadruped` and `avian`
   * both did until 2026-09-06, so every four-legged and every winged
   * animal in the realm massed nothing. Three subsystems read that
   * number (encumbrance for carry capacity, metabolism for the Kleiber
   * basal drain, thermal for thermal mass) and a fourth found it:
   * butchering a drafted beast handed back nothing at all, because every
   * cut of zero rounds to nothing.
   *
   * `0` means *this species does not say*, and the body plan's default
   * stands — so authoring it is an improvement, never a requirement.
   *
   * ⚠ It is the ADULT mass. What an animal weighs today is
   * {@link massAt}, which walks it up the maturation curve.
   */
  protected adultMass: number = 0;

  /**
   * The maturation curve (D23), or `null` for a species nobody has
   * timed. ⚠ `null` is the ordinary case and means *this species does
   * not age in this game*, which is not the same as *it ages instantly*
   * — the driver reads it and does nothing.
   */
  protected ageCurve: AgeCurveSpec | null = null;

  /**
   * ⭐ How this species' body differs from its plan, for every form
   * (organism-biology D1): modules it adds (a tree's sapwood, a sheep's
   * fleece, a bee's crop) and instances it scales. Applied before a
   * form's own. Absent on most rows: the plan's body is the species'.
   */
  protected body: BodyDelta | null = null;

  /**
   * ⭐ How often a body of this species moults, game-days (organism-biology
   * D7) — a crab sheds its shell and a lost claw comes back at the next
   * one. `0` = it does not moult.
   */
  protected moultEveryDays: number = 0;

  /** When and how it breeds (D26), or `null` for a species that does not. */
  protected breeding: BreedingSpec | null = null;

  /**
   * ⭐ What holds this body up where the square-cube law would not
   * (organism-biology D12): `[{ limit, by }]` — a whale's water, a dragon's
   * magic. Read by `lint:scaling` (a species over a limit must say) and the
   * dossier; never a runtime refusal.
   */
  protected pays: { limit: string; by: string }[] = [];

  /** ⭐ This species' schedule of conditions (D9) — the season, the rut, the milk, the den. */
  protected phenology: PhenologyEntry[] = [];

  /**
   * `'diurnal'`, `'nocturnal'`, `'crepuscular'`, `'cathemeral'`,
   * `'aperiodic'`. Read by the sleep drain and `SleepHabit` (organism-sleep D7).
   */
  protected circadianBand: string = '';

  /**
   * Optional dietary tag (`'carnivore'`, `'herbivore'`, `'omnivore'`,
   * `'photosynthesis'`). v1 has no consumer (DietApi deferred).
   */
  protected diet: string | null = null;

  /**
   * Per-species vision capability for the perception subsystem.
   * `null` falls through to VisionModality's default. Flat 3-scalar record;
   * default JSON serialization handles it (no marshaller needed).
   */
  protected visionProfile: VisionProfile | null = null;

  /**
   * Per-species smell capability — minimal `acuity` scalar.
   * `null` for species with no notable smell (a rock, a vacuum-borne
   * construct). v1 has no consumer of the value beyond shape; future
   * smell-propagation work draws on it.
   */
  protected olfactoryProfile: OlfactoryProfile | null = null;
  /** What a living body of this kind smells of (OU of one kilogram). */
  protected smells: OdorTag[] = [];
  /** How far apart this kind is born, and any word's own curve. */
  protected palate: PalateProfile | null = null;

  /**
   * Per-species vital baselines + survivable bands (Vitals substrate).
   * `null` falls back to the engine universe-default biological
   * profile. Flat nested record; default JSON serialization handles it
   * (no marshaller, like `visionProfile`).
   */
  protected vitalProfile: VitalProfile | null = null;

  /**
   * Per-species casting-faculty profile (the magic substrate): three
   * banded attributes — `depth` (pool capacity), `serenity` (recovery
   * rate), `composure` (the mental-axis resist substrate, read live
   * against current reserve). `null` = the species has no casting
   * faculty (composure then reads the neutral default band). Flat
   * 3-band record; default JSON serialization handles it (the
   * `visionProfile` precedent). A casting species pairs this with
   * `innateMixins: ['CasterMixin']`. See docs/subsystems/magic.md.
   */
  protected facultyProfile: FacultyProfile | null = null;

  /**
   * ⭐ **The species' ABO allele frequencies** (blood build D2). A
   * frequency table over `A`/`B`/`O` a member's blood type is rolled from
   * (seeded on identity, never drawn). `null` = unauthored, and the
   * engine default is *one allele `O` at frequency 1* — every member is
   * `O` and compatible within its species. That is data, not a promise: a
   * wolf has blood and one type until an author says otherwise.
   *
   * ⚠ Spoiler 1, like `vitalProfile`: what a species' blood is like is
   * learned by testing it, not printed in a field guide. The frequencies
   * are pure fiction; the ABO PATTERN is the transferable clinical
   * judgment (D14).
   *
   * ⭐ **`system` (D3)** — an optional blood-system key this species shares
   * with others. Two bodies are ABO-comparable iff their systems match, so
   * authoring the same `system` on several species lets their members
   * cross-transfuse (a `hominid` cluster over dwarf/halfling/human), while
   * two members of species in different systems always react. Unauthored
   * (`undefined`) = the species is its own system (its own path), which is
   * the flat per-species behaviour every shipped species keeps.
   */
  protected bloodGroups: {
    alleles: Record<string, number>;
    system?: string;
  } | null = null;

  /**
   * The `name-bank` documents this species draws names from, by path
   * (`/species-and-names/name-banks/common`). The name suggester reads
   * them and unions the pools. See {@link NameBank}.
   */
  protected nameBanks: string[] = [];

  /**
   * Gated mixins this species **intrinsically confers** (activates) —
   * the *innate* leg of conferral, the mirror of `AugmentMixin.confers()`.
   * `getActiveMixins` / `collectAugmentConferralNames` union these names
   * with the actor's slot-augment conferrals, so a gated mixin is active
   * when composed AND (an augment confers it OR the species confers it).
   * A born-attuned species declares `['AetherMixin']`, giving attunement
   * with no implant — the same innate⊕acquired union the sensorium does
   * for bodyplan senses and `defaultModeFor` does for locomotion.
   *
   * **Scope**: this *activates a gated mixin already composed on the
   * shared `Creature`/`Avatar` class* — it cannot compose a new mixin
   * onto an instance (the compose-everything-gated vs. per-species-
   * subclass question is deferred; nothing needs it yet).
   *
   * Home is `Species`, not `BodyPlan` — a capability divergence among
   * species sharing a body plan.
   */
  protected innateMixins: string[] = [];

  /**
   * Whether members of this species are **sentient** — self-aware moral
   * persons whose killing is a lawful act with consequences, as opposed
   * to a beast whose culling is not. Distinct from `isAnimate` (a rock is
   * inanimate; a wolf is animate-but-not-sentient; a person is both).
   *
   * The load-bearing consumer is combat's three-case severity keying:
   * a non-sentient target is finished by the winning blow (the cull, no
   * consent/blame), a sentient target is only *defeated* by it (the
   * separate, interruptible two-stage coup + the attributed blame). See
   * `SpeciesApi.isSentient` and the combat subsystem doc.
   *
   * Defaults false — a species is a beast unless it declares otherwise.
   */
  protected sentient: boolean = false;

  /**
   * ⭐ Whether members of this species **sleep** (sleep N3, S12). Default
   * true; a construct's row says false. A body that does not sleep carries
   * no sleepiness and refuses `sleep` (*"You do not sleep."*); its time
   * away is out of time rather than a night. Read by `Vitals.doesSleep`.
   */
  protected sleeps: boolean = true;

  /**
   * ⭐ **How this kind sleeps** (organism-sleep D3, D21) — hours a day,
   * hours a bout, whether on its feet, how deeply, and the words of what
   * it beds down in. The code defaults are 8 · 8 · lying · `light`, and
   * `light` is an animal's depth: a person is `deep`, stated once on the
   * `hominid` kind row (D8). Each class's own values live on the abstract
   * kind rows (`/stuff/idea/species/kind/*`) that species rows extend. Read
   * through {@link getSleepHabit}.
   */
  protected sleepNeed: number = 8;
  protected sleepBout: number = 8;
  protected sleepsStanding: boolean = false;

  /**
   * ⭐ **Whether this kind has a mind, and what feeds it** (mind D2) — the
   * body states that slow its equanimity's recovery (`MIND_FEEDS`). `null`
   * (the class default) is *no mind*: a plant, a fungus, a colony. A row
   * writes a list (`kind/animal` states the six, and every animal and person
   * inherits it), `[]` (a mind with no body to feed it — the shade, a
   * construct before the construct build) or `none` (over an inherited
   * list — the bee, the silkworm). Read by `EquanimityMixin`; the person half
   * (the word, the break) is gated separately on {@link sentient}.
   */
  protected mind: readonly MindFeed[] | null = null;
  protected sleepDepth: SleepDepth = 'light';
  protected cover: string[] = [];
  /** Runtime cache of the habit built from the fields above. */
  private _sleepHabit: SleepHabit | null | undefined = undefined;

  /**
   * How far this species can be handled, and how far it slides back.
   * `null` — the default — means *not in the conversation*: a wolf.
   * See {@link HandlingRange}.
   */
  protected handlingRange: HandlingRange | null = null;

  /**
   * ⭐ How readily a member of this species does what it is ASKED —
   * `0..1`, `null` for a species nobody asks anything of.
   *
   * Read by the bond's `wouldComply`, multiplied by how well this
   * particular animal knows you. ⚠ It is a *ceiling on askability*, not
   * intelligence and not affection: a cat at `0.1` can be devoted to you
   * and still not come when called, which is the whole point — *the word
   * is for the dog, the door is for the cat.*
   */
  protected biddability: number | null = null;

  /**
   * The ways food reaches a member of this species. `null` — the default
   * — means the species does not feed in any modelled way (a wolf).
   * See {@link FEEDING_STYLES}.
   */
  protected feedingStyle: FeedingStyle[] | null = null;







  /**
   * What this species needs of a water (fishing D4). `null` — not in
   * any water: the cat, the pig, the collie. See {@link Habitat}.
   */
  protected habitat: Habitat | null = null;

  /** ⭐ What water a stage needs, where it differs from {@link habitat} (D21). */
  protected habitatByStage: Partial<Record<LifeStage, Habitat>> = {};

  /**
   * The species' **natural attacks** — its innate combat vocabulary
   * (bite / claw / tail…), each a `NaturalAttackSpec`
   * `{key, channel, reach?, massKg?, lengthM?}`. Multiple attacks rotate
   * deterministically by session beat in the combat engine; optional
   * hints ride the weapon-profile curves, hint-less attacks derive their
   * strike profile from `BodyPlan.baseMass` (neutral below
   * `combat.natural.largeBodyMassKg`, ogre-reach at/above — see
   * {@link NaturalAttack.deriveProfile}). Empty = the engine falls back
   * to the legacy single-attack `CombatantMixin.naturalAttackChannel`.
   * See docs/subsystems/combat-hooks.md § the species vocabulary and
   * docs/subsystems/race.md.
   */
  protected naturalAttacks: NaturalAttackSpec[] = [];

  /**
   * Gambit keys this species affords **bodily** (existing gambit kinds
   * only — a tailed species affords `sweep` without a hafted weapon).
   * Read by combat's eligibility gate, where a listed key short-circuits
   * only the two *equipment* gates (`affordedByForm` /
   * `affordedByShield`); the instrument gate still stands (satisfied by
   * a natural attack), and unknown keys are inert. See
   * docs/subsystems/combat-hooks.md § the species vocabulary.
   */
  protected affordedGambits: string[] = [];

  /**
   * ⭐ **Natural history is open; the combat profile is level 1.**
   *
   * The split is what a field guide would print versus what you learn
   * by meeting the thing. Diet, lifespan, circadian band, vision and
   * scent, how it reproduces, whether it is sentient — a naturalist
   * publishes all of that, and it is the education vertical's material.
   * What it *hits you with* and *how hard it is to put down* is the
   * other kind of knowledge.
   *
   * Level 1, so it is **collapsed, not forbidden**: a player who wants
   * to read up before a fight can, in one click, and a player who
   * would rather find out stays unspoiled by default.
   *
   * `spoilerName: 0` throughout — that a species HAS natural attacks
   * is not the secret, and a page of blank rows would tell a reader
   * nothing about what there is to learn.
   */
  /**
   * This species' typical adult **stature** in metres, overriding the
   * plan's {@link BodyPlan.baseStature}. `0` = inherit the plan.
   *
   * With mass it yields the ponderal index a garment is cut to
   * (`√(mass / stature)`), so it is the linear half of the fit
   * measurement rather than a cosmetic height.
   *
   * ⭐ Read the two together and the fiction falls out of the
   * arithmetic instead of being asserted: the gnome has the lowest
   * girth of anyone (*wiry*), the halfling carries near-human girth at
   * 60% of the height (*fond of a good meal*), and the dwarf is
   * third-shortest and fifth-heaviest (*stone-sturdy and stout*).
   */
  protected stature: number = 0;

  /**
   * ⭐ This kind's own word for a mode, read by a bystander (alpha-places
   * W9): `{ walk: slithers }` — *the adder slithers north.* A mode the
   * species does not name reads the mode's own verb (*walks*).
   */
  protected movementVerbs: Record<string, string> = {};

  static fieldMeta: FieldMeta = {
    // ── What a field guide prints ──
    binomial: { persistent: true },
    stature: { persistent: true, authorable: true },
    movementVerbs: { persistent: true, authorable: true },
    commonNames: { persistent: true },
    variants: { persistent: true },
    _bodyPlanPath: { persistent: true, ref: 'identity:constituent' },
    development: { persistent: true, authorable: true },
    kingdom: { persistent: true, ref: 'identity:constituent' },
    _defaultMaterialPath: { persistent: true, ref: 'identity:constituent' },
    lifecycleStates: { persistent: true },
    sexDeterminationSystem: { persistent: true },
    reproductiveMode: { persistent: true },
    thermalStrategy: { persistent: true, authorable: true },
    // ⚠ Rows have always authored these and the applier has always
    // written them — `authorable` gates the STUDIO schema, not YAML
    // hydration. Declaring it only makes the schema honest.
    lifespanMin: { persistent: true, authorable: true },
    lifespanMax: { persistent: true, authorable: true },
    // ⭐⭐ **Spoiler 1 — what you learn by MEETING it**, beside
    // `vitalProfile` and `facultyProfile`, and for the reason this whole
    // build is built on: *you find out a cat will not come when called
    // by calling it.* The game shows band words and never a figure —
    // `handlingPhrase()`, three bond sentences, no number anywhere —
    // and a wiki panel printing `biddability: 0.1` at level 0 would hand
    // back exactly the number the in-game surface refuses to show, so a
    // player reads the stat instead of the animal.
    // ⚠ `spoilerName: 0` because the FIELD is not the secret: that a
    // species has a biddability at all is ordinary natural history. The
    // value is what has to be earned.
    handlingRange: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
    biddability: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
    // ⭐ Level 0, unlike the two dials above: *cats eat from bowls and
    // birds from hoppers* is ordinary natural history, not something you
    // earn by keeping one. It is also the thing a would-be keeper most
    // needs to look up.
    feedingStyle: { persistent: true, authorable: true },
    adultMass: { persistent: true, authorable: true },
    ageCurve: { persistent: true, authorable: true },
    body: { persistent: true },
    moultEveryDays: { persistent: true, authorable: true },
    breeding: { persistent: true, authorable: true },
    phenology: { persistent: true, authorable: true },
    pays: { persistent: true, authorable: true },
    circadianBand: { persistent: true },
    diet: { persistent: true },
    visionProfile: { persistent: true },
    olfactoryProfile: { persistent: true },
    smells: { persistent: true },
    palate: { persistent: true },
    nameBanks: { persistent: true },
    sentient: { persistent: true },
    sleeps: { persistent: true },
    sleepNeed: { persistent: true, authorable: true },
    sleepBout: { persistent: true, authorable: true },
    sleepsStanding: { persistent: true, authorable: true },
    mind: { persistent: true, authorable: true },
    sleepDepth: { persistent: true, authorable: true },
    cover: { persistent: true, authorable: true },
    // ⭐ Level 0: natural history a player is MEANT to learn — the whole
    // pedagogy claim of the fishery is that where a species is found is
    // derivable from what it needs (fishing D4). The game shows the
    // limiter in words (*too warm for trout this month*) and never a
    // number, and a wiki panel printing the tolerances is the field
    // guide the angler is supposed to have read.
    habitat: { persistent: true, authorable: true },
    habitatByStage: { persistent: true, authorable: true },

    // ── What you learn by meeting it ──
    vitalProfile: { persistent: true, spoiler: 1, spoilerName: 0 },
    bloodGroups: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
    facultyProfile: { persistent: true, spoiler: 1, spoilerName: 0 },
    innateMixins: { persistent: true, spoiler: 1, spoilerName: 0 },
    naturalAttacks: {
      persistent: true,
      authorable: true,
      spoiler: 1,
      spoilerName: 0,
    },
    affordedGambits: {
      persistent: true,
      authorable: true,
      spoiler: 1,
      spoilerName: 0,
    },
  };
  // `shortDescription` / `longDescription` (the species' generic
  // appearance) come from VisibleMixin's own persistentFields. The
  // bespoke `defaultDescription` field was subsumed into
  // `longDescription` — Species now speaks the standard Visible
  // description interface instead of a one-off accessor.

  public getBinomial(): string { return this.binomial; }
  public setBinomial(value: string): void { this.binomial = value; }

  /**
   * Typical adult mass in kg — **the species' `adultMass`, else the plan's,
   * else 0**. The one accessor every reader goes through, so lineage can
   * later override on the individual without touching either layer.
   * ⭐ `adultMass` absorbed the old species `baseMass` (idea-rows D9): one
   * field for *what a grown one weighs*; `baseMass` is the body plan's word
   * for its shape's default.
   */
  public getBaseMass(): number {
    if (this.adultMass > 0) return this.adultMass;
    return this.getBodyPlan()?.getBaseMass() ?? 0;
  }

  /** This kind's own verb for `mode` (a short name), or `null` when it names none. */
  public movementVerbFor(mode: string): string | null {
    const verb = this.movementVerbs[mode];
    return typeof verb === 'string' && verb.trim() !== '' ? verb.trim() : null;
  }
  public setMovementVerbs(value: Record<string, string> | null): void {
    if (value === null || value === undefined) {
      this.movementVerbs = {};
      return;
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError(`Species.setMovementVerbs: must be a map of mode → verb, got ${JSON.stringify(value)}`);
    }
    for (const [mode, verb] of Object.entries(value)) {
      if (typeof verb !== 'string' || verb.trim() === '') {
        throw new TypeError(`Species.setMovementVerbs: '${mode}' must name a verb, got ${JSON.stringify(verb)}`);
      }
    }
    this.movementVerbs = { ...value };
  }

  /** Typical adult stature in metres — own, else the plan's, else 0. */
  public getStature(): number {
    if (this.stature > 0) return this.stature;
    return this.getBodyPlan()?.getBaseStature() ?? 0;
  }
  public setStature(value: number): void {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new RangeError(
        `Species.setStature: must be a finite, non-negative number, got ${value}`,
      );
    }
    this.stature = value;
  }

  /**
   * ⭐ The words a body of this species answers to (D8) — with a variant,
   * its form's words first, most specific first (stage, then sex), then the
   * species' own; less any word that belongs only to the OTHER sex (a
   * word authored under `variants.sex.<other>` and not the species' own or
   * this sex's). Without a variant, the species' own words. The first is
   * what the body is called.
   */
  public getCommonNames(variant?: BodyVariant): readonly string[] {
    if (!variant) return this.commonNames;
    const forms = this.formsOf(variant).reverse();
    const words = [...forms.flatMap((f) => f.commonNames ?? []), ...this.commonNames];
    const others = new Set<string>();
    // ⭐ A neutered body is not called what an entire one is (an ox is not
    // a bull): its sex form's own words go, unless the neutered form says them.
    const neutered = variant.neutered && variant.sex ? this.variants.neutered : undefined;
    if (neutered) {
      const kept = new Set([...(neutered.commonNames ?? []), ...Object.values(neutered.stage ?? {}).flatMap((f) => f?.commonNames ?? [])]);
      for (const w of this.variants.sex?.[variant.sex!]?.commonNames ?? []) if (!kept.has(w)) others.add(w);
    }
    // A body of no recorded sex excludes nothing (as the stamp never did).
    if (variant.sex) {
      for (const [sex, spec] of Object.entries(this.variants.sex ?? {})) {
        if (sex === variant.sex) continue;
        for (const w of spec.commonNames ?? []) if (!this.ownOrSexWord(w, variant.sex)) others.add(w);
      }
    }
    return [...new Set(words)].filter((w) => !others.has(w));
  }

  /** Is `w` one of the species' own words, or one of `sex`'s? */
  private ownOrSexWord(w: string, sex: string | null | undefined): boolean {
    if (this.commonNames.includes(w)) return true;
    return !!sex && (this.variants.sex?.[sex]?.commonNames ?? []).includes(w);
  }
  public setCommonNames(value: string[]): void { this.commonNames = value; }
  /** This species' forms (D8). */
  public getVariants(): SpeciesVariants { return this.variants; }

  /**
   * Name this species' forms. ⭐ Async (the `setModules` shape): every
   * module a form's body adds is ensured, so a variant's body can be built
   * on a read. A path naming no module throws (P3).
   */
  public async setVariants(value: SpeciesVariants | null): Promise<void> {
    const v = value ?? {};
    const forms = [
      ...Object.values(v.sex ?? {}),
      ...(v.neutered ? [v.neutered, ...Object.values(v.neutered.stage ?? {})] : []),
      ...Object.values(v.stage ?? {}),
    ] as VariantSpec[];
    await this.ensureDeltas(forms.map((f) => f.body));
    this.applyVariants(v);
  }

  /**
   * ⭐ Load what body deltas cite (D1, D3): every module they add, then
   * every material those modules' parts and outsides are made of, and every
   * material an integument override names — with this species as holder,
   * so a form's body never meets an unloaded tissue on a read.
   */
  private async ensureDeltas(deltas: readonly (BodyDelta | null | undefined)[]): Promise<void> {
    const catalogue = SpeciesApi.modules();
    const modulePaths = new Set(deltas.flatMap((d) => (d?.add ?? []).map((r) => r.module)));
    const modules = await Promise.all([...modulePaths].map((p) => catalogue.ensure(p)));
    const materials = new Set<string>();
    for (const m of modules) {
      for (const part of m.parts) for (const t of part.tissues) materials.add(t.tissue);
      for (const i of [m.integument, ...m.parts.map((p) => p.integument)]) {
        for (const layer of [i?.skin, i?.under, i?.coat]) if (layer) materials.add(layer.material);
      }
    }
    for (const d of deltas) {
      for (const i of Object.values(d?.integument ?? {})) {
        for (const layer of [i.skin, i.under, i.coat]) if (layer) materials.add(layer.material);
      }
    }
    const holder = this.getIdentityPath() ?? null;
    await Promise.all([...materials].map((p) => StuffApi.ensureConstituent(p, holder)));
  }

  /** Name this species' forms when the modules they add are already resident (a fixture; the setter above). */
  public applyVariants(value: SpeciesVariants | null): void {
    this.variants = value ?? {};
    this.bodies = { of: null, byKey: new Map() };
  }

  /**
   * The forms that apply to `variant`, least specific first: sex, the
   * neutered form (only on a body with a sex), the stage, then the neutered
   * form's own stage (a steer's adult is an ox).
   */
  private formsOf(variant: BodyVariant | undefined): VariantSpec[] {
    const out: VariantSpec[] = [];
    if (variant?.sex) {
      const s = this.variants.sex?.[variant.sex];
      if (s) out.push(s);
    }
    const neutered = variant?.neutered && variant.sex ? this.variants.neutered : undefined;
    if (neutered) out.push(neutered);
    if (variant?.stage) {
      const st = this.variants.stage?.[variant.stage];
      if (st) out.push(st);
      const ns = neutered?.stage?.[variant.stage];
      if (ns) out.push(ns);
    }
    return out;
  }

  public isSentient(): boolean { return this.sentient; }
  public setSentient(value: boolean): void { this.sentient = value; }
  /** @see sleeps */
  public doesSleep(): boolean { return this.sleeps; }
  public setSleeps(value: boolean): void { this.sleeps = value; this._sleepHabit = undefined; }

  /**
   * ⭐ How this kind sleeps — built once from the row (cached); `null`
   * when the species does not sleep.
   *
   * ⚠ A row whose bout is longer than its day's need (the cross-field rule
   * neither setter can see, since `extends:` may hand a row one half) is
   * REFUSED here: it reads as not sleeping and tells its author once, on
   * the diagnostics channel — never a throw on every later read of every
   * body of that kind (organism-sleep finalize). Shipped rows are pinned
   * by `SleepHabit.rows.test`.
   */
  public getSleepHabit(): SleepHabit | null {
    if (this._sleepHabit === undefined) {
      if (this.sleeps && !(this.sleepBout <= this.sleepNeed)) {
        this.reportBadSleepRow();
        this._sleepHabit = null;
      } else {
        this._sleepHabit = this.sleeps
          ? new SleepHabit({
              needH: this.sleepNeed,
              boutH: this.sleepBout,
              standing: this.sleepsStanding,
              depth: this.sleepDepth,
              cover: this.cover,
              band: this.circadianBand,
            })
          : null;
      }
    }
    return this._sleepHabit;
  }

  /** The author's line for a sleep row no body can live (once per cache build). */
  private reportBadSleepRow(): void {
    const path = this.getTemplatePath() ?? String(this.stuffId);
    import('../../../api/diagnostics').then(({ DiagnosticApi }) =>
      DiagnosticApi.record({
        path,
        severity: 'error',
        message:
          `${path}: sleepBout ${this.sleepBout} is longer than sleepNeed ${this.sleepNeed} — a bout is at most ` +
          `the hours a day the kind needs; the kind does not sleep until the row is fixed.`,
      }),
    ).catch(() => {
      // @quiet a diagnostic that cannot be written must not take down the species it describes
    });
  }
  /** @see sleepNeed — hours a day, above 0 and under 24. */
  public setSleepNeed(value: number): void {
    if (typeof value !== 'number' || !(value > 0 && value < 24)) throw new Error(`sleepNeed: ${String(value)} — hours a day, above 0 and under 24`);
    this.sleepNeed = value;
    this._sleepHabit = undefined;
  }
  /** @see sleepNeed — hours a bout, above 0. */
  public setSleepBout(value: number): void {
    if (typeof value !== 'number' || !(value > 0 && value < 24)) throw new Error(`sleepBout: ${String(value)} — hours, above 0 and under 24`);
    this.sleepBout = value;
    this._sleepHabit = undefined;
  }
  /** @see mind — does this kind have a mind at all? */
  public hasMind(): boolean { return this.mind !== null; }
  /** @see mind — the body states that feed it (empty for no mind). */
  public getMindFeeds(): readonly MindFeed[] { return this.mind ?? []; }
  /**
   * @see mind — a list of feed words, `[]`, or `none` (no mind, over an
   * inherited list). Throws on an unknown word (P3: a typo is a row error,
   * never a silently mindless kind).
   */
  public setMind(value: readonly string[] | 'none' | null): void {
    if (value === null || value === 'none') {
      this.mind = null;
      return;
    }
    if (!Array.isArray(value)) {
      throw new Error(`Species.setMind: expected a list of feeds, [] or 'none', got ${JSON.stringify(value)}`);
    }
    for (const w of value) {
      if (!(MIND_FEEDS as readonly string[]).includes(w)) {
        throw new Error(`Species.setMind: unknown feed '${String(w)}' (one of ${MIND_FEEDS.join(', ')})`);
      }
    }
    this.mind = Object.freeze([...value]) as readonly MindFeed[];
  }
  /** @see sleepNeed */
  public setSleepsStanding(value: boolean): void { this.sleepsStanding = value === true; this._sleepHabit = undefined; }
  /** @see sleepNeed — `light` or `deep`; a typo throws. */
  public setSleepDepth(value: string): void {
    if (!(SLEEP_DEPTHS as readonly string[]).includes(value)) throw new Error(`sleepDepth: '${value}' — a sleeper is \`light\` or \`deep\``);
    this.sleepDepth = value as SleepDepth;
    this._sleepHabit = undefined;
  }
  /** @see sleepNeed — the words of what this kind beds down in. */
  public setCover(value: string[]): void {
    if (!Array.isArray(value) || value.some((w) => typeof w !== 'string' || w === '')) throw new Error(`cover: expected a list of words, got ${JSON.stringify(value)}`);
    this.cover = [...value];
    this._sleepHabit = undefined;
  }




  /**
   * ⭐⭐ **The body of one of these** (organism-biology D1, S2) — the
   * plan's modules with this species' adjustments applied. Every anatomy
   * question is asked of it: which parts, what tissues as shares of the
   * whole (butchery's read), what is interior, which senses.
   *
   * With a variant (W2), its forms' body deltas apply — a calf's big head,
   * a cow's udder — memoized per sex and stage; with none, or a form that
   * changes no body, the plan's own body. `null` for a species with no
   * resolvable plan.
   */
  public bodyFor(variant?: BodyVariant): Body | null {
    const plan = this.planFor(variant?.stage ?? null);
    if (!plan) return null;
    const base = plan.getBody();
    const deltas = [this.body, ...this.formsOf(variant).map((f) => f.body)].filter((d): d is BodyDelta => !!d);
    if (deltas.length === 0) return base;
    // ⭐ Memoized against the DEFAULT plan's body (a module change resets
    // it); a stage on its own plan carries that plan in its key.
    const home = this.getBodyPlan()?.getBody() ?? base;
    if (this.bodies.of !== home) this.bodies = { of: home, byKey: new Map() };
    const key = `${plan.getTemplatePath() ?? ''}|${variant?.sex ?? ''}|${variant?.stage ?? ''}|${variant?.neutered && variant.sex ? 'n' : ''}`;
    let body = this.bodies.byKey.get(key);
    if (!body) {
      body = plan.bodyWith(deltas);
      this.bodies.byKey.set(key, body);
    }
    return body;
  }

  /**
   * ⭐⭐ **Dress a carcass out: what this species gives, at this weight,
   * in this condition.**
   *
   * The one place the arithmetic lives, and the reason the stockyard and
   * the kitchen cannot disagree about it any more — there used to be two
   * butcher verbs with two yield models, one reading a hardcoded table of
   * five fractions and one reading this field's counts, and an animal
   * gave different things depending on which you typed.
   *
   * Per line: `kg = liveKg × fraction × finish`, where `finish` is
   * {@link finishFactor} of the body's condition for a `conditioned` line
   * (the default) and 1 for one that is not (a hide, a skeleton). `units`
   * is how many pieces that mass arrives in, so each piece is `kg/units`.
   * A line with no `fraction` passes through as a count with no mass.
   *
   * ⚠ **It does not apply the butcher's skill**, deliberately: skill is
   * the hand, not the animal, and it belongs where the band is read. The
   * floor of one piece belongs there too.
   */
  public dressOut(args: {
    liveKg: number;
    fleshPct?: number;
    /** ⭐ The lines the body gave (D5) — its materials' rows, with their claims. */
    lines: readonly DressLine[];
    /** The body they came off, and the parts still on it. */
    body: Body;
    present?: (partKey: string) => boolean;
  }): DressedLine[] {
    const liveKg = Number.isFinite(args.liveKg) ? Math.max(0, args.liveKg) : 0;
    const finish = finishFactor(
      Number.isFinite(args.fleshPct ?? NaN) ? (args.fleshPct as number) : 55,
    );
    const out: DressedLine[] = [];
    for (const line of args.lines) {
      // ⭐⭐⭐ A line's share DERIVES from what it claims, over the parts
      // still on the body — never authored, never a second copy of a fact
      // the body already states.
      const share = line.claims.reduce((a, t) => a + args.body.tissueShareAmong(t, args.present), 0);
      const kg = liveKg * share * (line.conditioned ? finish : 1) + (line.coatKg ?? 0);
      // ⭐ Below five grams the line yields NOTHING — there is nothing
      // worth taking. (A crab's meat is grams; a gram of suet is not.) A
      // coat is kept at any weight: a fistful of down is a fistful.
      if (!(kg >= 0.005) && !((line.coatKg ?? 0) > 0)) continue;
      const byPortion = line.portionKg && line.portionKg > 0 ? Math.round(kg / line.portionKg) : 0;
      const units = Math.max(1, line.parts, byPortion);
      out.push({
        cut: line.row,
        units,
        // A piece that weighs anything weighs at least a gram.
        kgEach: Math.max(0.001, Math.round((kg / units) * 100) / 100),
        tissues: line.claims,
      });
    }
    return out;
  }

  /** See {@link Habitat}. `null` — the species lives in no water. */
  public getHabitat(): Habitat | null {
    return this.habitat;
  }

  /**
   * ⭐ How well `habitat` lives with `value` of one water parameter, 0..1
   * — the one tolerance curve, for a reader that has picked the habitat
   * (a body's own stage, underwater D21). `1` where it authors none.
   */
  public toleranceIn(habitat: Habitat | null, word: WaterParameter, value: number): number {
    const tol = habitat?.tolerances[word];
    return tol ? Species.toleranceFactor(value, tol) : 1;
  }

  public getHabitatByStage(): Partial<Record<LifeStage, Habitat>> {
    return { ...this.habitatByStage };
  }

  public setHabitatByStage(value: Partial<Record<LifeStage, Habitat>> | null): void {
    const out: Partial<Record<LifeStage, Habitat>> = {};
    for (const [stage, h] of Object.entries(value ?? {})) {
      if (!(LIFE_STAGES as readonly string[]).includes(stage)) {
        throw new TypeError(`Species.setHabitatByStage: '${stage}' is not a life stage`);
      }
      if (h) out[stage as LifeStage] = h;
    }
    this.habitatByStage = out;
  }

  /**
   * Declare the habitat. ⚠ Refuses an unknown parameter word or role
   * rather than dropping it, for `setFeedingStyle`'s reason: a typo'd
   * tolerance would read as "this species does not care about that",
   * which is indistinguishable from a deliberate omission and would be
   * found only by a fish thriving in water that should kill it.
   */
  public setHabitat(value: Habitat | null): void {
    if (!value) {
      this.habitat = null;
      return;
    }
    if (value.feedsAt !== undefined && !(WATER_LAYERS as readonly string[]).includes(value.feedsAt)) {
      throw new Error(
        `Species.setHabitat: '${String(value.feedsAt)}' is not a water ` +
          `layer. One of: ${WATER_LAYERS.join(', ')}.`,
      );
    }
    if (!(HABITAT_ROLES as readonly string[]).includes(value.role)) {
      throw new Error(
        `Species.setHabitat: '${String(value.role)}' is not a habitat ` +
          `role. One of: ${HABITAT_ROLES.join(', ')}.`,
      );
    }
    const tolerances: Partial<Record<WaterParameter, Tolerance>> = {};
    for (const [word, tol] of Object.entries(value.tolerances ?? {})) {
      if (!(WATER_PARAMETERS as readonly string[]).includes(word)) {
        throw new Error(
          `Species.setHabitat: '${word}' is not a water parameter. ` +
            `One of: ${WATER_PARAMETERS.join(', ')}.`,
        );
      }
      if (!tol) continue;
      tolerances[word as WaterParameter] = {
        ...(tol.min !== undefined ? { min: tol.min } : {}),
        ...(tol.max !== undefined ? { max: tol.max } : {}),
        ...(tol.margin !== undefined ? { margin: Math.max(0, tol.margin) } : {}),
      };
    }
    this.habitat = {
      tolerances,
      ...(value.seasons ? { seasons: [...value.seasons] } : {}),
      role: value.role,
      abundance: Math.max(0, Number(value.abundance) || 0),
      fightRating: Math.max(0, Math.min(1, Number(value.fightRating) || 0)),
      ...(value.feedsAt !== undefined ? { feedsAt: value.feedsAt } : {}),
    };
  }

  /**
   * ⭐ How well this species fits a water — **the one law every RGO
   * shares** (fishing D22): each authored tolerance is a factor in
   * `0..1`, the season is `0/1`, and the fit is the MINIMUM of them —
   * Liebig's law, the rule husbandry already takes over water, light
   * and root. The minimum is what lets the read NAME the limiter (*too
   * warm for trout this month*), which is the whole pedagogy of the
   * field and of the tank; a product cannot say which factor and a mean
   * hides it. Interactions live in the derivation of the STATE (warm
   * water holds less oxygen), never in the combining rule.
   *
   * A `null` habitat is fit `0` — not in any water. An unauthored
   * parameter is factor `1`. `season` omitted ⇒ the season is not
   * checked.
   */
  public fitIn(state: WaterState, season?: Season): HabitatFit {
    const habitat = this.habitat;
    if (!habitat) return { fit: 0, limiting: null };
    let fit = 1;
    let limiting: HabitatFit['limiting'] = null;
    if (season && habitat.seasons && !habitat.seasons.includes(season)) {
      return { fit: 0, limiting: 'season' };
    }
    for (const word of WATER_PARAMETERS) {
      const tol = habitat.tolerances[word];
      if (!tol) continue;
      const f = Species.toleranceFactor(state[word], tol);
      if (f < fit) {
        fit = f;
        limiting = word;
      }
    }
    return { fit, limiting };
  }

  /** `1` inside the band, linear to `0` across the margin beyond it. */
  private static toleranceFactor(x: number, tol: Tolerance): number {
    if (!Number.isFinite(x)) return 1;
    const margin = tol.margin ?? 0;
    let over = 0;
    if (tol.min !== undefined && x < tol.min) over = tol.min - x;
    else if (tol.max !== undefined && x > tol.max) over = x - tol.max;
    if (over <= 0) return 1;
    if (margin <= 0) return 0;
    return Math.max(0, 1 - over / margin);
  }

  public getBodyPlan(): BodyPlan | null {
    if (!this._bodyPlanPath) return null;
    return StuffApi.findByTemplatePath<BodyPlan>(this._bodyPlanPath) ?? null;
  }

  /**
   * ⭐ The plan a body at `stage` is built on (D10): the stage's own, where
   * its development names one, else the species' plan. A frog's tadpole is
   * not the frog's plan with a tail; it is the tadpole's.
   */
  public planFor(stage: LifeStage | null): BodyPlan | null {
    const own = stage ? this.development[stage]?.plan : undefined;
    if (own) return StuffApi.findByTemplatePath<BodyPlan>(own) ?? this.getBodyPlan();
    return this.getBodyPlan();
  }

  /** This species' development (D10). */
  public getDevelopment(): Partial<Record<LifeStage, DevelopmentStage>> { return { ...this.development }; }
  /**
   * Name the development. ⭐ Async: every stage's plan is ensured, with
   * this species as holder, so a body at any stage builds on a read. A
   * stage that is not a life stage, or a plan path that names no plan,
   * throws (P3).
   */
  public async setDevelopment(value: Partial<Record<LifeStage, DevelopmentStage>> | null): Promise<void> {
    const out: Partial<Record<LifeStage, DevelopmentStage>> = {};
    for (const [stage, d] of Object.entries(value ?? {})) {
      if (!(LIFE_STAGES as readonly string[]).includes(stage)) throw new TypeError(`Species.setDevelopment: '${stage}' is not a life stage`);
      if (!d || typeof d.plan !== 'string' || d.plan === '') throw new TypeError(`Species.setDevelopment: '${stage}' names no plan`);
      out[stage as LifeStage] = { plan: d.plan, ...(typeof d.massFactor === 'number' && d.massFactor > 0 ? { massFactor: d.massFactor } : {}) };
    }
    const holder = this.getIdentityPath() ?? null;
    await Promise.all(Object.values(out).map((d) => StuffApi.ensureConstituent(d!.plan, holder)));
    this.applyDevelopment(out);
  }
  /** Name the development when its plans are already resident (a fixture; the setter above). */
  public applyDevelopment(value: Partial<Record<LifeStage, DevelopmentStage>> | null): void {
    this.development = { ...(value ?? {}) };
    this.bodies = { of: null, byKey: new Map() };
  }

  public setBodyPlan(value: BodyPlan | null): void {
    this._bodyPlanPath = value?.getTemplatePath() ?? null;
  }

  /**
   * The body-plan template path, without resolving the BodyPlan
   * instance. Useful for callers that key off the path directly
   * (e.g. `Wearable.fitsSlot` looking up `slotClaims[bodyPlanPath]`)
   * — saves the path-resolution round-trip when the BodyPlan
   * Stuff itself isn't needed.
   */
  public getBodyPlanPath(): string | null {
    return this._bodyPlanPath;
  }

  /** The kingdom Clade's template path, without resolving it. */
  public getKingdomPath(): string | null {
    return this.kingdom;
  }

  /**
   * ⭐ This species' kingdom Clade — the one its family kind states (D8), or
   * `null` when the path is unset or its row is not resident. A typed check,
   * never a probe: anything at the path that is not a `Clade` is no kingdom.
   */
  public getKingdom(): Clade | null {
    if (!this.kingdom) return null;
    const found = StuffApi.findByTemplatePath<Stuff>(this.kingdom);
    return found instanceof Clade ? found : null;
  }

  public setKingdom(value: string | null): void {
    this.kingdom = value && value.length > 0 ? value : null;
  }

  public getThermalStrategy(): 'endotherm' | 'ectotherm' {
    return this.thermalStrategy;
  }
  public setThermalStrategy(value: 'endotherm' | 'ectotherm'): void {
    if (value !== 'endotherm' && value !== 'ectotherm') {
      throw new RangeError(
        `Species.setThermalStrategy: expected 'endotherm' | 'ectotherm', ` +
          `got ${String(value)}`,
      );
    }
    this.thermalStrategy = value;
  }

  public getDefaultMaterial(): Material | null {
    if (!this._defaultMaterialPath) return null;
    // A constituent of the species (load-on-use D2 a) — cold is loud.
    return MaterialApi.materials().need(this._defaultMaterialPath);
  }

  /** Material template path (no resolution) — mirrors `getBodyPlanPath`. */
  public getDefaultMaterialPath(): string | null {
    return this._defaultMaterialPath;
  }

  public setDefaultMaterial(value: Material | null): void {
    this._defaultMaterialPath = value?.getTemplatePath() ?? null;
  }

  public getLifecycleStates(): readonly string[] { return this.lifecycleStates; }
  public setLifecycleStates(value: string[]): void {
    this.lifecycleStates = value;
  }

  public getSexDeterminationSystem(): string {
    return this.sexDeterminationSystem;
  }
  public setSexDeterminationSystem(value: string): void {
    this.sexDeterminationSystem = value;
  }

  public getReproductiveMode(): string { return this.reproductiveMode; }
  public setReproductiveMode(value: string): void {
    this.reproductiveMode = value;
  }

  /** How often a body of this species moults, game-days; 0 = never (D7). */
  public getMoultEveryDays(): number { return this.moultEveryDays; }
  public setMoultEveryDays(value: number): void {
    this.moultEveryDays = Number.isFinite(value) && value > 0 ? value : 0;
  }

  /** How this species' body differs from its plan (D1), or `null`. */
  public getBodyDelta(): BodyDelta | null { return this.body; }

  /**
   * Name how this species' body differs from its plan. Async (the
   * `setModules` shape): every module it adds is ensured, so its body can
   * be built on a read; a path naming no module throws (P3).
   */
  public async setBody(value: BodyDelta | null): Promise<void> {
    await this.ensureDeltas([value]);
    this.applyBody(value);
  }

  /** Name how this species' body differs when the modules it adds are already resident (a fixture; the setter above). */
  public applyBody(value: BodyDelta | null): void {
    this.body = value ?? null;
    this.bodies = { of: null, byKey: new Map() };
  }

  public getBreeding(): BreedingSpec | null { return this.breeding; }

  /** What pays for this body past the square-cube limits (D12). */
  public getPays(): readonly { limit: string; by: string }[] { return this.pays; }
  public setPays(value: { limit: string; by: string }[] | null): void {
    this.pays = (value ?? []).filter((p) => p && typeof p.limit === 'string' && typeof p.by === 'string');
  }

  /** The species' schedule of conditions (D9). */
  public getPhenology(): readonly PhenologyEntry[] { return this.phenology; }
  /**
   * Name the schedule. ⭐ Async (the `setVariants` shape): every condition
   * it names is ensured, so a schedule naming no row throws at hydration
   * (P3) rather than going silently inert.
   */
  public async setPhenology(value: PhenologyEntry[] | null): Promise<void> {
    const entries = (value ?? []).filter((e) => e && typeof e.condition === 'string' && e.trigger && typeof e.trigger === 'object');
    await Promise.all(entries.map((e) => ConditionApi.conditions().ensure(e.condition)));
    this.applyPhenology(entries);
  }
  /** Name the schedule when its condition rows are already resident (a fixture; the setter above). */
  public applyPhenology(value: PhenologyEntry[] | null): void {
    this.phenology = [...(value ?? [])];
  }
  public setBreeding(value: BreedingSpec | null): void {
    this.breeding = value ?? null;
  }

  public getAdultMass(): number { return this.adultMass; }
  public setAdultMass(value: number): void {
    this.adultMass = Number.isFinite(value) && value > 0 ? value : 0;
  }

  /**
   * ⭐ **Kilograms of dry matter one adult eats a game day** (cover build
   * D9): `0.1 × adultMass^0.75` — the metabolic-weight rule every feeding
   * standard reduces to. A 600 kg cow eats about twelve, a 60 kg ewe
   * about two and a quarter, a 2 kg hen a sixth of a kilo. A fact about a
   * body's SIZE, so no row authors it; `0` for a species with no mass.
   * Given an age, the size is the body's at that age ({@link massAt}).
   */
  public dryMatterIntakeKgPerDay(ageDays?: number): number {
    // ⭐ A calf is not a cow: with an age, the body's mass at that age.
    const m = ageDays === undefined ? this.adultMass : this.massAt(ageDays);
    return m > 0 ? 0.1 * Math.pow(m, 0.75) : 0;
  }

  /**
   * ⭐ What one of these weighs at `ageDays` — the adult mass (times the
   * form's `massFactor`: a bull outweighs a cow) walked back down the
   * growth curve, or `0` when the species does not say.
   *
   * ⭐⭐ **Von Bertalanffy** (organism-biology D8): `W∞ (1 − b·e^(−kt))³`,
   * the curve that falls out of a body that builds tissue in proportion to
   * its surface and burns it in proportion to its mass. It is fast while
   * young and slows toward its asymptote — so a half-grown animal is
   * heavier than the old straight line said, and the last stretch to full
   * size is slow. Nothing new is authored: `b` puts birth at
   * {@link BIRTH_MASS_FRACTION}, `k` comes from `matureAt`, and the curve
   * is normalized to reach the adult mass exactly at `matureAt` and stay
   * there — **an adult weighs what its row says**. With no curve authored
   * the species does not age, so the adult mass stands.
   */
  public massAt(ageDays: number, variant?: BodyVariant): number {
    let adult = this.adultMass;
    // ⭐ A stage on its own plan weighs its share of the curve (D10): a
    // tadpole is not a frog's mass with a tail.
    const stageFactor = variant?.stage ? this.development[variant.stage]?.massFactor : undefined;
    if (typeof stageFactor === 'number' && stageFactor > 0) adult *= stageFactor;
    for (const f of this.formsOf(variant)) if (typeof f.massFactor === 'number' && f.massFactor > 0) adult *= f.massFactor;
    if (adult <= 0) return 0;
    const curve = this.ageCurve;
    if (!curve || curve.matureAt <= 0) return adult;
    if (ageDays >= curve.matureAt) return adult;
    const t = Math.max(0, ageDays);
    const k = GROWTH_K_T / curve.matureAt;
    const raw = (x: number): number => Math.pow(1 - GROWTH_B * Math.exp(-k * x), 3);
    return adult * (raw(t) / raw(curve.matureAt));
  }

  public getAgeCurve(): AgeCurveSpec | null { return this.ageCurve; }
  public setAgeCurve(value: AgeCurveSpec | null): void {
    this.ageCurve = value ?? null;
  }

  /**
   * The life stage an animal of `ageDays` has reached — ⭐ derived, and
   * `null` for a species with no curve, which reads as *unmodelled* and
   * never as *newborn*.
   */
  public lifeStageAt(ageDays: number): LifeStage | null {
    const curve = this.ageCurve;
    if (!curve) return null;
    if (ageDays < curve.weanedAt) return 'newborn';
    if (ageDays < curve.matureAt) return 'juvenile';
    if (ageDays < curve.agedAt) return 'adult';
    if (ageDays < curve.senescentAt) return 'aged';
    return 'senescent';
  }

  /** See {@link HandlingRange}. `null` — the species does not participate. */
  public getHandlingRange(variant?: BodyVariant): HandlingRange | null {
    for (const f of this.formsOf(variant).reverse()) if (f.handlingRange) return f.handlingRange;
    return this.handlingRange;
  }

  /**
   * Declare the handling range. ⚠ Clamped into `0..1` and ordered, so a
   * transposed or out-of-range authoring cannot produce a range that
   * silently never applies.
   */
  public setHandlingRange(value: HandlingRange | null): void {
    if (!value) {
      this.handlingRange = null;
      return;
    }
    const lo = Math.max(0, Math.min(1, value.floor));
    const hi = Math.max(0, Math.min(1, value.ceiling));
    this.handlingRange = { floor: Math.min(lo, hi), ceiling: Math.max(lo, hi) };
  }

  /** How readily this species does what it is asked, `0..1`, else `null`. */
  public getBiddability(variant?: BodyVariant): number | null {
    for (const f of this.formsOf(variant).reverse()) if (typeof f.biddability === 'number') return f.biddability;
    return this.biddability;
  }

  /** Declare biddability; clamped into `0..1`. */
  public setBiddability(value: number | null): void {
    this.biddability = value === null ? null : Math.max(0, Math.min(1, value));
  }

  /** The ways food reaches this animal, or `null`. See {@link FEEDING_STYLES}. */
  public getFeedingStyles(): readonly FeedingStyle[] | null {
    return this.feedingStyle;
  }

  /** Whether this species feeds by `style`. `false` for a silent species. */
  public feedsBy(style: FeedingStyle): boolean {
    return this.feedingStyle?.includes(style) ?? false;
  }

  /**
   * Declare the feeding rungs. ⚠ Refuses an unknown word rather than
   * silently dropping it: a typo'd rung would read as "this animal does
   * not eat that way", which is indistinguishable from a deliberate
   * omission and would be found only by an animal quietly starving.
   */
  public setFeedingStyle(value: FeedingStyle[] | null): void {
    if (value === null) {
      this.feedingStyle = null;
      return;
    }
    for (const style of value) {
      if (!(FEEDING_STYLES as readonly string[]).includes(style)) {
        throw new Error(
          `Species.setFeedingStyle: '${String(style)}' is not a feeding ` +
            `style. One of: ${FEEDING_STYLES.join(', ')}.`,
        );
      }
    }
    this.feedingStyle = [...value];
  }

  public getLifespanMin(): number { return this.lifespanMin; }
  public setLifespanMin(value: number): void { this.lifespanMin = value; }

  public getLifespanMax(): number { return this.lifespanMax; }
  public setLifespanMax(value: number): void { this.lifespanMax = value; }

  public getCircadianBand(): string { return this.circadianBand; }
  public setCircadianBand(value: string): void { this.circadianBand = value; this._sleepHabit = undefined; }

  public getDiet(): string | null { return this.diet; }
  public setDiet(value: string | null): void { this.diet = value; }

  /**
   * ⭐ A profile that authors no `bandShift` shifts by nothing (the
   * underwater browser walk: two shipped rows omitted it, a shift by
   * `undefined` made an undefined light band, and a creature of either
   * kind seeing anything in daylight crashed the server). Read-side, so
   * every stored row is covered.
   */
  public getVisionProfile(): VisionProfile | null {
    const v = this.visionProfile;
    if (v === null) return null;
    return Number.isFinite(v.bandShift) ? v : { ...v, bandShift: 0 };
  }
  public setVisionProfile(value: VisionProfile | null): void {
    this.visionProfile = value;
  }

  public getOlfactoryProfile(): OlfactoryProfile | null {
    return this.olfactoryProfile;
  }
  public setOlfactoryProfile(value: OlfactoryProfile | null): void {
    if (value !== null) {
      if (typeof value !== 'object') {
        throw new TypeError(
          'Species.setOlfactoryProfile: must be null or a profile object',
        );
      }
      if (
        !(OLFACTORY_ACUITY_VALUES as readonly string[]).includes(value.acuity)
      ) {
        throw new TypeError(
          `Species.setOlfactoryProfile: acuity must be one of ` +
            `${OLFACTORY_ACUITY_VALUES.join(', ')}, got '${String(value.acuity)}'`,
        );
      }
    }
    this.olfactoryProfile = value;
  }

  /** This kind's reach over its people's palates, or `null` for the defaults. */
  public getPalate(): PalateProfile | null {
    return this.palate;
  }

  public getSmells(): readonly OdorTag[] {
    return this.smells;
  }

  /** Loads each word's row, so a species naming a word nobody ships fails here. */
  public async setSmells(value: readonly OdorTag[]): Promise<void> {
    this.smells = await PerceptionApi.aromas().resolveOdorTags(value, 'Species.smells');
  }

  public getVitalProfile(): VitalProfile | null {
    return this.vitalProfile;
  }

  /** The ABO allele frequency table, or `null` (unauthored → the engine
   * default single-allele `O` species). See {@link bloodGroups}. */
  public getBloodGroups(): {
    alleles: Record<string, number>;
    system?: string;
  } | null {
    return this.bloodGroups;
  }
  public setBloodGroups(
    value: { alleles: Record<string, number>; system?: string } | null,
  ): void {
    this.bloodGroups = value;
  }
  public setVitalProfile(value: VitalProfile | null): void {
    if (value !== null) {
      if (typeof value !== 'object') {
        throw new TypeError(
          'Species.setVitalProfile: must be null or a profile object',
        );
      }
      for (const [sign, band] of Object.entries(value)) {
        if (
          !band ||
          typeof band !== 'object' ||
          typeof (band as VitalBand).baseline !== 'number' ||
          typeof (band as VitalBand).survivableMin !== 'number' ||
          typeof (band as VitalBand).survivableMax !== 'number'
        ) {
          throw new TypeError(
            `Species.setVitalProfile: band '${sign}' must have numeric ` +
              `baseline / survivableMin / survivableMax`,
          );
        }
      }
    }
    this.vitalProfile = value;
  }

  public getFacultyProfile(): FacultyProfile | null {
    return this.facultyProfile;
  }
  public setFacultyProfile(value: FacultyProfile | null): void {
    // Per-field invariant: Faculty.validateProfile throws on bad bands.
    this.facultyProfile = Faculty.validateProfile(value);
  }

  public getNameBanks(): readonly string[] { return this.nameBanks; }
  public setNameBanks(value: string[]): void {
    if (!Array.isArray(value) || value.some((p) => typeof p !== 'string' || !p.startsWith('/'))) {
      throw new TypeError('Species.setNameBanks: must be a list of name-bank document paths');
    }
    this.nameBanks = value;
  }

  public getInnateMixins(): readonly string[] { return this.innateMixins; }
  public setInnateMixins(value: string[]): void {
    if (!Array.isArray(value)) {
      throw new TypeError('Species.setInnateMixins: must be a string array');
    }
    // Per-field invariant: dedup + drop empties (authored data may
    // carry duplicates or stray whitespace-only entries).
    const cleaned = value
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter((s) => s.length > 0);
    this.innateMixins = [...new Set(cleaned)];
  }

  public getNaturalAttacks(): readonly NaturalAttackSpec[] {
    return this.naturalAttacks;
  }
  public setNaturalAttacks(value: NaturalAttackSpec[]): void {
    // Per-field invariant: NaturalAttack.validateSpecs throws on a
    // malformed list (the Faculty.validateProfile precedent).
    this.naturalAttacks = NaturalAttack.validateSpecs(value);
  }

  public getAffordedGambits(): readonly string[] {
    return this.affordedGambits;
  }
  public setAffordedGambits(value: string[]): void {
    if (!Array.isArray(value)) {
      throw new TypeError('Species.setAffordedGambits: must be a string array');
    }
    // Per-field invariant: dedup + drop empties (unknown keys are inert
    // by design — no gambit-roster coupling here).
    const cleaned = value
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter((s) => s.length > 0);
    this.affordedGambits = [...new Set(cleaned)];
  }

  /**
   * Suggest a fantasy name for a new member of this species. Resolves
   * the species' `nameBanks` → the referenced {@link NameBank}
   * pools, then phonetically *riffs* on the player's real given name
   * (when provided) by preferring a bank given-name sharing its first
   * letter — so the suggestion feels personally theirs while reading as
   * the species. Surname is drawn from the bank pool. Always returns a
   * given name when the bank is non-empty, so intake is never blocked.
   *
   * `realName` is the player's real (Google) given name; pass undefined
   * for additional characters (draws straight from the bank).
   */
  public async suggestName(realName?: string): Promise<SuggestedName> {
    const pools = await SpeciesApi.resolveNamePools(this.nameBanks);
    const given = pickGiven(pools.given, realName);
    const surname = pick(pools.surname);
    const out: SuggestedName = { name: given };
    if (surname) out.surname = surname;
    return out;
  }

  /**
   * Re-roll a fresh suggestion with no real-name bias (the player asked
   * for another option, or it's an additional character).
   */
  public async rerollName(): Promise<SuggestedName> {
    const pools = await SpeciesApi.resolveNamePools(this.nameBanks);
    const given = pickGiven(pools.given, undefined);
    const surname = pick(pools.surname);
    const out: SuggestedName = { name: given };
    if (surname) out.surname = surname;
    return out;
  }
}
