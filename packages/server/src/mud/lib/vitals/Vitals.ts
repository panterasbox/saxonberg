/**
 * VitalsMixin — the body's biological state: vital signs as real-units
 * Quantities, the derived health readouts, and (added in later phases)
 * the active-condition collection and anatomy deltas.
 *
 * Composes onto a living biological body — every `Creature` (and so
 * every `Character` / `Avatar`). The load-bearing decision: **there is
 * no stored health scalar.** "How hurt am I" is *derived* on every call
 * from the substrate (blood volume + vital signs, later + trauma +
 * reserves); the accessible band is a rendered view, never the source
 * of truth.
 *
 * What this is NOT for:
 * - NOT agent-state. Agency (commands, perception, movement) is gated
 *   separately on `Character`. A corpse / unconscious / anesthetized
 *   body has full vitals and reduced agency — no special-casing.
 * - NOT a stored hitpoint scalar. The readouts compute every call and
 *   are never persisted/cached (the `getSpecies` HMR discipline).
 * - NOT a condition-content catalog. Afflictions are authored Idea
 *   templates; trauma behavior is a static table.
 * - NOT the death driver. This build ships only the death *seams*
 *   (the cause-of-death field, the derived consciousness); nothing
 *   watches a vital and flips `lifecycleState`.
 *
 * Composition constraint: requires `OrganismMixin` (reads
 * `getSpecies()` for the per-species band profile, and
 * `getLifecycleState()` for the dead readout). VitalsMixin composes
 * OUTER of Organism on `Creature`. The constraint is a **runtime
 * guard** (below), not a comment.
 */

import { GrammarApi } from '../../api/grammar';
import type { MixinConstructor, FieldMeta } from '../mixin';
import { Stuff } from '../stuff/Stuff';
import { Quantity } from '../quantity';
import type { Unit } from '../quantity';
import { QuantityMarshaller } from '../../platform/idea/persistence/QuantityMarshaller';
import { MixinApi } from '../../api/mixin';
import type { CommandContributions } from '../../api/command';
import { ExecutionContextApi } from '../../api/execution-context';
import { NarrativeApi } from '../../api/narrative';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import type { VitalBand, VitalProfile } from '../species/Physiology';
import type { BodyPart } from '../../platform/idea/species/BodyPlan';
import type {
  ActiveCondition,
  Trauma,
  SustainedShock,
  SustainedEffect,
  AfflictionRecord,
  DyingRecord,
  StabilizingAct,
} from '../../platform/idea/Condition';
import { HARM_DEFAULTS, TRAUMA_BEHAVIOR, BLEED_FAMILY, WOUND_SEPSIS_KEY, SCARRING_TYPES } from '../../platform/idea/Condition';
import type { ScarRecord } from '../../platform/idea/Condition';
import type { VitalEffect, ProgressionLaw } from '../../platform/idea/Condition';
import { Contamination, type PathogenLoads } from '../material/Contaminable';
import type Condition from '../../platform/idea/Condition';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { ConditionApi } from '../../api/condition';
import { ContainmentApi } from '../../api/containment';
import { FUNCTION_BANDS, BODY_CAPACITIES } from './BodyCapacity';
import type { BodyCapacity, FunctionBand } from './BodyCapacity';
import { BloodType } from './BloodType';
import type { AboPhenotype, BloodTypeLabel } from './BloodType';
import { BLOOD_DEFAULTS } from './Blood';
import type { BloodUnit } from './Blood';
import { Seeded } from '../Seeded';
import { METABOLIC_DEFAULTS } from '../metabolism/Metabolic';
import type { MarkupAugmenter } from '../../api/mml';
import { AppApi } from '../../api/app';
import { SleepHabit, type SleepStimulus } from '../sleep/SleepHabit';
import { VOCAL_DB } from '../message/Vocal';
import { AppSettingKeys } from '../config/AppSettings';
import { Charge } from '../magic/Charge';
import type { Energized } from '../electricity/Energized';
import { TemplatePaths, TemplatePathPrefixes } from '../paths';
import type { VetoResult } from '../errors';
import { Suppressions } from '../magic/Suppression';
import { MqlApi } from '../../api/mql';
import { PerceptionApi } from '../../api/perception';
import type { Containable } from '../spatial/Containable';
import { CompetenceBand } from '../advancement/CompetenceBand';
import type { CompetenceBandName } from '../advancement/CompetenceBand';
import type { Difficulty, Outcome } from '../advancement/ActSignature';
import type { ActPlan, ActOutcome, ActRefusal, ActChoices } from '../craft/ActPlan';
import { AccountabilityApi } from '../../api/accountability';
import AccountabilityEvent from '../accountability/AccountabilityEvent';

/**
 * Why a body will not give a unit of blood — the BODY's refusals, in the
 * order it applies them (controller-liquidity D9). ⚠ Consent is NOT among
 * them: nothing in vitals decides consent before the act; that gate is a
 * separate security build (the deferred seam).
 */
export type BloodDrawRefusal = ActRefusal<
  'no-tool' | 'no-blood' | 'not-conscious' | 'too-low' | 'wan'
>;
import type { Dressing } from './Dressing';
import type { OperationDescriptor } from './Operation';
import { Postures, type Postured } from '../slot/Postured';
import { DaylengthBand } from '../time/DaylengthBand';
import { CelestialApi } from '../../api/celestial';
import { LIFE_STAGES } from '../species/Species';
import type { LifeStage } from '../species/Species';

/** The life stages, young to old, as a plain string list for rank reads. */
const LIFE_STAGE_ORDER: readonly string[] = LIFE_STAGES;

/**
 * Why a body will not take the operation asked of it, in the order it asks
 * (organism-biology D8, W7) — each a reason row in the trade that ships
 * `operate`. One place refuses; the controller passes the answer on.
 */
export type OperableRefusal = {
  ok: false;
  reason:
    | 'no-such-op'
    | 'nothing-to-operate'
    | 'no-such-part'
    | 'not-lying'
    | 'unskilled'
    | 'wrong-kit'
    | 'needs-anaesthesia';
  facts: Record<string, unknown>;
};

/** What the hand brings to an operation: its medicine band and its kit's capabilities. */
export interface OperatingHand {
  band: CompetenceBandName;
  capabilities: readonly string[];
  /** The patient is the one operating (the reason rows say "you"). */
  self: boolean;
}

/** The operation a body will take, and what on it the operation is for. */
export type OperableAnswer =
  | { ok: true; op: OperationDescriptor; wound?: Trauma; partKey?: string; strain: OperationStrain }
  | OperableRefusal;

/**
 * ⭐ **What the patient's state costs the operation** (pain D12) — the
 * multipliers on its duration and efficacy. An unconscious patient is
 * `{1, 1}`; a conscious one flinches, eased by one minus their relief:
 * `duration = 1 + (CONSCIOUS_DURATION_SCALE − 1)(1 − relief)`,
 * `efficacy = 1 − (1 − CONSCIOUS_EFFICACY_SCALE)(1 − relief)`.
 */
export interface OperationStrain {
  duration: number;
  efficacy: number;
}
import { MagicGrid } from '../magic/Grid';
import { MaterialApi } from '../../api/material';
import { MagicApi } from '../../api/magic';
import { CombatApi } from '../../api/combat';
import { ScheduleApi } from '../../api/schedule';
import type { ScheduleHandle } from '../../api/schedule';
import { MessageApi } from '../../api/message';
import { SubscriptionApi } from '../../api/subscription';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { Mml } from '../../api/mml';
import { POSTURE_REST_BASE } from '../character/Posed';
import { CLEAN_TIERS, SOIL_BANDS, type CleanTier } from '../cleanliness/Soilable';
import { DirtKinds } from '../cleanliness/DirtKind';
import { AccessApi } from '../../api/access';

/** Alias for readability at the magic arm's call sites. */
/** Is `thing` on `body` — held, worn, or inside something it carries? */
function carriedBy(thing: Stuff, body: Stuff): boolean {
  let at: Stuff | null = MixinApi.isContainable(thing) ? (thing.getContainer() as Stuff | null) : null;
  for (let i = 0; i < 8 && at !== null; i++) {
    if (at === body) return true;
    at = MixinApi.isContainable(at) ? (at.getContainer() as Stuff | null) : null;
  }
  return MixinApi.isSlottable(thing) && thing.getOccupiedHost() === body;
}

function magicDial(key: string, fallback: number): number {
  return elecDial(key, fallback);
}

/** Numeric AppSetting read, falling back to the seeded literal (the harm /
 * electricity dial idiom). */
function elecDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The engine's vital-sign vocabulary — the canonical key list, used by
 * the band profile (`Species.VitalProfile`), the per-sign storage, and
 * anatomy's `governs` coupling. Re-exported as the single source
 * of truth so `BodyPlan` can validate against it value-only.
 */
export const VITAL_SIGNS = [
  'coreTemperature',
  'heartRate',
  'respiratoryRate',
  'bloodPressureSystolic',
  'bloodPressureDiastolic',
  'spo2',
  'bloodVolume',
] as const;

export type VitalSign = (typeof VITAL_SIGNS)[number];

/**
 * The **material** fork-slice family — the body-state a corpse inherits:
 * the vital signs as they stood, the wound map, the cause stamp, and the
 * anatomy deltas. Together they are what makes a dead body a forensic
 * record rather than a prop.
 *
 * **These slices are fork-only, and that is a load-bearing asymmetry.**
 * `ForkableMixin.applyForkedState` applies a slice by calling
 * `mergeSlice_<Name>` ON THE TARGET — so if material state travelled that
 * way, every `VitalsMixin` host would need a `mergeSlice_Vitals`, corpse
 * and living body alike, and that method would be exactly the "trusted
 * mixin escape" the design forbids: one call and a corpse walks again.
 *
 * Instead the apply side is {@link Vitals.adoptMaterialState}, gated to the
 * death choreography and deliberately NOT named `mergeSlice_`. The
 * consequence is the guarantee: `forkRuntimeState(corpse, newBody)` is a
 * structural no-op, because there is no applier for it to find. A corpse
 * is un-reanimatable **by protocol, not by policy** — nobody has to
 * remember the rule.
 *
 * Adding a `mergeSlice_` for any name in this list is the single edit that
 * silently undoes it. See `docs/antipatterns.md`.
 */
export const MATERIAL_FORK_SLICES = [
  'Vitals',
  'Trauma',
  'CauseOfDeath',
  'Anatomy',
] as const;

/** The accessible "HP bar" replacement — a derived band, never stored. */
export type ConditionBand =
  | 'healthy'
  | 'hurt'
  | 'serious'
  | 'critical'
  /**
   * Past the point the body recovers from on its own, but not gone — the
   * rescuable interval. Sits between `critical` and `dead` because that is
   * exactly where it lives: a floored vital used to read `dead` straight
   * off the substrate, and now reads `dying` until the clock runs out.
   */
  | 'dying'
  | 'dead';

/**
 * A looker's words for a body's band, in the third person — *"Ada looks
 * hurt"*. The medical read (`assess`) and the combat read (`fight assess`)
 * say a band the same way, so it is said once, here.
 */
export const CONDITION_BAND_PHRASE: Readonly<Record<ConditionBand, string>> = {
  healthy: 'looks unhurt',
  hurt: 'looks hurt',
  serious: 'is seriously injured',
  critical: 'is in critical condition',
  dying: 'is dying',
  dead: 'is dead',
};

/**
 * ⭐⭐ **The felt-pain ladder** (pain S1) — no word below the first band,
 * then sore · hurting · in agony. Bands only on the surface: the scalar
 * stays inside the body (the `functionAt` precedent).
 */
export const PAIN_BANDS = ['none', 'sore', 'hurting', 'agony'] as const;
export type PainBand = (typeof PAIN_BANDS)[number];

/** What anyone can SEE of a body's pain (pain S10): sore never shows. */
export type PainSign = 'wincing' | 'agony';

/** One thing that hurts, as the body names it (pain D1). */
export interface Hurt {
  /** The part named, as prose (*"left foot"*): the site, or — for an
   * interior site — its nearest exterior ancestor (*"torso"*). `null` when
   * a condition's row gives no place. */
  place: string | null;
  /** The source is interior: worded as a region, never the organ. */
  deep: boolean;
  /** How it hurts — a noun phrase: *"a stinging pain"*, *"a deep ache"*. */
  character: string;
  /** This source's own band, felt (after relief). */
  band: PainBand;
}

/** The body's pain as it stands (pain D1) — derived on every call. */
export interface PainRead {
  /** The felt band, after relief. */
  band: PainBand;
  /** The sources at `sore` or above after relief, worst first. */
  hurts: Hurt[];
  /** Relief is in force over a pain that would otherwise be felt. */
  dulled: boolean;
}

/**
 * A second derived state below death; recoverable. ⭐ `asleep` (sleep D1)
 * is the shallowest non-conscious state: the body is taken (`requiresAwake`
 * refuses its verbs) and the room unseen, but it is WAKEABLE, still feels
 * pain, keeps its grip, and counts as conscious on the operating table.
 */
export type Consciousness = 'conscious' | 'asleep' | 'unconscious' | 'dead';

/** Why a night rested worse than it could (sleep D9) — each told in words. */
export type RestReason = 'ground' | 'soiled' | 'armor' | 'wet' | 'cold' | 'hot';

/**
 * ⭐ How well this body rests where it is, now (sleep D9) — the one rest
 * read, `quality = surface × worn × heat`, with the reasons it falls short.
 * `host` is the rest surface occupied, if any (its `convalescence` is the
 * wound driver's own read).
 */
export interface RestRead {
  quality: number;
  reasons: RestReason[];
  host: (Stuff & Postured) | null;
}

/** What woke a sleeper (sleep D3) — each has its own told line. `nap` is
 * the end of a sleep a person chose the length of (`sleep --for`): the
 * nap's own row tells the sleeper (the sleep layer words it), so `wake`
 * tells only the room. */
export type WakeCause = 'self' | 'shaken' | 'name' | 'harm' | 'return' | 'disturbed' | 'nap' | 'need';

/** The answer to `fallAsleep` / `wake` (sleep D3): a refusal names its
 * reason row (`reasons/<reason>.yaml`). */
export type SleepAnswer =
  | { ok: true }
  | {
      ok: false;
      reason: 'does-not-sleep' | 'sleep-standing' | 'asleep' | 'not-asleep' | 'shaker-asleep';
      facts: Record<string, string>;
    };

/**
 * Per-part instance delta — only what differs from the shared BodyPlan
 * structure. Kept minimal: trauma/condition state lives in the
 * condition collection, not here.
 */
export interface BodyPartDelta {
  /** Severed / absent → disables the part's coupled slots. */
  missing?: boolean;
  /**
   * ⭐ The body's AGE, in game-days, when it was lost (organism-biology D7)
   * — an age, not a clock time, so a staged age advance crosses a moult
   * honestly. Absent = lost before the record began.
   */
  lostAtAgeDays?: number;
  /** ⭐ The stump was sealed by heat or a caustic (D7): it never regrows. */
  sealed?: 'heat' | 'corrosion';
}

/** ⭐ A loss a row authors, or a herd replays (D7): which part, at what age, sealed or not. */
export interface LostPart {
  part: string;
  atAgeDays: number;
  sealed?: 'heat' | 'corrosion';
}

/** A BodyPlan part merged with this body's instance delta. */
export interface ResolvedBodyPart extends BodyPart {
  missing: boolean;
}

/** Canonical unit per vital sign. */
/**
 * ⭐⭐ The capacities whose GOVERNING organ, once missing, is fatal — the
 * anatomy death floor (`hasMissingVitalGovernor`). Losing the brain,
 * the heart or the lungs stops life; losing a hand (`manipulation`) or a
 * leg (`locomotion`) does not. A body-capacity string set, deliberately
 * not the `serves` capacities: you die without a heart, not without a
 * grip.
 */
const VITAL_GOVERNED_CAPACITIES: ReadonlySet<string> = new Set([
  'consciousness',
  'circulation',
  'respiration',
  // ⭐ organism-biology D6: sustained, not governed — fatal when EVERY
  // kidney is gone (`hasMissingVitalGovernor` reads both rules).
  'filtration',
]);

const VITAL_UNITS: Record<VitalSign, Unit> = {
  coreTemperature: 'K',
  heartRate: 'bpm',
  respiratoryRate: 'bpm',
  bloodPressureSystolic: 'mmHg',
  bloodPressureDiastolic: 'mmHg',
  spo2: '%',
  bloodVolume: 'L',
};

/**
 * Only the death choreography may pour material state into a body. The
 * gate is what stops `adoptMaterialState` from becoming the reanimation
 * hatch that a `mergeSlice_` would have been — see
 * {@link MATERIAL_FORK_SLICES}.
 */
const ByConditionLogic = SecurityPolicies.FromTemplate('/platform/idea/api/condition');

/** Backing-field name per vital sign (first-class persistent fields). */
const VITAL_FIELD: Record<VitalSign, string> = {
  coreTemperature: '_coreTemperature',
  heartRate: '_heartRate',
  respiratoryRate: '_respiratoryRate',
  bloodPressureSystolic: '_bloodPressureSystolic',
  bloodPressureDiastolic: '_bloodPressureDiastolic',
  spo2: '_spo2',
  bloodVolume: '_bloodVolume',
};

/**
 * Universe-default biological vital profile — Homo-sapiens-shaped
 * baselines + survivable bands. Backstops any animate species that
 * hasn't authored a `vitalProfile` (mirrors the sessile-bodyplan
 * backstop). Engine code, not a seeded "default species".
 */
export const UNIVERSE_DEFAULT_VITAL_PROFILE: VitalProfile = {
  coreTemperature: { baseline: 310, survivableMin: 301, survivableMax: 315 },
  heartRate: { baseline: 70, survivableMin: 30, survivableMax: 220 },
  respiratoryRate: { baseline: 16, survivableMin: 6, survivableMax: 40 },
  bloodPressureSystolic: { baseline: 120, survivableMin: 70, survivableMax: 200 },
  bloodPressureDiastolic: { baseline: 80, survivableMin: 40, survivableMax: 130 },
  spo2: { baseline: 98, survivableMin: 70, survivableMax: 100 },
  bloodVolume: { baseline: 5, survivableMin: 3.2, survivableMax: 5 },
};

/**
 * The in-host infection dials. Playtest-tuned rates, greppable in one
 * place (the `HARM_DEFAULTS` precedent). The per-ORGANISM half — how fast
 * it grows in you, and how long before you feel it — is authored on the
 * `Condition` row, never here: these are the body's side of the fight.
 */
const VITALS_DEFAULTS = {
  SECONDS_PER_HOUR: 3600,
  /** The baseline rate a body clears an infection at, per game-hour. */
  INFECTION_CLEARANCE_PER_HOUR: 0.22,
  /** Below this load the body has won and the record is relieved. */
  INFECTION_CLEARED_LOAD: 0.01,
  /** Load per severity stage — three stages over the full range. */
  INFECTION_STAGE_LOAD: 0.34,
  /** `%` hydration a severe infection costs per game-hour, per stage over 1. */
  /**
   * ⚠ **Retired**, kept only so a row that wants the old rate can cite
   * it. The drain moved onto every pathogen row's `signature` — it used
   * to be hard-coded in `progressInfection`, the one effect any
   * affliction had on a body anywhere in the engine.
   */
  INFECTION_HYDRATION_PCT_PER_HOUR: 3,
} as const;

/**
 * ⭐ **D12 — resistance is thin.** How well a body fights an infection off
 * is one read of how well the body is doing at all: a healthy one clears
 * faster, a critical one barely clears at all. No immune memory, no
 * exposure history, no per-pathogen resistance — those belong to the
 * disease build, and inventing them here would be the richest possible way
 * to make the wrong thing true.
 */
function infectionResistance(band: ConditionBand): number {
  switch (band) {
    case 'healthy':
      return 1;
    case 'hurt':
      return 0.8;
    case 'serious':
      return 0.55;
    case 'critical':
      return 0.3;
    default:
      return 0.2;
  }
}

const SEVERITY_BANDS: readonly ConditionBand[] = [
  'healthy',
  'hurt',
  'serious',
  'critical',
];

function assertVitalQuantity(value: unknown, sign: VitalSign): void {
  const expected = VITAL_UNITS[sign];
  if (!(value instanceof Quantity) || value.unit !== expected) {
    const actual =
      value instanceof Quantity ? `Quantity<'${value.unit}'>` : typeof value;
    throw new TypeError(
      `VitalsMixin.setVitalSign('${sign}'): expected Quantity<'${expected}'>, ` +
        `got ${actual}`,
    );
  }
  if (value.rawValue() < 0) {
    throw new RangeError(
      `VitalsMixin.setVitalSign('${sign}'): value must be >= 0`,
    );
  }
}

/**
 * ⭐ `treat`, asked of the PATIENT (controllers-are-io D11): the body knows
 * what is wrong with it and what would relieve that; the remedy answers through
 * what it is (a dressing, a vessel with something in it, or bare hands); the
 * controller words what comes back.
 */
export interface TreatmentRequest {
  /** The treater. */
  by: Stuff;
  /** `--with <thing>`: what they chose. Null: the first thing to hand. */
  offered: Stuff | null;
  /** `--for <condition>`: what the medic thinks it is. */
  named?: string;
  /** Never set on `treat` — the element token is {@link ElementTreatmentRequest}'s. */
  element?: undefined;
}

/** Why a treatment was refused. */
export type TreatmentReason = 'no-wound' | 'wound-interior' | 'wrong-treatment' | 'remedy-out-of-reach';

/** A refused treatment. */
export interface TreatmentRefusal {
  ok: false;
  reason: TreatmentReason;
  /**
   * `by` offered, `wanted` what the worst of it declares relieves it.
   * `away` (`remedy-out-of-reach`): the remedy the treater CARRIES but
   * cannot use where it sits, and why — a shut holder or a pack on the back
   * (size and carrying, finalize run 16) — so the line names `open pouch`.
   */
  facts: {
    by?: string;
    wanted?: string | null;
    away?: NonNullable<ReturnType<Containable['reachRefusal']>>;
    /** `no-wound`: the body asked, and `'yes'` when its treater is itself (the row's facts). */
    patient?: Stuff;
    self?: string;
  };
}

/** What came of a treatment. */
export type TreatmentDone =
  | { kind: 'stabilized' }
  | { kind: 'lost' }
  | { kind: 'wound'; fluid: boolean; wound: Trauma }
  | { kind: 'infection'; cleared: boolean; knocked: boolean }
  | { kind: 'named-miss'; named: string }
  | { kind: 'named-remedy-wrong'; offered: string; wanted: string }
  | { kind: 'named-hit'; named: string }
  /**
   * ⭐ The quick act a crisis wants, given by hand (one-clock D2):
   * `stoppedDying` when the body was in the dying window and is out of it
   * now; false for pressure on a bleed that was not yet killing (G1 a).
   */
  | { kind: 'first-aid'; act: StabilizingAct; stoppedDying: boolean };

/** The stabilizing acts given by hand, at once, by anyone (one-clock R1). */
const HAND_ACTS: ReadonlySet<StabilizingAct> = new Set<StabilizingAct>([
  'pressure',
  'rescue-breathing',
  'chest-compressions',
]);

/** What a treatment answers. */
export type TreatmentAnswer =
  | ActPlan<undefined, TreatmentDone, TreatmentRefusal>
  | TreatmentRefusal;

/**
 * ⭐ What the world itself relieves, brought to a body by hand
 * (controller-liquidity W8): water on a burn (`cooling`), a fire for a frozen
 * part (`warmth`), water over a caustic still eating the skin (`rinse`).
 * The verbs `cool`/`warm`/`rinse` find the water or the fire; the BODY
 * decides what it has that the element would help, and what it comes to.
 */
export type ElementTreatment = 'cooling' | 'warmth' | 'rinse';

/** `cool` / `warm` / `rinse`, asked of the patient. */
export interface ElementTreatmentRequest {
  /** The treater. */
  by: Stuff;
  /** What they are bringing to it. */
  element: ElementTreatment;
}

/** ⭐ The body has nothing the element would help — one reason per verb. */
export type ElementTreatmentRefusal =
  | ActRefusal<'nothing-to-cool'>
  | ActRefusal<'nothing-to-warm'>
  | ActRefusal<'nothing-to-rinse'>;

/**
 * ⭐ `undress` (controller-liquidity W8): the dressed wound off, or why not.
 * `no-dressing` — nothing is dressed; a CHOICE when several are (the
 * `preferred` is the worst, the shipped default); done — which wound, whether
 * it had been stitched, and whether it opened again (it had not knitted).
 */
export type UndressAnswer =
  | ActRefusal<'no-dressing'>
  | ActChoices<Trauma, 'which-wound', { preferred: Trauma }>
  | ActOutcome<{ wound: Trauma; sutured: boolean; reopened: boolean }>;

/** What an element treatment answers: a plan to run now, or the refusal. */
export type ElementTreatmentAnswer =
  | ActPlan<undefined, { element: ElementTreatment; stoppedDying: boolean }, ElementTreatmentRefusal>
  | ElementTreatmentRefusal;

/**
 * How well each element treats what it relieves — the wound's `careQuality`.
 * Cooling with water is competent, not expert; a fire warms better than a
 * splash of water cools. A caustic is not graded: rinsing removes the cause.
 */
const ELEMENT_EFFICACY: Readonly<Record<'cooling' | 'warmth', number>> = {
  cooling: 0.7,
  warmth: 0.75,
};

/** The trauma each element relieves by hand. */
const ELEMENT_TRAUMA: Readonly<Record<ElementTreatment, string>> = {
  cooling: 'burn',
  warmth: 'frostbite',
  rinse: 'caustic',
};

/** Each element's refusal when nothing on the body wants it. */
const ELEMENT_NOTHING: Readonly<Record<ElementTreatment, ElementTreatmentRefusal['reason']>> = {
  cooling: 'nothing-to-cool',
  warmth: 'nothing-to-warm',
  rinse: 'nothing-to-rinse',
};

/** How much a single treatment pours into someone. */
const TREAT_FLUID_LITRES = 0.25;

/**
 * ⭐ **What the treater is offering**, matched against what the target's
 * conditions declare relieves them. The closed vocabulary is
 * `ResolutionSpec.by`'s; `treat` can supply `dressing`, `fluid` and `medicine`
 * (bare hands, the load knock — not "nothing"). The rest are things the world
 * does to you, and asking for them is refused with the reason.
 */
type Treatment =
  | { by: 'dressing'; item: Stuff & Dressing }
  | { by: 'fluid'; item: Stuff }
  | {
      by: 'medicine';
      /**
       * A remedy the treater carries but not to hand (shut away, packed),
       * with what it would have been and why it cannot be reached.
       */
      away?: { by: 'dressing' | 'fluid'; why: NonNullable<ReturnType<Containable['reachRefusal']>> };
    };

const TREATER_BAND_SCORE: Record<string, number> = {
  untrained: 0,
  novice: 1,
  competent: 2,
  proficient: 3,
  expert: 4,
};

/**
 * ⭐⭐ **Is this wound inside a cavity?** (D10) `rupture` announces itself — it
 * resolves by `surgery`, which nothing offers. But an interior **puncture** or
 * **laceration** resolves by `dressing` like any other bleed, and without this
 * a player could bandage a punctured liver. What makes a wound undressable is
 * WHERE it is, not what type it is.
 */
function isInteriorWound(target: Stuff & Vitals, w: Trauma): boolean {
  if (!MixinApi.isOrganism(target)) return false;
  return target.getBody()?.isInterior(w.site) ?? false;
}

/**
 * ⭐ Can a hand press this bleed shut? (one-clock D2.) Not inside a cavity
 * (a wound there, or a rupture — you cannot put pressure on a liver), and
 * not around an embedded object, which bleeds past the flag until it is
 * taken out.
 */
function isPressable(target: Stuff & Vitals, w: Trauma): boolean {
  return !isInteriorWound(target, w) && resolutionOf(w) !== 'surgery' && w.foreignBody === undefined;
}

/** Pick the most-pressing dressable wound: bleeding first, then severity. */
function mostPressingWound(target: Stuff & Vitals): Trauma | null {
  const traumas = target.getConditions().filter((c): c is Trauma => c.kind === 'trauma');
  const open = traumas.filter((t) => t.bleeding && !t.dressed);
  const pool = open.length ? open : traumas.filter((t) => !t.dressed && t.severity > 0);
  if (pool.length === 0) return null;
  return [...pool].sort((a, b) => b.severity - a.severity)[0]!;
}

/** Wound severity/site → a world-grounded difficulty (a measurement). */
function woundDifficulty(w: Trauma): Difficulty {
  const s = w.severity;
  let d: Difficulty =
    s < 0.5 ? 'trivial' : s < 1 ? 'easy' : s < 2 ? 'standard' : s < 3 ? 'hard' : 'formidable';
  // An avulsion is a step harder to dress than a plain laceration.
  if (w.type === 'avulsion') {
    const bump: Record<Difficulty, Difficulty> = {
      trivial: 'easy',
      easy: 'standard',
      standard: 'hard',
      hard: 'formidable',
      formidable: 'formidable',
    };
    d = bump[d];
  }
  return d;
}

/** Competence band × dressing quality → the graded outcome (deterministic). */
function treatmentOutcome(band: string, quality: number): Outcome {
  const score = (TREATER_BAND_SCORE[band] ?? 0) + Math.round(Math.max(0, Math.min(1, quality)) * 2);
  if (score <= 1) return 'failure';
  if (score === 2) return 'partial';
  if (score <= 4) return 'success';
  return 'critical';
}

/**
 * ⭐ `treat`'s nursing deed — the ONE place it is credited, by name. A graded
 * treatment passes its `outcome`. First aid passes none (one-clock R1): the act
 * is ungraded — anyone's hands do it — and competence still earns the deed, at
 * the shipped difficulty, its computed outcome floored at `partial` (bare
 * hands are a middling article, as `treat`'s are).
 */
async function creditNursing(by: Stuff, difficulty: Difficulty, graded?: Outcome): Promise<void> {
  if (!MixinApi.isAdvancing(by)) return;
  let outcome = graded;
  if (outcome === undefined) {
    const computed = treatmentOutcome(await by.competenceBandFor('nursing'), 0.5);
    outcome = computed === 'failure' ? 'partial' : computed;
  }
  await by.creditDeed({ discipline: 'nursing', difficulty, outcome });
}

/** What a condition declares relieves it, or null when nothing does. */
function resolutionOf(c: Trauma | AfflictionRecord): string | null {
  if (c.kind === 'trauma') return TRAUMA_BEHAVIOR[c.type]?.resolution ?? null;
  return ConditionApi.conditions().need(c.templatePath)?.getResolution()?.by ?? null;
}

/** ⭐ The remedy answers through what it is. */
function remedyOf(item: Stuff): Treatment | null {
  if (MixinApi.isDressing(item)) return { by: 'dressing', item };
  if (MixinApi.isBulkable(item) && item.getBulkAmount('interior').rawValue() > 0) {
    return { by: 'fluid', item };
  }
  return null;
}

/**
 * An explicit `--with` wins, even one that treats nothing: it is still what
 * they chose, and the mismatch is reported against it. Otherwise the first
 * thing to hand that could treat anything, and failing that the medic's hands.
 */
function treatmentFrom(req: TreatmentRequest): Treatment {
  if (req.offered) return remedyOf(req.offered) ?? { by: 'medicine' };
  const reachable = MqlApi.resolveMany('~reachable', {
    commandGiver: req.by as never,
    scope: '~reachable',
  }).stuff;
  // ⭐ Used WHERE IT SITS (size and carrying D-W10-1; finalize run 16): a
  // bandage in an open medic's pouch on your belt is to hand, one behind
  // its shut flap or packed on your back is not — shut means shut.
  const near = PerceptionApi.reachableAmong(req.by, reachable);
  for (const item of near) {
    const t = remedyOf(item);
    if (t) return t;
  }
  // Nothing to hand: the first remedy carried but put away is kept, so a
  // wound that wants it can say `open pouch` rather than "wrong treatment".
  for (const item of reachable) {
    if (near.includes(item) || !MixinApi.isContainable(item)) continue;
    const t = remedyOf(item);
    const why = t ? item.reachRefusal(req.by) : null;
    if (t && t.by !== 'medicine' && why !== null) return { by: 'medicine', away: { by: t.by, why } };
  }
  return { by: 'medicine' };
}

/**
 * The worst condition this treatment can actually relieve, or null. Bleeding
 * first, then severity. ⭐ You cannot put pressure on something you cannot
 * reach: a dressing is the only treatment the interior gate applies to.
 */
function worstTreatable(target: Stuff & Vitals, by: string): Trauma | AfflictionRecord | null {
  const conditions = target.getConditions();
  const traumas = conditions
    .filter((c): c is Trauma => c.kind === 'trauma')
    .filter((t) => !t.dressed && t.severity > 0)
    .filter((t) => resolutionOf(t) === by)
    .filter((t) => by !== 'dressing' || !isInteriorWound(target, t));
  if (traumas.length > 0) {
    const bleeding = traumas.filter((t) => t.bleeding);
    const pool = bleeding.length ? bleeding : traumas;
    return [...pool].sort((a, b) => b.severity - a.severity)[0]!;
  }
  const afflictions = conditions
    .filter((c): c is AfflictionRecord => c.kind === 'affliction')
    .filter((a) => resolutionOf(a) === by);
  return [...afflictions].sort((a, b) => b.stage - a.stage)[0] ?? null;
}

/**
 * Fluid, drunk. Routed through the shipped `Metabolic.ingest` path so the water
 * is a real supply that runs out — a medic with an empty skin has nothing to
 * give, which is the whole point of pricing a treatment. Answers the litres
 * drunk.
 */
function pourTreatmentInto(target: Stuff & Vitals, vessel: Stuff): number {
  if (!MixinApi.isBulkable(vessel) || !MixinApi.isMetabolic(target)) return 0;
  const material = vessel.getBulkMaterial('interior');
  if (!material) return 0;
  const have = vessel.getBulkAmount('interior').rawValue();
  const dose = Math.min(have, TREAT_FLUID_LITRES);
  if (!(dose > 0)) return 0;
  const taken = target.ingest(
    material,
    Quantity.of(dose, 'L'),
    'liquid',
    vessel.getBulkPayload('interior'),
    (have * material.getDensity().rawValue()) / 1000,
  );
  if (taken > 0) vessel.debitBulk('interior', taken);
  return taken;
}

/**
 * ⭐ **Tend an illness.** Not a cure and not a coin flip: the medic's competence
 * knocks the population back, and how far depends on how good they are.
 *
 * ⚠ No dressing is spent — you do not bandage dysentery — and no new
 * pharmacology arrives with it. What a medic changes is which way the race
 * between growth and clearance is already going: this **creates demand for a
 * diagnostician and deliberately supplies none.**
 */
async function tendInfection(
  target: Stuff & Vitals,
  infection: AfflictionRecord,
  by: Stuff,
): Promise<TreatmentDone> {
  const band = MixinApi.isAdvancing(by) ? await by.competenceBandFor('nursing') : CompetenceBand.FLOOR;
  const score = TREATER_BAND_SCORE[band] ?? 0;
  const outcome: Outcome =
    score >= 3 ? 'critical' : score >= 2 ? 'success' : score >= 1 ? 'partial' : 'failure';
  // Knock the population back by what the hand is worth — ⭐ SCALED BY how
  // CLEAN the hand is (D11): a filthy hand knocks nothing, and a properly
  // dirty one re-inoculates as it tends. A failure is a failure.
  const hands = MixinApi.isHygienic(by) ? by.handCleanliness() : 1;
  const knock = ([0, 0.35, 0.6, 0.85, 1][score] ?? 0) * hands;
  let next = (infection.pathogenLoad ?? 0) * (1 - knock);
  if (hands < HARM_DEFAULTS.SEPSIS_DIRTY_THRESHOLD) {
    next += HARM_DEFAULTS.SEPSIS_INOCULUM * (1 - hands);
  }
  infection.pathogenLoad = Math.min(1, Math.max(0, next));
  const cleared = infection.pathogenLoad <= 0.01;
  if (cleared) target.relieve(infection);
  // ⭐ …and a hand that carries somebody's gut passes it on as it tends
  // (sanitation D19): the medic who did not wash after the toilet.
  if (MixinApi.isHygienic(by) && MixinApi.isMetabolic(target)) {
    let carried: PathogenLoads = {};
    for (const [organism, load] of Object.entries(by.handInoculum().loads())) {
      carried = Contamination.contaminate(carried, organism, load);
    }
    if (Object.keys(carried).length > 0) target.takeInPathogens(carried);
  }
  if (MixinApi.isAdvancing(by)) {
    await by.creditDeed({ discipline: 'nursing', difficulty: 'standard', outcome });
  }
  return { kind: 'infection', cleared, knocked: knock > 0 };
}

/**
 * ⭐⭐ **The medic names it, and can be wrong.** `analyze patient` deliberately
 * returns candidates *plural and unranked*, so choosing between them is the
 * medic's act rather than a readout. **Difficulty** is the AMBIGUITY — how many
 * warmed conditions could produce the signs this body is showing; **outcome**
 * is whether the named condition is one the body actually carries.
 *
 * ⚠ A wrong call **spends the supply and changes nothing**, and the body tells
 * the medic by not getting better. Nothing announces the mistake, because a
 * game that announced it would be grading the medic instead of letting the
 * world do it.
 */
async function treatNamed(
  target: Stuff & Vitals,
  named: string,
  treatment: Treatment,
  by: Stuff,
): Promise<TreatmentDone> {
  const carried = target.getConditions().filter((c): c is AfflictionRecord => c.kind === 'affliction');
  // What this body is showing, and everything that could show it.
  const signs = new Set<string>();
  for (const c of carried) {
    const row = ConditionApi.conditions().need(c.templatePath);
    for (const sign of row?.getObservableSigns() ?? []) signs.add(sign);
  }
  const candidates = ConditionApi.conditions().roster().filter((row) =>
    (row.getObservableSigns() ?? []).some((sign) => signs.has(sign)),
  );
  // ⭐ The ambiguity IS the difficulty.
  const difficulty: Difficulty =
    candidates.length >= 4
      ? 'formidable'
      : candidates.length === 3
        ? 'hard'
        : candidates.length === 2
          ? 'standard'
          : 'easy';
  // ⭐ The medic NAMES a condition — any warmed one, so a wrong call is
  // possible — by the one rule (naming overhaul D-C5 rule 4); the outcome
  // is whether the body carries the one named.
  const answer = GrammarApi.nameAmong(
    named,
    ConditionApi.conditions().roster().map((row) => ({
      value: row.getTemplatePath() ?? '',
      keywords: [row.getName().toLowerCase()],
      title: row.getName(),
    })),
  );
  const meant = answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
  const hit = meant === null ? null : (carried.find((c) => c.templatePath === meant) ?? null);
  // The supply is spent either way — that is what makes a wrong call cost.
  if (treatment.by === 'dressing') await StuffApi.destruct(treatment.item);
  if (MixinApi.isAdvancing(by)) {
    await by.creditDeed({ discipline: 'medicine', difficulty, outcome: hit ? 'success' : 'failure' });
  }
  if (!hit) return { kind: 'named-miss', named };
  // Right call: resolve it the way its own row says it resolves.
  if (hit.pathogenLoad !== undefined) return tendInfection(target, hit, by);
  const wants = ConditionApi.conditions().need(hit.templatePath)?.getResolution()?.by ?? null;
  if (wants && wants !== treatment.by) {
    return { kind: 'named-remedy-wrong', offered: treatment.by, wanted: wants };
  }
  if (treatment.by === 'fluid') pourTreatmentInto(target, treatment.item);
  return { kind: 'named-hit', named };
}

/** Inputs to {@link Vitals.applyTreatment} (D5). */
export interface TreatmentOpts {
  /** The resolution token being applied (`dressing` · `setting` · `cooling`
   * · `warmth` · `surgery` · …) — matches the wound's `resolution`. */
  by: string;
  /** How well it was done, `[0, 1]` — the treater's skill × the supply.
   * Stamped onto `Trauma.careQuality`; `mend` scales the treated rate by
   * `0.5 + 0.5 × careQuality`. */
  efficacy: number;
  /** The body doing the treating (for the infection seed's cleanliness read
   * and deed attribution) — absent for an environmental / self path. */
  treater?: Stuff;
  /**
   * ⭐ The dressing's clean tier (cleanliness D14) — a dressing short of
   * `disinfected` seeds the wound in proportion to how far short it is.
   */
  dressingTier?: CleanTier;
  /**
   * ⭐ The instrument's clean tier — for surgery it must be `sterile`;
   * a kit only washed carries what it last cut into the next wound.
   */
  instrumentTier?: CleanTier;
  /**
   * ⭐ The wound is closed with stitches (D8) — it heals at the sutured rate
   * and reopens as a stitched wound. The body writes the flag
   * (controller-liquidity W13: `suture` used to set it on the record).
   */
  sutured?: boolean;
}

/** Outcome of {@link Vitals.applyTreatment}. */
export interface TreatmentResult {
  /** Whether the treatment was applied (the wound's `resolve` ran). */
  treated: boolean;
  /** The resolution token applied. */
  by: string;
  /** Whether a wound-infection seed landed (D11 — dirty care on a bleed). */
  seededInfection: boolean;
}

export interface Vitals {
  /**
   * ⭐ Lose `litres` of blood (the bleed every wound type drains through).
   * An EXTERNAL bleed stains (cleanliness B44): the innermost layer over
   * `site` first (the bare skin when nothing covers it), the bleeder's own
   * blood on the stain, and at `BLOOD_DRIP_SEVERITY` a share drips on the
   * floor. An internal one (a rupture) stains nothing.
   */
  loseBlood(litres: number, opts: { site: string; severity: number; external: boolean }): void;
  // ---------- vital signs ----------
  getVitalSign(sign: VitalSign): Quantity<Unit>;
  setVitalSign(sign: VitalSign, value: Quantity<Unit>): void;
  /** The survivable band for a sign, from species profile or default. */
  getVitalBand(sign: VitalSign): VitalBand;

  // ---------- derived readouts (computed every call) ----------
  getConditionBand(): ConditionBand;
  getConsciousness(): Consciousness;

  // ---------- ⭐ sleep (sleep D3) ----------
  /** ⭐ How well this body rests where it is (sleep D9): the surface it
   * lies or sits on, what it wears, and the heat. Not posture — each
   * reader scales by its own posture base. */
  restRead(): RestRead;
  /** ⭐ Hold the rest read for a span (sleep): a metabolism reconcile reads it
   * once for all its slices. `null` releases it. The heat budget, the clothes and their
   * wetness are not per-minute reads. */
  holdRest(read: RestRead | null): void;
  /** Is a rest read held right now? */
  isRestHeld(): boolean;
  /** Is an asleep record active (no reconcile; a deeper state may also hold)? */
  isSleeping(): boolean;
  /** Does this body's species sleep at all (`Species.sleeps`, default true)? */
  doesSleep(): boolean;
  /** ⭐ Does this body's kind sleep on its feet (organism-sleep D11)? */
  sleepsStanding(): boolean;
  /** Fall asleep where you are — refused standing (unless its kind sleeps
   * on its feet), mounted, already asleep, or by a body that does not
   * sleep. Changes no posture. `lengthS` — a nap's chosen length, game
   * seconds (`sleep --for`): the sleep layer begins a bout of it, and the
   * nap's row (the verb's) tells the sleeper, so this tells only the room. */
  fallAsleep(lengthS?: number): SleepAnswer;
  /** Wake — yourself, shaken by `by`, by your name, by harm, or at a
   * return. Relieves every affliction declaring `sleep`, and narrates. */
  wake(cause: WakeCause, by?: Stuff): SleepAnswer;
  /**
   * @hook ⭐ Where a condition's `reserve` effect lands (sanitation D8): the
   * reserve moves by `pct` points. Called by the effect channel only; a body
   * with somewhere for the water to GO overrides it (`EliminationMixin`).
   */
  drainReserveByEffect(effect: Extract<VitalEffect, { kind: 'reserve' }>, pct: number): void;
  /** ⭐ What wakes this sleeper (organism-sleep D9): the sensor delivers a
   * stimulus — a sound's level and words, or an arrival's pace — and the
   * body's kind decides. Wakes it (and answers true) when the stimulus does. */
  rouse(stimulus: SleepStimulus): boolean;
  /** ⭐ Where this body sleeps, in words (organism-sleep D11/D12) — null
   * awake: *dozing* on its feet, *asleep on* what it rests on or its
   * place's floor, else *asleep*. */
  sleepWhere(): string | null;

  // ---------- locomotion coupling (the limp) ----------
  /**
   * Traversal endurance drain from locomotor wounds — the limp. A
   * severity-gated `endurance` drain summed over active laceration /
   * avulsion traumas at a locomotor site (`body.leg.*`, incl. `.foot`),
   * composed in at the `LocomotionApi` traverse seam (mirroring
   * `LoadBearing.drainForTraversal`). Derived from live conditions, so it
   * eases as the wound dresses / heals. No-op without a `Reserved`
   * `endurance` reserve. Distinct from fracture's slot-disable.
   */
  drainForLimp(): void;

  // ---------- death seam (cause-of-death field + postmortem seam) ----------
  getCauseOfDeath(): string | null;
  setCauseOfDeath(value: string | null): void;

  // ---------- the dying clock ----------
  /**
   * Enter the dying state: the body has crossed a lethal threshold and the
   * `windowSec` clock now decides, not the threshold.
   *
   * **Idempotent.** A body already dying keeps its first record and its
   * first window — a second driver piling on does not shorten the story.
   * The one thing a later call may still do is attach `blame` if none was
   * recorded yet, so combat can stamp attribution onto a bleed-out that
   * began before the fight resolved.
   *
   * Called by drivers directly on the body (an object-owned mutation, the
   * shipped harm rule), never through an Api.
   */
  beginDying(cause: string, windowSec?: number, blame?: unknown): void;
  /** Is this body in the rescuable interval before death? */
  isDying(): boolean;
  /**
   * ⭐ Will this body stop `by` going through what it carries
   * (size-and-carrying D24a)? A body that can resist — conscious — refuses
   * (*"Bob won't let you"*), before any search starts; a dead or
   * unconscious one cannot, and `null` lets the search go ahead. Bound
   * bodies and the conscious frisk are policing's (the compulsion gate),
   * not this.
   */
  searchRefusal(by: Stuff): ActRefusal<'resists'> | null;
  /** Game-seconds left before the window expires, or `null` if not dying. */
  getDyingRemainingSec(): number | null;
  /**
   * Pull the body back from the edge: drop the dying record. Returns
   * whether there was one.
   *
   * **Rescued, not healed** — deliberately. Whatever drove the body under
   * (the wound, the cold, the toxin) is untouched, so if the threshold is
   * still crossed the next reconcile re-arms `dying`. Stabilizing someone
   * in a snowdrift buys them time, not a life.
   */
  stabilize(): boolean;
  /** What the body is dying of (the `dying` record's cause), or null. */
  getDyingCause(): string | null;
  /**
   * ⭐ **The quick act that stops `cause` getting worse** (one-clock D2), or
   * null when no act can — a body's crisis answered by the driver that owns
   * it. `pressure` for a bleed and `chest-compressions` for a heart a current
   * stopped (here); `rescue-breathing`, `warmth`/`cooling`, `water`/`food`
   * from the drivers outside.
   *
   * @hook Each driver answers for ITS OWN causes and chains `super` for the
   *   rest — the caller never asks which driver owns a cause.
   */
  firstAidFor(cause: string | null): StabilizingAct | null;
  /**
   * ⭐ **Give `act`, by `by`, now** (one-clock D2): the driver that owns it
   * changes its own state so its threshold no longer holds, then the dying
   * record is dropped through {@link stabilize}. Returns whether the body
   * is out of the dying window afterward — false when the act could not
   * hold it (an interior bleed still drains; the act is not this body's).
   * Ungraded (R1): anyone's hands do it; competence earns the deed, which
   * is the caller's to credit.
   *
   * Pressure is also given to a bleed that is not killing yet (G1 a — self-
   * aid happens before you pass out): every outside bleed stops, and no
   * wound is dressed. Pressure holds a bleed only while held (D12): an
   * undressed wound bleeds again `HARM_DEFAULTS.PRESSURE_HOLD_SEC` later.
   *
   * @hook Each driver gives the acts it names in {@link firstAidFor} and
   *   chains `super` for the rest.
   */
  giveFirstAid(act: StabilizingAct, by: Stuff): boolean;

  // ---------- the material fork family (see MATERIAL_FORK_SLICES) ----------
  forkSlice_Vitals(): unknown;
  forkSlice_Trauma(): unknown;
  forkSlice_CauseOfDeath(): unknown;
  forkSlice_Anatomy(): unknown;
  /**
   * Adopt a forked material record onto this body — the corpse side of the
   * death fork.
   *
   * **Not a `mergeSlice_`, on purpose.** See {@link MATERIAL_FORK_SLICES}:
   * naming it that would put material state back on the Forkable protocol
   * and make a corpse reanimatable by one ordinary-looking call. Gated to
   * the death choreography.
   */
  adoptMaterialState(slices: Record<string, unknown>): void;

  /**
   * Write every vital sign back to its species baseline.
   *
   * Lives here rather than on `Creature` because the sign→unit and
   * sign→field maps are module-private to this file. Two consumers: the
   * snapshot-healing backstop (a body that came back from storage marked
   * dead) and the death choreography (the body is drained before it is
   * destructed, so nothing dead ever reaches `holder_snapshots`).
   */
  resetVitalsToSpeciesBaseline(): void;
  /**
   * ⭐⭐ Restore the anatomy to the species baseline — every part present,
   * no severed limbs. The corpse/revival counterpart of
   * {@link resetVitalsToSpeciesBaseline}: a body that comes back from the
   * passage comes back WHOLE, exactly as it comes back with full blood and
   * no conditions. ⚠ Without this a decapitated player would reembody
   * headless and the anatomy death floor would re-kill them on arrival —
   * the bricking failure `mortality.md` forbids. NOT a living recovery
   * mechanic (that is the content-facing restore path, slated); this is
   * what resurrection already means.
   */
  resetAnatomyToSpeciesBaseline(): void;
  /**
   * Postmortem-progression seam. Death is living-stop + postmortem-start:
   * living processes freeze and postmortem changes (algor / rigor / livor
   * / decomposition) would begin here. v1 ships ZERO — returns `[]`; the
   * seam exists for a future forensics wave.
   */
  getPostmortemProgressions(): readonly string[];

  // ---------- anatomy — resolves instance-delta → BodyPlan ----------
  getParts(): ResolvedBodyPart[];
  getPart(key: string): ResolvedBodyPart | null;
  /**
   * The parts this body no longer has. (Was `getInjuredParts`, which named
   * the wrong thing — it never returned wounded parts, only absent ones.)
   */
  getMissingParts(): ResolvedBodyPart[];
  /**
   * ⭐⭐ **Take a part off**, permanently — the sever. Marks the part and
   * **every descendant** missing (sever the arm and the hand goes with it),
   * then releases whatever was held or worn on the slots that part carried.
   */
  severPart(key: string, opts?: { lostAtAgeDays?: number; sealed?: 'heat' | 'corrosion' }): void;
  /** The subtree roots this body has lost, as a herd records them (D8). */
  getLostParts(): LostPart[];
  /**
   * ⭐ The age (days) at which a part of this NAME (its key's last segment)
   * was lost, or `null` while it is on the body (D8, W7). Reads the delta
   * alone — never the body — so the variant it decides can be read first.
   */
  partLostAt(name: string): number | null;
  /** ⭐ The part this body IS, when it is only one part of a body (a severed foreleg); null = a whole body (D7). */
  getSubtree(): string | null;
  /**
   * ⭐ Become only the part `key` and what hangs from it (D7): every other
   * part missing, every wound elsewhere gone — so every reader of parts
   * sees just what is there, and none learns the word *subtree*.
   */
  restrictToSubtree(key: string): void;
  /** Is this severable part past saving (function lost, or advanced
   * wound-sepsis) — the amputation trigger (D7). */
  isPartUnsalvageable(key: string): boolean;
  /**
   * ⭐⭐ **Which operation this body will take, or why not** (organism-
   * biology D8, W7) — the one place `operate` is decided: the named
   * operation, else the most urgent the body's wounds call for; the part an
   * operation takes, matched ⛔ only when NAMED (a bare `operate` never
   * castrates); then the posture, the hand's band, its kit and the
   * anaesthesia, in that order.
   */
  operable(named: string | null, ops: readonly OperationDescriptor[], hand: OperatingHand): OperableAnswer;
  /**
   * ⭐ A capacity's band AS THE BODY STANDS (organism-biology D11) — no
   * reconcile. What a sight gate reads under every `describeFor`: the
   * crowded-rooms rule (a room's reading never integrates the viewer).
   */
  capacityAsStands(key: BodyCapacity): FunctionBand;
  /**
   * ⭐⭐ **The body's seasons** (organism-biology D9): walk its species'
   * `phenology` and carry each condition while its trigger holds, relieve
   * it when it stops — the shipped `afflict` / `relieve`, no arm of its
   * own. Called from ONE place, the thermal reconcile, after its cascade;
   * never from a read (D17). An `event` entry is its act's to bring on.
   */
  reconcilePhenology(): void;
  /**
   * ⭐⭐ **How well one part still works** — the axis a wound costs you.
   *
   * `min` along the supply path: a part is only as good as its own tissue,
   * the limb it hangs off, the nerve that reaches it and the vessel that
   * feeds it. A crushed arm takes the hand with it; a cut spine takes both.
   */
  functionAt(key: string): FunctionBand;
  /**
   * ⭐⭐ **How well the body still does a THING** — the surface read.
   *
   * `governs` combines by **min** (one brain: lose it, lose the capacity);
   * `serves` combines by **mean** (two legs: lose one and you hobble). A
   * capacity nothing governs or serves reads `full` — a body that never had
   * hands has no `manipulation` to lose, and that is data, not a guard.
   */
  capacity(key: BodyCapacity): FunctionBand;
  /** The worst capacity scalar `[0,1]` across the body — 1 whole, 0 gone.
   * The labour-indexed tariff prices the shortfall `1 − this` (D13). */
  minCapacityScalar(): number;
  /** Can the part behind this slot still close on something? */
  canGrip(slot: string): boolean;
  /** Can this body still stand on itself? */
  canBearWeight(): boolean;
  /**
   * Why this slot is refused, in prose a player can act on — or `null` if
   * it is not. *"your left hand cannot grip — a fracture of
   * body.arm.left.hand"* rather than "you can't do that."
   */
  slotRefusalReason(slot: string): string | null;
  /** Coarse part→slot coupling: a missing part disables its slots. */
  isSlotDisabledByAnatomy(slot: string): boolean;
  /**
   * Trauma part→slot coupling: an active fracture above the impair
   * threshold at the slot's `bodyPart` greys the slot's affordances. A
   * derived read (heals as the fracture heals), sibling of
   * `isSlotDisabledByAnatomy`.
   */
  isSlotImpairedByCondition(slot: string): boolean;
  /** Whether this body carries the named vital sign at all (D22). */
  hasVitalSign(sign: VitalSign): boolean;
  /** Bands of expressed competence this body currently suppresses. */
  expressionSuppression(): number;

  // ---------- blood (blood build D2/D3/D11) ----------
  /** The ABO phenotype of this body's blood, or `null` for a bloodless
   * clade. Derived from the genotype (pinned or seeded on identity). */
  bloodType(): string | null;
  /** Has this body's blood been tested (its label known)? */
  isBloodTyped(): boolean;
  /** Record that this body's blood has been tested. */
  markBloodTyped(): void;
  /** ⭐ The blood SYSTEM this body belongs to (D3) — the species' declared
   * shared system, or (unauthored) the species' own path. Compatibility is
   * judged on this, not the species. */
  bloodSystemOf(): string;
  /**
   * Would this body give `litres` of blood to `by`, drawing with `tool`?
   * `null` when it would; else the body's refusal. A phlebotomy tool is
   * required; the body must be conscious, above the donor floor and not
   * wan (the marrow reserve).
   */
  bloodDrawRefusal(by: Stuff, tool: Stuff | null): BloodDrawRefusal | null;
  /**
   * ⭐⭐ Draw a unit of blood, as `by` with `tool` (controller-liquidity
   * D9, C10): asks {@link bloodDrawRefusal} itself, spends volume + the
   * marrow reserve, and — when `by` is not the donor — writes the
   * accountability harm record (`consented: false` until the consent seam
   * exists). Returns the stored unit's payload, or the refusal.
   */
  drawBlood(
    litres: number,
    by: Stuff,
    tool: Stuff | null,
  ): ActOutcome<BloodUnit> | BloodDrawRefusal;
  /** Receive blood or a saline expander. Compatible closes the gap to
   * baseline; saline caps at the plasma ceiling; incompatible delivers
   * plasma only and inflicts the graded transfusion reaction.
   *
   * ⭐ `by` — the hand giving it (controller-liquidity W13): a REACTING unit
   * forced into another body is harm on the accountability ledger, and a
   * transfusion that brings a dying body back writes the revival into its
   * chronicle, naming the donor. The body records both; `transfuse` only
   * tells it. Self-use records neither. */
  receiveBlood(spec: {
    litres: number;
    blood: { speciesPath: string; system?: string; type: string; donorIdentityPath?: string } | null;
    expander?: boolean;
    by?: Stuff | null;
  }): { accepted: number; reaction: 0 | 1 | 2 };
  /** Is the body under anaesthesia (an active `sedation` effect)? (D10) */
  isSedated(): boolean;
  /** Active pain relief `[0,1]` from analgesia (D10) — the strongest in
   * force; an entry with `atStage` counts only at/above that stage. */
  analgesiaRelief(): number;
  /**
   * ⭐⭐ **What this body feels** (pain D1) — its wounds and the conditions
   * that declare `pain`, each through its nerves, combined (the worst
   * sets the band, the rest lift it at most half again), scaled by one
   * minus the strongest relief. An unconscious body feels nothing. Read
   * AS THE BODY STANDS — no reconcile (the `capacityAsStands` rule: a
   * room's reading never integrates the viewer). Stores nothing.
   */
  feltPain(): PainRead;
  /** ⭐ What anyone can see (pain S10) — `wincing` at hurting, `agony` in
   * agony, else `null`. Under relief the sign goes with the feeling. */
  painSign(): PainSign | null;

  // ---------- conditions — both kinds, one collection ----------
  getConditions(): readonly ActiveCondition[];
  /**
   * The applier's Phase-1 entry for the persisted `conditions`
   * collection — the seam that normalizes each record's magical
   * provenance tag on the way in. See the implementation note.
   */
  setConditions(conditions: readonly ActiveCondition[]): void;
  hasCondition(pred: (c: ActiveCondition) => boolean): boolean;
  /**
   * **The application veto** — may this condition land on this body at
   * all? Default `{ok: true}`; compose via `super` to refuse.
   *
   * The `canEvict` shape, deliberately: same doctrine (the engine asks,
   * the object decides), same default bias (permission), same doc tier.
   * It is what makes immunity and resistance *expressible* — an
   * amulet-conferred immunity refuses the condition rather than the
   * engine having to keep a registry of who is immune to what.
   */
  canAfflict(condition: ActiveCondition): VetoResult;
  /**
   * Add a condition (a Trauma value or an AfflictionRecord). Returns
   * whether it actually landed — {@link canAfflict} may refuse it.
   * Callers that do not care may ignore the result; callers that report
   * an outcome (`ConditionApi.inflict`) must not.
   */
  afflict(condition: ActiveCondition): boolean;
  /** Remove a condition by reference; true if it was present. */
  relieve(condition: ActiveCondition): boolean;
  /**
   * ⭐⭐ **The one treatment primitive** (D5) — apply a treatment to a
   * wound: run the wound's own `resolve` (dress / set / cool / rewarm /
   * operate), stamp its `careQuality` from `efficacy` (which `mend` reads
   * to scale the treated rate), and seed wound infection when the care was
   * dirty (D11, W-A5). Every consumer — `TreatController`,
   * the `order treatment` board, the nurse's brain — calls THIS; the deed
   * credit and the prose stay caller-side, and verbs stay on the body.
   */
  applyTreatment(wound: Trauma, opts: TreatmentOpts): TreatmentResult;
  /**
   * ⭐⭐ `treat`: **the patient decides** — what is wrong, which of it this
   * remedy can relieve, how hard that is, and what comes of it. A plan to run
   * now (`durationMs: 0`), or the refusal with its reason.
   */
  treatmentPlanFor(req: TreatmentRequest): TreatmentAnswer;
  /**
   * ⭐ The element token (controller-liquidity W8): `cool`, `warm`, `rinse`
   * — what this body has that water or a fire would relieve, and the act
   * that relieves it, run now. A burn or frostbite is treated through
   * {@link applyTreatment} at the element's efficacy and an affliction that
   * declares the element relieved; a caustic still working has its cause
   * washed off.
   */
  treatmentPlanFor(req: ElementTreatmentRequest): ElementTreatmentAnswer;
  /**
   * ⭐ Take the dressing off a wound — `chosen`, or the only dressed one; a
   * choice when several are. The wound's own `reopen` decides: a wound above
   * the clot threshold bleeds again. The bandage is spent, not recovered.
   */
  undressWound(chosen?: Trauma): UndressAnswer;
  /**
   * ⭐ An interrupted operation leaves `wound` OPEN and worse (clinical
   * medicine D7): `worsenBy` added to its severity, its sepsis clock
   * restarted, its care and dressing gone. The body writes its own wound
   * records (controller-liquidity C39 — the controller used to).
   */
  leaveWoundOpen(wound: Trauma, worsenBy: number): void;
  /** The healed-over scars this body keeps (D14) — never a penalty. */
  getScars(): readonly ScarRecord[];
  /** ⭐ D15 — re-break every half-knit fracture under mechanical work
   * `powerW`; returns the wounds it re-broke. Called by `Exerting.exert`. */
  stressStructures(powerW: number): Trauma[];
  /** ⭐⭐ The per-body convalescence factor `k` (D1/D2) — one number a bed,
   * a carer and a spell pay into; `0` when the body is not safe (D3a). */
  convalescenceFactor(): number;
  /** The carer currently tending this body, or null (D8). */
  getCarer(): Stuff | null;
  /** Link/unlink the tending carer + their medicine band (a live fact;
   * `TendingEngagement` owns this — not persisted). */
  _setCarer(carer: Stuff | null, band?: string): void;
  /** ⭐ The next game-time this body silently changes (D19) — the soonest
   * pending transition, or null. A PURE read; the notify alarm is booked
   * from it. */
  nextInterestingAt(): number | null;
  /** Release a sustained magical effect: un-realize, destruct any bound
   * emitter, drop the condition. Expiry and tag-keyed dispel both land here. */
  releaseSustained(s: SustainedEffect): void;
  /** Is the body held fast by a shock's tetany ("can't let go")? The volition
   * gate release / drop / move verbs consult. */
  isTetanized(): boolean;
  /** Is a being-shocked circuit currently closed on this body? */
  isBeingShocked(): boolean;

  // ---------- storage (public for the applier) ----------
  _coreTemperature: Quantity<'K'>;
  _heartRate: Quantity<'bpm'>;
  _respiratoryRate: Quantity<'bpm'>;
  _bloodPressureSystolic: Quantity<'mmHg'>;
  _bloodPressureDiastolic: Quantity<'mmHg'>;
  _spo2: Quantity<'%'>;
  _bloodVolume: Quantity<'L'>;
  causeOfDeath: string | null;
  bodyPartDeltas: Record<string, BodyPartDelta>;
  conditions: ActiveCondition[];
}

/**
 * ⭐ **A condition's own severity axis, in one number.** A stage for a
 * dwelling or banded condition, a load for an infection — whichever the
 * record carries. `applyEffects` scales a signature by it, so one row's
 * declared effect gets worse as that particular condition gets worse and
 * the arm that advanced it never has to know.
 */
/** The law a record's own row declares, or null when a driver owns it. */
function lawOf(record: AfflictionRecord): ProgressionLaw | null {
  const row = ConditionApi.conditions().need(record.templatePath);
  return row?.getProgression()?.law ?? null;
}

function intensityOf(record: AfflictionRecord): number {
  if (record.pathogenLoad !== undefined) {
    // A load is [0,1]; a stage-0 infection is incubating and does nothing.
    return record.stage > 0 ? record.pathogenLoad : 0;
  }
  return Math.max(0, record.stage);
}

/**
 * A body part key rendered as prose — `body.arm.left.hand` → *"left hand"*.
 *
 * The noun is the last segment; a `left`/`right` segment anywhere in the
 * path is the side. Keys are authored, stable and lowercase, so this is a
 * rendering rule and not a lookup table — a body plan that adds a part gets
 * readable prose without touching the engine.
 */
function partPhrase(key: string): string {
  const segments = key.split('.').filter((seg) => seg !== 'body');
  const noun = segments[segments.length - 1] ?? key;
  const side = segments.find((seg) => seg === 'left' || seg === 'right');
  // `body.arm.left` — the side IS the last segment; the noun is what it
  // qualifies.
  if (noun === side) {
    const stem = segments[segments.length - 2] ?? noun;
    return `${side} ${stem}`;
  }
  return side !== undefined ? `${side} ${noun}` : noun;
}

/**
 * ⭐⭐ **A body that has lost something says so when you look at it.**
 *
 * Appends *"Missing the left hand."* to a body's long description, listing
 * only the parts whose loss is not already implied by a larger one: a
 * severed arm marks its hand missing too, and *"missing the left arm and
 * the left hand"* reads as two injuries instead of one. The topmost missing
 * part in each severed subtree is the honest unit.
 *
 * ⚠ Perception-neutral by construction — this is the LONG description,
 * which a viewer only reaches by looking at the body. Whether that body is
 * recognizable, disguised or in the dark is the presentation layer's
 * question, and this does not second-guess it.
 */
function missingPartsAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
): string {
  if (!MixinApi.isVitals(host)) return text;
  // A severed part is not *missing the torso* (D7): it is a foreleg.
  if (host.getSubtree() !== null) return text;
  const missing = host.getMissingParts();
  if (missing.length === 0) return text;
  const topmost = missing.filter(
    (p) =>
      p.parent === null || !missing.some((other) => other.key === p.parent),
  );
  if (topmost.length === 0) return text;
  const phrases = topmost.map((p) => `the ${partPhrase(p.key)}`);
  const list =
    phrases.length === 1
      ? phrases[0]
      : `${phrases.slice(0, -1).join(', ')} and ${phrases[phrases.length - 1]}`;
  const line = `Missing ${list}.`;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** What a body says of a wounded sense, to itself (organism-biology D11). */
const SENSE_WORDS: Record<string, Record<string, string>> = {
  vision: { impaired: 'Your sight is blurred.', failing: 'You can barely see.', lost: 'You cannot see.' },
  hearing: { impaired: 'Your hearing is muffled.', failing: 'You can barely hear.', lost: 'You cannot hear.' },
  smell: { impaired: 'Your sense of smell is dulled.', failing: 'You can barely smell anything.', lost: 'You cannot smell anything.' },
};

/**
 * ⭐ D11 — a wounded sense organ is worded when you `look` at YOURSELF:
 * the eye that is failing is a fact you live with; anyone else's wounds
 * stay `assess`'s. One line per sense below full, read as the body stands.
 */
function sensesAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (host !== viewer || !MixinApi.isVitals(host)) return text;
  const lines: string[] = [];
  for (const sense of ['vision', 'hearing', 'smell'] as const) {
    const said = SENSE_WORDS[sense]?.[host.capacityAsStands(sense)];
    if (said) lines.push(said);
  }
  if (lines.length === 0) return text;
  const line = lines.join(' ');
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * ⭐ A turned joint, to the one it is turned on (*Your left ankle is turned.*);
 * anyone else's stays `assess`'s. A foot turns at the ankle.
 */
function sprainAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (host !== viewer || !MixinApi.isVitals(host)) return text;
  const sites = new Set(
    host.getConditions().flatMap((c) => (c.kind === 'trauma' && c.type === 'sprain' ? [c.site] : [])),
  );
  if (sites.size === 0) return text;
  const line = [...sites].map((s) => `Your ${partPhrase(s).replace(/\bfoot$/, 'ankle')} is turned.`).join(' ');
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** ⭐ D14 — one sentence about a body's most prominent scar, appended to
 * `look`. Never a penalty; the body wears what it survived. */
function scarsAugmenter(text: string, host: Stuff, _viewer: Stuff): string {
  if (!MixinApi.isVitals(host)) return text;
  const scars = host.getScars();
  if (scars.length === 0) return text;
  const worst = [...scars].sort((a, b) => b.peak - a.peak)[0]!;
  const line = `A pale scar marks the ${partPhrase(worst.site)}.`;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * ⭐ A shelled body says what its shell is (organism-biology D3): a crab's
 * look names its carapace's material, read from the outside of its root
 * part. A hide or bare skin says nothing — every animal has one.
 */
function shellAugmenter(text: string, host: Stuff, _viewer: Stuff): string {
  if (!MixinApi.isOrganism(host)) return text;
  const body = host.getBody();
  const root = body?.getParts().find((p) => p.parent === null);
  const skin = root ? body?.integumentAt(root.key)?.skin : undefined;
  if (!skin || skin.form !== 'plate') return text;
  const name = MaterialApi.materials().peek(skin.material)?.getName() ?? skin.material.split('/').pop();
  const line = `Its shell is ${name}.`;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** The cue's verb phrase for a felt band, with a place (*"is hurting"*). */
const PAIN_PLACE_WORD: Record<PainBand, string> = {
  none: '',
  sore: 'is sore',
  hurting: 'is hurting',
  agony: 'is agony',
};
/** …and with no place (*"You are hurting."*). */
const PAIN_SELF_WORD: Record<PainBand, string> = {
  none: '',
  sore: 'You are sore.',
  hurting: 'You are hurting.',
  agony: 'You are in agony.',
};
/** Where a hurt is, as the tail of *"You feel a stinging pain …"*. */
function hurtWhere(h: Hurt): string {
  if (h.place === null) return '';
  return h.deep ? ` somewhere deep in your ${h.place}` : ` in your ${h.place}`;
}

/**
 * ⭐⭐ **Pain on `look`** (pain D10). Yourself: one line per hurt, with its
 * character and place, then *"The pain is dulled."* under relief. Anyone
 * else: the sign only — wincing or in agony; sore shows nothing. The long
 * description is reached by looking, so the viewer's light is `look`'s
 * question, not this one's.
 */
function painAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isVitals(host)) return text;
  let line: string;
  if (host === viewer) {
    const read = host.feltPain();
    const lines = read.hurts.map((h) => `You feel ${h.character}${hurtWhere(h)}.`);
    if (read.dulled) lines.push('The pain is dulled.');
    if (lines.length === 0) return text;
    line = lines.join(' ');
  } else {
    const sign = host.painSign();
    if (sign === null) return text;
    line = sign === 'agony' ? 'They are in agony.' : 'They are wincing.';
  }
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/** The habit a body with no species row sleeps by — a person's (D8). */
const PERSON_SLEEP_HABIT = new SleepHabit({ needH: 8, boutH: 8, depth: 'deep' });

/** Numeric AppSetting read for the sleep dials, falling back to the seed. */
function sleepDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet a world with no AppSettings singleton (a bare test) reads the seed.
    return fallback;
  }
}

/**
 * ⭐ **A sleeper on `look`** (sleep S5). Anyone else sees *"They are
 * asleep."*; yourself, nothing — the BODY row says it.
 */
function sleepAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (host === viewer || !MixinApi.isVitals(host)) return text;
  if (!host.isSleeping() || host.getConsciousness() !== 'asleep') {
    // ⭐ Awake and visibly tired (organism-sleep requirements step 13: a
    // watchman kept up past exhaustion — `look` reads it). Weary and worse
    // show on the body; drowsy is `assess`'s word, not the eye's.
    const band = MixinApi.isExerting(host) ? host.sleepinessBand() : 'none';
    if (band !== 'weary' && band !== 'exhausted') return text;
    const line = `They are ${band}.`;
    return text && text.length > 0 ? `${text}\n\n${line}` : line;
  }
  // A standing sleeper dozes (organism-sleep D11).
  const line = host.sleepWhere() === 'dozing' ? 'They are dozing.' : 'They are asleep.';
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

export function VitalsMixin<TBase extends MixinConstructor>(Base: TBase) {
  // A class DECLARATION, not an expression: legacy decorators are only
  // valid on declarations, and `adoptMaterialState` carries a security
  // gate. Same shape as the shipped `ChattelMixin`.
  class VitalsMixin extends Base implements Vitals {
    static _mixinName = 'VitalsMixin';


    /** A lost part is visible on the body; so is a scar (D14). */
    static markupAugmenters: MarkupAugmenter[] = [
      missingPartsAugmenter,
      sensesAugmenter,
      sprainAugmenter,
      scarsAugmenter,
      shellAugmenter,
      painAugmenter,
      sleepAugmenter,
    ];

    /**
     * ⭐⭐ **The body affords its own first aid.** `treat` and `undress`
     * shipped with NO affordance at all — the views and controllers
     * existed, but nothing anywhere contributed the verbs, so no player
     * could type `treat` at any body in any room (a grep of every
     * `commandContributions` named `medical/rinse.yaml` once and `treat`
     * / `undress` never). The `MetabolicMixin.eat` precedent exactly: a
     * body with a wound is what can dress it, so the affordance lives on
     * the body. Grown by later recovery waves (`tend` · `dose`).
     *
     * ⚠ `self`-scoped — a verb you invoke targeting any reachable body
     * (yourself by default). Inert without a `CommandGiver`, exactly as
     * `eat` is on an animal: a frog composes VitalsMixin and never types.
     */
    static commandContributions: CommandContributions = {
      self: [
        'platform/cmd/medical/treat.yaml',
        'platform/cmd/medical/undress.yaml',
        'platform/cmd/medical/dose.yaml',
        'platform/cmd/medical/tend.yaml',
        // ⭐ Sleep (sleep N12) — a body with a consciousness can let it go,
        // and come back (or shake someone else back).
        'platform/cmd/posture/sleep.yaml',
        'platform/cmd/posture/wake.yaml',
      ],
    };

    static fieldMeta: FieldMeta = {
      _coreTemperature: { persistent: true, marshaller: QuantityMarshaller.pathFor('K'), runtimeState: true },
      _heartRate: { persistent: true, marshaller: QuantityMarshaller.pathFor('bpm'), runtimeState: true },
      _respiratoryRate: { persistent: true, marshaller: QuantityMarshaller.pathFor('bpm'), runtimeState: true },
      _bloodPressureSystolic: { persistent: true, marshaller: QuantityMarshaller.pathFor('mmHg'), runtimeState: true },
      _bloodPressureDiastolic: { persistent: true, marshaller: QuantityMarshaller.pathFor('mmHg'), runtimeState: true },
      _spo2: { persistent: true, marshaller: QuantityMarshaller.pathFor('%'), runtimeState: true },
      _bloodVolume: { persistent: true, marshaller: QuantityMarshaller.pathFor('L'), runtimeState: true },
      causeOfDeath: { persistent: true, runtimeState: true },
      bodyPartDeltas: { persistent: true, runtimeState: true },
      // ⭐ A loss a row authors (organism-biology D7): applied AT MINT only
      // (a seed), through the delta half — so a claw that regrew is never
      // severed again by its own row on a restore.
      lostParts: { authorable: true, seed: true },
      subtree: { persistent: true, runtimeState: true },
      formStage: { persistent: true, runtimeState: true },
      conditions: { persistent: true, runtimeState: true },
      scars: { persistent: true, runtimeState: true },
      // ⭐ Blood build D2. The genotype PIN — authored on an NPC whose
      // story turns on their type (`bloodGenotype: "AO"`); `null` = derive
      // deterministically from identity, so an unrolled body and a rolled
      // one agree and nothing need persist for the ordinary case.
      bloodGenotype: { persistent: true, authorable: true, runtimeState: true },
      // Somebody has tested this body's blood (the label is known).
      bloodTyped: { persistent: true, runtimeState: true },
      vitalsSeededFor: { persistent: true, runtimeState: true },
    };

    // ---------- storage; defaults are the universe-default baselines ----------
    public _coreTemperature: Quantity<'K'> = Quantity.of(
      UNIVERSE_DEFAULT_VITAL_PROFILE.coreTemperature.baseline,
      'K',
    );
    public _heartRate: Quantity<'bpm'> = Quantity.of(
      UNIVERSE_DEFAULT_VITAL_PROFILE.heartRate.baseline,
      'bpm',
    );
    public _respiratoryRate: Quantity<'bpm'> = Quantity.of(
      UNIVERSE_DEFAULT_VITAL_PROFILE.respiratoryRate.baseline,
      'bpm',
    );
    public _bloodPressureSystolic: Quantity<'mmHg'> = Quantity.of(
      UNIVERSE_DEFAULT_VITAL_PROFILE.bloodPressureSystolic.baseline,
      'mmHg',
    );
    public _bloodPressureDiastolic: Quantity<'mmHg'> = Quantity.of(
      UNIVERSE_DEFAULT_VITAL_PROFILE.bloodPressureDiastolic.baseline,
      'mmHg',
    );
    public _spo2: Quantity<'%'> = Quantity.of(
      UNIVERSE_DEFAULT_VITAL_PROFILE.spo2.baseline,
      '%',
    );
    public _bloodVolume: Quantity<'L'> = Quantity.of(
      UNIVERSE_DEFAULT_VITAL_PROFILE.bloodVolume.baseline,
      'L',
    );

    /**
     * ⭐ The species the stocks above were seeded for (dairy, found by the
     * drive). The fields are constructed at the UNIVERSE defaults before
     * any species is known, and nothing re-seeded them: a drafted cow was
     * minted with 5 L of blood against a 40 L baseline and a 30 L floor —
     * dying of exsanguination from her first read, and dead within a day.
     * Every horse and cow shipped with the same defect. A body whose
     * species is not the one it was seeded for takes that species' resting
     * values at its next read.
     */
    public vitalsSeededFor: string | null = null;

    public causeOfDeath: string | null = null;
    public bodyPartDeltas: Record<string, BodyPartDelta> = {};

    /** The losses a row authors (D7) — read once, at mint, by {@link seedLostParts}. */
    public lostParts: LostPart[] | null = null;

    /**
     * ⭐ The life stage whose plan this body's state is keyed to (organism-
     * biology D10) — `''` until first read. When the stage moves onto a
     * different plan (a tadpole into a froglet), `reconcileForm` remaps
     * what the body carries onto the new one and stamps this.
     */
    public formStage = '';

    /** The part this body IS, when it is a severed part (D7); null = whole. */
    public subtree: string | null = null;

    public getSubtree(): string | null {
      return this.subtree;
    }

    public restrictToSubtree(key: string): void {
      const self = this as unknown as Stuff;
      const body = MixinApi.isOrganism(self) ? self.getBody() : null;
      if (!body) return;
      const keep = new Set([key]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const p of body.getParts()) {
          if (!keep.has(p.key) && p.parent !== null && keep.has(p.parent)) {
            keep.add(p.key);
            grew = true;
          }
        }
      }
      const deltas: Record<string, BodyPartDelta> = {};
      for (const p of body.getParts()) {
        if (!keep.has(p.key)) deltas[p.key] = { missing: true };
        else if (this.bodyPartDeltas[p.key]) deltas[p.key] = this.bodyPartDeltas[p.key]!;
      }
      this.bodyPartDeltas = deltas;
      this.conditions = this.conditions.filter((c) => c.kind !== 'trauma' || keep.has(c.site));
      this.subtree = key;
    }
    /**
     * ⭐ Out of the story is out of time (cast-in-winter D7): each
     * condition's `tickedAt` moves by the time the body spent nowhere, so a
     * wound is no further healed and no worse for a night off shift.
     */
    public rebaseClocks(deltaS: number): void {
      const sup = (Base.prototype as { rebaseClocks?: (d: number) => void }).rebaseClocks;
      if (typeof sup === 'function') sup.call(this, deltaS);
      for (const c of this.conditions ?? []) {
        // Every kind carries its own `tickedAt` (the idiom); each shifts.
        switch (c.kind) {
          case 'affliction':
          case 'trauma':
          case 'shock':
          case 'sustained':
          case 'dying':
            if (typeof c.tickedAt === 'number' && c.tickedAt > 0) c.tickedAt += deltaS;
            break;
        }
      }
    }

    public conditions: ActiveCondition[] = [];
    /** ⭐ Healed-over scars the body keeps (D14) — never a penalty, read by
     * `assess` and `look`. Written at the clear sweep from a wound's `peak`. */
    public scars: ScarRecord[] = [];

    /** ⭐ Blood build D2 — the genotype pin (`"AO"` …), or `null` to derive
     * deterministically from identity. Authorable on an NPC row. */
    public bloodGenotype: string | null = null;
    /** Somebody has tested this body's blood (its label is known). */
    public bloodTyped: boolean = false;

    /**
     * Reconcile-on-read reentrancy guard — a plain transient flag, never
     * persisted. Case (1): it protects the wound reconcile from
     * re-triggering itself through the vital-sign reads it performs
     * (`this.getVitalSign('bloodVolume')` inside `reconcileConditions`).
     */
    private _reconcilingConditions = false;

    /**
     * ⭐ **D3a — the last game-time (seconds) this body took acute harm**
     * (a trauma or a shock landed). Transient, never persisted: safety is
     * a live fact, and a body reloaded after an hours-long absence is safe
     * by definition. Read by `convalescenceFactor` to gate mending on
     * *being safe*, identically online, linkdead or logged off — the
     * intent-agnostic answer to combat-logging. Undefined until first harm.
     */
    private _lastHarmedAt: number | undefined = undefined;

    /**
     * ⭐ **The carer currently tending this body** (D8), and their medicine
     * band captured at tend-time. Transient — a carer is a LIVE fact, never
     * persisted; a `TendingEngagement` sets and clears it. Read by
     * `convalescenceFactor`, gated on the carer still being present,
     * conscious and holding the engagement.
     */
    private _carer: Stuff | null = null;
    private _carerBand = 'untrained';

    /**
     * ⭐ **The notify alarm's handle** (D19) — a ONE-SHOT booked at the next
     * interesting transition (a wound-sepsis becoming symptomatic), so the
     * body can tell you it changed instead of the change sitting invisible
     * until you next `look`. Transient; canceled and rebooked on state
     * change. `null` when nothing is pending — a healthy body holds no
     * handle. ⚠ NEVER a recurring timer / cadence / sweep.
     */
    private _notifyHandle: ScheduleHandle | null = null;

    // ---------- vital signs ----------

    public getVitalSign(sign: VitalSign): Quantity<Unit> {
      this.seedFromSpecies();
      // A blood-volume read must reflect any in-flight bleed; a heart-rate
      // read must reflect a fibrillating shock (the electrocution death seam
      // — the previously-undriven heartRate is armed here).
      if (sign === 'bloodVolume' || sign === 'heartRate') {
        this.reconcileConditions();
      }
      return (this as unknown as Record<string, Quantity<Unit>>)[
        VITAL_FIELD[sign]
      ]!;
    }

    /**
     * Take the species' resting values, once per species (see
     * {@link vitalsSeededFor}). A body with no species keeps the universe
     * defaults it was built with; a dead one is not re-seeded.
     */
    private seedFromSpecies(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return;
      const species = self.getSpecies();
      const path = species?.getTemplatePath() ?? null;
      if (path === null || path === this.vitalsSeededFor) return;
      if (self.getLifecycleState() === 'dead') return;
      const profile = (MixinApi.hasPhysiology(species) ? species.getVitalProfile() : null) ?? UNIVERSE_DEFAULT_VITAL_PROFILE;
      for (const sign of VITAL_SIGNS) {
        (this as unknown as Record<string, Quantity<Unit>>)[VITAL_FIELD[sign]] =
          Quantity.of(Math.max(0, profile[sign].baseline), VITAL_UNITS[sign]);
      }
      this.vitalsSeededFor = path;
    }

    public setVitalSign(sign: VitalSign, value: Quantity<Unit>): void {
      assertVitalQuantity(value, sign);
      // Seed first, so a value written after the species is known is the
      // one that stands — never overwritten at the next read.
      this.seedFromSpecies();
      (this as unknown as Record<string, Quantity<Unit>>)[VITAL_FIELD[sign]] =
        value;
    }

    // ---------- the dying clock ----------

    /**
     * The raw record, read straight off storage. Deliberately does NOT
     * reconcile: the band and consciousness readouts call it from *inside*
     * `reconcileConditions`' reentrancy guard, and going back through
     * `getConditions()` there would recurse.
     */
    private hasDyingRecord(): boolean {
      return this.conditions.some((c) => c.kind === 'dying');
    }

    private dyingRecord(): DyingRecord | null {
      for (const c of this.conditions) if (c.kind === 'dying') return c;
      return null;
    }


    public beginDying(
      cause: string,
      windowSec?: number,
      blame?: unknown,
    ): void {
      const existing = this.dyingRecord();
      if (existing) {
        // Already dying: keep the first cause and the first window — a
        // second driver piling on does not shorten the story. Attribution
        // may still land, so combat can stamp a bleed-out it caused.
        if (blame && !existing.accountability) existing.accountability = blame;
        return;
      }
      // ⭐ The window starts NOW, not at the first read: `tickedAt` used
      // to be stamped by the first reconcile, so a body nobody looked at
      // never moved toward death — a fish drowning in a hand stayed
      // "dying" indefinitely, and `release` put it back as a live count
      // (the fishing drive, run 23). The clock that does not freeze on
      // linkdead must not freeze on being unobserved either.
      const record: DyingRecord = {
        kind: 'dying',
        cause,
        windowSec: windowSec ?? HARM_DEFAULTS.DYING_WINDOW_SEC_DEFAULT,
        elapsed: 0,
        tickedAt: WorldClockApi.getNow().rawValue(),
      };
      if (blame) record.accountability = blame;
      this.afflict(record);
    }

    /** See the interface docstring (D24a). */
    public searchRefusal(by: Stuff): ActRefusal<'resists'> | null {
      // who is acting must be who is named (call-security pass D5)
      AccessApi.requireActor(by);
      const self = this as unknown as Stuff;
      if (self.stuffId === by.stuffId) return null;
      // A corpse has lost its agency (the Thing branch) — it cannot resist.
      if (!self.isAgent()) return null;
      return this.getConsciousness() === 'conscious' ? { ok: false, reason: 'resists' } : null;
    }

    public isDying(): boolean {
      this.reconcileConditions();
      return this.hasDyingRecord();
    }

    public getDyingRemainingSec(): number | null {
      this.reconcileConditions();
      const record = this.dyingRecord();
      if (!record) return null;
      return Math.max(0, record.windowSec - record.elapsed);
    }

    public stabilize(): boolean {
      const record = this.dyingRecord();
      if (!record) return false;
      this.relieve(record);
      return true;
    }

    public getDyingCause(): string | null {
      return this.dyingRecord()?.cause ?? null;
    }

    /**
     * See the interface docstring. The causes harm owns: a bleed is pressed,
     * a heart a current stopped is pumped.
     *
     * @hook The innermost `firstAidFor`: the drivers outside (respiration,
     *   thermal regulation, metabolism) override it and chain here.
     */
    public firstAidFor(cause: string | null): StabilizingAct | null {
      if (cause === 'exsanguination') return 'pressure';
      if (cause === 'electrocution') return 'chest-compressions';
      return null;
    }

    /**
     * See the interface docstring. `pressure` stops every outside bleed
     * (not dressed — it still wants a dressing or stitches) for as long as
     * a hand holds it — `HARM_DEFAULTS.PRESSURE_HOLD_SEC` (D12); left
     * undressed past that, the wound bleeds again. While the body is still
     * losing blood (an interior wound, an embedded object, a weeping burn)
     * it is still dying and the record stays. `chest-compressions` brings the
     * heart back to its baseline and lets go of every shock whose circuit
     * is no longer live — a live one drives the heart down again.
     *
     * @hook The innermost `giveFirstAid`: the drivers outside give their own
     *   acts and chain here for the rest; an act nobody owns does nothing.
     */
    public giveFirstAid(act: StabilizingAct, _by: Stuff): boolean {
      const target = this as unknown as Stuff & Vitals;
      if (act === 'pressure') {
        for (const c of this.conditions) {
          if (c.kind !== 'trauma' || c.bleeding !== true || c.dressed === true) continue;
          if (!isPressable(target, c)) continue;
          c.bleeding = false;
          c.pressedUntil = WorldClockApi.getNow().rawValue() + HARM_DEFAULTS.PRESSURE_HOLD_SEC;
        }
        if (this.isLosingBlood()) return !this.hasDyingRecord();
        this.stabilize();
        return true;
      }
      if (act === 'chest-compressions') {
        const baseline = this.getVitalBand('heartRate').baseline;
        this.setVitalSign('heartRate', Quantity.of(baseline, 'bpm'));
        for (const c of [...this.conditions]) {
          if (c.kind === 'shock' && !this.shockCircuitLive(c)) this.relieve(c);
        }
        this.stabilize();
        return true;
      }
      return !this.hasDyingRecord();
    }

    /**
     * ⭐ A hand's pressure runs out (one-clock D12): past `pressedUntil` the
     * stamp clears, and a wound still undressed re-opens through its own
     * `reopen` — which re-arms the bleed only above the clot line, so a
     * wound that clotted under the hand stays shut. A dressing ended it.
     */
    private releasePressure(t: Trauma, nowS: number): void {
      if (t.pressedUntil === undefined || t.pressedUntil > nowS) return;
      t.pressedUntil = undefined;
      if (t.dressed === true || t.bleeding === true) return;
      TRAUMA_BEHAVIOR[t.type].reopen(this as unknown as Vitals, t);
    }

    /**
     * Is this body still LOSING blood, by any drain it carries? The bleed
     * floor's precondition (R2, D13): an undressed bleeding wound, or any
     * condition whose signature drains `bloodVolume` (a burn's weep, a
     * caustic's, an authored row's) while it is still there. A loss that
     * has stopped — pressed, dressed, clotted, a one-time over-draw — is not.
     */
    private isLosingBlood(): boolean {
      const drains = (effects: readonly VitalEffect[] | undefined): boolean =>
        (effects ?? []).some((e) => e.kind === 'vital' && e.sign === 'bloodVolume' && e.perHour < 0);
      return this.conditions.some((c) => {
        if (c.kind === 'trauma') {
          if (c.bleeding === true && c.dressed !== true) return true;
          return c.severity > 0 && drains(TRAUMA_BEHAVIOR[c.type].signature);
        }
        if (c.kind === 'affliction') {
          return intensityOf(c) > 0 && drains(ConditionApi.conditions().need(c.templatePath)?.getSignature());
        }
        return false;
      });
    }

    /**
     * The window ran out — route through the single death transition,
     * which stamps the cause, flips the lifecycle synchronously, and
     * writes the chronicle deed + the accountability row.
     *
     * Fire-and-forget from this sync reconcile: everything a reader can
     * observe happens inside `die`'s synchronous prefix, and only the
     * ledger I/O is deferred. The record's attribution (stamped by
     * whoever put the body in the window) rides along inside `die`.
     */
    private expireDying(record: DyingRecord): void {
      void ConditionApi.die(this as unknown as Stuff, record.cause);
    }

    // ---------- blood (blood build D2/D3/D11) ----------

    /** The resolved genotype string (`"AO"` …): the pin, else a
     * deterministic roll from the species allele table seeded on identity
     * — never `Math.random`, so an unrolled body and a rolled one agree. */
    private resolvedBloodGenotype(): string {
      if (this.bloodGenotype) return this.bloodGenotype;
      const self = this as unknown as Stuff;
      const species = MixinApi.isOrganism(self) ? self.getSpecies() : null;
      const alleles = (MixinApi.hasPhysiology(species) ? species.getBloodGroups()?.alleles : undefined) ?? { O: 1 };
      const seed = Seeded.ofString(MixinApi.isOrganism(self) ? self.bornKey() : (self.getIdentityPath() ?? ''));
      const a = this.drawAllele(alleles, Seeded.unit(seed, 0));
      const b = this.drawAllele(alleles, Seeded.unit(seed, 1));
      return a + b;
    }

    /** One allele drawn from a cumulative frequency table by a unit draw. */
    private drawAllele(alleles: Record<string, number>, u: number): string {
      const entries = Object.entries(alleles);
      const total = entries.reduce((s, [, f]) => s + f, 0) || 1;
      let acc = 0;
      for (const [allele, freq] of entries) {
        acc += freq / total;
        if (u < acc) return allele;
      }
      return entries[entries.length - 1]?.[0] ?? 'O';
    }

    /** Genotype → ABO phenotype (A/B codominant, O recessive). */
    private aboPhenotype(genotype: string): AboPhenotype {
      const hasA = genotype.includes('A');
      const hasB = genotype.includes('B');
      if (hasA && hasB) return 'AB';
      if (hasA) return 'A';
      if (hasB) return 'B';
      return 'O';
    }

    public bloodType(): string | null {
      if (!this.hasVitalSign('bloodVolume')) return null;
      return this.aboPhenotype(this.resolvedBloodGenotype());
    }

    public isBloodTyped(): boolean {
      return this.bloodTyped;
    }

    public markBloodTyped(): void {
      this.bloodTyped = true;
    }

    private speciesPathOf(): string {
      const self = this as unknown as Stuff;
      return MixinApi.isOrganism(self)
        ? (self.getSpecies()?.getTemplatePath() ?? '')
        : '';
    }

    public bloodSystemOf(): string {
      const self = this as unknown as Stuff;
      const species = MixinApi.isOrganism(self) ? self.getSpecies() : null;
      return (MixinApi.hasPhysiology(species) ? species.getBloodGroups()?.system : undefined) || this.speciesPathOf();
    }

    public bloodDrawRefusal(
      _by: Stuff,
      tool: Stuff | null,
    ): BloodDrawRefusal | null {
      const self = this as unknown as Stuff;
      if (!tool || !MixinApi.isTool(tool) || !tool.hasCapability('phlebotomy')) {
        return { ok: false, reason: 'no-tool' };
      }
      if (this.bloodType() === null) return { ok: false, reason: 'no-blood' };
      if (this.getConsciousness() !== 'conscious') {
        return { ok: false, reason: 'not-conscious' };
      }
      const baseline = this.getVitalBand('bloodVolume').baseline;
      const frac = baseline > 0 ? this._bloodVolume.rawValue() / baseline : 0;
      if (frac < BLOOD_DEFAULTS.DONOR_MIN_FRAC) return { ok: false, reason: 'too-low' };
      const marrow = MixinApi.isReserved(self)
        ? (self.getReserve('marrow')?.current.rawValue() ?? 0)
        : 0;
      if (marrow < BLOOD_DEFAULTS.DONATION_MIN_MARROW) return { ok: false, reason: 'wan' };
      return null;
    }

    public drawBlood(
      litres: number,
      by: Stuff,
      tool: Stuff | null,
    ): ActOutcome<BloodUnit> | BloodDrawRefusal {
      const refused = this.bloodDrawRefusal(by, tool);
      if (refused) return refused;
      const self = this as unknown as Stuff;
      if (by.stuffId !== self.stuffId) {
        // ⭐ Blood taken from another body is on the ledger, named to the
        // hand that took it. ⚠ `consented: false` — nothing decides consent
        // yet (deferred seam).
        this.recordHarmBy(by, `phlebotomy:${by.stuffId}:${self.stuffId}`);
      }
      const bv = this._bloodVolume.rawValue();
      this.setVitalSign('bloodVolume', Quantity.of(Math.max(0, bv - litres), 'L'));
      if (MixinApi.isReserved(self) && self.hasReserve('marrow')) {
        self.adjustReserve(
          'marrow',
          Quantity.of(-BLOOD_DEFAULTS.MARROW_COST_PCT_PER_L * litres, '%'),
        );
      }
      const unit: BloodUnit = {
        speciesPath: this.speciesPathOf(),
        system: this.bloodSystemOf(),
        type: (this.bloodType() ?? 'O') as BloodTypeLabel,
        labelled: this.isBloodTyped(),
        donorIdentityPath:
          self.getIdentityPath() ?? self.getTemplatePath() ?? '',
      };
      return { ok: true, facts: unit };
    }

    public receiveBlood(spec: {
      litres: number;
      blood: { speciesPath: string; system?: string; type: string; donorIdentityPath?: string } | null;
      expander?: boolean;
      by?: Stuff | null;
    }): { accepted: number; reaction: 0 | 1 | 2 } {
      const self = this as unknown as Stuff;
      const by = spec.by && spec.by.stuffId !== self.stuffId ? spec.by : null;
      const wasDying = by !== null && this.isDying();
      const result = this.takeBlood(spec);
      if (by !== null) {
        // A reacting unit forced into another body is NON-consented harm (a
        // transfusion just works — there is no consent ladder).
        if (result.reaction > 0) this.recordHarmBy(by, `transfusion:${by.stuffId}:${Date.now()}`);
        // The revival deed (blood D8): whose blood brought them back.
        if (wasDying && !this.isDying()) {
          void this.recordRevival(spec.blood?.donorIdentityPath ?? '');
        }
      }
      return result;
    }

    /** Append a `harm` row naming `by` as the hand (the trap's producer shape). */
    private recordHarmBy(by: Stuff, sessionId: string): void {
      const self = this as unknown as Stuff;
      const victimId = AccountabilityEvent.partyIdOf(self);
      const byId = AccountabilityEvent.partyIdOf(by);
      if (!victimId || !byId) return;
      const person = MixinApi.isOrganism(self) && self.isPerson();
      AccountabilityApi.record({
        kind: 'harm',
        sessionId,
        initiator: byId,
        opponent: victimId,
        victim: victimId,
        killer: byId,
        consented: false,
        person,
        victimFor: AccountabilityEvent.partyForOf(self),
      });
    }

    /** The chronicle remembers a transfusion that revived this body. */
    private async recordRevival(donorIdentityPath: string): Promise<void> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isPersona(self)) return;
      const live = donorIdentityPath
        ? StuffApi.findAllByTemplatePath(donorIdentityPath)[0]
        : undefined;
      const donorName = live ? live.getPresentation() : 'A donor';
      await self.recordChronicleOnce(
        `blood-revival:${donorIdentityPath}:${Date.now()}`,
        {
          kind: 'deed',
          text: `${donorName}'s blood brought you back from the edge.`,
          tags: ['blood', 'revival'],
        },
      );
    }

    /** The volume and the reaction — the body taking what it is given. */
    private takeBlood(spec: {
      litres: number;
      blood: { speciesPath: string; system?: string; type: string } | null;
      expander?: boolean;
    }): { accepted: number; reaction: 0 | 1 | 2 } {
      if (!this.hasVitalSign('bloodVolume')) return { accepted: 0, reaction: 0 };
      const baseline = this.getVitalBand('bloodVolume').baseline;
      const cur = this._bloodVolume.rawValue();
      const ceiling = baseline * METABOLIC_DEFAULTS.PLASMA_RESTORE_CEILING_FRAC;

      // Saline / a plasma expander: raises volume with no cells, capped at
      // the same plasma ceiling drinking obeys — never the last 15 %.
      if (spec.expander) {
        const next = Math.min(ceiling, cur + spec.litres);
        this.setVitalSign('bloodVolume', Quantity.of(next, 'L'));
        return { accepted: next - cur, reaction: 0 };
      }

      const blood = spec.blood;
      if (!blood) return { accepted: 0, reaction: 0 };

      const donor = new BloodType(
        blood.system || blood.speciesPath,
        blood.type as BloodTypeLabel,
      );
      const me = new BloodType(
        this.bloodSystemOf(),
        (this.bloodType() ?? 'O') as BloodTypeLabel,
      );
      const mismatch = donor.mismatchFor(me);

      if (mismatch === 0) {
        // Compatible cells: this is how the last 15 % comes back.
        const next = Math.min(baseline, cur + spec.litres);
        this.setVitalSign('bloodVolume', Quantity.of(next, 'L'));
        return { accepted: next - cur, reaction: 0 };
      }

      // Incompatible: only the plasma fraction lands (capped at the
      // expander ceiling), and the graded reaction fires.
      const plasma = spec.litres * BLOOD_DEFAULTS.PLASMA_FRACTION;
      const next = Math.min(ceiling, cur + plasma);
      this.setVitalSign('bloodVolume', Quantity.of(next, 'L'));
      const add = Math.ceil(
        spec.litres *
          BLOOD_DEFAULTS.REACTION_STAGE_PER_L *
          (mismatch === 2 ? BLOOD_DEFAULTS.SPECIES_MISMATCH_SCALE : 1),
      );
      const existing = this.findAfflictionAt(
        TemplatePaths.circulationTransfusionReaction,
      );
      if (existing) {
        existing.stage += add;
      } else {
        this.afflict({
          kind: 'affliction',
          templatePath: TemplatePaths.circulationTransfusionReaction,
          stage: add,
          elapsed: 0,
        });
      }
      return { accepted: next - cur, reaction: mismatch };
    }

    // ---------- anaesthesia / analgesia reads (D10) ----------

    /** ⭐ Is the body under anaesthesia? True iff an active affliction
     * declares `sedation` at/above its current stage. */
    public isSedated(): boolean {
      for (const c of this.conditions) {
        if (c.kind !== 'affliction') continue;
        const row = ConditionApi.conditions().need(c.templatePath);
        for (const e of row?.getSignature() ?? []) {
          if (e.kind === 'sedation' && c.stage >= e.atStage) return true;
        }
      }
      return false;
    }

    /** ⭐ Is the body SLEEPING — does an active affliction declare `sleep`
     * (sleep D1)? The raw record, with no reconcile: a sleeper who is also
     * sedated is still sleeping, though {@link getConsciousness} answers
     * the deeper state. What the night's slices read. */
    public isSleeping(): boolean {
      for (const c of this.conditions) {
        if (c.kind !== 'affliction') continue;
        const row = ConditionApi.conditions().need(c.templatePath);
        if ((row?.getSignature() ?? []).some((e) => e.kind === 'sleep')) return true;
      }
      return false;
    }

    // ---------- ⭐ sleep (sleep D3) ----------

    /** The rest read held for a span (a reconcile's slices, a night slept
     * elsewhere) — runtime only. */
    private _restHeld: RestRead | null = null;

    public holdRest(read: RestRead | null): void {
      this._restHeld = read;
    }

    public isRestHeld(): boolean {
      return this._restHeld !== null;
    }

    public restRead(): RestRead {
      if (this._restHeld !== null) return this._restHeld;
      const self = this as unknown as Stuff;
      const reasons: RestReason[] = [];
      // The surface: the host occupied, as kept; else the ground.
      let surface = 1.0;
      let host: (Stuff & Postured) | null = null;
      const restingOnNothing = MixinApi.isPosed(self) && !self.getRestingOnPath();
      if (MixinApi.isSlottable(self) && !restingOnNothing) {
        const h = self.getOccupiedHost();
        if (h && MixinApi.isPostured(h)) host = h;
      }
      if (host) {
        surface = host.restQualityAsKept();
        const dirty = (o: Stuff | null): boolean =>
          o !== null && MixinApi.isSoilable(o) && SOIL_BANDS.indexOf(o.soilBand()) >= SOIL_BANDS.indexOf('soiled');
        const room = MixinApi.isContainable(host) ? host.getContainer() : null;
        const floor = room && MixinApi.isAdornable(room) ? (room.getFloor() as unknown as Stuff | null) : null;
        if (dirty(host) || dirty(floor)) reasons.push('soiled');
      } else if (MixinApi.isPosed(self) && self.getPosture() !== Postures.Stand) {
        // ⭐ Lying on nothing is lying on the room's floor (food-and-drink D65),
        // and a floor laid to be slept on (the lounge's cushions) is not *the
        // ground*. Every bare floor rests as the ground always has, 1.0.
        const room = MixinApi.isContainable(self) ? self.getContainer() : null;
        const floor = room && MixinApi.isAdornable(room) ? room.getFloor() : null;
        if (floor && floor.getRestQuality() !== 1) surface = floor.restQualityAsKept();
        else reasons.push('ground');
      }
      // What it wears (S11, derived — no flag on a garment): plate is rigid;
      // past a weight, heavy; anything wet, wet. Loose dry clothes cost nothing.
      let worn = 1.0;
      if (MixinApi.isAttired(self)) {
        const stack = self.wornStack();
        let kg = 0;
        let rigid = false;
        let wet = false;
        for (const g of stack) {
          if (MixinApi.isConstructed(g) && g.getConstruction()?.getForm() === 'plate') rigid = true;
          if (MixinApi.isTangible(g)) kg += g.getMass().rawValue();
          if (MixinApi.isWet(g)) {
            const band = g.getWetnessBand();
            if (band === 'wet' || band === 'soaked') wet = true;
          }
        }
        if (rigid) worn *= sleepDial(AppSettingKeys.sleepRigidComfort, 0.5);
        else if (kg > sleepDial(AppSettingKeys.sleepHeavyWornKg, 8)) worn *= sleepDial(AppSettingKeys.sleepHeavyComfort, 0.7);
        if (rigid || kg > sleepDial(AppSettingKeys.sleepHeavyWornKg, 8)) reasons.push('armor');
        if (wet) {
          worn *= sleepDial(AppSettingKeys.sleepWetComfort, 0.6);
          reasons.push('wet');
        }
      }
      // The heat — the body's heat budget where it lies (sleep D9, W7): a
      // bed's warmth is already in its air term. Cold and hot rest worse.
      // ⚠ Only for a sleeper (B15): the heat is the NIGHT's term — awake,
      // recovery and convalescence read the surface and the clothes as they
      // always did, and thermal regulation prices the cold on its own.
      let heat = 1.0;
      if (MixinApi.isThermalRegulation(self) && this.isSleeping()) {
        const regime = self.heatBudget().regime;
        if (regime === 'shiver') heat = sleepDial(AppSettingKeys.sleepShiverRest, 0.7);
        else if (regime === 'losing') heat = sleepDial(AppSettingKeys.sleepLosingRest, 0.4);
        else if (regime === 'sweat') heat = sleepDial(AppSettingKeys.sleepSweatRest, 0.8);
        else if (regime === 'overheating') heat = sleepDial(AppSettingKeys.sleepOverheatingRest, 0.6);
        if (regime === 'shiver' || regime === 'losing') reasons.push('cold');
        if (regime === 'sweat' || regime === 'overheating') reasons.push('hot');
      }
      return { quality: surface * worn * heat, reasons, host };
    }

    public doesSleep(): boolean {
      const self = this as unknown as Stuff;
      // ⭐ Only a living body sleeps (found by the organism-sleep drive): a
      // shade's species row may not be warm when its body is read, and the
      // unread default would give the undead a night.
      if (MixinApi.isOrganism(self) && !self.isLivingBody()) return false;
      const species = MixinApi.isOrganism(self) ? self.getSpecies() : null;
      // ⭐ A kind sleeps by composing `Sleep` (species W1); a body citing no
      // species keeps the old default.
      return species ? MixinApi.hasSleep(species) : true;
    }

    public sleepsStanding(): boolean {
      const self = this as unknown as Stuff;
      const species = MixinApi.isOrganism(self) ? self.getSpecies() : null;
      return (MixinApi.hasSleep(species) ? species.getSleepHabit()?.standing : undefined) ?? false;
    }

    public fallAsleep(lengthS?: number): SleepAnswer {
      const self = this as unknown as Stuff;
      const no = (reason: Extract<SleepAnswer, { ok: false }>['reason']): SleepAnswer => ({
        ok: false,
        reason,
        facts: {},
      });
      if (!this.doesSleep()) return no('does-not-sleep');
      if (this.getConsciousness() === 'asleep') return no('asleep');
      if (MixinApi.isPosed(self)) {
        const posture = self.getPosture();
        // ⭐ A standing kind dozes on its feet (organism-sleep D11).
        if (posture === Postures.Mounted || (posture === Postures.Stand && !this.sleepsStanding())) {
          return no('sleep-standing');
        }
      }
      // ⭐ Settle the clocks up to the moment the rates change (found by the
      // drive): nothing a sleeper does reconciles its metabolism — every body
      // verb refuses first, and a card's read holds the world still — so the
      // next reconcile would bill the whole night at whatever state holds
      // THEN. Reconcile-on-read means reconcile at the change.
      this.settleBeforeSleepChange();
      this.afflict({ kind: 'affliction', templatePath: TemplatePaths.dormancyAsleep, stage: 0, elapsed: 0 });
      // ⭐ A nap is told by its own row, the verb's (one-clock D3): the
      // sleeper reads one line, never two.
      if (MixinApi.isSensor(self) && lengthS === undefined) {
        MessageApi.scene(self)
          .topic('self.body')
          .toSelf(Mml.compose`You fall asleep.`)
          .toPeers(Mml.compose`${Mml.actor(self)} falls asleep.`)
          .send();
      } else {
        // A body with no senses of its own (a head of stock), or a nap:
        // peers only — `toSelf` needs a Sensor (organism-sleep R5).
        MessageApi.scene(self)
          .topic('self.body')
          .toPeers(Mml.compose`${Mml.actor(self)} falls asleep.`)
          .send();
      }
      this.pokeBodyRow();
      return { ok: true };
    }

    public wake(cause: WakeCause, by?: Stuff): SleepAnswer {
      const self = this as unknown as Stuff;
      // A return always clears the record (found by the finalize audit): a
      // body that comes back under (sedated, low blood) must not stay asleep.
      if (this.getConsciousness() !== 'asleep' && !(cause === 'return' && this.isSleeping())) {
        const facts: Record<string, string> = cause === 'self' ? { self: 'yes' } : { who: self.getPresentation() };
        return { ok: false, reason: 'not-asleep', facts };
      }
      if (by !== undefined && MixinApi.isVitals(by) && by.getConsciousness() !== 'conscious') {
        return { ok: false, reason: 'shaker-asleep', facts: {} };
      }
      // The night is billed asleep up to now, before the record goes.
      this.settleBeforeSleepChange();
      for (const c of [...this.conditions]) {
        if (c.kind !== 'affliction') continue;
        const row = ConditionApi.conditions().need(c.templatePath);
        if ((row?.getSignature() ?? []).some((e) => e.kind === 'sleep')) this.relieve(c);
      }
      // Eyes again: what a phone held while you slept can move now.
      if (MixinApi.isComms(self)) self.noticeTuning();
      // A nap's end is told by the nap's row (the sleep layer's), so here
      // only the room hears it.
      if (cause !== 'return' && cause !== 'nap' && MixinApi.isSensor(self)) {
        const line =
          cause === 'shaken' && by !== undefined
            ? Mml.compose`${Mml.actor(by)} shakes you awake.`
            : cause === 'name'
              ? Mml.compose`Someone says your name, and you wake.`
              : cause === 'harm'
                ? Mml.compose`You wake, hurt.`
                : cause === 'need'
                  ? // ⭐ The first need that wakes one (sanitation): the urge at
                    // its deepest, said with the waking.
                    Mml.compose`You wake. You need to go now.`
                  : Mml.compose`You wake.`;
        MessageApi.scene(self)
          .topic('self.body')
          .toSelf(line)
          .toPeers(Mml.compose`${Mml.actor(self)} wakes.`)
          .send();
      } else if (cause !== 'return') {
        MessageApi.scene(self).topic('self.body').toPeers(Mml.compose`${Mml.actor(self)} wakes.`).send();
      }
      this.pokeBodyRow();
      return { ok: true };
    }

    public rouse(stimulus: SleepStimulus): boolean {
      const self = this as unknown as Stuff;
      if (this.getConsciousness() !== 'asleep') return false;
      const species = MixinApi.isOrganism(self) ? self.getSpecies() : null;
      // No species row: a person's defaults (D8) — deep.
      const habit = (MixinApi.hasSleep(species) ? species.getSleepHabit() : null) ?? PERSON_SLEEP_HABIT;
      const exposure = stimulus.pace !== undefined ? PerceptionApi.motionExposure(stimulus.pace) : 0;
      const cause = habit.wakesTo(stimulus, MixinApi.isNamed(self) ? self.getName() : null, {
        nameDb: sleepDial(AppSettingKeys.sleepWakeNameDb, 60),
        shoutDb: VOCAL_DB.shout,
        exposure,
      });
      if (cause === null) return false;
      return this.wake(cause).ok;
    }

    public sleepWhere(): string | null {
      const self = this as unknown as Stuff;
      if (!this.isSleeping() || this.getConsciousness() !== 'asleep') return null;
      if (!MixinApi.isPosed(self)) return 'asleep';
      if (self.getPosture() === Postures.Stand) return 'dozing';
      const rest = self.currentRest();
      if (rest) return `${rest.phrase} ${rest.host.getPresentation()}`;
      const place = MixinApi.isContainable(self) ? self.getContainer() : null;
      const floor = place && MixinApi.isAdornable(place) ? (place.getFloor() as unknown as Stuff | null) : null;
      return floor ? `asleep on ${floor.getPresentation()}` : 'asleep';
    }

    /** Integrate the body's metabolism up to now, at the old rates (sleep). */
    private settleBeforeSleepChange(): void {
      const self = this as unknown as Stuff;
      // ⭐ The heat first (found by organism-sleep's slow clock jumps): every
      // slice of the metabolic settle reads the core for its Q10 factor, and
      // with the heat's stamp behind, each read PROJECTED the core from that
      // stamp to now — the same solve, once per game-minute of the gap (470
      // solves, ~0.5 s, for a person woken after a night unwatched). Brought
      // current first, the core is stored and each read is the store. The
      // heat keeps no sleep rate, so its settle here bills exactly what its
      // next wake would.
      if (MixinApi.isThermalRegulation(self)) self.reconcileThermalRegulation();
      if (MixinApi.isMetabolic(self)) self.reconcileMetabolism();
    }


    /** Repaint this body's BODY row (its live subscription). */
    private pokeBodyRow(): void {
      const subject = (this as unknown as Stuff).getIdentityPath();
      if (subject) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject });
    }

    /** ⭐ The antibiotic multiplier on infection clearance (D10) — the
     * product of `clearance` `factor` over active afflictions (default 1).
     * Folded into `progressInfection`'s clearance term; NOT an arm. */
    private clearanceBoost(): number {
      let factor = 1;
      for (const c of this.conditions) {
        if (c.kind !== 'affliction') continue;
        const row = ConditionApi.conditions().need(c.templatePath);
        for (const e of row?.getSignature() ?? []) {
          if (e.kind === 'clearance') factor *= e.factor;
        }
      }
      return factor;
    }

    /** ⭐ Pain relief from active analgesia (D10) — the max `relief` over
     * active afflictions, `[0, 1]`; an entry with `atStage` counts only
     * at/above it (pain D7 — alcohol's deeper bands). Read by
     * {@link feltPain} and by {@link operable}'s strain. */
    public analgesiaRelief(): number {
      let relief = 0;
      for (const c of this.conditions) {
        if (c.kind !== 'affliction') continue;
        const row = ConditionApi.conditions().need(c.templatePath);
        for (const e of row?.getSignature() ?? []) {
          if (e.kind === 'analgesia' && c.stage >= (e.atStage ?? 0)) {
            relief = Math.max(relief, e.relief);
          }
        }
      }
      return Math.max(0, Math.min(1, relief));
    }

    // ---------- ⭐⭐ pain — a derived read (pain D1–D7) ----------

    /** A felt total, banded. The epsilon is `bandOf`'s: round decimals
     * are not round in binary. */
    private painBandOf(x: number): PainBand {
      const EPS = 1e-9;
      const at = HARM_DEFAULTS.PAIN_BAND_AT;
      if (x >= at.agony - EPS) return 'agony';
      if (x >= at.hurting - EPS) return 'hurting';
      if (x >= at.sore - EPS) return 'sore';
      return 'none';
    }

    /**
     * ⭐ **Can this part still feel?** (pain D4) — the NERVE path only: the
     * part's `innervatedBy`, else its nearest ancestor's that authors one,
     * recursively through each conduit's own supply. Sensation is lost when
     * any conduit on that path passes nothing (`conduitFunction` 0 —
     * missing, or wounded to severity 3). ⚠ Not `functionScalar`: that
     * mixes in the blood supply, and a tourniquet does not stop a hand
     * hurting. Partial damage passes pain whole (neuropathy is a non-goal).
     */
    private canFeel(
      key: string,
      parts: readonly BodyPart[],
      interior: (k: string) => boolean,
      visited: Set<string>,
    ): boolean {
      const find = (k: string | null): BodyPart | undefined =>
        k === null ? undefined : parts.find((p) => p.key === k);
      let at = find(key);
      while (at && (at.innervatedBy?.length ?? 0) === 0) at = find(at.parent);
      if (!at) return true;
      return (at.innervatedBy ?? []).every((nerve) => {
        if (visited.has(nerve)) return true;
        visited.add(nerve);
        // The nerve itself, and every conduit it runs on up the tree (the
        // lower spine hangs off the upper: a high cut numbs the legs too).
        for (let up = find(nerve); up && interior(up.key); up = find(up.parent)) {
          if (this.conduitFunction(up.key) === 0) return false;
        }
        return this.canFeel(nerve, parts, interior, visited);
      });
    }

    /**
     * The whole pain read, undulled and felt, AS THE BODY STANDS. ⚠ Runs
     * under `_reconcilingConditions` so the consciousness and capacity
     * reads inside it never reconcile (the `noticeGripLost` rule). ⚠ Array
     * methods, no game-time cursor: a pure read, never a progression arm
     * (`lint:condition-arms`).
     */
    private painNow(): {
      conscious: boolean;
      relief: number;
      undulled: PainBand;
      read: PainRead;
    } {
      const none: PainRead = { band: 'none', hurts: [], dulled: false };
      const was = this._reconcilingConditions;
      this._reconcilingConditions = true;
      try {
        // ⭐ A sleeper still feels (sleep S13): only the unconscious and the
        // dead are numb.
        const state = this.consciousnessRead();
        if (state !== 'conscious' && state !== 'asleep') {
          return { conscious: false, relief: 0, undulled: 'none', read: none };
        }
        const self = this as unknown as Stuff;
        const body = MixinApi.isOrganism(self) ? self.getBody() : null;
        const parts = body?.getParts() ?? [];
        const feels = (key: string): boolean =>
          body === null || this.canFeel(key, parts, (k) => body.isInterior(k), new Set());
        const where = (key: string): { place: string | null; deep: boolean } => {
          if (body === null || body.getPart(key) === null) return { place: null, deep: false };
          let at = key;
          let deep = false;
          while (body.isInterior(at)) {
            deep = true;
            const parent = body.getPart(at)?.parent ?? null;
            if (parent === null) break;
            at = parent;
          }
          return { place: partPhrase(at), deep };
        };
        type Source = { raw: number; place: string | null; deep: boolean; character: string };
        const sources: Source[] = [];
        this.conditions.forEach((c) => {
          if (c.kind === 'trauma') {
            const e = TRAUMA_BEHAVIOR[c.type].signature?.find((x) => x.kind === 'pain');
            if (!e || e.kind !== 'pain' || !feels(c.site)) return;
            const weight = c.dressed === true && e.treated !== undefined ? e.treated : e.perSeverity;
            const raw = c.severity * weight;
            if (raw > 0) sources.push({ raw, ...where(c.site), character: e.character });
          } else if (c.kind === 'affliction') {
            const row = ConditionApi.conditions().need(c.templatePath);
            (row?.getSignature() ?? []).forEach((e) => {
              if (e.kind !== 'pain') return;
              if (e.site !== undefined && body?.getPart(e.site) && !feels(e.site)) return;
              const raw = intensityOf(c) * e.perSeverity;
              const at = e.site !== undefined ? where(e.site) : { place: null, deep: false };
              if (raw > 0) sources.push({ raw, ...at, character: e.character });
            });
          }
        });
        sources.sort((a, b) => b.raw - a.raw);
        const worst = sources[0]?.raw ?? 0;
        const others = sources.slice(1).reduce((sum, x) => sum + x.raw, 0);
        const D = HARM_DEFAULTS;
        const total = worst + Math.min(D.PAIN_OTHERS_CAP * worst, D.PAIN_OTHERS_SHARE * others);
        const relief = this.analgesiaRelief();
        const keep = 1 - relief;
        const undulled = this.painBandOf(total);
        const hurts: Hurt[] = sources
          .map((x) => ({ place: x.place, deep: x.deep, character: x.character, band: this.painBandOf(x.raw * keep) }))
          .filter((h) => h.band !== 'none');
        return {
          conscious: true,
          relief,
          undulled,
          read: { band: this.painBandOf(total * keep), hurts, dulled: relief > 0 && undulled !== 'none' },
        };
      } finally {
        this._reconcilingConditions = was;
      }
    }

    public feltPain(): PainRead {
      return this.painNow().read;
    }

    public painSign(): PainSign | null {
      const band = this.feltPain().band;
      return band === 'agony' ? 'agony' : band === 'hurting' ? 'wincing' : null;
    }

    // ---------- the material fork family ----------

    public forkSlice_Vitals(): unknown {
      const out: Record<string, unknown> = {};
      for (const sign of VITAL_SIGNS) {
        out[sign] = (
          this as unknown as Record<string, Quantity<Unit>>
        )[VITAL_FIELD[sign]]!.rawValue();
      }
      // ⭐ A corpse carries its blood type: fork the RESOLVED genotype
      // (concrete, so identity re-rolls can never disagree) + the label.
      out.bloodGenotype = this.resolvedBloodGenotype();
      out.bloodTyped = this.bloodTyped;
      return out;
    }

    public forkSlice_Trauma(): unknown {
      // The wound map as it stood, minus the dying record — the clock is
      // resolved by the transition, and a corpse is not still dying.
      return structuredClone(
        this.conditions.filter((c) => c.kind !== 'dying'),
      );
    }

    public forkSlice_CauseOfDeath(): unknown {
      return { causeOfDeath: this.causeOfDeath };
    }

    public forkSlice_Anatomy(): unknown {
      return structuredClone(this.bodyPartDeltas);
    }

    @CallSecurity(ByConditionLogic)
    @Final
    @Unshadowable
    public adoptMaterialState(slices: Record<string, unknown>): void {
      const vitals = slices.Vitals as Record<string, unknown> | undefined;
      if (vitals) {
        for (const sign of VITAL_SIGNS) {
          const raw = vitals[sign];
          if (typeof raw === 'number') {
            this.setVitalSign(sign, Quantity.of(raw, VITAL_UNITS[sign]));
          }
        }
        // ⭐ A corpse carries its blood type across the fork (D2).
        if (typeof vitals.bloodGenotype === 'string')
          this.bloodGenotype = vitals.bloodGenotype;
        if (typeof vitals.bloodTyped === 'boolean')
          this.bloodTyped = vitals.bloodTyped;
      }
      const trauma = slices.Trauma as ActiveCondition[] | undefined;
      if (Array.isArray(trauma)) this.conditions = structuredClone(trauma);
      const cod = slices.CauseOfDeath as
        | { causeOfDeath: string | null }
        | undefined;
      if (cod) this.causeOfDeath = cod.causeOfDeath;
      const anatomy = slices.Anatomy as
        | Record<string, BodyPartDelta>
        | undefined;
      if (anatomy) this.bodyPartDeltas = structuredClone(anatomy);
    }

    /**
     * Every sign back to its species baseline. Degrades to the universe
     * default profile when no species resolves (a fresh dev DB, a fixture),
     * because the callers — snapshot healing and the death drain — must not
     * throw on a body whose species is missing.
     */
    public resetVitalsToSpeciesBaseline(): void {
      for (const sign of VITAL_SIGNS) {
        const baseline = this.getVitalBand(sign).baseline;
        this.setVitalSign(sign, Quantity.of(baseline, VITAL_UNITS[sign]));
      }
    }

    public resetAnatomyToSpeciesBaseline(): void {
      this.bodyPartDeltas = {};
    }

    /**
     * The survivable band for a sign — from the host's species
     * `vitalProfile`, or the universe default. Requires `OrganismMixin`
     * (runtime-guarded). The "always composed with Organism" rule lives
     * here, not in a comment.
     */
    /**
     * ⭐⭐ **Does this body HAVE this sign at all?** — D22, and it is a
     * deliberate no-op rather than a missing branch.
     *
     * The `constructa`, `plantae` and `fungi` clades exist. A construct
     * that takes an edge blow has a wound, and no bleed, and **that is
     * the honest answer** — not a throw, and not a zero-filled sign it
     * never had. A species says so by authoring the band's `baseline` at
     * zero, which is the shape `VitalProfile` already has (every sign is
     * required, so "absent" cannot mean "missing from the profile").
     *
     * ⚠ It has a test *because* the failure mode is the silent-and-closed
     * one this whole build exists to end: an effect that does nothing
     * because nobody wrote the branch reads exactly like an effect that
     * does nothing because the author said so.
     */
    public hasVitalSign(sign: VitalSign): boolean {
      try {
        return this.getVitalBand(sign).baseline > 0;
      } catch {
        return false; // no species resolved — nothing to perturb
      }
    }

    public getVitalBand(sign: VitalSign): VitalBand {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) {
        throw new Error(
          'VitalsMixin requires OrganismMixin (species band profile)',
        );
      }
      const species = self.getSpecies();
      const profile =
        (MixinApi.hasPhysiology(species) ? species.getVitalProfile() : null) ?? UNIVERSE_DEFAULT_VITAL_PROFILE;
      return profile[sign];
    }

    // ---------- derived readouts (computed every call, never stored) ----------

    /**
     * The accessible band over blood-volume fraction + vitals-out-of-
     * band. Reserves and trauma fold additional
     * load in at the marked seam. A corpse (`lifecycleState: 'dead'`)
     * reads `dead`; a body inside the rescuable window reads `dying`;
     * otherwise the band reflects the *substrate*.
     */
    public getConditionBand(): ConditionBand {
      this.reconcileConditions();
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) {
        throw new Error('VitalsMixin requires OrganismMixin (lifecycle state)');
      }
      if (self.getLifecycleState() === 'dead') return 'dead';
      if (this.hasDyingRecord()) return 'dying';

      const bvBand = this.getVitalBand('bloodVolume');
      const bv = this._bloodVolume.rawValue();
      // Blood volume at/below its survivable floor with no dying record
      // reads `critical`, never `dying` or `dead`: the CLOCK decides dying
      // (the record, above), never the threshold. Since the bleed floor
      // opens the window only while a wound still bleeds (one-clock R2), a
      // body bled to the floor whose bleeding was stopped is no longer
      // dying — and `assess` must not say it is (found by the drive).
      if (bv <= bvBand.survivableMin) return 'critical';

      let severity = 0;
      const bvFraction = bvBand.baseline > 0 ? bv / bvBand.baseline : 1;
      if (bvFraction < 0.95) severity += 1;
      if (bvFraction < 0.8) severity += 1;
      if (bvFraction < 0.65) severity += 1;

      for (const sign of VITAL_SIGNS) {
        if (sign === 'bloodVolume') continue;
        const band = this.getVitalBand(sign);
        const v = this.getVitalSign(sign).rawValue();
        if (v < band.survivableMin || v > band.survivableMax) severity += 1;
      }

      // A floored biological reserve (exhaustion / starvation /
      // dehydration) degrades the body. `isReserved` narrows the host so
      // the reserve surface is type-checked (no duck-typing cast).
      //
      // ⚠ Only a reserve that HAS a floor effect has a floor. `wind` and
      // `alcohol-tolerance` are seeded empty — an untrained body is the
      // honest baseline, not a degraded one — and `lean` at 0 is gaunt
      // in the mirror, not sick. A reserve whose `floorEffect` is null
      // declares that hitting zero means nothing acute.
      if (MixinApi.isReserved(self)) {
        for (const r of self.getReserves().values()) {
          if (
            r.theme === 'biological' &&
            r.floorEffect !== null &&
            r.current.rawValue() <= 0
          ) {
            severity += 1;
          }
        }
      }
      // Active trauma adds load (coarse: each non-trivial wound).
      for (const c of this.conditions) {
        if (c.kind === 'trauma' && c.severity >= 0.5) severity += 1;
      }

      const idx = Math.min(severity, SEVERITY_BANDS.length - 1);
      return SEVERITY_BANDS[idx]!;
    }

    /**
     * Consciousness below death — derived from blood volume + SpO₂.
     * Gates animate verbs like death but is recoverable. A corpse reads
     * `dead`. Head trauma is folded in below.
     */
    public getConsciousness(): Consciousness {
      this.reconcileConditions();
      return this.consciousnessRead();
    }

    /** {@link getConsciousness}'s read, without the reconcile. */
    private consciousnessRead(): Consciousness {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) {
        throw new Error('VitalsMixin requires OrganismMixin (lifecycle state)');
      }
      if (self.getLifecycleState() === 'dead') return 'dead';
      // Dying IS incapacitation. Without this, six of the nine drivers
      // leave a dying body walking and talking: this readout only knows
      // about blood volume, SpO₂ and head trauma, so a body dying of cold,
      // heat, hunger, thirst, toxin or electrocution reads `conscious`
      // right up to the moment it dies. Placed before those reads so the
      // cause makes no difference to the answer.
      if (this.hasDyingRecord()) return 'unconscious';
      // ⭐ Anaesthesia (D10): an active affliction declaring `sedation` at
      // or above its stage takes the body under. After dying (which
      // dominates), before the blood read — a sedated patient reads
      // `unconscious`, so `operate` can proceed and `say` is refused.
      if (this.isSedated()) return 'unconscious';

      const bvBand = this.getVitalBand('bloodVolume');
      const bvFraction =
        bvBand.baseline > 0 ? this._bloodVolume.rawValue() / bvBand.baseline : 1;
      const spo2Band = this.getVitalBand('spo2');
      const spo2 = this._spo2.rawValue();

      // ⭐ **The brain, when there is one.** A plan that authors a part
      // governing `consciousness` gets the honest read — the capacity
      // itself, which a wound to the brain, to the head around it, or to
      // anything its supply runs through all lower. A plan that does not
      // keeps the shipped site rule. ⚠ That fork is a DATA fact, not a
      // guard: nothing asks "is this a biped", it asks "does this body
      // have something that runs consciousness".
      const braindead = this.hasGovernorFor('consciousness')
        ? FUNCTION_BANDS.indexOf(this.capacity('consciousness')) >=
          FUNCTION_BANDS.indexOf('failing')
        : this.conditions.some(
            (c) =>
              c.kind === 'trauma' &&
              c.site.startsWith('body.head') &&
              c.severity >= 0.5,
          );
      if (
        bvFraction < 0.7 ||
        spo2 <= spo2Band.survivableMin ||
        braindead
      ) {
        return 'unconscious';
      }
      // ⭐ Sleep (sleep D1) — LAST, so the answer is always the deepest true
      // one: a sleeper who bleeds out or is sedated reads `unconscious`.
      if (this.isSleeping()) return 'asleep';
      return 'conscious';
    }


    // ---------- ⭐⭐ the function axis (D6) ----------

    /**
     * A part's OWN function — what its own tissue can still do, before
     * anything upstream is consulted. `1 − Σ(severity × lossPerSeverity)`
     * over the wounds sitting on it; `0` if the part is gone.
     */
    /**
     * ⭐⭐ **The per-body convalescence factor `k`** — the one number a
     * bed, a carer and a spell all pay into. Read once per reconcile and
     * multiplied into every wound's `mend` (the healing half of the split
     * — see `Condition.ts` D1). Time is the free heal; care buys RATE.
     *
     *   `k = postureBase × surface.restQuality × surface.convalescence
     *        × (1 + carerBonus) × Π conditionFactors`, floored at
     *   `CONVALESCENCE_FLOOR` — standing on bare ground still knits, slowly.
     *
     * ⭐ **D3a — but only when SAFE.** A body in a live fight, or one
     * harmed within `CONVALESCENCE_SAFE_DELAY`, reads `0` (overriding the
     * floor): it mends nothing. Intent is undetectable — an escaper who
     * force-quits reads exactly like a bad connection — so we never
     * adjudicate intent; we gate on the *situation*, identically whether
     * the player is present, linkdead, or logged off. The gate only
     * delays the START of mending, invisible across an hours-long logout.
     *
     * The carer term is `1` until W-A6 wires the tending engagement; the
     * condition-factor term is `1` until W-B1 adds the `convalescence`
     * effect kind (the mend spell).
     */
    public convalescenceFactor(): number {
      const self = this as unknown as Stuff;
      // D3a — convalescence requires safety. Same rule online / away.
      if (!this.isConvalescenceSafe()) return 0;

      const D = HARM_DEFAULTS;
      // Posture: lying recovers best, standing least.
      const posture = MixinApi.isPosed(self) ? self.getPosture() : 'stand';
      const postureBase =
        POSTURE_REST_BASE[posture] ?? POSTURE_REST_BASE.stand!;

      // The rest surface — its restQuality (also read by stamina recovery)
      // AND its separate `convalescence` (read only here). Same three reads
      // `Metabolic.currentRestQuality` makes, so the two drivers agree on
      // which surface a body is on, without Vitals importing metabolism.
      // ⭐ One rest read (sleep D9): the surface, what the body wears and the
      // heat — so a patient in plate convalesces worse too.
      const rest = this.restRead();
      const restQuality = rest.quality;
      const clinical = rest.host ? rest.host.getConvalescence() : 1.0;

      // The carer term (D8) — a live tending engagement adds `1 + bonus`;
      // the conditions term (D12) — the product of every active affliction's
      // `convalescence` effect (the mend spell authors `3`; a fever could
      // author `0.5`).
      const carer = 1 + this.carerBonus();
      const conditions = this.conditionConvalescenceFactor();

      const k = postureBase * restQuality * clinical * carer * conditions;
      return Math.max(D.CONVALESCENCE_FLOOR, k);
    }

    /**
     * D8 — the bonus a live carer adds to `k`, by their medicine band.
     * Zero unless the carer is present (same container), conscious, and
     * still holds the `medical-tending` engagement — so the read stays
     * honest even between the abort firing and the engagement clearing.
     */
    private carerBonus(): number {
      const carer = this._carer;
      if (!carer) return 0;
      const self = this as unknown as Stuff;
      // Present: the same container.
      if (
        !MixinApi.isContainable(carer) ||
        !MixinApi.isContainable(self) ||
        carer.getContainer() !== self.getContainer()
      ) {
        return 0;
      }
      // Not dead (a corpse tends nobody).
      const lifecycle = (
        carer as unknown as { getLifecycleState?: () => string }
      ).getLifecycleState?.();
      if (lifecycle === 'dead') return 0;
      // Still holding the tending engagement.
      if (
        !MixinApi.isEngaged(carer) ||
        carer.getEngagementByType('medical-tending') === undefined
      ) {
        return 0;
      }
      return HARM_DEFAULTS.CARER_BONUS_BY_BAND[this._carerBand] ?? 0;
    }

    /**
     * D12 — the product of every active affliction's `convalescence` effect.
     * `1` when none declare one. A read-time modifier (the effect is never
     * integrated), so the `mend` spell speeds healing by afflicting a
     * `mending` condition whose signature carries `{kind: convalescence,
     * factor: 3}` — no new Effect kind.
     */
    private conditionConvalescenceFactor(): number {
      return this.conditions
        .filter((c): c is AfflictionRecord => c.kind === 'affliction')
        .flatMap((c) => {
          const row = ConditionApi.conditions().need(c.templatePath);
          return row ? [...row.getSignature()] : [];
        })
        .filter((e) => e.kind === 'convalescence')
        .reduce((prod, e) => prod * (e as { factor: number }).factor, 1);
    }

    public getCarer(): Stuff | null {
      return this._carer;
    }

    public _setCarer(carer: Stuff | null, band = 'untrained'): void {
      this._carer = carer;
      this._carerBand = carer ? band : 'untrained';
    }

    /**
     * D3a — is this body safe enough to mend? Not in a live combat
     * session, and not harmed within `CONVALESCENCE_SAFE_DELAY`. A pure
     * read; the harm stamp is set in `afflict`.
     */
    private isConvalescenceSafe(): boolean {
      const self = this as unknown as Stuff;
      if (CombatApi.sessionFor(self) !== undefined) return false;
      if (this._lastHarmedAt !== undefined) {
        const sinceHarm = WorldClockApi.getNow().rawValue() - this._lastHarmedAt;
        if (sinceHarm < HARM_DEFAULTS.CONVALESCENCE_SAFE_DELAY) return false;
      }
      return true;
    }

    private ownFunction(key: string): number {
      if (this.bodyPartDeltas[key]?.missing === true) return 0;
      let lost = 0;
      for (const c of this.conditions) {
        if (c.kind !== 'trauma' || c.site !== key) continue;
        for (const e of TRAUMA_BEHAVIOR[c.type]?.signature ?? []) {
          if (e.kind !== 'function') continue;
          lost += Math.max(0, c.severity) * e.lossPerSeverity;
        }
      }
      return Math.max(0, Math.min(1, 1 - lost));
    }

    /**
     * What a part upstream still PASSES THROUGH — a conduit's contribution
     * to whatever depends on it. Not the same as its own function: a
     * scratched spine works fine as a spine and also carries the arm's
     * nerve fine, and only a real wound starts cutting the signal.
     *
     * Gone → 0. Otherwise it degrades from `CONDUIT_TOLERANCE` to zero over
     * `CONDUIT_RANGE` of worst-wound severity.
     */
    private conduitFunction(key: string): number {
      if (this.bodyPartDeltas[key]?.missing === true) return 0;
      let worst = 0;
      for (const c of this.conditions) {
        if (c.kind !== 'trauma' || c.site !== key) continue;
        worst = Math.max(worst, c.severity);
      }
      const D = HARM_DEFAULTS;
      const over = (worst - D.CONDUIT_TOLERANCE) / D.CONDUIT_RANGE;
      return Math.max(0, Math.min(1, 1 - Math.max(0, over)));
    }

    /**
     * ⭐⭐ **What still reaches `key` from upstream** — the `min` over every
     * path into it: the limb it hangs off, the nerve that carries it, the
     * vessel that feeds it, and recursively whatever reaches THOSE.
     *
     * ⚠⚠ **The recursion is the whole point, and it is why this is not a
     * flat loop.** The arm is what names the spine in `innervatedBy`; the
     * hand names nothing. A one-level walk therefore asks the arm whether
     * the arm is hurt (it is not) and never asks what reaches the arm — so
     * a severed spine would leave the hand gripping happily, which is the
     * exact case this axis exists to model. A conduit's conduits are your
     * conduits.
     *
     * It also means `innervatedBy` is authored **once, where the supply
     * path diverges from the tree** (at the arm), rather than repeated on
     * every descendant — which is D8's rule, and only true if the walk
     * carries it down.
     *
     * ⚠ **The root is excluded** on purpose: a chest wound is terrible for
     * a hundred reasons and "your hands are weaker" is not one of them.
     * `visited` guards an authored cycle rather than trusting the data.
     */
    private upstreamFunction(
      key: string,
      parts: readonly BodyPart[],
      visited: Set<string>,
    ): number {
      if (visited.has(key)) return 1;
      visited.add(key);
      const part = parts.find((p) => p.key === key);
      if (!part) return 1;
      // The root is a waypoint, never a constraint.
      let f = part.parent === null ? 1 : this.conduitFunction(key);
      for (const next of [
        ...(part.parent !== null ? [part.parent] : []),
        ...(part.innervatedBy ?? []),
        ...(part.suppliedBy ?? []),
      ]) {
        f = Math.min(f, this.upstreamFunction(next, parts, visited));
      }
      return f;
    }

    /**
     * The continuous scalar behind {@link functionAt} — the part's own
     * tissue, capped by everything that reaches it.
     */
    private functionScalar(key: string): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return 1;
      const body = self.getBody();
      if (!body) return 1;
      const parts = body.getParts();
      const part = parts.find((p) => p.key === key);
      if (!part) return 1;

      const visited = new Set<string>([key]);
      let f = this.ownFunction(key);
      for (const next of [
        ...(part.parent !== null ? [part.parent] : []),
        ...(part.innervatedBy ?? []),
        ...(part.suppliedBy ?? []),
      ]) {
        f = Math.min(f, this.upstreamFunction(next, parts, visited));
      }
      return f;
    }

    /**
     * The scalar, banded. `FUNCTION_BANDS` is ordered worst-last.
     *
     * ⚠ **The epsilon is load-bearing, not defensive.** Weights and
     * thresholds are authored as round decimals that are not round in
     * binary: `1 − 3 × 0.2` is `0.3999999999999999`, which lands a hair
     * under the `impaired` edge and reads `failing`. A wound would then
     * band differently depending on whether its severity arrived as one
     * number or as a sum — which is exactly the sort of thing a player
     * would notice and could never explain.
     */
    private bandOf(f: number): FunctionBand {
      const EPS = 1e-9;
      if (f <= 0) return 'lost';
      if (f >= HARM_DEFAULTS.FUNCTION_BAND_FULL - EPS) return 'full';
      if (f >= HARM_DEFAULTS.FUNCTION_BAND_IMPAIRED - EPS) return 'impaired';
      return 'failing';
    }

    public functionAt(key: string): FunctionBand {
      this.reconcileConditions();
      return this.bandOf(this.functionScalar(key));
    }

    /**
     * The continuous capacity read — `min` over governors × `mean` over
     * servers. Exposed only as a band (see {@link capacity}); the limp
     * needs the scalar, which is why it is separate.
     */
    private capacityScalar(key: BodyCapacity): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return 1;
      const body = self.getBody();
      if (!body) return 1;
      let governed = 1;
      let servedSum = 0;
      let servedCount = 0;
      let sustained: number | null = null;
      for (const part of body.getParts()) {
        if (part.governs?.includes(key)) {
          // ⭐ MIN — one brain. Lose it and the capacity is gone; a second
          // organ governing the same thing is a redundancy an author can
          // write, and it correctly does NOT help.
          governed = Math.min(governed, this.functionScalar(part.key));
        }
        if (part.serves?.includes(key)) {
          // ⭐ MEAN — two legs. One gone is a hobble, not a halt.
          servedSum += this.functionScalar(part.key);
          servedCount += 1;
        }
        if (part.sustains?.includes(key)) {
          // ⭐ MAX — two kidneys (organism-biology D6). Any one surviving
          // suffices: the redundancy an organ pair really has.
          sustained = Math.max(sustained ?? 0, this.functionScalar(part.key));
        }
      }
      const served = servedCount > 0 ? servedSum / servedCount : 1;
      return governed * served * (sustained ?? 1);
    }

    /** See {@link Vitals.capacityAsStands}. */
    public capacityAsStands(key: BodyCapacity): FunctionBand {
      return this.bandOf(this.capacityScalar(key));
    }

    public capacity(key: BodyCapacity): FunctionBand {
      this.reconcileConditions();
      return this.bandOf(this.capacityScalar(key));
    }

    /**
     * ⭐ The worst capacity scalar `[0, 1]` across every {@link
     * BODY_CAPACITIES} — how impaired the MOST impaired thing this body
     * does is (1 = whole, 0 = gone). Read by the labour-indexed tariff
     * (D13): the shortfall `1 − this` is how much the harm is costing the
     * body, which the clinic prices against.
     */
    public minCapacityScalar(): number {
      this.reconcileConditions();
      return Math.min(...BODY_CAPACITIES.map((c) => this.capacityScalar(c)));
    }

    /**
     * Whether the part behind `slot` can still close on something. The
     * anatomy gate and the trauma gate, folded: a missing part scores 0 and
     * a wounded one scores its function, so one read answers both.
     */
    public canGrip(slot: string): boolean {
      const part = this.partForSlot(slot);
      if (part === null) return true; // a slot with no anatomy behind it
      return (
        FUNCTION_BANDS.indexOf(this.functionAt(part)) <
        FUNCTION_BANDS.indexOf('failing')
      );
    }

    public canBearWeight(): boolean {
      return (
        FUNCTION_BANDS.indexOf(this.capacity('locomotion')) <
        FUNCTION_BANDS.indexOf('lost')
      );
    }

    public slotRefusalReason(slot: string): string | null {
      const part = this.partForSlot(slot);
      if (part === null) return null;
      if (this.canGrip(slot)) return null;
      if (this.bodyPartDeltas[part]?.missing === true) {
        return `you no longer have that — ${part} is gone`;
      }
      // Name the worst wound in the way, wherever on the path it sits.
      let worst: ActiveCondition | null = null;
      for (const c of this.conditions) {
        if (c.kind !== 'trauma') continue;
        if (c.site !== part && !part.startsWith(`${c.site}.`)) continue;
        if (worst === null || c.severity > worst.severity) worst = c;
      }
      const cause =
        worst !== null
          ? TRAUMA_BEHAVIOR[worst.type].describe(worst)
          : 'the injury';
      return `${part} cannot grip — ${cause}`;
    }

    /**
     * Whether this body plan authors any part that GOVERNS `key`. The
     * honest test for "does this body have one of those" — a plan with no
     * brain is a data fact about that species, never a guard.
     */
    /**
     * ⭐⭐ Does this body have a MISSING part that governs a life-critical
     * capacity? A severed head takes the brain (`consciousness`); a future
     * mangle could take the chest (`circulation` / `respiration`). The
     * anatomy death floor. ⚠ `missing`, not `functionAt === lost`: a
     * badly WOUNDED brain is the consciousness surface's job (it reads
     * `unconscious`), and making a wound lethal here would double-count
     * it. Losing the organ outright is the thing this catches.
     */
    private hasMissingVitalGovernor(): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return false;
      const body = self.getBody();
      if (!body) return false;
      const sustainers = new Map<string, { all: number; missing: number }>();
      for (const part of body.getParts()) {
        const missing = this.bodyPartDeltas[part.key]?.missing === true;
        for (const cap of part.sustains ?? []) {
          const c = sustainers.get(cap) ?? { all: 0, missing: 0 };
          c.all += 1;
          if (missing) c.missing += 1;
          sustainers.set(cap, c);
        }
        if (!missing) continue;
        for (const cap of part.governs ?? []) {
          if (VITAL_GOVERNED_CAPACITIES.has(cap)) return true;
        }
      }
      // ⭐ A SUSTAINED vital capacity is lost when every sustainer is gone
      // (both kidneys), never when one is (D6).
      for (const [cap, c] of sustainers) {
        if (VITAL_GOVERNED_CAPACITIES.has(cap) && c.all > 0 && c.missing === c.all) return true;
      }
      return false;
    }

    private hasGovernorFor(key: BodyCapacity): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return false;
      const body = self.getBody();
      if (!body) return false;
      return body.getParts().some((p) => p.governs?.includes(key));
    }

    /** The `SlotSpec.bodyPart` behind a slot name, or `null`. */
    private partForSlot(slot: string): string | null {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return null;
      const spec = self.getBody()?.getSlots().find((sp) => sp.name === slot);
      return spec?.bodyPart ?? null;
    }

    // ---------- ⭐⭐ circulation (D11) ----------

    /**
     * ⭐⭐ **Blood pressure, derived from blood volume** — and the shape of
     * the curve is the teaching.
     *
     * **Systolic holds, then falls.** Nothing moves until
     * `SHOCK_COMPENSATED_LOSS` (15 %) is gone; past that it falls on
     * `SHOCK_BP_SLOPE`. That plateau is ATLS class II, and it is the single
     * most important fact about haemorrhage: *a patient can be seriously
     * bled with a normal blood pressure right up until they are not.* A
     * model that slid the pressure down smoothly would teach the opposite,
     * and the opposite is what gets people killed.
     *
     * **Diastolic rises first, then falls with it.** Through the
     * compensated phase vasoconstriction pushes the diastolic UP while the
     * systolic holds, so the gap between them closes — a **narrowing pulse
     * pressure**, which is the earliest sign there is and the first thing a
     * clinician actually reads. Past the plateau both fall on the same
     * slope. Dropping them together from the start would have been one
     * line shorter and would have taught a simpler, false thing.
     *
     * **Shock spawns at 30 % and relieves at 25 %** (a hysteresis band, the
     * thermal cascade's shape). The dying window opens at 36 %, so shock
     * always precedes death by a real interval — about 75 seconds at an
     * open bleed — which is what makes a medic able to matter.
     *
     * ⚠ Bloodless clades (no `bloodVolume` sign) fall through untouched.
     */
    private deriveCirculation(): void {
      if (!this.hasVitalSign('bloodVolume')) return;
      const D = HARM_DEFAULTS;
      const bvBand = this.getVitalBand('bloodVolume');
      if (!(bvBand.baseline > 0)) return;
      const loss = Math.max(
        0,
        1 - this._bloodVolume.rawValue() / bvBand.baseline,
      );
      const past = Math.max(0, loss - D.SHOCK_COMPENSATED_LOSS);
      const decompensation = D.SHOCK_BP_SLOPE * past;
      // The compensated rise saturates at the plateau's edge and then
      // stops climbing — vasoconstriction is already maximal.
      const compensation =
        D.SHOCK_DIASTOLIC_RISE *
        (Math.min(loss, D.SHOCK_COMPENSATED_LOSS) / D.SHOCK_COMPENSATED_LOSS);

      if (this.hasVitalSign('bloodPressureSystolic')) {
        const base = this.getVitalBand('bloodPressureSystolic').baseline;
        this.setVitalSign(
          'bloodPressureSystolic',
          Quantity.of(Math.max(0, base * (1 - decompensation)), 'mmHg'),
        );
      }
      if (this.hasVitalSign('bloodPressureDiastolic')) {
        const base = this.getVitalBand('bloodPressureDiastolic').baseline;
        this.setVitalSign(
          'bloodPressureDiastolic',
          Quantity.of(
            Math.max(0, base * (1 + compensation - decompensation)),
            'mmHg',
          ),
        );
      }

      const shock = this.findAfflictionAt(
        TemplatePaths.circulationHypovolemicShock,
      );
      if (loss >= D.SHOCK_LOSS_FRACTION) {
        if (!shock) {
          this.afflict({
            kind: 'affliction',
            templatePath: TemplatePaths.circulationHypovolemicShock,
            stage: 0,
            elapsed: 0,
          });
        }
      } else if (shock && loss < D.SHOCK_RELIEF_FRACTION) {
        this.relieve(shock);
      }
    }

    /** The active affliction record at `path`, or `null`. */
    private findAfflictionAt(path: string): AfflictionRecord | null {
      for (const c of this.conditions) {
        if (c.kind === 'affliction' && c.templatePath === path) return c;
      }
      return null;
    }

    // ---------- locomotion coupling (the limp) ----------

    public drainForLimp(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isReserved(self) || !self.hasReserve('endurance')) return;
      // ⭐⭐ **The limp is now the locomotion capacity, not a wound sum.**
      //
      // It used to add up laceration + avulsion severity at `body.leg.*`,
      // which had three separate holes: a FRACTURED leg cost nothing (the
      // wrong wound types), a MISSING leg cost nothing (a severed part
      // carries no wound — the avulsion that took it heals and clears),
      // and a wound to the spine that paralysed the leg cost nothing
      // (the site was not `body.leg.*`). One read over the capacity
      // closes all three, because every one of them lowers it.
      const shortfall = 1 - this.capacityScalar('locomotion');
      if (shortfall <= 0) return;
      const cost =
        HARM_DEFAULTS.LIMP_DRAIN_PER_SEVERITY *
        HARM_DEFAULTS.LIMP_SHORTFALL_SCALE *
        shortfall;
      self.adjustReserve('endurance', Quantity.of(-cost, '%'));
    }

    // ---------- death seam ----------

    public getCauseOfDeath(): string | null {
      return this.causeOfDeath;
    }
    public setCauseOfDeath(value: string | null): void {
      this.causeOfDeath = value;
    }

    public getPostmortemProgressions(): readonly string[] {
      // v1 ships zero postmortem conditions — the seam, not the content.
      return [];
    }

    // ---------- anatomy resolver (instance-delta → BodyPlan) ----------

    /**
     * The body's parts, each merged with its instance delta. Walks the
     * shared `BodyPlan.bodyParts` and overlays `bodyPartDeltas`. Returns
     * `[]` for a body with no species/bodyplan (no anatomy without a
     * species) — graceful, not an error.
     */
    public getParts(): ResolvedBodyPart[] {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return [];
      const body = self.getBody();
      if (!body) return [];
      return body.getParts().map((part) => ({
        ...part,
        missing: this.bodyPartDeltas[part.key]?.missing ?? false,
      }));
    }

    public getPart(key: string): ResolvedBodyPart | null {
      return this.getParts().find((p) => p.key === key) ?? null;
    }

    /** Re-site a wound aimed at a missing part to its nearest present ancestor; seal on heat/corrosion. */
    private siteOnPresent(t: Trauma): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return;
      const body = self.getBody();
      if (!body || this.bodyPartDeltas[t.site]?.missing !== true) return;
      let key: string | null = t.site;
      let stump: string | null = null;
      while (key !== null && this.bodyPartDeltas[key]?.missing === true) {
        stump = key;
        key = body.getPart(key)?.parent ?? null;
      }
      if (stump && (t.mechanism === 'heat' || t.mechanism === 'corrosion')) {
        this.bodyPartDeltas = { ...this.bodyPartDeltas, [stump]: { ...this.bodyPartDeltas[stump], sealed: t.mechanism } };
      }
      if (key !== null) t.site = key;
    }

    /** See {@link Vitals.partLostAt}. */
    public partLostAt(name: string): number | null {
      for (const [key, d] of Object.entries(this.bodyPartDeltas)) {
        if (d?.missing === true && (key === name || key.endsWith(`.${name}`))) return d.lostAtAgeDays ?? 0;
      }
      return null;
    }

    /** See {@link Vitals.getLostParts}: the topmost missing part of each severed subtree. */
    public getLostParts(): LostPart[] {
      const missing = this.getMissingParts();
      const keys = new Set(missing.map((p) => p.key));
      return missing
        .filter((p) => p.parent === null || !keys.has(p.parent))
        .map((p) => {
          const d = this.bodyPartDeltas[p.key] ?? {};
          return { part: p.key, atAgeDays: d.lostAtAgeDays ?? 0, ...(d.sealed ? { sealed: d.sealed } : {}) };
        });
    }

    /** ⭐ The authored losses (D7), at mint only: the delta half, never a wound or a mint. */
    public seedLostParts(value: LostPart[] | null): void {
      for (const l of value ?? []) {
        if (!l || typeof l.part !== 'string') continue;
        this.severPart(l.part, { lostAtAgeDays: Number(l.atAgeDays) || 0, ...(l.sealed ? { sealed: l.sealed } : {}) });
      }
    }

    /**
     * ⭐⭐ **A part that regrows comes back at the moult** (organism-biology
     * D7): a missing, unsealed subtree root whose part authors `regrows`,
     * lost before the body's latest moult boundary
     * (`floor(age / moultEveryDays) × moultEveryDays`), is restored with
     * its subtree. A crab's claw comes back; a burned stump never does.
     */
    private reconcileRegrowth(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return;
      const sp = self.getSpecies();
      const every = MixinApi.hasPhysiology(sp) ? sp.getMoultEveryDays() : 0;
      if (!(every > 0)) return;
      const age = self.getAgeDays();
      const lastMoult = Math.floor(age / every) * every;
      const body = self.getBody();
      if (!body) return;
      for (const lost of this.getLostParts()) {
        if (lost.sealed) continue;
        if (!body.getPart(lost.part)?.regrows) continue;
        if (!(lost.atAgeDays < lastMoult)) continue;
        const subtree = new Set([lost.part]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const p of body.getParts()) {
            if (!subtree.has(p.key) && p.parent !== null && subtree.has(p.parent)) {
              subtree.add(p.key);
              grew = true;
            }
          }
        }
        const next = { ...this.bodyPartDeltas };
        for (const k of subtree) delete next[k];
        this.bodyPartDeltas = next;
      }
    }

    public getMissingParts(): ResolvedBodyPart[] {
      return this.getParts().filter((p) => p.missing);
    }

    /**
     * ⭐⭐ **The change** (organism-biology D10): one creature, several
     * bodies. `getBody()` already answers the new stage's body; what needs
     * the event is the state keyed to the old plan. Deltas on parts the new
     * body lacks go with them (a tadpole's tail); a wound on such a part
     * passes to its nearest ancestor the new body has; a slot the new plan
     * lacks lets go of what it held; the room is told; `formStage` is
     * stamped. Mass carries — it derives from the curve. The same object,
     * the same identity, the same record.
     */
    private reconcileForm(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return;
      const stage = self.getLifeStage() ?? '';
      if (this.formStage === stage) return;
      const was = this.formStage;
      this.formStage = stage;
      const species = self.getSpecies();
      if (!was || !species) return; // the first stamp
      const oldPlan = species.planFor(was as LifeStage);
      const newPlan = species.planFor((stage || null) as LifeStage | null);
      if (!oldPlan || !newPlan || oldPlan === newPlan) return;
      const variant = self.getVariant();
      const oldBody = species.bodyFor({ ...variant, stage: was as LifeStage });
      const newBody = self.getBody();
      if (!oldBody || !newBody) return;
      const keep = new Set(newBody.getParts().map((p) => p.key));
      const root = newBody.getParts().find((p) => p.parent === null)?.key ?? null;
      const landing = (key: string): string | null => {
        let k: string | null = key;
        while (k !== null && !keep.has(k)) k = oldBody.getPart(k)?.parent ?? null;
        return k ?? root;
      };
      const deltas: Record<string, BodyPartDelta> = {};
      for (const [key, d] of Object.entries(this.bodyPartDeltas)) if (keep.has(key)) deltas[key] = d;
      this.bodyPartDeltas = deltas;
      for (const c of this.conditions) {
        if (c.kind !== 'trauma' || keep.has(c.site)) continue;
        const to = landing(c.site);
        if (to) c.site = to;
      }
      const kept = new Set(newBody.getSlots().map((s) => s.name));
      const lost = oldBody.getSlots().map((s) => s.name).filter((n) => !kept.has(n));
      if (lost.length > 0) this.releaseSlots(lost);
      const before = species.getCommonNames({ ...variant, stage: was as LifeStage })[0];
      const now = self.getCommonNames()[0];
      if (before && now && before !== now && MixinApi.isContainable(self) && self.getContainer()) {
        MessageApi.scene(self)
          .topic('sense.surroundings')
          .toPeers(Mml.compose`The ${before} is a ${now} now.`)
          .send();
      }
    }

    /** Let go of what the named slots hold — to the hands' own rule, or to the place. */
    private releaseSlots(names: readonly string[]): void {
      const self = this as unknown as Stuff;
      if (MixinApi.isCarrying(self)) {
        self.releaseHeld([...names]);
        return;
      }
      if (!MixinApi.isSlotted(self)) return;
      const destination = MixinApi.isContainable(self) ? self.getContainer() : null;
      for (const name of names) {
        for (const occupant of [...self.getOccupants(name)]) {
          self.vacate(name, occupant);
          if (destination !== null && MixinApi.isContainable(occupant)) ContainmentApi.move(occupant, destination);
        }
      }
    }

    /** See {@link Vitals.reconcilePhenology}. */
    public reconcilePhenology(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return;
      const species = self.getSpecies();
      if (!MixinApi.hasPhenology(species)) return;
      const entries = species.getPhenology();
      if (entries.length === 0) return;
      const living = self.isLivingBody();
      let day: number | null | undefined;
      let rising: boolean | null | undefined;
      let core: number | undefined;
      const variant = self.getVariant();
      const stageRank = (s: string | null | undefined): number => (s ? LIFE_STAGE_ORDER.indexOf(s) : -1);
      for (const { condition, trigger: t } of entries) {
        if (t.event) continue; // its act's to bring on and off
        const held = this.conditions.find((c) => c.kind === 'affliction' && c.templatePath === condition);
        let holds = living;
        if (holds && (t.daylightFrom !== undefined || t.season === 'breeding')) {
          const band = t.season === 'breeding' ? species.getBreeding() : t;
          if (!band || band.daylightFrom === undefined || band.daylightTo === undefined) holds = false;
          else {
            if (day === undefined) day = CelestialApi.daylightHere(self);
            if (day !== null) {
              if (t.rising !== undefined && rising === undefined) {
                const yesterday = CelestialApi.daylightHere(self, -86_400);
                rising = yesterday === null ? null : day > yesterday;
              }
              holds = new DaylengthBand({ daylightFrom: band.daylightFrom, daylightTo: band.daylightTo, ...(t.rising !== undefined ? { rising: t.rising } : {}) }).holds(day, rising ?? null);
            }
          }
        }
        if (holds && (t.coreBelowK !== undefined || t.coreAboveK !== undefined)) {
          if (core === undefined) core = this.getVitalSign('coreTemperature').rawValue();
          if (t.coreBelowK !== undefined && !(core < t.coreBelowK)) holds = false;
          if (t.coreAboveK !== undefined && !(core > t.coreAboveK)) holds = false;
        }
        if (holds && t.sex && variant.sex && variant.sex !== t.sex) holds = false;
        if (holds && t.stage && variant.stage && stageRank(variant.stage) < stageRank(t.stage)) holds = false;
        if (holds && t.entire && variant.neutered) holds = false;
        if (holds && !held) {
          this.afflict({ kind: 'affliction', templatePath: condition, stage: 0, elapsed: 0 });
        } else if (!holds && held) {
          this.relieve(held);
        }
      }
    }

    /** See {@link Vitals.operable}. */
    public operable(named: string | null, ops: readonly OperationDescriptor[], hand: OperatingHand): OperableAnswer {
      const self = this as unknown as Stuff;
      const who = { ...(hand.self ? { self: 'yes' } : {}), patient: self };
      const no = (reason: OperableRefusal['reason'], facts: Record<string, unknown> = {}): OperableRefusal =>
        ({ ok: false, reason, facts });
      const wanted = named?.trim() || null;
      if (wanted && !ops.some((o) => o.key === wanted)) return no('no-such-op', { word: wanted });
      // ⛔ An operation that takes a healthy part is matched only when named.
      const pool = wanted ? ops.filter((o) => o.key === wanted) : ops.filter((o) => !o.addresses.part);
      const match = this.operationMatches(pool)[0];
      if (!match) {
        const op = pool[0];
        return op?.addresses.part ? no('no-such-part', { ...who, label: op.label }) : no('nothing-to-operate', who);
      }
      const op = match.op;
      if (op.posture !== 'any' && !(MixinApi.isPosed(self) && self.getPosture() === Postures.Lie)) {
        return no('not-lying', who);
      }
      if (!CompetenceBand.atOrAbove(hand.band, op.competence.band)) {
        return no('unskilled', { label: op.label, band: op.competence.band });
      }
      if (!hand.capabilities.includes(op.instrument)) return no('wrong-kit', { label: op.label });
      // ⭐ The knife wakes a sleeper (sleep D2): asleep counts as conscious.
      const state = this.getConsciousness();
      const conscious = state === 'conscious' || state === 'asleep';
      if (op.anaesthesia === 'required' && conscious) return no('needs-anaesthesia');
      // ⭐ Pain D12 — the body decides what its state costs the table.
      const D = HARM_DEFAULTS;
      const keep = conscious ? 1 - this.analgesiaRelief() : 0;
      const strain: OperationStrain = {
        duration: 1 + (D.CONSCIOUS_DURATION_SCALE - 1) * keep,
        efficacy: 1 - (1 - D.CONSCIOUS_EFFICACY_SCALE) * keep,
      };
      return { ok: true, ...match, strain };
    }

    /** Every operation in `ops` this body's state calls for, most urgent (worst wound) first. */
    private operationMatches(ops: readonly OperationDescriptor[]): { op: OperationDescriptor; wound?: Trauma; partKey?: string }[] {
      const traumas = this.conditions.filter((c): c is Trauma => c.kind === 'trauma' && c.severity > 0);
      const out: { op: OperationDescriptor; wound?: Trauma; partKey?: string }[] = [];
      for (const op of ops) {
        const a = op.addresses;
        if (a.part) {
          const name = a.part;
          const part = this.getParts().find((p) => !p.missing && (p.key === name || p.key.endsWith(`.${name}`)));
          if (part) out.push({ op, partKey: part.key });
          continue;
        }
        if (a.flag === 'unsalvageable') {
          for (const site of new Set(traumas.map((t) => t.site))) {
            if (this.isPartUnsalvageable(site)) out.push({ op, partKey: site });
          }
          continue;
        }
        for (const t of traumas) {
          if (a.flag === 'foreign-body' && t.type !== 'foreign-body') continue;
          if (a.traumaTypes && !a.traumaTypes.includes(t.type)) continue;
          if (a.minSeverity !== undefined && t.severity < a.minSeverity) continue;
          if (a.bleeding === true && t.bleeding !== true) continue;
          if (t.dressed === true && t.type !== 'foreign-body') continue;
          out.push({ op, wound: t });
        }
      }
      return out.sort((x, y) => (y.wound?.severity ?? 5) - (x.wound?.severity ?? 5));
    }

    /**
     * ⭐ **Is this part past saving** (D7) — the amputation trigger. A
     * severable part carrying an active wound, whose own function is
     * `lost`, OR on which the wound-sepsis load has reached the advanced
     * band (≥ 0.8) — the limb the infection has taken. Read by the
     * `amputation` operation; a body never loses a part it can keep.
     */
    public isPartUnsalvageable(key: string): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return false;
      const spec = self.getBody()?.getPart(key);
      if (!spec?.severable) return false;
      const woundHere = this.conditions.some(
        (c) => c.kind === 'trauma' && c.site === key && c.severity > 0,
      );
      if (!woundHere) return false;
      if (this.functionAt(key) === 'lost') return true;
      const sepsis = this.conditions.find(
        (c): c is AfflictionRecord =>
          c.kind === 'affliction' &&
          c.templatePath.endsWith('/' + WOUND_SEPSIS_KEY),
      );
      return (sepsis?.pathogenLoad ?? 0) >= 0.8;
    }

    /**
     * ⭐⭐ **The sever** — the one writer of `BodyPartDelta.missing`, which
     * shipped as a persisted field nothing ever set.
     *
     * Three things happen, in order:
     *
     * 1. **The subtree goes, not the part.** Severing `body.arm.left` marks
     *    `body.arm.left.hand` missing too — anatomy is a tree and a hand
     *    with no arm is not a thing a body can have. The walk is transitive
     *    over `BodyPart.parent`.
     * 2. **What the part held falls.** Every slot whose `SlotSpec.bodyPart`
     *    lies in the severed subtree is vacated and its occupants moved to
     *    wherever the body is — a severed hand drops its sword, it does not
     *    keep gripping it. `Slotted.canOccupy` already refuses *new*
     *    occupancy of a missing part's slots; nothing until now evicted the
     *    occupancy that was already there.
     * 3. **It persists for free.** `bodyPartDeltas` is already
     *    `{persistent, runtimeState}`, so the loss rides
     *    `PersistableApi.capture` through a logout and into a corpse with
     *    no new storage and no migration.
     *
     * Idempotent: severing an already-missing part is a no-op. Unknown keys
     * are ignored — a body plan that does not have the part cannot lose it.
     */
    public severPart(key: string, opts: { lostAtAgeDays?: number; sealed?: 'heat' | 'corrosion' } = {}): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return;
      const body = self.getBody();
      if (!body) return;
      const parts = body.getParts();
      if (!parts.some((p) => p.key === key)) return;

      // (1) the part and every descendant — a fixpoint over `parent`, so
      // depth is irrelevant and the authored order does not matter.
      const severed = new Set<string>([key]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const p of parts) {
          if (severed.has(p.key)) continue;
          if (p.parent !== null && severed.has(p.parent)) {
            severed.add(p.key);
            grew = true;
          }
        }
      }
      const age = opts.lostAtAgeDays ?? (MixinApi.isOrganism(self) ? self.getAgeDays() : undefined);
      for (const k of severed) {
        const delta = this.bodyPartDeltas[k] ?? {};
        delta.missing = true;
        if (k === key) {
          if (age !== undefined && age > 0) delta.lostAtAgeDays = age;
          if (opts.sealed) delta.sealed = opts.sealed;
        }
        this.bodyPartDeltas[k] = delta;
      }

      // (2) release what the lost slots were carrying — a carrier lets go
      // its own way (size and carrying D13: the room hears it).
      // A body with nowhere to be (mid-construction, a test fixture) simply
      // drops the reference — the slot is still released.
      this.releaseSlots(
        body
          .getSlots()
          .filter((spec) => spec.bodyPart !== undefined && severed.has(spec.bodyPart))
          .map((spec) => spec.name),
      );
    }

    public isSlotDisabledByAnatomy(slot: string): boolean {
      // The slot→part relation lives on the slot (`SlotSpec.bodyPart`):
      // resolve the slot's anatomical part, then check whether it's gone.
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return false;
      const spec = self.getBody()?.getSlots().find((s) => s.name === slot);
      if (!spec?.bodyPart) return false;
      return this.getPart(spec.bodyPart)?.missing ?? false;
    }

    /**
     * ⭐⭐ **The effect channel — one interpreter every arm routes
     * through.**
     *
     * A condition's `signature` (a `Condition` row's, or a
     * `TraumaBehavior`'s) says what carrying it does to the body; this
     * applies it. `intensity` is the condition's own severity axis —
     * a stage, a wound severity, a pathogen load — so one row's effect
     * scales with how bad that particular condition has got, and the arm
     * that advanced it does not need to know what the effect was.
     *
     * ⚠ **Rates, integrated over elapsed game-time.** Nothing here fires
     * "once per tick": there is no tick. The whole condition machinery is
     * reconcile-on-read, so an effect that is not a rate has no
     * well-defined meaning across an absence — which is exactly why the
     * shipped `{sign, delta}` shape was never wired to anything.
     *
     * The two read-only kinds (`capability`, `expression`) are no-ops
     * here: they are consulted at the surface that cares, not integrated.
     */
    /**
     * @hook ⭐ Where a condition's `reserve` effect lands (sanitation D8): the
     * reserve moves by `pct` points. The one place a condition's drain
     * lands, so a body with somewhere for the water to GO can say where
     * (`EliminationMixin`: a gut infection's water leaves by the bowel).
     * Compose via `super`.
     */
    public drainReserveByEffect(
      effect: Extract<VitalEffect, { kind: 'reserve' }>,
      pct: number,
    ): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isReserved(self)) return;
      self.adjustReserve(effect.reserve, Quantity.of(pct, '%'));
    }

    private applyEffects(
      effects: readonly VitalEffect[] | undefined,
      intensity: number,
      elapsedSec: number,
    ): void {
      if (!effects || effects.length === 0) return;
      const hours = elapsedSec / VITALS_DEFAULTS.SECONDS_PER_HOUR;
      if (!(hours > 0) || !(intensity > 0)) return;
      const self = this as unknown as Stuff;
      for (const e of effects) {
        switch (e.kind) {
          case 'vital': {
            // ⚠⚠ **A sign this species does not have is a NO-OP, and a
            // deliberate one** (D22). A construct that takes an edge blow
            // has a wound and no bleed, and that is the honest answer —
            // not a throw, and not a zero-filled sign it never had.
            if (!this.hasVitalSign(e.sign as VitalSign)) break;
            const cur = this.getVitalSign(e.sign as VitalSign);
            this.setVitalSign(
              e.sign as VitalSign,
              Quantity.of(
                Math.max(0, cur.rawValue() + e.perHour * intensity * hours),
                cur.unit,
              ),
            );
            break;
          }
          case 'reserve': {
            if (!MixinApi.isReserved(self)) break;
            if (!self.hasReserve(e.reserve)) break;
            this.drainReserveByEffect(e, e.pctPerHour * intensity * hours);
            break;
          }
          // `function`, `expression` and `convalescence` are DERIVED READS
          // — consulted by `functionAt` / `capacity`, `expressionSuppression`
          // and `convalescenceFactor` respectively, never integrated. Listed
          // so the switch stays total.
          case 'function':
          case 'expression':
          case 'convalescence':
          // ⭐ `pain` is a read too — `feltPain` (pain D2).
          case 'pain':
            break;
        }
      }
    }

    /**
     * ⭐⭐ **How many bands of expressed competence this body is currently
     * costing its owner.**
     *
     * Derived on read from the `expression` effects of the active
     * conditions, each scaled by its own taper — a condition at stage 6
     * of 12 costs half what it did at stage 0. Zero for a body carrying
     * nothing that suppresses.
     *
     * ⚠⚠ **It never touches the Transcript.** Being diminished is a fact
     * about the body right now, not a rewriting of what you have done;
     * the record stays byte-identical and `chronicle` shows no new row.
     * That is the whole difference between *punishment* and *a lie about
     * your history*.
     */
    public expressionSuppression(): number {
      let bands = 0;
      for (const c of this.getConditions()) {
        if (c.kind !== 'affliction') continue;
        const row = ConditionApi.conditions().need(c.templatePath);
        const sig = row?.getSignature();
        if (!sig) continue;
        for (const e of sig) {
          if (e.kind !== 'expression') continue;
          // The taper: a `by: rest, atStage: N` condition fades toward
          // clear, and what it costs fades with it.
          const atStage = row?.getResolution()?.atStage;
          const frac =
            atStage && atStage > 0
              ? Math.max(0, 1 - c.stage / atStage)
              : 1;
          bands = Math.max(bands, Math.ceil(e.bands * frac));
        }
      }
      return bands;
    }

    public isSlotImpairedByCondition(slot: string): boolean {
      // ⭐⭐ One read, and no rule of its own: the slot is impaired exactly
      // when the part behind it cannot grip.
      //
      // This was a boolean cliff — a wound either declared a `capability`
      // effect and crossed its threshold, or the slot was perfectly fine.
      // Two wounds that each sat just under the line were free, and a
      // wound on the ARM never touched the hand's slot at all. The
      // function axis fixes both for nothing: it composes along the path
      // and it composes across wounds. A missing part folds in too (it
      // scores 0), so this and `isSlotDisabledByAnatomy` now answer from
      // the same place.
      return !this.canGrip(slot);
    }

    // ---------- conditions (both kinds, one collection) ----------

    public getConditions(): readonly ActiveCondition[] {
      this.reconcileConditions();
      return this.conditions;
    }

    /**
     * Phase-1 hydrate entry for `conditions` (the applier prefers a
     * `set<Field>` method over the bracket-assign fallback).
     *
     * The one invariant it enforces: **magical provenance is normalized
     * on the way in.** The tag split specified-by from fired-by
     * (requirements D2), and rows written before that split carry a
     * single `caster` field. A legacy row reads as both — which is the
     * honest reading, since before items existed the specifier and the
     * firer were the same object. A malformed tag is dropped rather than
     * carried, so a dispel scan never keys off a corrupt mark.
     */
    public setConditions(conditions: readonly ActiveCondition[]): void {
      if (!Array.isArray(conditions)) return;
      this.conditions = conditions.map((c) => {
        if (c == null || typeof c !== 'object') return c;
        if (!('magicOrigin' in c) || c.magicOrigin === undefined) return c;
        const normalized = MagicGrid.normalizeProvenance(c.magicOrigin);
        // A sustained effect IS magic — a tag that will not normalize
        // makes the record meaningless, so drop the tag and let the
        // sustained arm release it on the next reconcile.
        return { ...c, magicOrigin: normalized } as ActiveCondition;
      });
    }

    /**
     * ⭐⭐ **Advance ONE affliction under the law its own row declares,
     * then apply what that row says it does.**
     *
     * This is the collapse. Three arms — `decayingMagic`, `infections`,
     * `progressing` — each discriminated by *which optional field happens
     * to be set on the record* (`magicOrigin`, `pathogenLoad`, neither),
     * become one, dispatching on `progression.law`. The discriminator
     * moves from the shape of the record to **what the author said**,
     * which is what lets a fourth law be a row rather than a fourth arm.
     *
     * ⚠ The laws are the mechanisms the census already named, not new
     * ones: `stage` is the dwell counter, `decay` is the magic fade,
     * `logistic` is the in-host population, `burden` reads a toxin's live
     * amount. Nothing changed about any of them except who chooses.
     *
     * Every law is followed by `applyEffects` over the row's `signature`,
     * so **what a condition does is independent of how it progresses** —
     * the rule the whole ratchet exists to enforce.
     */
    private progressAffliction(
      record: AfflictionRecord,
      elapsedSec: number,
      nowS: number,
    ): void {
      const row = ConditionApi.conditions().need(record.templatePath);
      if (!row) return;
      const spec = row.getProgression();
      switch (spec?.law) {
        case 'stage': {
          // Dwell time moves the stage. Before this arm existed, a body
          // three days into starvation staged identically to one that had
          // missed lunch.
          if (!(spec.intervalMs && spec.intervalMs > 0)) break;
          record.elapsed += elapsedSec * 1000;
          record.stage = Math.floor(record.elapsed / spec.intervalMs);
          break;
        }
        case 'decay': {
          // A landed impulse fades. The row may set its own rate; the
          // magic dial is the fallback the shipped rows still use.
          const rate =
            spec.decayPerSec ??
            magicDial(AppSettingKeys.magicDreadDecayPerSec, 0.005);
          record.stage -= rate * elapsedSec;
          if (record.stage <= 0) {
            this.relieve(record);
            return;
          }
          break;
        }
        case 'logistic': {
          this.progressInfection(record, elapsedSec, nowS);
          // `progressInfection` may have relieved the record outright.
          if (!this.conditions.includes(record)) return;
          break;
        }
        case 'burden':
          // Handled in the arm's pre-pass: a live read needs no elapsed
          // time, and must not sit behind the presence-freeze guards.
          break;
        default:
          break; // `null` — a driver outside the collection owns the clock
      }
      // ⭐ …and then, whatever the law, what the row SAYS it does.
      this.applyEffects(
        row.getSignature(),
        intensityOf(record),
        elapsedSec,
      );
      // A self-resolving condition clears itself at its declared stage.
      const res = row.getResolution();
      if (
        res?.by === 'rest' &&
        res.atStage !== undefined &&
        record.stage >= res.atStage
      ) {
        this.relieve(record);
      }
    }

    /**
     * Derive the stage of every `law: burden` affliction from the live
     * burden the metabolism carries. Clock-free by construction; called
     * before any of the time-integrating arms.
     */
    private reconcileBurdenStages(): void {
      for (const c of this.conditions) {
        if (c.kind !== 'affliction') continue;
        if (lawOf(c) !== 'burden') continue;
        this.progressBurden(c);
      }
    }

    /**
     * ⭐ **The burden law** — a toxin's stage is a live read of how much
     * of it the body is carrying, banded by the row's own
     * `toxinBehavior.bands`.
     *
     * ⚠ This is the arm that retires the eighth mechanism.
     * `Metabolic.reconcileToxinConditions` kept the state OUTSIDE the
     * condition collection and mirrored a band into `stage` from there —
     * two owners of one field, which is why `progressAffliction` used to
     * carry an explicit "skip anything with a `toxinBehavior`". Reading
     * the burden from here makes the condition's own arm the only writer.
     */
    private progressBurden(record: AfflictionRecord): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isMetabolic(self)) return;
      const type = record.templatePath.startsWith(
        TemplatePathPrefixes.metabolismCondition,
      )
        ? record.templatePath.slice(
            TemplatePathPrefixes.metabolismCondition.length,
          )
        : '';
      if (!type) return;
      const bands = self.toxinBandsFor(type);
      if (!bands || bands.length === 0) return;
      const level = self.toxinLevelFor(type);
      // The same reduce the parallel store used — one owner now.
      record.stage = bands.reduce(
        (acc, b) => (level >= b.threshold ? Math.max(acc, b.severity) : acc),
        0,
      );
    }

    /**
     * ⭐ `trace` (sanitation D19): this body's illness began, and it came
     * from `carrier`'s hands — the one third-person telling lands in both
     * chronicles. Non-durable: handed to the matcher once, at symptom onset.
     * `organism` is the pathogen's own word (the condition row's leaf).
     */
    private traceIllness(carrier: string, conditionPath: string): void {
      const sick = (this as unknown as Stuff).getIdentityPath();
      if (!sick || carrier === sick) return;
      const organism = conditionPath.split('/').pop() ?? '';
      const act = ExecutionContextApi.getCurrentAct();
      NarrativeApi.occurred(
        Object.freeze({
          beat: 'trace',
          roles: Object.freeze({ carrier, sick }),
          params: Object.freeze({ organism }),
          witnesses: [],
          // Hands found by the illness, not by an eye: neither saw the other.
          perceived: Object.freeze({}),
          actId: act?.actId ?? '',
          causeId: act?.causeId ?? null,
          at: WorldClockApi.getNow().rawValue(),
          where: null,
          durable: false,
        }),
      ).catch((err: unknown) => console.error('narrative: a trace was not read', err));
    }

    /**
     * ⭐⭐ **Grow (or clear) one infection over `elapsedSec`, and derive
     * what it is doing to the body.**
     *
     * The load moves at a NET rate: the organism's authored in-host growth
     * against the body's own clearance. Both terms are per game-hour and
     * the integration is closed-form logistic, so the same arithmetic
     * serves a moment and an overnight absence.
     *
     * ⭐ **D12 — resistance is thin, and deliberately.** There is no immune
     * memory, no exposure history and no per-pathogen resistance. How well
     * a body fights this off is one read of how well the body is doing at
     * all: a healthy one clears faster than a critical one, and that is
     * the whole model. Anything richer belongs to the disease build.
     *
     * ⭐ **Nothing new kills anyone (criterion 16).** A severe infection
     * drains the body's HYDRATION, which is what dysentery actually does —
     * and dehydration already has a lethal cascade with a rescuable dying
     * window at the end of it. The illness does not need a death path of
     * its own and does not get one.
     */
    private progressInfection(
      record: AfflictionRecord,
      elapsedSec: number,
      nowS: number,
    ): void {
      const key = record.templatePath.startsWith(
        TemplatePathPrefixes.pathogenCondition,
      )
        ? record.templatePath.slice(
            TemplatePathPrefixes.pathogenCondition.length,
          )
        : '';
      const behavior = key ? MaterialApi.pathogenBehaviorOf(key) : null;
      if (!behavior) return; // an unwarmed row leaves the load alone

      const hours = elapsedSec / VITALS_DEFAULTS.SECONDS_PER_HOUR;
      const growth = behavior.inHostPerHour ?? 0;
      const clearance =
        VITALS_DEFAULTS.INFECTION_CLEARANCE_PER_HOUR *
        // ⚠ Safe from inside the reconcile: `_reconcilingConditions` is
        // set, so `getConditionBand`'s own `reconcileConditions()` call
        // returns immediately. That guard is what makes the vital-sign
        // reads in this whole method non-reentrant.
        infectionResistance(this.getConditionBand()) *
        // ⭐ The antibiotic (D10): an active `clearance` effect multiplies
        // how fast the body clears the population — the sepsis counterplay.
        this.clearanceBoost();
      const net = growth - clearance;
      const l0 = Math.max(0, Math.min(1, record.pathogenLoad ?? 0));

      let load: number;
      if (net === 0 || l0 <= 0) {
        load = l0;
      } else if (net > 0) {
        const g = Math.exp(net * hours);
        load = Number.isFinite(g)
          ? Math.min(1, (l0 * g) / (1 - l0 + l0 * g))
          : 1;
      } else {
        load = l0 * Math.exp(net * hours);
      }
      record.pathogenLoad = load;

      // ⭐ Cleared. The body won; the record goes, and it goes quietly.
      if (load <= VITALS_DEFAULTS.INFECTION_CLEARED_LOAD) {
        this.relieve(record);
        return;
      }

      // ⭐ The incubation: no stage, no signs, nothing to assess, until
      // the organism has had its hours. This is why illness arrives well
      // after the meal — you have to reason backwards to what you DID.
      if (record.symptomsAt !== undefined && nowS < record.symptomsAt) {
        record.stage = 0;
        return;
      }
      // ⭐ The symptoms have begun: an illness that remembers whose hands
      // carried it is traced to them now, once (sanitation D19).
      if (record.carriedFrom !== undefined) {
        const carrier = record.carriedFrom;
        delete record.carriedFrom;
        this.traceIllness(carrier, record.templatePath);
      }
      record.elapsed += elapsedSec * 1000;
      record.stage = Math.min(
        3,
        Math.max(1, Math.ceil(load / VITALS_DEFAULTS.INFECTION_STAGE_LOAD)),
      );

      // ⭐⭐ **The fluid loss is the ROW's now.** It used to be
      // hard-coded here — the ONE effect any affliction had on a body
      // anywhere in the engine, for pathogens only, that no row asked
      // for and no row could ask for. Every pathogen row authors it as a
      // `reserve` effect on its `signature`, and the affliction arm
      // applies it through `applyEffects` like any other. Nothing about
      // the outcome changed; what changed is who gets to say so.
    }

    /**
     * Reconcile-on-read wound progression — the harm driver, reconcile
     * style (the metabolism / thermal / respiration precedent, NOT a
     * recurring push tick). For each active trauma, integrate the in-session
     * game-time elapsed since its `tickedAt` stamp through the trauma's
     * `tick`, relieve any wound healed to (near) zero, then check the
     * bleed→death floor. Called at the top of the reads that must reflect
     * the current bleed (`getVitalSign('bloodVolume')`, `getConditionBand`,
     * `getConsciousness`, `getConditions`).
     *
     * **Presence-freeze parity** with `Metabolic.reconcileMetabolism`:
     * first-touch stamp, linkdead re-stamp and the `elapsed <= 0` guard
     * (no far-past guard: sleep D14 — a logout is billed as a night). Cheap no-op
     * when no world clock runs (unit tests stay idle) or no trauma is
     * active. The `_reconcilingConditions` guard makes the vital-sign reads
     * this method performs non-reentrant.
     */
    /**
     * Was this body conscious at the last reconcile? Runtime only — a
     * restored body that comes back under lets go on its first read, which
     * is the honest answer (an unconscious hand holds nothing).
     */
    private _wasConscious: boolean | null = null;

    private reconcileConditions(): void {
      if (this._reconcilingConditions) return;
      // ⭐ The room's reading holds the world still (crowded-rooms D15): a
      // card's projection of a body reads it as its last reconcile left it.
      if (ExecutionContextApi.worldHeldStill) return;
      // ⭐ A dying window the METABOLISM can end (thirst, hunger) is honest
      // only once the metabolism is current: water drunk and absorbed takes
      // the body out (the cascade's `stabilize`), and the window must not
      // tick on past it. Without this a read of the conditions (`assess`,
      // `isDying`) lagged a rescue the reserve had already paid for — and
      // with nothing reading a reserve, the window could kill a body that
      // had drunk (found by the one-clock drive). Only while dying: cheap.
      const self = this as unknown as Stuff;
      if (this.hasDyingRecord() && MixinApi.isMetabolic(self)) self.reconcileMetabolism();
      this.reconcileConditionsNow();
      this.noticeGripLost();
      this.noticePain();
    }

    /**
     * ⭐ A grip that fails lets go (size and carrying D13): when the body
     * goes under — unconscious, dying (which reads unconscious), sedated —
     * what its hands hold falls to the place. Worn things stay; death's
     * own move to the corpse follows for everything else.
     */
    private noticeGripLost(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self) || self.getLifecycleState() === 'dead') return;
      // Empty hands have nothing to let go: no consciousness read (it reads
      // every active affliction's condition row) for a body holding nothing.
      if (!MixinApi.isCarrying(self) || self.heldThings().length === 0) return;
      // The read must not reconcile again: we just did.
      this._reconcilingConditions = true;
      let state: Consciousness;
      try {
        state = this.consciousnessRead();
      } finally {
        this._reconcilingConditions = false;
      }
      // ⭐ A sleeper keeps its grip (sleep D2): only going under lets go.
      const holds = state === 'conscious' || state === 'asleep';
      const was = this._wasConscious;
      this._wasConscious = holds;
      if (!holds && was !== false) {
        self.releaseHeld();
      }
    }

    // ---------- ⭐⭐ the pain notice (pain D8) — runtime only, never persisted ----------
    /** The felt band last told to the body (`null` = not yet seeded this
     * session: a restart's first read is silent). */
    private _painNoted: PainBand | null = null;
    /** The undulled band last noted — recovery is IT reaching `none`. */
    private _painUndulled: PainBand = 'none';
    /** The deepest felt band since the last recovery (an index). */
    private _painDeepest = 0;
    /** Relief was in force at the last notice. */
    private _painRelieved = false;

    /** The noted state, as one comparable key. */
    private painKey(r: { undulled: PainBand; relief: number; read: PainRead }): string {
      return `${r.read.band}|${r.undulled}|${r.relief > 0}`;
    }

    private seedPain(r: { undulled: PainBand; relief: number; read: PainRead }): void {
      this._painNoted = r.read.band;
      this._painUndulled = r.undulled;
      this._painDeepest = PAIN_BANDS.indexOf(r.read.band);
      this._painRelieved = r.relief > 0;
    }

    /**
     * ⭐ Seed the notice before a change lands, so the change is what
     * speaks (a body's first wound must not be its silent first read).
     * Interactive bodies only — nobody else hears a cue.
     */
    private seedPainBeforeChange(): void {
      if (this._painNoted !== null) return;
      if (!MixinApi.isHasInteractive(this as unknown as Stuff)) return;
      const r = this.painNow();
      if (r.conscious) this.seedPain(r);
    }

    /**
     * ⭐⭐ **The body tells you it hurts** (pain D8) — the BODY row's word
     * and its cue, on the shipped notice-on-reconcile site, by the breath
     * rules (`Exerting.noteBodyState`): the first read seeds silently; a
     * felt band WORSE than any since recovery names the worst hurt's place
     * once; relief taking hold says *"The pain is dulled."* once; the
     * undulled pain reaching none says *"The pain has eased."* once and
     * resets the mark. A band that falls only because of relief is not
     * recovery — when it wears off the word climbs back silently. An
     * unconscious body is told nothing and noted nothing.
     */
    private noticePain(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isHasInteractive(self) || self.isDestroyed()) return;
      if (this.conditions.length === 0 && (this._painNoted === null || this._painNoted === 'none') && this._painUndulled === 'none') {
        if (this._painNoted === null) this._painNoted = 'none';
        return;
      }
      const r = this.painNow();
      if (!r.conscious) return;
      if (this._painNoted === null) {
        this.seedPain(r);
        this.rescheduleNotify();
        return;
      }
      const wasKey = `${this._painNoted}|${this._painUndulled}|${this._painRelieved}`;
      if (this.painKey(r) === wasKey) return;
      const felt = PAIN_BANDS.indexOf(r.read.band);
      const was = PAIN_BANDS.indexOf(this._painNoted);
      const relieved = r.relief > 0;
      let line: string | null = null;
      if (relieved && !this._painRelieved && r.undulled !== 'none') {
        line = 'The pain is dulled.';
      } else if (felt > was && felt > this._painDeepest) {
        const worst = r.read.hurts[0];
        const place = worst?.place ?? null;
        line =
          place === null
            ? PAIN_SELF_WORD[r.read.band]
            : worst?.deep === true
              ? `Something deep in your ${place} ${PAIN_PLACE_WORD[r.read.band]}.`
              : `Your ${place} ${PAIN_PLACE_WORD[r.read.band]}.`;
      } else if (r.undulled === 'none' && this._painUndulled !== 'none') {
        line = 'The pain has eased.';
      }
      if (felt > this._painDeepest) this._painDeepest = felt;
      if (r.undulled === 'none') this._painDeepest = 0;
      const wordChanged = r.read.band !== this._painNoted;
      this._painNoted = r.read.band;
      this._painUndulled = r.undulled;
      this._painRelieved = relieved;
      if (line && MixinApi.isSensor(self)) {
        MessageApi.scene(self).topic('self.body').toSelf(Mml.compose`${line}`).send();
      }
      if (wordChanged) {
        const subject = self.getIdentityPath();
        if (subject) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject });
      }
      // The re-read follows the new state (hurt or medicated → booked).
      this.rescheduleNotify();
    }

    private reconcileConditionsNow(): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return;
      this.seedFromSpecies();
      this.reconcileForm();
      // A corpse doesn't bleed — nothing left to progress.
      if (self.getLifecycleState() === 'dead') return;
      this.reconcileRegrowth();

      // ⭐⭐ **The burden law runs FIRST, above the clock guard, because
      // it needs no clock.**
      //
      // A toxin's stage is a live READ of how much of it the body is
      // carrying right now — not a counter that accumulates over elapsed
      // time. Everything below this line is about integrating game-time,
      // and none of it applies: a body that just drank is drunk whether
      // or not a world clock is running, and putting the derive behind
      // the clock guard (or behind the presence-freeze guards further
      // down) would make it read sober until enough time passed. That is
      // both wrong and a regression against the parallel store this
      // replaced — `reconcileToxinConditions` derived synchronously.
      //
      // ⚠ It is still the condition's OWN arm doing it, which is the
      // whole point of W8b: one owner for `stage`, not two.
      this.reconcileBurdenStages();

      // ⭐⭐ **Circulation runs here too, and for the SAME reason** —
      // above the clock guard, because it needs no clock.
      //
      // Blood pressure is a live READ of how much blood is in the body
      // right now, not a counter integrating over elapsed time. The plan
      // put this in the bleed-floor tail; the tail sits behind the clock
      // guard AND the all-empty guard, so a body that had just been bled
      // would have read a textbook 120/80 until enough game-time passed —
      // the exact trap the burden-law comment above was written about.
      //
      // ⚠ It is a derived WRITE, not a new arm: nothing is stored that
      // could fall out of sync, and there is nothing to re-arm after an
      // absence. `check-condition-arms` still reads 5.
      //
      // ⚠⚠ **The reentrancy guard is armed by hand here, and it has to
      // be.** `_reconcilingConditions` is not set until well below this
      // point, so everything above it runs unguarded — and this derive
      // WRITES (two vital signs, and an affliction at the threshold),
      // where the burden law beside it only reads. Each of those writes
      // re-entered `reconcileConditions`, and the inner pass advanced
      // every `tickedAt` stamp to now; the outer pass then found zero
      // elapsed everywhere and integrated nothing. Symptom: 22 game-hours
      // of a watered body restoring 6 ml of plasma and a shock row
      // draining no endurance at all — every time-integrating arm in the
      // body silently doing nothing, with no error.
      this._reconcilingConditions = true;
      try {
        this.deriveCirculation();
      } finally {
        this._reconcilingConditions = false;
      }

      // In-session game-time; `null` when no world clock is running
      // (pre-boot / a unit test that hasn't bootstrapped one) → idle.
      if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
        return;
      }
      const nowS = WorldClockApi.getNow().rawValue();

      // ⭐⭐ **Anatomy → death floor**, and it sits ABOVE the all-empty
      // guard on purpose. A severed part writes no vital sign and its
      // wound may have clotted to nothing, so a body whose only problem is
      // a missing head would otherwise reach the guard, find no active
      // condition, and return whole-signed and immortal — the exact
      // W-A4 trap (the bleed floor was unreachable the same way).
      //
      // A part that GOVERNS a life-critical capacity (consciousness /
      // circulation / respiration) and is now MISSING ends the body: brain
      // gone means no breathing drive and no airway, not merely
      // unconscious. `beginDying`, not instant death, so the two-stage
      // discipline holds — a bystander's stroke can still be stayed.
      //
      // ⚠ Gated on having ANY delta first, so an untouched body (which is
      // almost every body, almost every read) pays a single map-size
      // check and skips the plan walk entirely.
      if (
        Object.keys(this.bodyPartDeltas).length > 0 &&
        MixinApi.isOrganism(self) &&
        !self.isDead() &&
        this.hasMissingVitalGovernor()
      ) {
        this._reconcilingConditions = true;
        try {
          this.beginDying(
            'decerebration',
            HARM_DEFAULTS.VITAL_ORGAN_LOSS_DYING_WINDOW_SEC,
          );
        } finally {
          this._reconcilingConditions = false;
        }
      }

      const traumas = this.conditions.filter(
        (c): c is Trauma => c.kind === 'trauma',
      );
      const shocks = this.conditions.filter(
        (c): c is SustainedShock => c.kind === 'shock',
      );
      const sustained = this.conditions.filter(
        (c): c is SustainedEffect => c.kind === 'sustained',
      );
      // ⭐⭐ **ONE arm for every affliction**, whatever law it advances
      // under. This was three — `decayingMagic` (has a `magicOrigin`),
      // `infections` (has a `pathogenLoad`), `progressing` (has neither)
      // — each discriminated by *which optional field happened to be set
      // on the record*, so the shape of the record decided the law and a
      // row could not choose one. The law is now declared on the row and
      // `progressAffliction` dispatches on it; a fourth law is a row,
      // never a fourth arm.
      const afflictions = this.conditions.filter(
        (c): c is AfflictionRecord => c.kind === 'affliction',
      );
      const dyings = this.conditions.filter(
        (c): c is DyingRecord => c.kind === 'dying',
      );
      if (
        traumas.length === 0 &&
        shocks.length === 0 &&
        sustained.length === 0 &&
        afflictions.length === 0 &&
        dyings.length === 0
      ) {
        return;
      }

      // Linkdead freeze: the body lingers in-world but its clock is paused —
      // re-stamp so the away-gap never accumulates.
      const linkdead =
        MixinApi.isHasInteractive(self) && self.isLinkdead();

      this._reconcilingConditions = true;
      try {
        // ⭐⭐ The convalescence factor, computed ONCE per reconcile (D2) —
        // a bed, a carer and a spell all pay into this one number, and
        // every wound's `mend` reads it. `0` when the body is not safe
        // (D3a): recently harmed or in a live fight → nothing knits.
        const k = this.convalescenceFactor();
        for (const t of traumas) {
          // ── The HARM arm (`tickedAt`) ── freezes on linkdead; a long gap
          // is lived (sleep D14: a logout is billed as a night, with a floor).
          if (t.tickedAt === undefined) {
            // First touch: seed the stamp so a fresh wound doesn't
            // integrate a giant gap from epoch.
            t.tickedAt = nowS;
          } else if (linkdead) {
            t.tickedAt = nowS;
          } else {
            const elapsed = nowS - t.tickedAt;
            t.tickedAt = nowS;
            // ⭐ Every body bills its whole gap (sleep D14): a player's absence
            // is bounded by the night its return bills; an NPC off stage is out
            // of time (cast-in-winter D7); in the story, a gap is time lived.
            if (elapsed > 0) {
              // ⚠ The intensity is the severity the wound had **during**
              // the interval, not after the tick healed it — read post-mend
              // (below), a wound that cleared in the same slice would
              // contribute nothing, silently losing every effect on a
              // fast-healing type.
              const carried = t.severity;
              // ⭐ D14 — the body remembers the worst it got.
              t.peak = Math.max(t.peak ?? carried, carried);
              // ⭐ Pressure let go inside this gap (one-clock D12): the held
              // part ticks shut, the rest ticks as the wound now is.
              const heldS =
                t.pressedUntil !== undefined && t.pressedUntil <= nowS
                  ? Math.min(elapsed, Math.max(0, t.pressedUntil - (nowS - elapsed)))
                  : elapsed;
              TRAUMA_BEHAVIOR[t.type].tick(this, t, heldS);
              this.releasePressure(t, nowS);
              if (heldS < elapsed) TRAUMA_BEHAVIOR[t.type].tick(this, t, elapsed - heldS);
              // ⭐ …and what CARRYING the wound does, over and above its
              // own tick — the Kind-B half of the effect channel, through
              // the same interpreter a Kind-A row's `signature` uses.
              this.applyEffects(
                TRAUMA_BEHAVIOR[t.type].signature,
                carried,
                elapsed,
              );
              // ⭐ D11 — a bleed-family wound left open above the clot
              // threshold goes bad on its own after SEPSIS_OPEN_ONSET_SEC.
              // Part of the HARM arm (being away does not fester you).
              if (
                BLEED_FAMILY.has(t.type) &&
                t.dressed !== true &&
                t.severity > HARM_DEFAULTS.CLOT_SEVERITY
              ) {
                if (t.openSince === undefined) {
                  t.openSince = nowS;
                } else if (
                  t.septicSeeded !== true &&
                  nowS - t.openSince > HARM_DEFAULTS.SEPSIS_OPEN_ONSET_SEC
                ) {
                  this.seedSepsis(HARM_DEFAULTS.SEPSIS_INOCULUM);
                  t.septicSeeded = true;
                }
              } else if (
                // ⭐ D8 — stitches left in past readiness OVERSTAY and go
                // septic. A sutured wound that has knitted to the clot line
                // is READY; from that moment the shipped open-wound clock
                // runs until the stitches come out (undress/unstitch).
                t.sutured === true &&
                t.severity <= HARM_DEFAULTS.CLOT_SEVERITY
              ) {
                if (t.sutureReadyAt === undefined) {
                  t.sutureReadyAt = nowS;
                  t.openSince = nowS;
                } else if (
                  t.septicSeeded !== true &&
                  nowS - t.sutureReadyAt > HARM_DEFAULTS.SEPSIS_OPEN_ONSET_SEC
                ) {
                  this.seedSepsis(HARM_DEFAULTS.SEPSIS_INOCULUM);
                  t.septicSeeded = true;
                }
              } else {
                // Dressed or clotted below the threshold → reset the clock.
                t.openSince = undefined;
                t.septicSeeded = false;
              }
            }
          }

          // A first touch or a linkdead body integrated nothing above; a
          // pressure that has run out still lets go (D12).
          this.releasePressure(t, nowS);

          // ── The MEND arm (`mendedAt`) ── D3: a SECOND stamp, with NO
          // linkdead freeze and NO far-past drop — the dying arm's
          // discipline, for the opposite reason. Being away must never
          // COST you, and mending is never a cost, so a body knits across
          // a logout at whatever `k` it reads on return (`k = 0` when it
          // is not safe — D3a — is what stops a body dropped mid-fight
          // from knitting). Kept inside this one loop so `lint:condition-
          // arms` still counts a single arm.
          if (t.mendedAt === undefined) {
            t.mendedAt = nowS;
          } else if (linkdead) {
            // ⭐ Freeze on linkdead, like every other arm — the broad
            // "a linkdead body integrates nothing" invariant (electricity,
            // the dying-disconnect discipline). Offline mend is delivered by
            // the LOGGED-OFF path instead: an evicted body is not reconciled
            // while away, so on RECONNECT (no longer linkdead) `mendedAt`
            // still sits at logout and the big gap integrates in one read —
            // with NO far-past drop (below), which is the piece that makes
            // "log off on the cot, come back mended" true.
            t.mendedAt = nowS;
          } else {
            const mendElapsed = nowS - t.mendedAt;
            t.mendedAt = nowS;
            if (mendElapsed > 0) {
              TRAUMA_BEHAVIOR[t.type].mend(this, t, mendElapsed, k);
            }
          }
        }

        // Sustained shock — the being-shocked circuit. Same presence-freeze
        // machinery as trauma: integrate current × elapsed as contact burn,
        // drive heartRate at the fibrillation band, and relieve the moment the
        // circuit breaks (unless tetany holds it closed). Reuses the trauma
        // stamp idiom verbatim.
        for (const s of shocks) {
          if (s.tickedAt === undefined) {
            s.tickedAt = nowS;
            continue;
          }
          if (linkdead) {
            s.tickedAt = nowS;
            continue;
          }
          const elapsed = nowS - s.tickedAt;
          if (elapsed <= 0) {
            s.tickedAt = nowS;
            continue;
          }
          // ⭐ No far-past guard (sleep D14, review of !756): every body integrates its whole gap.
          s.tickedAt = nowS;
          // A live circuit (a flooded cell, a downed line) re-probes as
          // current-carrying and self-sustains; a discrete contact (a
          // baton tap) breaks its circuit at once and holds the body rigid
          // only for the after-grip window `tetanyUntil`.
          const live = this.shockCircuitLive(s);
          const windowHeld =
            s.tetanyUntil !== undefined && nowS < s.tetanyUntil;
          if (!live && !windowHeld) {
            // Circuit physically open and any after-grip elapsed — relieve
            // (this also clears the `tetany` flag the volition gate reads).
            this.relieve(s);
            continue;
          }
          if (!live) {
            // Pulse window only: the body is still rigid but NO current
            // flows, so no burn accrues and the heart is not driven — the
            // honest less-lethal after-grip, less-lethal never non-lethal.
            continue;
          }
          this.accrueShockBurn(s, elapsed);
          // Fibrillation drives the heart toward arrest (the electrocution
          // death seam — see docs/subsystems/electricity.md).
          const fib = elecDial(AppSettingKeys.electricityFibrillationAmps, 0.1);
          if (s.current >= fib) {
            const drive =
              elecDial(AppSettingKeys.electricityArrestDrivePerSec, 40) *
              elapsed;
            const hr = this.getVitalSign('heartRate').rawValue();
            this.setVitalSign(
              'heartRate',
              Quantity.of(Math.max(0, hr - drive), 'bpm'),
            );
          }
        }

        // Sustained magical effects — the modifier half of magic's
        // impulse/modifier split, realized BY PULL: active → the bound
        // realization holds; dormant (a suppression field set the flag) →
        // un-realized but not released; expired → released (bound emitter
        // destructed). Same presence-freeze stamp idiom.
        for (const s of sustained) {
          if (s.tickedAt === undefined) {
            s.tickedAt = nowS;
            this.reconcileSuppression(s);
            this.applySustainedRealization(s);
            continue;
          }
          if (linkdead) {
            s.tickedAt = nowS;
            continue;
          }
          const heldFor = nowS - s.tickedAt;
          s.tickedAt = nowS;
          // ⭐ The standing bill (underwater D18): a working the caster holds
          // on themselves is paid from their own mana while it lasts; at
          // nothing left it lapses — you have your breath to get up on.
          if (!this.payStandingBill(s, heldFor)) {
            this.releaseSustained(s);
            continue;
          }
          if (
            s.expiresAt !== undefined &&
            nowS >= s.expiresAt &&
            !this.renewSustained(s, nowS)
          ) {
            this.releaseSustained(s);
            continue;
          }
          this.reconcileSuppression(s);
          this.applySustainedRealization(s);
        }

        // ── the afflictions, each under its own declared law ────────
        //
        // ⚠ Presence-freeze parity with trauma — the linkdead re-stamp
        // applies (a long gap is lived; sleep D14), and this arm is not the
        // dying clock. (Snapshot the list: a law may relieve its own record —
        // a dread that fades to nothing, an infection the body cleared,
        // a `by: rest` condition reaching its `atStage`.)
        for (const a of [...afflictions]) {
          if (a.tickedAt === undefined) {
            a.tickedAt = nowS;
            continue;
          }
          if (linkdead) {
            a.tickedAt = nowS;
            continue;
          }
          const elapsed = nowS - a.tickedAt;
          a.tickedAt = nowS;
          // ⭐ No far-past guard (sleep D14, review of !756): every body integrates its whole gap.
          if (elapsed <= 0) {
            continue;
          }
          this.progressAffliction(a, elapsed, nowS);
        }

        // Relieve any wound healed to (near) zero severity — leaving a scar
        // if it ever got grave enough (D14). Not a game-time arm (no cursor),
        // so `lint:condition-arms` does not count it.
        for (const t of traumas) {
          if (t.severity <= HARM_DEFAULTS.CLEARED_SEVERITY) {
            this.maybeScar(t, nowS);
            this.relieve(t);
          }
        }

        // ── the dying clock ────────────────────────────────────────────
        // DELIBERATELY UNLIKE EVERY ARM ABOVE. This one does NOT re-stamp
        // on `linkdead`. The freeze exists so that a dropped line costs you
        // nothing — which is right for hunger and wounds, and catastrophic
        // here: a body
        // that has crossed a lethal threshold would stop dying the moment
        // its player disconnected, making Alt-F4 a cure for death.
        //
        // If you are "fixing" this by copying the `if (linkdead)` block
        // from above, stop: that IS the bug. A body dies on schedule
        // whether or not anyone is watching; the answer to "I crashed
        // while bleeding out" is a medic, not a network stack.
        //
        // A huge gap produces the CORRECT result — you were dying, nobody
        // came, and the reading resolves that when someone finally looks.
        for (const d of dyings) {
          if (d.tickedAt === undefined) {
            d.tickedAt = nowS;
            continue;
          }
          const dyingElapsed = nowS - d.tickedAt;
          d.tickedAt = nowS;
          if (dyingElapsed <= 0) continue; // clock ran backwards only
          d.elapsed += dyingElapsed;
          if (d.elapsed >= d.windowSec) this.expireDying(d);
        }

        // Bleed → death floor. `getConsciousness()` already reads a low
        // blood volume as `unconscious`, so the conscious → unconscious
        // waypoint falls out for free — harm writes only the death sign.
        // ⭐ Only while the body is still LOSING blood (one-clock R2, D13) —
        // a bleeding wound or a weeping burn: a body bled to its floor whose
        // loss has stopped (pressed, dressed, clotted, a one-time over-draw)
        // is no longer dying of it — unconscious on low blood until fluids
        // or a transfusion, but not losing any more. Otherwise pressure
        // would report a rescue the next read took back.
        const floor = this.getVitalBand('bloodVolume').survivableMin;
        // A body with no blood (D22's construct) cannot bleed out.
        if (
          this.hasVitalSign('bloodVolume') &&
          this._bloodVolume.rawValue() <= floor &&
          this.isLosingBlood()
        ) {
          if (MixinApi.isOrganism(self) && !self.isDead()) {
            // Enter the window, don't end it — the clock kills from here,
            // which is what makes a medic able to matter.
            this.beginDying(
              'exsanguination',
              HARM_DEFAULTS.EXSANGUINATION_DYING_WINDOW_SEC,
            );
          }
        }

        // Electrocution → death floor. A fibrillating current drove heartRate
        // to/below its survivable floor → arrest. Death ≠ destruction — the
        // vitals seam stamps it, never `StuffApi.destruct`. `getConsciousness`
        // already reads the failing heart as unconscious, so the waypoint is
        // free.
        // ⭐ The shocks LEFT after the per-shock pass (one-clock D2): one
        // relieved this pass (its circuit opened) or by chest compressions
        // cannot re-open the window; a live circuit drives the heart down
        // again and does.
        if (this.conditions.some((c) => c.kind === 'shock')) {
          const hrFloor = this.getVitalBand('heartRate').survivableMin;
          if (
            this._heartRate.rawValue() <= hrFloor &&
            MixinApi.isOrganism(self) &&
            !self.isDead()
          ) {
            this.beginDying(
              'electrocution',
              HARM_DEFAULTS.ELECTROCUTION_DYING_WINDOW_SEC,
            );
          }
        }

      } finally {
        this._reconcilingConditions = false;
      }
    }

    /**
     * Is the being-shocked circuit still closed? Tetany holds it shut
     * regardless of volition ("can't let go"); otherwise re-probe the source
     * — the body may have stepped out of the pool or the source may have died.
     * Cheap: the whole graph is re-walked only when a shock is active (rare).
     */
    /**
     * The dormancy read (SYNC — this runs inside the conditions
     * reconcile): a sustained effect inside a `suppresses-magic` field
     * matching its grid address goes dormant (un-realized, not
     * released); stepping out re-realizes it on the next pull. The
     * suppressible line IS the impulse/modifier line — nothing else in
     * this reconcile consults the field.
     */
    /**
     * **Host-held vs term-bought** (magic-items D12), at the moment the
     * distinction actually bites: expiry.
     *
     * A binding must be paid for continuously. A **charged host** can
     * pay — its standby draw meters the cost against its own reserve —
     * so it renews its own effect for another term and the hold
     * survives. A **consumable** paid once and is gone: there is
     * nothing left to renew with, so the term simply runs out.
     *
     * That is what makes the old guideline a *derivation* rather than a
     * rule. Nothing forbids a shadow sourced from a potion; it just
     * cannot outlive the term it bought — which is exactly why
     * long-lived sustained effects are forged as rings and not bottled.
     *
     * Returns whether the effect was renewed.
     */
    private renewSustained(s: SustainedEffect, nowS: number): boolean {
      // Term-bought: nothing to ask. It ran out.
      if (!s.sustainedBy) return false;
      // ⚠ The holder's id is its IDENTITY path, which for an item with no
      // identity of its own is its KIND — and a kind is live many times
      // over (found by the underwater drive: eight wands of glowlight, the
      // singleton lookup threw inside the breath engagement and aborted
      // it). One instance is the host, as it always was; of several, the
      // one THIS body carries.
      const self = this as unknown as Stuff;
      const charged = StuffApi.findAllByTemplatePath(s.sustainedBy).filter((c) => MixinApi.isCharged(c));
      const host = charged.length === 1 ? charged[0] : charged.find((c) => carriedBy(c, self));
      if (!host || !MixinApi.isCharged(host)) return false;
      // A flat host cannot hold anything up either — the ring goes out
      // rather than running on nothing.
      if (host.isDepleted()) return false;
      const term = s.sustainedFor && s.sustainedFor > 0 ? s.sustainedFor : 0;
      if (term <= 0) return false;
      s.expiresAt = nowS + term;
      return true;
    }

    private reconcileSuppression(s: SustainedEffect): void {
      const self = this as unknown as Stuff;
      const place = MixinApi.isContainable(self)
        ? (self.getContainer() ?? null)
        : null;
      const field = MagicApi.suppressionAt(place);
      s.dormant = Suppressions.suppresses(
        field,
        s.magicOrigin.verb,
        s.magicOrigin.noun,
      );
    }

    /**
     * Realize (or, dormant, un-realize) a sustained magical effect BY
     * PULL — the modifier's whole runtime is this idempotent apply:
     * `emit-light` drives the bound orb's flux (0 while dormant),
     * `cloak` drives the imposed disguise. A bound emitter that no
     * longer exists releases the effect (someone destructed the orb).
     */
    private applySustainedRealization(s: SustainedEffect): void {
      const self = this as unknown as Stuff;
      if (s.realizes === 'emit-light') {
        const orb = s.boundStuffId
          ? StuffApi.findById(s.boundStuffId)
          : undefined;
        if (!orb || !MixinApi.isLightSource(orb)) {
          this.relieve(s);
          return;
        }
        const lumens = s.dormant
          ? 0
          : magicDial(AppSettingKeys.magicGlowlightLumens, 500);
        if (orb.getEmittedFlux().rawValue() !== lumens) {
          orb.setEmittedFlux(Quantity.of(lumens, 'lumen'));
        }
        return;
      }
      if (s.realizes === 'confer-medium' && MixinApi.isRespiration(self)) {
        self.setConferredBreathing(s.dormant ? null : (s.medium ?? null));
        return;
      }
      if (s.realizes === 'offset-ambient' && MixinApi.isThermalRegulation(self)) {
        self.setWorkingOffsetK(s.dormant ? 0 : (s.deltaK ?? 0));
        return;
      }
      if (s.realizes === 'cloak' && MixinApi.isDisguisable(self)) {
        if (s.dormant) {
          self.setDisguise(null);
        } else if (s.disguise) {
          self.setDisguise({
            appearsAs: s.disguise,
            covers: ['face'],
            masksIdentity: true,
          });
        }
      }
    }

    /**
     * ⭐ Pay for a caster-held working for `elapsedS` (underwater D18) —
     * the same standby draw a charged shell pays, from the holder's own
     * mana. `false` when the mana has run out. A working a charged
     * source holds up (`sustainedBy`) is billed to that source instead,
     * and an emitter or a veil is a term bought once.
     */
    private payStandingBill(s: SustainedEffect, elapsedS: number): boolean {
      if (s.sustainedBy || elapsedS <= 0) return true;
      if (s.realizes !== 'confer-medium' && s.realizes !== 'offset-ambient') return true;
      const self = this as unknown as Stuff;
      if (!MixinApi.isCaster(self) || !MixinApi.isReserved(self)) return true;
      const pool = self.getReserve('mana');
      if (!pool) return true;
      const attention = MixinApi.isAttired(self) ? self.attentionFactor() : 1;
      const bill = Charge.standbyDraw(
        magicDial(AppSettingKeys.magicChargeStandbyWatts, 5) * attention,
        WorldClockApi.toRealSeconds(elapsedS),
      );
      const left = pool.current.rawValue();
      if (bill > 0) self.adjustReserve('mana', Quantity.of(-Math.min(bill, left), pool.current.unit));
      return left - bill > 0;
    }

    /**
     * Release a sustained magical effect — expiry and dispel both land
     * here: un-realize, destruct any bound emitter, drop the condition.
     * Public: `MagicLogic`'s tag-keyed dispel is the second caller.
     */
    public releaseSustained(s: SustainedEffect): void {
      const self = this as unknown as Stuff;
      if (s.realizes === 'confer-medium' && MixinApi.isRespiration(self)) self.setConferredBreathing(null);
      if (s.realizes === 'offset-ambient' && MixinApi.isThermalRegulation(self)) self.setWorkingOffsetK(0);
      if (s.realizes === 'cloak' && MixinApi.isDisguisable(self)) {
        self.setDisguise(null);
      }
      if (s.boundStuffId) {
        const bound = StuffApi.findById(s.boundStuffId);
        if (bound) StuffApi.destruct(bound);
      }
      this.relieve(s);
    }

    /** Whether a genuinely LIVE circuit is still carrying current through
     * this body (an energized source in reach, current > 0). Does NOT
     * short-circuit on the `tetany` flag — tetany self-sustaining the
     * circuit was the permanent-tetany trap (a single baton tap could
     * never release). Tetany now holds via the live circuit here OR the
     * bounded `tetanyUntil` window, checked by the reconcile caller. */
    private shockCircuitLive(s: SustainedShock): boolean {
      if (!s.source) return false;
      // ⚠ A source's template path names a KIND, and a kind may be live
      // many times over (found by the underwater drive: a storm across a
      // long clock jump left twelve lightning strikes standing, the
      // singleton lookup threw inside this reconcile, and the rejection
      // took the server down). The circuit is live if ANY of them still
      // carries current through this body.
      const self = this as unknown as Stuff;
      return StuffApi.findAllByTemplatePath(s.source).some(
        (source) =>
          MixinApi.isEnergized(source) &&
          (source as Stuff & Energized).currentThrough(self).rawValue() > 0,
      );
    }

    /** Accrue contact-burn severity from current × elapsed at the shock's
     * sites (find-or-create one shock burn per site). */
    private accrueShockBurn(s: SustainedShock, elapsedSec: number): void {
      const perAmpSec = elecDial(
        AppSettingKeys.electricitySustainBurnPerAmpSec,
        2,
      );
      const add = Math.max(0, s.current) * perAmpSec * elapsedSec;
      if (add <= 0) return;
      const site = s.sites[0] ?? 'body.torso';
      let burn = this.conditions.find(
        (c): c is Trauma =>
          c.kind === 'trauma' &&
          c.type === 'burn' &&
          c.site === site &&
          c.mechanism === 'shock',
      );
      if (!burn) {
        burn = {
          kind: 'trauma',
          type: 'burn',
          site,
          severity: 0,
          mechanism: 'shock',
        };
        this.conditions.push(burn);
      }
      burn.severity += add;
    }

    /** Is the body held fast by a shock's tetany ("can't let go")? The
     * volition gate release / drop / move verbs consult. */
    public isTetanized(): boolean {
      // Reconcile-on-read (the getConditions idiom): an elapsed after-grip
      // window is relieved here, so the flag read below is authoritative —
      // the volition gate never over-refuses a body whose tetany has worn
      // off but whose record the reconcile has not yet swept.
      this.reconcileConditions();
      return this.conditions.some(
        (c) => c.kind === 'shock' && c.tetany === true,
      );
    }

    /** Is a being-shocked circuit currently active on this body? */
    public isBeingShocked(): boolean {
      this.reconcileConditions();
      return this.conditions.some((c) => c.kind === 'shock');
    }

    public hasCondition(pred: (c: ActiveCondition) => boolean): boolean {
      return this.conditions.some(pred);
    }

    /**
     * The application veto's terminal — permission by default.
     *
     * @hook Override and `super`-chain to refuse a condition. Exactly
     * the `canEvict` contract: the engine asks, the object decides, and
     * an object that says nothing lets it through. That default is what
     * keeps this inert for the seven shipped `inflict` callers (harm,
     * hazard, fire, electricity, metabolism, combat, magic) while making
     * immunity expressible without a registry.
     *
     * ⚠ **Where it runs matters.** `ConditionApi.inflict` consults it
     * AFTER the covering-stack fold and BEFORE the write — so armor
     * still attenuates, and a vetoed condition simply never lands.
     * Moving it earlier would stop armor attenuating; later, and the
     * body would already be hurt.
     */
    public canAfflict(_condition: ActiveCondition): VetoResult {
      return { ok: true };
    }

    public afflict(condition: ActiveCondition): boolean {
      // The veto layer (magic-items D14). A composed mixin — a worn
      // amulet's conferred immunity — may refuse outright. Routed
      // through the proxy `this` so a shadow can veto too.
      const verdict = (this as unknown as Vitals).canAfflict(condition);
      if (!verdict.ok) return false;
      // ⭐ **D3a — acute harm resets the safety clock.** A trauma or a
      // shock landing marks the body unsafe for `CONVALESCENCE_SAFE_DELAY`,
      // so it mends nothing while a fight is (or just was) happening —
      // identically whether the player is present, linkdead or logged off.
      // Not afflictions: a poison is slow harm, and the mend spell is an
      // affliction that must not reset its own patient's clock.
      if (condition.kind === 'trauma' || condition.kind === 'shock') {
        this._lastHarmedAt = WorldClockApi.getNow().rawValue();
      }
      // ⭐ A burn or a caustic aimed at a part the body no longer has
      // (organism-biology D7) SEALS the stump and lands on the nearest part
      // it does have — it no longer lands nowhere, silently (P3).
      if (condition.kind === 'trauma') this.siteOnPresent(condition);
      // ⭐⭐ **Stamp who did this, at the door every driver already uses.**
      //
      // A wound has always recorded its inflicter; an affliction never
      // did — so the one kind of harm that is deliberate, premeditated
      // and quiet (a poisoning) was the one kind the world could not
      // attribute. Stamping it HERE rather than behind a new gated Api
      // static is what makes it total: metabolism, thermal, respiration,
      // magic, the passage and combat's hook rider all land through this
      // one method, so every one of them is covered with no call-site
      // changes and no driver left to forget.
      //
      // ⚠ From execution context, never from a parameter — the
      // un-spoofable rule `ConditionApi.inflict` already follows — and
      // never overwriting a stamp a producer set deliberately.
      if (condition.kind === 'affliction' && condition.inflictedBy === undefined) {
        // ⭐ Who is ACTING, never the labor-plane author (tropes D4).
        const actor = ExecutionContextApi.getActor();
        const path = actor instanceof Stuff ? actor.getIdentityPath() : null;
        if (path) condition.inflictedBy = path;
      }
      // ⭐ Pain D8 — seed the notice first, so this change is what speaks.
      this.seedPainBeforeChange();
      // Pure add this build — no onset()/tick() invocation, nothing ticks.
      this.conditions.push(condition);
      // D19 — a new condition may move the notify horizon (e.g. a sepsis
      // seed with a symptomsAt). Rebook the one-shot alarm.
      this.rescheduleNotify();
      // ⭐ Harm wakes a sleeper (sleep D3) — at the one door every harm
      // driver uses. A poison (an affliction) does not: it is slow harm.
      if ((condition.kind === 'trauma' || condition.kind === 'shock') && this.isSleeping()) {
        this.wake('harm');
      }
      return true;
    }

    public relieve(condition: ActiveCondition): boolean {
      const i = this.conditions.indexOf(condition);
      if (i === -1) return false;
      this.conditions.splice(i, 1);
      // D19 — clearing a condition may remove the pending transition.
      this.rescheduleNotify();
      return true;
    }

    /** See {@link Vitals.treatmentPlanFor}. */
    public treatmentPlanFor(req: TreatmentRequest): TreatmentAnswer;
    public treatmentPlanFor(req: ElementTreatmentRequest): ElementTreatmentAnswer;
    public treatmentPlanFor(
      req: TreatmentRequest | ElementTreatmentRequest,
    ): TreatmentAnswer | ElementTreatmentAnswer {
      if (req.element !== undefined) return this.elementPlanFor(req.by, req.element);
      return this.remedyPlanFor(req);
    }

    /** The element token: what the element relieves on this body, run now. */
    private elementPlanFor(by: Stuff, element: ElementTreatment): ElementTreatmentAnswer {
      const target = this as unknown as Stuff & Vitals;
      const type = ELEMENT_TRAUMA[element];
      const wounds = this
        .getConditions()
        .filter(
          (c): c is Trauma =>
            c.kind === 'trauma' &&
            c.type === type &&
            // A caustic wants its cause removed while it is still working;
            // a burn or a frozen part wants treating until it is dressed.
            (element === 'rinse' ? c.agentActive === true : c.dressed !== true),
        );
      const afflictions =
        element === 'rinse'
          ? []
          : this
              .getConditions()
              .filter((c): c is AfflictionRecord => c.kind === 'affliction' && resolutionOf(c) === element);
      if (wounds.length === 0 && afflictions.length === 0) {
        return { ok: false, reason: ELEMENT_NOTHING[element] };
      }
      return {
        ok: true,
        durationMs: 0,
        effortW: 0,
        facts: undefined,
        onComplete: () => {
          for (const wound of wounds) {
            // ⭐ `resolve` on a caustic means *remove the cause*, not *arrest
            // the bleed* — the same interface, a different act.
            if (element === 'rinse') TRAUMA_BEHAVIOR.caustic.resolve(target, wound);
            else this.applyTreatment(wound, { by: element, efficacy: ELEMENT_EFFICACY[element], treater: by });
          }
          // A body running too hot (or gone cold) is brought back; if it is
          // still in the heat it will climb again on the next reconcile.
          for (const a of afflictions) this.relieve(a);
          // ⭐ A body dying of what this element relieves is out of the
          // window too (one-clock D2): the relief restarted the dwell, and
          // the driver that owns the cause drops the record.
          let stoppedDying = false;
          if (element !== 'rinse' && this.hasDyingRecord() && this.firstAidFor(this.getDyingCause()) === element) {
            stoppedDying = this.giveFirstAid(element, by);
          }
          return { ok: true, facts: { element, stoppedDying } };
        },
      };
    }

    /** `treat`: the remedy offered, against what is wrong. */
    private remedyPlanFor(req: TreatmentRequest): TreatmentAnswer {
      const target = this as unknown as Stuff & Vitals;
      const { by } = req;
      // A body in the dying window is treatable even with no wound to
      // dress — the thing killing it may be cold, or a toxin, or blood
      // already lost. Stabilizing is not the same act as dressing.
      const dying = target.isDying();
      const treatment = treatmentFrom(req);
      const now = (land: () => Promise<TreatmentDone>): TreatmentAnswer => ({
        ok: true,
        durationMs: 0,
        effortW: 0,
        facts: undefined,
        onComplete: async () => ({ ok: true, facts: await land() }),
      });
      // ⭐⭐ **The judgment loop.** When the medic NAMES what they are
      // treating, that is the act being graded — not the bandaging.
      const named = req.named;
      if (named) return now(() => treatNamed(target, named, treatment, by));

      // ⭐⭐ **First aid** (one-clock D2): a dying body, nothing offered and
      // nothing named — the body names the quick act its crisis wants, and a
      // hand act is given at once, by anyone (R1). The other acts (warmth,
      // water, …) are brought by their own verbs, and fall through.
      if (dying && !req.offered) {
        const act = this.firstAidFor(this.getDyingCause());
        if (act !== null && HAND_ACTS.has(act)) {
          return now(async () => {
            const stoppedDying = this.giveFirstAid(act, by);
            // ⭐ Only a rescue earns the deed (D14) — a `lost` answer credits
            // nothing, or first aid is a deed farm.
            if (stoppedDying) await creditNursing(by, 'formidable');
            return stoppedDying ? { kind: 'first-aid', act, stoppedDying } : { kind: 'lost' };
          });
        }
      }

      // ⭐⭐ **Match it against what is wrong**, and refuse, with the reason,
      // when nothing matches.
      const treatable = worstTreatable(target, treatment.by);
      if (!treatable && !dying) {
        const worst =
          mostPressingWound(target) ??
          target.getConditions().find((c): c is AfflictionRecord => c.kind === 'affliction') ??
          null;
        if (!worst) {
          // ⭐ Worded by its row (one-clock G4): who, and whether it is you.
          const self = by.stuffId === target.stuffId;
          return { ok: false, reason: 'no-wound', facts: { patient: target, ...(self ? { self: 'yes' } : {}) } };
        }
        // ⭐⭐ **The wound is inside** — the player is holding the right thing
        // for the type of wound it is and it is still no use, which is a
        // different fact and the one worth teaching.
        if (
          treatment.by === 'dressing' &&
          target
            .getConditions()
            .some(
              (c): c is Trauma =>
                c.kind === 'trauma' &&
                !c.dressed &&
                c.severity > 0 &&
                resolutionOf(c) === 'dressing' &&
                isInteriorWound(target, c),
            )
        ) {
          return { ok: false, reason: 'wound-interior', facts: {} };
        }
        // ⭐ What it wants is on you, put away (finalize run 16): say how to
        // get at it, not that bare hands are the wrong treatment.
        if (treatment.by === 'medicine' && treatment.away && treatment.away.by === resolutionOf(worst)) {
          return { ok: false, reason: 'remedy-out-of-reach', facts: { away: treatment.away.why } };
        }
        // ⭐ **Pressure on a bleed that is not killing yet** (one-clock G1 a):
        // bare hands on a body whose worst is an outside bleeding wound stop
        // every outside bleed — self-aid happens before you pass out. No
        // wound is dressed: it still wants a bandage or stitches. It replaces
        // the wrong-treatment refusal only — a bandage put away still says
        // how to get at it (above).
        if (
          !req.offered &&
          treatment.by === 'medicine' &&
          worst.kind === 'trauma' &&
          worst.bleeding === true &&
          isPressable(target, worst)
        ) {
          const wound = worst;
          return now(async () => {
            this.giveFirstAid('pressure', by);
            await creditNursing(by, woundDifficulty(wound));
            return { kind: 'first-aid', act: 'pressure', stoppedDying: false };
          });
        }
        // Something IS wrong — this is just not what it wants. That refusal
        // is the teaching.
        return {
          ok: false,
          reason: 'wrong-treatment',
          facts: { by: treatment.by, wanted: resolutionOf(worst) },
        };
      }
      // An illness wants a medic's hands, not an item.
      if (treatable && treatable.kind === 'affliction') {
        return now(() => tendInfection(target, treatable, by));
      }
      const wound = treatable as Trauma | null;
      return now(async () => {
        const band = MixinApi.isAdvancing(by)
          ? await by.competenceBandFor('nursing')
          : CompetenceBand.FLOOR;
        // Pulling someone back from the edge is the hardest thing this verb
        // does, whatever the wound looks like.
        const difficulty: Difficulty = dying ? 'formidable' : woundDifficulty(wound!);
        // Quality is the dressing's when there is one; fluid and bare hands
        // are worth a middling article.
        const quality = treatment.by === 'dressing' ? treatment.item.getDressingQuality() : 0.5;
        const outcome = treatmentOutcome(band, quality);
        // The act the dying body's own driver names, read before the remedy.
        const wanted = dying ? this.firstAidFor(this.getDyingCause()) : null;
        let drank = 0;
        // A dressing arrests the bleed and begins the clot through the ONE
        // treatment primitive (D5). Fluid is DRUNK, through the shipped
        // ingest path.
        if (wound && treatment.by === 'dressing') {
          // ⭐ The dressing's clean tier (cleanliness D14): a raw bandage
          // seeds the wound a boiled one does not.
          const dressing = treatment.item;
          target.applyTreatment(wound, {
            by: 'dressing',
            efficacy: quality,
            treater: by,
            ...(MixinApi.isSoilable(dressing) ? { dressingTier: dressing.cleanTier() } : {}),
          });
        } else if (treatment.by === 'fluid') {
          // ⭐ Water into a body dying with no wound to wash (thirst) is DRUNK
          // too (one-clock D2): the reserve its metabolism floored rises, and
          // the cascade takes it out of the window as it is absorbed.
          drank = pourTreatmentInto(target, treatment.item);
        }
        // The stabilization: pull them out of the dying window. RESCUED, NOT
        // HEALED — whatever drove them under is untouched, so a body still
        // below its threshold re-enters the window on the next reconcile.
        const stabilized = dying && outcome !== 'failure' ? target.stabilize() : false;
        // The dressing is spent either way; a vessel is emptied, not destroyed.
        if (treatment.by === 'dressing') await StuffApi.destruct(treatment.item);
        // Mint the graded deed into the treater's Transcript.
        await creditNursing(by, difficulty, outcome);
        if (stabilized) return { kind: 'stabilized' };
        // ⭐ Water into a body dying of thirst is the rescue whoever pours it
        // (one-clock D9, lens 3a): its driver ends the window as the water is
        // absorbed, so the words are the fluid path's own for this body — the
        // ones a skilled pour already says — never "can't hold".
        if (!wound && wanted === 'water' && drank > 0) return { kind: 'stabilized' };
        // Dying, and the attempt was not good enough to hold them.
        if (!wound) return { kind: 'lost' };
        return { kind: 'wound', fluid: treatment.by === 'fluid', wound };
      });
    }

    /**
     * ⭐⭐ **The one treatment primitive** (D5). Runs the wound's own
     * `resolve` (the type decides what "treated" means — a dressing, a
     * splint, a cooling, a rewarming, surgery), stamps `careQuality` so
     * `mend` heals it at the graded treated rate, and returns what
     * happened. The infection seed (D11) lands in W-A5; the seam is here.
     */
    /** See {@link Vitals.undressWound}. */
    public undressWound(chosen?: Trauma): UndressAnswer {
      const dressed = this.getConditions().filter(
        (c): c is Trauma => c.kind === 'trauma' && c.dressed === true,
      );
      if (dressed.length === 0) return { ok: false, reason: 'no-dressing' };
      const wound = chosen && dressed.includes(chosen) ? chosen : dressed.length === 1 ? dressed[0]! : null;
      if (wound === null) {
        const worst = [...dressed].sort((a, b) => b.severity - a.severity)[0]!;
        return { ok: 'choose', reason: 'which-wound', choices: dressed, facts: { preferred: worst } };
      }
      // ⭐ Stitches read differently from a bandage (D8) — read before
      // `reopen` clears the flag.
      const sutured = wound.sutured === true;
      TRAUMA_BEHAVIOR[wound.type].reopen(this as unknown as Vitals, wound);
      // A re-opened bleed drains again on the next read (reconcile-on-read).
      return { ok: true, facts: { wound, sutured, reopened: wound.bleeding === true } };
    }

    /** See {@link Vitals.leaveWoundOpen}. */
    public leaveWoundOpen(wound: Trauma, worsenBy: number): void {
      if (!this.getConditions().includes(wound)) return;
      this.seedPainBeforeChange();
      wound.severity += Math.max(0, worsenBy);
      wound.openSince = WorldClockApi.getNow().rawValue();
      wound.careQuality = undefined;
      wound.dressed = false;
      // ⭐ Pain D8 — a wound left open hurts differently; book the read.
      this.rescheduleNotify();
    }

    public applyTreatment(
      wound: Trauma,
      opts: TreatmentOpts,
    ): TreatmentResult {
      this.seedPainBeforeChange();
      TRAUMA_BEHAVIOR[wound.type].resolve(this, wound);
      // ⭐ Pain D8 — a set bone, a thawed hand: the read changes with no
      // `afflict`, so book it here.
      this.rescheduleNotify();
      wound.careQuality = Math.max(0, Math.min(1, opts.efficacy));
      if (opts.sutured === true) wound.sutured = true;
      // Dressing a wound resets its open-wound sepsis clock (D11), and takes
      // over from any hand still pressing it (D12).
      wound.openSince = undefined;
      wound.pressedUntil = undefined;
      wound.septicSeeded = false;

      // ⭐ D11 — a DIRTY treatment of a bleed-family wound inoculates it.
      let seededInfection = false;
      // ⭐ Surgery opens a wound whatever its type — the knife is a bleed.
      if (BLEED_FAMILY.has(wound.type) || opts.by === 'surgery') {
        const treater = opts.treater;
        // ⭐ Derived from what the hands (or the gloves) carry — never a
        // clock (cleanliness D4).
        const hands =
          treater && MixinApi.isHygienic(treater)
            ? treater.handCleanliness()
            : 1;
        // ⭐ Semmelweis (cleanliness D14): the WORST of what touched the
        // wound — the hands, the dressing short of disinfected, the
        // instrument short of sterile in surgery.
        const shortOf = (tier: CleanTier | undefined, need: CleanTier): number => {
          if (tier === undefined) return 0;
          const have = CLEAN_TIERS.indexOf(tier);
          const want = CLEAN_TIERS.indexOf(need);
          return have >= want ? 0 : (want - have) / want;
        };
        const dressingShort = shortOf(opts.dressingTier, 'disinfected');
        // Surgery wants a sterile kit; a needle and thread, disinfected.
        const instrumentShort = shortOf(
          opts.instrumentTier,
          opts.by === 'surgery' ? 'sterile' : 'disinfected',
        );
        const worst = Math.max(1 - hands, dressingShort, instrumentShort);
        const dirty =
          hands < HARM_DEFAULTS.SEPSIS_DIRTY_THRESHOLD ||
          opts.efficacy < HARM_DEFAULTS.SEPSIS_DIRTY_THRESHOLD ||
          dressingShort > 0 ||
          instrumentShort > 0;
        if (dirty && worst > 0) {
          seededInfection = this.seedSepsis(
            HARM_DEFAULTS.SEPSIS_INOCULUM * worst,
          );
        }
        // Handling a bleeding wound bloodies the treater's hands — with
        // the PATIENT's blood (the sample a forensic read can name).
        if (treater && MixinApi.isHygienic(treater)) {
          treater.soilHands(
            DirtKinds.BLOOD,
            HARM_DEFAULTS.HAND_BLOOD_PER_DRESSING,
            this as unknown as Stuff,
          );
        }
      }
      return { treated: true, by: opts.by, seededInfection };
    }

    public loseBlood(
      litres: number,
      opts: { site: string; severity: number; external: boolean },
    ): void {
      if (!(litres > 0)) return;
      const left = this.getVitalSign('bloodVolume').rawValue() - litres;
      this.setVitalSign('bloodVolume', Quantity.of(Math.max(0, left), 'L'));
      if (!opts.external) return;
      const body = this as unknown as Stuff;
      if (!MixinApi.isHygienic(body)) return;
      const D = HARM_DEFAULTS;
      const load = litres * D.BLOOD_STAIN_PER_L;
      const drips = opts.severity >= D.BLOOD_DRIP_SEVERITY;
      body.soilBodyPart(opts.site, DirtKinds.BLOOD, drips ? load * (1 - D.BLOOD_DRIP_SHARE) : load, body, 'inner');
      if (drips) {
        body.soilFrom([{ kind: DirtKinds.BLOOD, amount: load * D.BLOOD_DRIP_SHARE, where: 'floor' }], body);
      }
    }

    public getScars(): readonly ScarRecord[] {
      return this.scars;
    }

    /**
     * ⭐ D14 — a wound clearing leaves a scar if it ever got grave enough
     * and is a scarring type. Never a penalty (scars are description); the
     * deed is fired fire-and-forget for a persona (the `expireDying → die`
     * precedent). Called from the clear sweep.
     */
    private maybeScar(t: Trauma, nowS: number): void {
      const peak = t.peak ?? t.severity;
      if (peak < HARM_DEFAULTS.SCAR_SEVERITY || !SCARRING_TYPES.has(t.type)) {
        return;
      }
      this.scars.push({ site: t.site, type: t.type, peak, at: nowS });
      const self = this as unknown as Stuff;
      if (MixinApi.isPersona(self)) {
        void self.recordDeed({
          text: `carries a scar — a healed ${t.type} of ${t.site}`,
          tags: ['scar', t.site],
        });
      }
    }

    /**
     * ⭐⭐ D15 — real work re-breaks a half-knit bone. Every fracture whose
     * FUNCTION has come back (severity below the impair threshold) but whose
     * STRUCTURE has not (severity still above zero) is re-broken when the
     * work is hard enough (`powerW ≥ REBREAK_POWER_W`): floored to
     * `REBREAK_SEVERITY`, un-set, its care forgotten, its peak raised.
     * Deterministic; no roll. Returns the wounds it re-broke (for narration).
     * Called by `Exerting.exert`.
     */
    public stressStructures(powerW: number): Trauma[] {
      if (powerW < HARM_DEFAULTS.REBREAK_POWER_W) return [];
      const rebroken: Trauma[] = [];
      for (const c of this.conditions) {
        if (c.kind !== 'trauma' || c.type !== 'fracture') continue;
        if (
          c.severity <= 0 ||
          c.severity >= HARM_DEFAULTS.FRACTURE_IMPAIR_SEVERITY
        ) {
          continue;
        }
        c.severity = Math.max(c.severity, HARM_DEFAULTS.REBREAK_SEVERITY);
        c.dressed = false;
        c.careQuality = undefined;
        c.peak = Math.max(c.peak ?? c.severity, c.severity);
        rebroken.push(c);
      }
      return rebroken;
    }

    /**
     * ⭐ D11 — inoculate this body with wound sepsis, or add to an existing
     * infection. Mirrors `Metabolic.ingest`'s seed exactly (the affliction
     * record + incubation from the pathogen row); the shipped logistic
     * in-host arm grows it from there. Returns whether a load landed.
     */
    private seedSepsis(load: number): boolean {
      if (load <= 0) return false;
      const behavior = MaterialApi.pathogenBehaviorOf(WOUND_SEPSIS_KEY);
      const path = TemplatePathPrefixes.pathogenCondition + WOUND_SEPSIS_KEY;
      const nowS = WorldClockApi.getNow().rawValue();
      const existing = this.conditions.find(
        (c): c is AfflictionRecord =>
          c.kind === 'affliction' && c.templatePath === path,
      );
      if (existing) {
        existing.pathogenLoad = Math.min(
          1,
          (existing.pathogenLoad ?? 0) + load,
        );
        return true;
      }
      this.afflict({
        kind: 'affliction',
        templatePath: path,
        stage: 0,
        elapsed: 0,
        pathogenLoad: Math.min(1, load),
        symptomsAt:
          nowS +
          (behavior?.incubationSec ??
            HARM_DEFAULTS.SEPSIS_INCUBATION_FALLBACK_SEC),
      });
      return true;
    }

    /**
     * ⭐⭐ **The next interesting transition** (D19) — a PURE read returning
     * the soonest future game-time at which this body silently changes, or
     * `null` when nothing is pending. Today: a wound-sepsis crossing its
     * `symptomsAt` (the infection deadline becoming visible — C5's whole
     * teaching). Mutates NOTHING; the alarm is booked from it, and death /
     * every other truth is still pure derive-on-read, so this only ever
     * buys TIMELINESS.
     */
    public nextInterestingAt(): number | null {
      const nowS = WorldClockApi.getNow().rawValue();
      // ⚠ Array methods, not a `for…of` — this is a PURE READ, not a
      // progression arm, and `lint:condition-arms` counts a `for…of` over a
      // condition subset with a game-time cursor as an arm. There is no
      // mutation here; the alarm is booked FROM this.
      const times = this.conditions
        .filter(
          (c): c is AfflictionRecord =>
            c.kind === 'affliction' &&
            c.symptomsAt !== undefined &&
            (c.pathogenLoad ?? 0) > 0,
        )
        .map((c) => c.symptomsAt as number)
        .filter((at) => at > nowS);
      // ⭐ The dying window's end (crowded-rooms D21). `expireDying` runs
      // only inside a reconcile, and nothing incidental reconciles a body any
      // more (D13–D15) — so a dying player's death is booked on the clock,
      // not at the next thing rendered to them. A deadline already past is
      // NOW: the alarm fires at once rather than being filtered away.
      const dying = this.conditions
        .filter((c): c is DyingRecord => c.kind === 'dying' && c.tickedAt !== undefined)
        .map((d) => Math.max(nowS, (d.tickedAt as number) + (d.windowSec - d.elapsed)));
      // ⭐⭐ Pain (pain D8). NOW when the read differs from what the body
      // was last told (a wound, a dose, a splint or a thaw just landed);
      // else a re-read every `PAIN_REREAD_SEC` while hurt or medicated — a
      // SAMPLE, not a prediction (owner, 2026-11-29). Conscious bodies only:
      // an unconscious one is told nothing, so a NOW would never settle.
      const pain: number[] = [];
      const told = MixinApi.isHasInteractive(this as unknown as Stuff);
      if (told && (this.conditions.length > 0 || this._painUndulled !== 'none')) {
        const r = this.painNow();
        if (r.conscious) {
          const noted = `${this._painNoted}|${this._painUndulled}|${this._painRelieved}`;
          const unseen = this._painNoted === null ? r.undulled !== 'none' : this.painKey(r) !== noted;
          if (unseen) pain.push(nowS);
          else if (r.undulled !== 'none' || r.relief > 0) pain.push(nowS + HARM_DEFAULTS.PAIN_REREAD_SEC);
        }
      }
      const all = [...times, ...dying, ...pain];
      return all.length === 0 ? null : Math.min(...all);
    }

    /**
     * D19 — cancel the current alarm and book a fresh one-shot at the next
     * interesting transition. A no-op that clears the handle when nothing is
     * pending (a healthy body holds none). Called on every state change that
     * can move the horizon (`afflict`/`relieve`) and by the alarm itself
     * after it fires (to chase the next transition).
     */
    private rescheduleNotify(): void {
      if (this._notifyHandle) {
        ScheduleApi.cancel(this._notifyHandle);
        this._notifyHandle = null;
      }
      // ⭐ The alarm is a COURTESY to a player watching their own body; a
      // body nobody controls (an NPC, a test creature) needs none — it is
      // read when something reads it, and derive-on-read is already correct.
      // Gating here is also what keeps the suite from leaking real timers.
      if (!MixinApi.isHasInteractive(this as unknown as Stuff)) return;
      const nextAt = this.nextInterestingAt();
      if (nextAt === null) return;
      const nowS = WorldClockApi.getNow().rawValue();
      // Game-seconds until the transition → real milliseconds.
      const delayMs = Math.max(
        0,
        WorldClockApi.toRealSeconds(nextAt - nowS) * 1000,
      );
      this._notifyHandle = ScheduleApi.schedule(delayMs, () =>
        this.onNotifyFire(),
      );
    }

    /**
     * D19 — the alarm callback. Runs a normal reconcile (computes NOTHING a
     * `look` would not), pushes a line for any transition it now observes,
     * and rebooks the next one. ⚠ Correctness is independent of this firing:
     * dropped or delayed, the next real read reaches the identical state.
     */
    private onNotifyFire(): void {
      this._notifyHandle = null;
      const nowS = WorldClockApi.getNow().rawValue();
      this.reconcileConditions();
      const festering = this.conditions.some(
        (c) =>
          c.kind === 'affliction' &&
          c.templatePath.endsWith(WOUND_SEPSIS_KEY) &&
          (c.pathogenLoad ?? 0) > 0 &&
          nowS >= (c.symptomsAt ?? Infinity),
      );
      if (festering) {
        MessageApi.scene(this as unknown as Stuff)
          .topic('act.deed')
          .toSelf(
            Mml.compose`One of your wounds has turned bad — it is hot and swollen, and it smells.`,
          )
          .send();
      }
      // Chase the next transition.
      this.rescheduleNotify();
    }
  }
  return VitalsMixin;
}
