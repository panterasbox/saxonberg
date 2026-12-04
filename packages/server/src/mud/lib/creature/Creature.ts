/**
 * Creature — the body layer: a living physical thing that can break,
 * with or without agency.
 *
 * Sits between `Agent` (runtime active object) and `Character` (the
 * agent layer). Carries the **body** mixins — identity, species /
 * lifecycle, biological sex, anatomy slots, posture, description,
 * containment — plus (added by the Vitals build) vital signs,
 * reserves, and anatomy. `Character` extends `Creature` and adds the
 * **agency** mixins (command execution, perception, speech, movement,
 * engagement, social identity).
 *
 * The split exists because **vitals are body-state, not agent-state**:
 * a corpse, an anesthetized patient, a simple animal, and a sessile
 * frog are all bodies with full vital/anatomy state and reduced or
 * zero agency. Modelling the body below the agent makes that fall out
 * of the type hierarchy instead of being special-cased.
 *
 * Concrete on purpose — a bare `Creature` is a valid non-agent body
 * (a frog, a corpse, a test fixture). A future named NPC just extends
 * `Creature` (animate) or `Character` (animate + agency).
 *
 * This is NOT the place for agency (commands, perception verbs,
 * speech, locomotion), nor for narrative/social identity (persona,
 * pronouns) — those are `Character`-tier.
 *
 * Composition order (preserved from the original Character stack):
 * - `Organism` sits between `Named` and (the now-Character-tier)
 *   `Gendered` — species/lifecycle alongside basic identity.
 * - `BodyPlanSlots` sits outer of `Slotted` (overrides its defaults
 *   to derive slots from species → bodyPlan) and after `Organism`
 *   (which provides the species reference it reads).
 * - `Containable` is inner of `Mobile` (Character-tier) which uses
 *   its setContainer/getContainer — the one cross-layer dependency,
 *   still inner→outer.
 */

import { Agent } from '../stuff/Agent';
import { PropertiedMixin } from '../stuff/Propertied';
import { OrganismMixin } from '../species/Organism';
import { SlottedMixin } from '../slot/Slotted';
import { BodyPlanSlotsMixin } from '../slot/BodyPlanSlots';
import { PosedMixin } from '../character/Posed';
import { VisibleMixin } from '../description/Visible';
import { PerceptibleMixin } from '../description/Perceptible';
import { OlfactoryMixin } from '../perception/Olfactory';
import { PalateMixin } from '../metabolism/Palate';
import { ContainableMixin } from '../spatial/Containable';
import { ShapedMixin } from '../spatial/Shaped';
import { ContainerMixin } from '../spatial/Container';
import { VitalsMixin } from '../vitals/Vitals';
import type { PainBand, SleepAnswer, WakeCause } from '../vitals/Vitals';
import { SoilableMixin, WHOLE_SITE } from '../cleanliness/Soilable';
import { HygieneMixin } from '../cleanliness/Hygiene';
import type { Stuff } from '../stuff/Stuff';
import { MixinApi } from '../../api/mixin';
import { ReservedMixin, Reserve, SLEEP_RESERVE_KEY } from '../reserve/Reserved';
import { LoadBearingMixin } from '../encumbrance/LoadBearing';
import { MetabolicMixin } from '../metabolism/Metabolic';
import { EatingMixin } from '../metabolism/Eating';
import { BuoyantMixin } from '../encumbrance/Buoyant';
import { ThermalMixin } from '../thermal/Thermal';
import { AttendedMixin } from './Attended';
import { ThermalRegulationMixin } from '../thermal/ThermalRegulation';
import { ExertingMixin } from '../exertion/Exerting';
import type { SleepinessBand } from '../exertion/Exerting';
import { ExecutionContextApi } from '../../api/execution-context';
import { SHIPPED_SLEEP_DIALS, type SleepDials, type SleepHabit } from './SleepHabit';
import Line from '../spatial/Line';
import { WorldClockApi, type ClockHandle } from '../../api/worldclock';
import { StuffApi } from '../../api/stuff';
import { TemplatePaths } from '../paths';
import type { FieldMeta } from '../mixin';
import { POSTURE_REST_BASE } from '../character/Posed';
import { RespirationMixin } from '../respiration/Respiration';
import { DisguisableMixin } from '../disguise/Disguisable';
import { ConcealableMixin } from '../concealment/Concealable';
import { SlottableMixin } from '../slot/Slottable';
import { AttiredMixin } from '../slot/Attired';
import { PostmortemMixin } from '../mortality/Postmortem';
import { Quantity } from '../quantity';
import { Postures } from '../slot/Postured';
import type { ActRefusal } from '../craft/ActPlan';
import { Dimensions, SIZE_DEFAULTS } from '../spatial/Dimensions';
import type { Arrival } from '../spatial/Container';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import type { Containable } from '../spatial/Containable';
import type { BoundaryOpening } from '../boundary/Conduit';
import { BODY_PROFILE_HEIGHT, type BodyProfile } from '../../platform/idea/LocomotionMode';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import type { SubscribableFieldDescriptor } from '../../api/subscription';

// Body stack (inner → outer):
//   Container + Containable + Disguisable + Visible + Respiration +
//   Metabolic + Vitals + Reserved + Posed + BodyPlanSlots + Slotted +
//   Sexed + Organism + Named + Propertied + Agent, with LoadBearing
//   outermost.
// PropertiedMixin sits innermost (just outer of Agent) — the general
// dynamic per-instance property store. It carries no composition
// requirements and every body (frog, corpse, Character, Avatar) is a
// legitimate place for other objects to park state, so it belongs on
// the shared Creature base rather than being re-declared per subclass.
// DisguisableMixin sits outer of Visible (it scans worn slots and reads
// shortDescription to resolve the masking presentation); Stuff's
// getPresentation defers to it.
// VitalsMixin sits outer of Organism/BodyPlanSlots (it reads
// getSpecies() for the band profile and anatomy/slots). ReservedMixin
// sits inner of Vitals so the derived band can read the reserve surface.
// MetabolicMixin sits OUTER of Vitals/Reserved/Posed — it drives all
// three (basal drain, coupled recovery, the condition cascade) and
// overrides getReserve/getReserves to reconcile-on-read. It is INNER of
// LoadBearing so the encumbrance gauge keeps reading the reserve
// surface metabolism populates (LoadBearing's endurance read dispatches
// through the proxy to Metabolic's override).
// RespirationMixin sits immediately OUTER of Metabolic — it drives
// Vitals (`spo2`) only, reading the same vital surface. It is the first
// concrete engagement producer: at runtime it narrows the Character-tier
// Engaged/Mobile surfaces (the crisis drain + the move reassess). A bare
// non-Character Creature carries the breathable config + engine but,
// lacking an Engaged slot, holds no scheduled drain (the documented
// degenerate — the proof drownable is a Character).
// ThermalMixin sits OUTER of Respiration/Metabolic (it reads mass/material;
// the Phase-2 ThermalRegulationMixin wraps it to drive coreTemperature)
// and INNER of LoadBearing. A bare Creature is a plain Thermal object — a
// corpse cools toward ambient (algor mortis) as a passive drift; the
// living regulation layer (Phase 2) pins coreTemperature instead.
// (Thermal and Respiration are independent: respiration is schedule-
// driven and drives `spo2`; thermal overrides getVitalSign for
// `coreTemperature` only — neither reads the other's sign.)
// LoadBearingMixin sits outermost — the encumbrance gauge reads
// ⚠⚠ **`ChattelMixin` was here and is not any more** (the base-class
// narrowing build, D15). It arrived with D22/D98 — livestock, pets and
// future aquaculture wanted per-instance ownership with chain of title,
// and one composition line gave it out of shipped code. The argument was
// right and the host was one level too high: `Creature` is the base of
// `Character`, so it also declared that **every player Avatar, every Cast
// member, every Extra, every ShadeAvatar and every Corpse is somebody's
// property**. A person is nobody's chattel, and a corpse is evidence, not
// stock.
//
// It composes where the argument actually pointed: `KeptAnimal` (kernel)
// and ranching's `Livestock`. Both still stamp, both still carry chain of
// title, and D98's answer to rustling is untouched — a stolen animal keeps
// its provenance and cannot be sold cleanly, exactly as in life.
//
// ⭐ Nothing was ever stamped on the person side, so this is byte-identical
// for people: the narrowing removes a CLAIM, not a behaviour. That is the
// point — the claim is the author surface.
//
// ⚠⚠ **`BrandedMixin` was here and is not any more** (the base-class
// narrowing build). It arrived by the same one-line move as Chattel and
// with the same argument — *branding livestock is what marks were
// invented for* — but `Creature` is the base of `Character`, so it also
// put a maker's mark on every player Avatar, every Cast member, every
// Extra, every ShadeAvatar and every Corpse in the game. Nothing on this stack
// ever read it. It now composes where the argument actually pointed:
// `KeptAnimal` (kernel) and ranching's `Livestock`. A person is not
// somebody's product; a corpse is not somebody's stock.
//
// Container + Slotted + Tangible (Agent) + Reserved + Vitals, so it
// must compose outer of all of them (same placement logic as Vitals
// outer of Reserved).
// ConcealableMixin sits outermost (default `obvious`, a plain field
// carrier — placement is immaterial to the ordered body stack below). It
// lets a creature carry a concealment level so a lurking beast can be
// hidden until noticed; inert until authored (see concealment subsystem).
// PostmortemMixin wraps everything: it reads only lifecycle + the world
// clock, so its placement is immaterial to the ordered body stack, and
// being outermost puts its `canEvict` veto ahead of the others — a corpse
// objects to being collected before any inner layer gets a say.
// ⭐ Hygiene OUTERMOST (cleanliness, review): how a body is kept clean reads
// the covering stack (Attired) and writes the body's soil by part
// (Soilable), so it sits outside both — and clothing knows nothing of dirt.
const CreatureBase = PalateMixin(OlfactoryMixin(HygieneMixin(PostmortemMixin(
  ConcealableMixin(
  // ⭐ Buoyancy beside the burden (controllers-are-io D6 co-use split).
  BuoyantMixin(
  LoadBearingMixin(
    ContainerMixin(
    // ⭐ Size beside containment (size and carrying W10g): a body has a
    // size because it is fitted through ways and onto mounts.
    ShapedMixin(
    ContainableMixin(
      DisguisableMixin(
        // ⭐⭐ **Perceptible, beside Visible, because every BODY is
        // addressable.** A creature is referred to by keyword — `look
        // wolf`, `pet collie` — and carries the guaranteed-resolvable
        // handle its own field documentation describes.
        //
        // ⚠⚠ It was not composed here until 2026-09-10, and **48 shipped
        // agent rows have been authoring `primaryKeyword:` into a void**
        // the whole time (`clerk`, `wolf`, `sentry`, `collier`, `weaver`,
        // `dave`, `katie`, `pony`, `ox`…), plus 17 authoring `keywords:`.
        // The applier reflects only into fields a composed class
        // declares, so every one was discarded at hydration without a
        // word. Ranching had noticed the symptom and composed it on
        // `Livestock`/`WorkingAnimal` locally; those go, because the
        // answer was never "these two animals" — it was "a body".
        PerceptibleMixin(
        VisibleMixin(
        // ⭐ Every body can work and tires by working. Outer of the
        // thermal pair (it deposits heat on ThermalRegulation) and of
        // Metabolic (its reserve reads go through the reconciling
        // override, so a debit lands on a fresh value); inner of
        // LoadBearing (which reads its lean margin).
        ExertingMixin(
          ThermalRegulationMixin(
            // ⭐ Is anybody watching (cast-in-winter D9): inner of the heat
            // that reads it for its wake, and of the beat outside.
            AttendedMixin(
            ThermalMixin(
              RespirationMixin(
                // ⭐ The act of eating, carved off digestion (controllers-are-io D6).
                EatingMixin(
                MetabolicMixin(
                  // ⭐ Dirt by kind, per body part (cleanliness D4): every
                  // body that wears things can be dirty where it was
                  // touched. No clock — the retired HygieneMixin decayed
                  // clean hands to dirty by itself; now only an act soils.
                  SoilableMixin(
                  VitalsMixin(
                    ReservedMixin(
                      PosedMixin(
                        // A body OCCUPIES slots as well as offering them:
                        // Slotted (above) is the chair's side, Slottable is
                        // the sitter's. Every posture verb gates on it
                        // (`requiresSlottable`), and until this composed,
                        // `lie`/`sit`/`kneel` rejected every actor in the
                        // game with "you can't fit in a slot" — the
                        // validator's own docstring asserted actors "are
                        // always Slottable via Avatar's composition", which
                        // was never true. Found by driving the world.
                        SlottableMixin(
                        // ⭐ The CAPABILITY to carry (hands, pockets,
                        // readying) composes only on the classes that
                        // carry — `Carrying`, size and carrying W8. The
                        // RULE that nothing sits loose is every body's:
                        // `arrivalFor` below.
                        // ⭐ The only composer of Attired: a body is the
                        // only thing that wears anything. See Attired.ts.
                        AttiredMixin(
                        BodyPlanSlotsMixin(
                          SlottedMixin(
                              OrganismMixin(
                                PropertiedMixin(Agent)
                              )
                            )
                          )
                        )
                        )
                        )
                      )
                    )
                  )
                ))
              )
            )
          )
        )
        )
        )
      )
    ))
  )
  ))
  )
)))));

/**
 * The body-condition bands, thin to fat — ⭐ a CLOSED, ordinal
 * vocabulary, and the words a stockman actually uses.
 */
export const BODY_CONDITION_BANDS = [
  'emaciated',
  'thin',
  'good',
  'fleshy',
  'fat',
] as const;

export type BodyConditionBand = (typeof BODY_CONDITION_BANDS)[number];

/**
 * ⭐ Exhaustive by construction: a sixth band cannot be added without
 * writing its sentence, so the coverage half of the band contract is
 * enforced by the compiler rather than by a memo.
 *
 * ⚠ What the compiler cannot check is whether adjacent bands are
 * DISTINGUISHABLE in prose — the half that actually matters, because two
 * bands that read alike collapse the whole opacity ladder silently. The
 * reviewer's test: *can a reader who does not know the number tell this
 * band from the one on either side of it?*
 */
/** A rider sits this share of its stature above its mount's back (D19). */
/** ⭐ The BODY row's pain word (pain D9) — none says nothing. */
const PAIN_WORD: Readonly<Record<PainBand, string | null>> = {
  none: null,
  sore: 'sore',
  hurting: 'hurting',
  agony: 'in agony',
};

const SEATED_SHARE = 0.6;

/** Why a body cannot take a posture where it is (size and carrying D21). */
export type PoseRefusal = ActRefusal<'ceiling-too-low', { ceilingM: number; statureM: number }>;

const BODY_CONDITION_PHRASE: Readonly<Record<BodyConditionBand, string>> = {
  emaciated: 'wasted — every rib and the points of the hips standing out, and the coat gone staring',
  thin: 'thin; you can count the ribs at a glance and the backbone is a ridge',
  good: 'in good flesh — the ribs felt rather than seen',
  fleshy: 'well covered, running to fat over the tail head',
  fat: 'fat, and carrying more of it than is good for anything',
};

/**
 * The lean (muscle) bands, slight to powerful — the second axis of the
 * build phrase. ⭐ Fat is what you ate; lean is what you did.
 */
export const LEAN_BANDS = ['slight', 'ordinary', 'hard', 'powerful'] as const;
export type LeanBand = (typeof LEAN_BANDS)[number];

/**
 * ⭐⭐ **The build phrase — the mirror.** Flesh band × lean band, person
 * register, describing a body and naming nobody. This is what `look`
 * prints about a person and what two bodies of one species that spent a
 * season differently read as. The reviewer's test, as for the stockman's
 * table: every adjacent cell must read DIFFERENTLY, and no cell is a
 * number in words.
 *
 * ⚠ This is one culture's vocabulary. The cosmetics slate's *Beauty*
 * section names this table as the attach point a per-culture canon
 * replaces; the shape (facts in, a described line out) does not change.
 */
const BODY_BUILD_PHRASE: Readonly<
  Record<BodyConditionBand, Readonly<Record<LeanBand, string>>>
> = {
  emaciated: {
    slight: 'gaunt — skin over bone',
    ordinary: 'gaunt',
    hard: 'gaunt and stringy',
    powerful: 'gaunt and stringy',
  },
  thin: {
    slight: 'slight, with no flesh to spare',
    ordinary: 'lean',
    hard: 'wiry',
    powerful: 'rangy and hard',
  },
  good: {
    slight: 'soft, in good flesh',
    ordinary: 'in good flesh',
    hard: 'in good flesh, hard',
    powerful: 'broad and hard',
  },
  fleshy: {
    slight: 'heavyset and soft',
    ordinary: 'heavyset',
    hard: 'heavyset, thick through the shoulders',
    powerful: 'burly',
  },
  fat: {
    slight: 'fat, and carrying it badly',
    ordinary: 'running to fat',
    hard: 'running to fat, but strong under it',
    powerful: 'massive',
  },
};

/** The body-mass-index bands — the physician's word for a weight. */
export const BMI_BANDS = ['underweight', 'healthy', 'overweight', 'obese'] as const;
export type BmiBand = (typeof BMI_BANDS)[number];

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

/** The calendar hour (0–24) of game second `s` — the shipped read (D7). */
function hourOfDay(s: number): number {
  return (((s % 86_400) + 86_400) % 86_400) / 3600;
}

/**
 * Creature concrete class — a living body. `Character` extends this
 * and adds agency. `Agent` already registers the top-level branch;
 * `Creature` does not re-register.
 */
export class Creature extends CreatureBase {
  /**
   * ⭐ The shelf's BODY row — the reserve bands as words, with the build
   * phrase beside them. A live field on the `self` card, re-resolved
   * when `ExertingMixin.noteBodyState` pokes the durable subject on a
   * band crossing (never every slice). Words only: *winded*, *hungry*,
   * *in good flesh, hard* — the mirror, never a gauge. ⭐ And the pain
   * word (pain D9) while there is any: *sore* · *hurting* · *in agony* —
   * poked by `VitalsMixin.noticePain` when it changes.
   */
  static subscribableFields: SubscribableFieldDescriptor[] = [
    {
      name: 'bodyState',
      read: (stuff) => {
        const c = stuff as Creature;
        const pain = PAIN_WORD[c.feltPain().band];
        // ⭐ Asleep shows first on the row (sleep D8).
        const asleep = c.isSleeping() && c.getConsciousness() === 'asleep';
        return {
          ...c.bodyState(),
          build: c.bodyBuildPhrase(),
          ...(pain ? { pain } : {}),
          ...(asleep ? { asleep: true } : {}),
        };
      },
    },
  ];

  /**
   * ⭐ A body keeps ITSELF (persistence-model D1): it is kept iff it has a
   * record of its own — a played person who is not a guest, a kept animal,
   * a draft animal — and never by standing in a kept room (cast is not
   * captured with the room). What it carries is kept with it.
   */
  public override isKept(): boolean {
    const self = this as unknown as Stuff;
    return MixinApi.isPersistable(self) && self.shouldPersist() && self.capturesAtShutdown();
  }

  constructor() {
    super();
    // Every living body starts with its biological reserves (endurance /
    // satiation / hydration) at full. Idempotent — hydration overwrites
    // from stored values afterward.
    this.installBiologicalReserves();
    this.installSleepReserve();
  }

  // ── sleep pressure on the body's own clock (organism-sleep D1, D2) ──

  /**
   * ⭐ Every body carries sleep pressure (organism-sleep D1): the `sleep`
   * reserve, full, theme `biological`, with no floor effect — 0 is
   * *exhausted* and nothing worse. A body whose species does not sleep (a
   * construct, a shade) carries it and never reads it. Install-if-absent,
   * so a record saved before this build gains it on restore.
   */
  private installSleepReserve(): void {
    if (this.hasReserve(SLEEP_RESERVE_KEY)) return;
    this.setReserve(
      new Reserve(SLEEP_RESERVE_KEY, Quantity.of(100, '%'), Quantity.of(100, '%'), 'biological', null),
    );
  }

  /**
   * `sleepStampS` — the game second the `sleep` stock was last brought
   * current; `sleepNextAtS` — the body's next sleep alarm (a bout's end, or
   * when its rule next comes due). Both `clock: 's'`: a night and
   * cast-in-winter's walk move them with the body's other clocks.
   */
  static fieldMeta: FieldMeta = {
    sleepStampS: { persistent: true, runtimeState: true, clock: 's' },
    sleepNextAtS: { persistent: true, runtimeState: true, clock: 's' },
  };

  /** The game second the `sleep` stock was last integrated to (`0` unseeded). */
  public sleepStampS = 0;

  /** The game second of the next sleep alarm (`0` none) — asleep, the bout's end (D5). */
  public sleepNextAtS = 0;

  /** The armed alarm (runtime). */
  private _sleepAlarm: ClockHandle | null = null;
  /** Inside the body's own settle (runtime reentry guard). */
  private _sleepSettling = false;
  /** Inside a self-sleeper's own sleep change: its metabolism is not read (R2). */
  private _sleepChangeOnly = false;

  /**
   * ⭐ **The `sleep` stock on its own clock** (organism-sleep D2). Integrates
   * the reserve from its stamp to now in closed form — awake it drains at the
   * kind's rate for each hour's phase (`SleepHabit.drainPerH`), asleep it
   * refills at the kind's rate × posture × the rest read against the shipped
   * bed — reading and writing the STORED reserve, never `getReserve` (an
   * animal's metabolism must not be read). Honors what the metabolism
   * honors: out of the story, a world held still, no clock — nothing; a body
   * not living re-stamps. Below one game-minute it batches, as the
   * metabolism does (the rest read is not cheap).
   *
   * ⭐ A body that sleeps of itself (D4, D6) then settles its rule; and a
   * span nobody lived — a fresh mint, or an awake gap past `sleep.blipSec`
   * (nothing was watching, so no alarm ran) — is not integrated but PLACED
   * on its rhythm in one step.
   */
  public reconcileSleep(): void {
    if (this.awayFromStorySinceS() > 0) return;
    if (ExecutionContextApi.worldHeldStill) return;
    const nowS = this.metabolicNowSeconds();
    if (nowS === null) return;
    const habit = this.sleepHabit();
    const ofItself = habit !== null && this.sleepsOfItself();
    const placeable = ofItself && this.isLivingBody() && this.hasReserve(SLEEP_RESERVE_KEY);
    if (this.sleepStampS === 0) {
      if (placeable) {
        // ⭐ Placed where it IS (found by the browser walk): a fresh mint is
        // reconciled before its place sets it down, and placed there it lay
        // on nothing, then slept the night on the bare yard beside its own
        // straw. Not yet anywhere, it is placed once it is somewhere.
        if (this.getContainer() === null) return;
        this.placeOnRhythm(nowS, habit);
        return;
      }
      // A record from before this build carries the metabolism's stamp.
      this.sleepStampS = this.metabolicClockStamp > 0 && this.metabolicClockStamp <= nowS ? this.metabolicClockStamp : nowS;
      if (this.sleepStampS === nowS) return;
    }
    const from = this.sleepStampS;
    if (placeable && !this.isSleeping() && nowS - from > dial(AppSettingKeys.sleepBlipSec, 3600)) {
      this.placeOnRhythm(nowS, habit);
      return;
    }
    if (nowS - from >= 60) {
      this.sleepStampS = nowS;
      this.integrateSleep(from, nowS, habit);
    } else if (nowS < from) {
      this.sleepStampS = nowS;
    }
    if (placeable) this.settleSleep();
    else if (this.boutOver()) {
      // ⭐ A chosen sleep with a bout — an NPC gone to bed (D14, D16) —
      // ends at the bout's end; a player's sleep has none.
      this.setSleepNextAtS(0);
      this.wake('self');
    }
  }

  /** The stock from `from` to `to` (D2): drained awake, refilled asleep. */
  private integrateSleep(from: number, to: number, habit: SleepHabit | null): void {
    if (!this.isLivingBody()) return;
    if (!this.reserves[SLEEP_RESERVE_KEY]) return;
    if (!habit) return;
    const hours = (to - from) / 3600;
    let delta: number;
    if (this.isSleeping()) {
      // ⭐ A standing kind dozing on its feet rests at the sit base (D11).
      const posture = habit.standing && this.getPosture() === Postures.Stand ? Postures.Sit : this.getPosture();
      const base = POSTURE_REST_BASE[posture] ?? POSTURE_REST_BASE.stand!;
      const reference = dial(AppSettingKeys.sleepReferenceQuality, 2) || 1;
      delta =
        dial(AppSettingKeys.sleepRefillPctPerH, 12.5) * habit.refillScale() * hours *
        (base * this.currentRestQuality()) / reference;
    } else {
      const dials = this.sleepDials();
      delta = 0;
      // Piecewise by the calendar hour: the phase changes only on the hour.
      let t = from;
      while (t < to) {
        const next = Math.min(to, (Math.floor(t / 3600) + 1) * 3600);
        delta -= habit.drainPerH(hourOfDay(t), dials) * ((next - t) / 3600);
        t = next;
      }
    }
    if (delta !== 0) this.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(delta, '%'));
  }

  /**
   * ⭐ **An animal sleeps by its body's rule** (D4): awake and the rule
   * due → it beds down and sleeps a bout; asleep and the bout over → it
   * sleeps on while the rule is still due, else it wakes. Then the next
   * alarm is armed (D5).
   */
  private settleSleep(): void {
    if (this._sleepSettling) return;
    this._sleepSettling = true;
    try {
      const habit = this.sleepHabit();
      if (!habit) return;
      if (this.isSleeping()) {
        if (this.boutOver()) {
          if (this.sleepCall()) this.beginBout();
          else {
            this.setSleepNextAtS(0);
            this.wake('self');
          }
        }
      } else if (this.sleepCall() && this.getConsciousness() === 'conscious' && this.sleepAlarmDue()) {
        // A lying kind that may not lie stays awake (the hitched ox, D11).
        if (habit.standing || this.mayLieDown()) {
          this.bedDown();
          if (this.fallAsleep().ok) {
            this.attentionLapses();
            this.beginBout();
          }
        }
      }
      this.armSleepAlarm();
    } finally {
      this._sleepSettling = false;
    }
  }

  /**
   * ⭐ **Awake, the flip is the alarm's** (D5, found by the browser walk): a
   * read integrates the stock but never lays an awake body down before its
   * armed alarm. Woken at midnight and read a moment later, Moss lay
   * straight back down in no game time at all — the rule was due, and any
   * read settled it. With no alarm armed (unwatched: the read that brings it
   * current is the arrival's, D5) the read settles.
   */
  private sleepAlarmDue(): boolean {
    const nowS = this.metabolicNowSeconds();
    return nowS === null || !(this.sleepNextAtS > nowS);
  }

  /**
   * ⭐ **A span nobody lived, placed on the rhythm in one step** (D6) —
   * deterministic, no draw, silent: the level and the state its kind would
   * have at this hour. Asleep, a lying kind lies in its cover if its place
   * has a free one, else where it stands; a standing kind stays on its
   * feet. Never a room line.
   *
   * ⭐ In its cover (found by the browser walk): a dog loaded at midnight
   * was placed asleep on the bare yard beside her own straw, and slept the
   * night there — every bout after the first sleeps on where it lies. Where
   * an animal is asleep at an hour nobody watched is where its kind sleeps.
   */
  private placeOnRhythm(nowS: number, habit: SleepHabit): void {
    this.sleepStampS = nowS;
    const placed = habit.placedAt(hourOfDay(nowS), this.sleepDials());
    const pct = this.sleepLevelPctStored();
    if (pct !== null) this.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(placed.levelPct - pct, '%'));
    if (placed.asleep && !this.isSleeping()) {
      if (habit.standing || this.mayLieDown()) {
        if (!habit.standing) this.bedDown();
        this.afflict({ kind: 'affliction', templatePath: TemplatePaths.dormancyAsleep, stage: 0, elapsed: 0 });
        this.attentionLapses();
        this.beginBout();
      }
    } else if (!placed.asleep && this.isSleeping()) {
      this.setSleepNextAtS(0);
      this.wake('return');
    } else if (placed.asleep && !(this.sleepNextAtS > nowS)) {
      this.beginBout();
    }
    this.armSleepAlarm();
  }

  /**
   * ⭐ Asleep, its attention lapses: the status its work set (a dog
   * "watching the stock") clears when it falls asleep of itself — found by
   * the browser walk, where an old collie asleep read *"Now: watching the
   * stock, asleep on …"*. Empty reverts to the authored default.
   */
  private attentionLapses(): void {
    if (MixinApi.isStatus(this)) this.setStatus('');
  }

  /**
   * ⭐ Does this body's sleep happen OF ITSELF (D4)? An animal's does: its
   * body's rule lays it down and wakes it.
   *
   * @hook `Character` answers `false`: a person's sleep is chosen — a
   *   player by the verbs, an NPC by its deliberation.
   */
  public sleepsOfItself(): boolean {
    return true;
  }

  /**
   * May this body lie down now (D11)? Not while it is LED: a line hung on
   * it whose free end is in somebody's hands.
   *
   * @hook `DraftAnimal` adds: not while hitched or mounted. Chain `super`.
   */
  public mayLieDown(): boolean {
    const lines: Stuff[] = [...this.getContents()];
    for (const worn of this.wornStack()) {
      if (MixinApi.isTieable(worn) && MixinApi.isPlacing(worn)) lines.push(...worn.getPlaced());
    }
    for (const thing of lines) {
      if (!(thing instanceof Line)) continue;
      const leader = thing.getOnEnd();
      if (leader !== null && leader.stuffId !== this.stuffId && leader.isAgent()) return false;
    }
    return true;
  }

  /**
   * ⭐ **The clock and the pressure agree** (D7): is this body's sleep due
   * now — its stored level under the line its hour's phase draws? Pure: no
   * reconcile. The one read for an animal's rule and a person's want.
   */
  public sleepCall(): boolean {
    const habit = this.sleepHabit();
    if (!habit) return false;
    const nowS = this.metabolicNowSeconds();
    const pct = this.sleepLevelPctStored();
    if (nowS === null || pct === null) return false;
    return habit.due(pct, hourOfDay(nowS), this.sleepDials());
  }

  /** Begin a bout of the kind's length, from now: its end is the alarm (D5). */
  public beginBout(): void {
    const habit = this.sleepHabit();
    const nowS = this.metabolicNowSeconds();
    if (!habit || nowS === null) return;
    this.setSleepNextAtS(nowS + habit.boutH * 3600);
  }

  /** Is the bout this body is sleeping over? (No bout — a player's sleep — never is.) */
  public boutOver(): boolean {
    if (!this.isSleeping() || !(this.sleepNextAtS > 0)) return false;
    const nowS = this.metabolicNowSeconds();
    return nowS !== null && nowS >= this.sleepNextAtS;
  }

  /**
   * ⭐ **An animal beds down** (D11, D12): in its own place, the first free
   * `lie` slot on a thing answering to one of its kind's `cover` words,
   * else the ground where it stands. A standing kind lies down only when
   * free to and weary or worse; drowsy, or not free, it dozes on its feet.
   * A lying kind that may not lie is left as it is (its settle keeps it
   * awake).
   */
  public bedDown(): void {
    const habit = this.sleepHabit();
    if (!habit || !this.mayLieDown()) return;
    if (habit.standing) {
      const band = this.sleepinessBand();
      if (band !== 'weary' && band !== 'exhausted') return;
    }
    const place = this.getContainer();
    const isCover = (thing: Stuff): boolean =>
      MixinApi.isPerceptible(thing) && thing.getKeywords().some((k) => habit.cover.includes(k));
    // ⭐ Already lying in its cover (woken there, and tired again): it stays.
    // Its own place in the slot is what makes the slot read full (found by
    // the drive: a cat woken in the straw re-bedded onto the floor beside it).
    const bed = this.currentPostureBearingSlot()?.host ?? null;
    if (
      this.getPosture() === Postures.Lie &&
      bed !== null &&
      MixinApi.isContainable(bed) &&
      bed.getContainer() === place &&
      isCover(bed)
    ) {
      return;
    }
    if (place !== null && habit.cover.length > 0) {
      for (const thing of place.getContents()) {
        if (thing.stuffId === this.stuffId || !MixinApi.isPostured(thing) || !isCover(thing)) continue;
        if (!thing.getSlotsAcceptingPosture(Postures.Lie).some((s) => !thing.isSlotFull(s))) continue;
        if (this.transferPosture(thing, Postures.Lie, 'lie').ok) return;
      }
    }
    if (this.getPosture() === Postures.Lie && this.currentPostureBearingSlot() === null) return;
    this.vacatePostureBearingSlots();
    this.setPosture(Postures.Lie);
  }

  /**
   * The `sleep` level, % — brought current first, then read from the stored
   * reserve (never `getReserve`: an animal's metabolism is not read). Null
   * on a body that carries none.
   */
  public sleepLevelPct(): number | null {
    this.reconcileSleep();
    return this.sleepLevelPctStored();
  }

  /** Set (or clear, `0`) the next sleep alarm, and arm it on the game clock (D5). */
  public setSleepNextAtS(value: number): void {
    this._sleepAlarm?.cancel();
    this._sleepAlarm = null;
    this.sleepNextAtS = Number.isFinite(value) && value > 0 ? value : 0;
    if (this.sleepNextAtS === 0) return;
    // A world with no event bus (a unit world) cannot hold a host-bound alarm.
    if (StuffApi.findAllByTemplatePath('/platform/idea/EventRegistry').length === 0) return;
    this._sleepAlarm = WorldClockApi.at(Quantity.of(this.sleepNextAtS, 's'), () => this.sleepAlarm(), {
      host: this as unknown as Stuff,
      tag: 'sleep',
    });
  }

  /** ⭐ Somebody arrived (D5): bring the sleep current and arm its alarm again. */
  public override comeIntoView(): void {
    this.reconcileSleep();
    this.armSleepAlarm();
    super.comeIntoView();
  }

  /** A self-sleeper's own change of state reads no metabolism (R2). */
  public override fallAsleep(): SleepAnswer {
    return this.sleepChange(() => super.fallAsleep());
  }

  /** A self-sleeper's own change of state reads no metabolism (R2). */
  public override wake(cause: WakeCause, by?: Stuff): SleepAnswer {
    const answer = this.sleepChange(() => super.wake(cause, by));
    // ⭐ Woken for any reason, its next alarm is armed (D5): the bout's end
    // is void, and a self-sleeper lies down again only when the alarm says.
    if (this.sleepsOfItself() && !this.isSleeping()) this.armSleepAlarm();
    return answer;
  }

  /** Run a sleep change; for a self-sleeper, with its metabolism left unread. */
  private sleepChange(fn: () => SleepAnswer): SleepAnswer {
    if (!this.sleepsOfItself()) return fn();
    const was = this._sleepChangeOnly;
    this._sleepChangeOnly = true;
    try {
      return fn();
    } finally {
      this._sleepChangeOnly = was;
    }
  }

  /** The alarm: bring the body current (the settle re-arms). */
  private sleepAlarm(): void {
    this._sleepAlarm = null;
    // Awake, the alarm IS the flip (D5): its time has come, whatever the
    // clock's grain reads as now.
    if (!this.isSleeping()) this.sleepNextAtS = 0;
    this.reconcileSleep();
    if (this._sleepAlarm === null) this.armSleepAlarm();
  }

  /**
   * ⭐ Arm the next alarm (D5): asleep in a bout → its end, for any body;
   * awake, self-sleeping and watched (or always simulated) → the sooner of
   * the rule coming due and just under one blip. Otherwise none — an
   * unwatched body is brought current when somebody arrives.
   */
  private armSleepAlarm(): void {
    const nowS = this.metabolicNowSeconds();
    const habit = this.sleepHabit();
    if (nowS === null || !habit || !this.isLivingBody()) {
      if (this.sleepNextAtS !== 0 && !this.isSleeping()) this.setSleepNextAtS(0);
      return;
    }
    if (this.isSleeping()) {
      // ⚠ Never at or before now (found by the drive: a sleeper gone out of
      // the story keeps its passed bout end, its alarm's reconcile is a
      // no-op off stage, and re-arming the past fired again inside the same
      // drain — forever, and the world stopped). A passed bout end waits for
      // the body's next read.
      if (this.sleepNextAtS > nowS && this._sleepAlarm === null) this.setSleepNextAtS(this.sleepNextAtS);
      return;
    }
    if (!this.sleepsOfItself() || (!this.isWatched() && !this.isAlwaysSimulated())) {
      if (this.sleepNextAtS !== 0) this.setSleepNextAtS(0);
      return;
    }
    this.setSleepNextAtS(nowS + this.secondsToSleepDue(nowS, habit));
  }

  /** Seconds until the rule comes due awake, at least a minute, under one blip. */
  private secondsToSleepDue(nowS: number, habit: SleepHabit): number {
    const cap = Math.max(60, Math.min(3600, dial(AppSettingKeys.sleepBlipSec, 3600) - 60));
    const dials = this.sleepDials();
    let level = this.sleepLevelPctStored() ?? 100;
    let t = nowS;
    const end = nowS + cap;
    while (t < end) {
      const hour = hourOfDay(t);
      const line = habit.phaseAt(hour) === 'active' ? dials.exhaustedPct : dials.drowsyPct;
      if (level < line) return Math.max(60, t - nowS);
      const next = Math.min(end, (Math.floor(t / 3600) + 1) * 3600);
      const rate = habit.drainPerH(hour, dials);
      const cross = rate > 0 ? t + ((level - line) / rate) * 3600 : Infinity;
      if (cross < next) return Math.max(60, Math.ceil(cross - nowS) + 1);
      level -= rate * ((next - t) / 3600);
      t = next;
    }
    return cap;
  }

  /** This body's habit — null when its kind does not sleep. */
  private sleepHabit(): SleepHabit | null {
    return this.doesSleep() ? (this.getSpecies()?.getSleepHabit() ?? null) : null;
  }

  /** The stored `sleep` level, % (no reconcile) — null without the reserve. */
  private sleepLevelPctStored(): number | null {
    const r = this.reserves[SLEEP_RESERVE_KEY];
    if (!r) return null;
    return r.capacityValue > 0 ? (r.currentValue / r.capacityValue) * 100 : 0;
  }

  /**
   * ⭐ **A night slept off stage** (sleep, review of !756): an NPC's time out
   * of the story is out of time (cast-in-winter D7), so the only thing its
   * night adds is the sleep: one step of the refill a night of `sec` (at
   * most one night) gives in a bed of its own, at its kind's rate. No-op
   * without the reserve, or for a body that does not sleep.
   */
  public sleepOffStage(sec: number): void {
    if (!this.reserves[SLEEP_RESERVE_KEY]) return;
    const habit = this.doesSleep() ? (this.getSpecies()?.getSleepHabit() ?? null) : null;
    if (!habit) return;
    const hours = Math.min(sec, dial(AppSettingKeys.sleepNightSec, 28_800)) / 3600;
    const gain = dial(AppSettingKeys.sleepRefillPctPerH, 12.5) * habit.refillScale() * hours;
    if (gain > 0) this.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(gain, '%'));
  }

  /** Sleep is brought current before its word is read (D2). */
  public override sleepinessBand(): SleepinessBand {
    this.reconcileSleep();
    return super.sleepinessBand();
  }

  /** Sleep is brought current first, so recovery's throttle reads a fresh level (D2). */
  public override reconcileMetabolism(): void {
    this.reconcileSleep();
    // ⚠ A self-sleeper's own sleep change settles only its sleep (R2): the
    // stray's metabolism must not be read, or a day of bouts starves it.
    if (this._sleepChangeOnly) return;
    super.reconcileMetabolism();
  }

  /** A self-sleeper's own sleep change reads no heat either (R2): its
   * shiver and sweat draw on the stray's food and water. */
  public override reconcileThermalRegulation(): void {
    if (this._sleepChangeOnly) return;
    super.reconcileThermalRegulation();
  }

  /** The shipped `sleep.*` dials, as the settings stand. */
  private sleepDials(): SleepDials {
    return {
      drainPctPerH: dial(AppSettingKeys.sleepDrainPctPerH, SHIPPED_SLEEP_DIALS.drainPctPerH),
      refillPctPerH: dial(AppSettingKeys.sleepRefillPctPerH, SHIPPED_SLEEP_DIALS.refillPctPerH),
      activeFactor: dial(AppSettingKeys.sleepActiveFactor, SHIPPED_SLEEP_DIALS.activeFactor),
      restFactor: dial(AppSettingKeys.sleepRestFactor, SHIPPED_SLEEP_DIALS.restFactor),
      drowsyPct: dial(AppSettingKeys.sleepDrowsyPct, SHIPPED_SLEEP_DIALS.drowsyPct),
      exhaustedPct: dial(AppSettingKeys.sleepExhaustedPct, SHIPPED_SLEEP_DIALS.exhaustedPct),
    };
  }

  // ── dirt on the body (cleanliness D4) ──
  // ⭐ A body's sites are its PART keys. Which LAYER an act reaches —
  // the glove or the bare hand — is the wearer's question and lives on
  // `AttiredMixin` (`soilBodyPart`, `soilHands`, `handCleanliness`);
  // this class only words what is on the bare skin.

  /**
   * Skin holds no set stain: hot water on bloodied hands washes them (a
   * bath from the copper is ~330 K, over blood's 318 K set point — it set
   * the blood on the bather's hands, found by the drive).
   */
  public override holdsSetStains(): boolean {
    return false;
  }

  /**
   * A body wash wets the share of the body washed — a hand is ~3% of
   * the skin, so washing your hands leaves you dry and a bath soaks you
   * (B56). `''` is the whole skin.
   */
  public override washedShare(site: string): number {
    if (site === '') return 1;
    return this.surfaceShareOf((k) => k === site);
  }

  /**
   * ⭐ A soaked body holds a FILM of water on its skin, not its flesh's
   * absorption capacity × 70 kg — the water a towel takes (B56). Skin
   * area by Meeh's law (`0.1 · m^(2/3)` m², ~1.7 m² at 70 kg) × the film
   * per m² (`wetness.skinFilmKgPerM2`, 0.2): about a third of a litre.
   */
  public override waterCapacityKg(): number {
    const massKg = this.getMass().rawValue();
    if (!(massKg > 0)) return 0;
    const areaM2 = 0.1 * Math.pow(massKg, 2 / 3);
    return areaM2 * dial(AppSettingKeys.wetnessSkinFilmKgPerM2, 0.2);
  }

  /**
   * The soil on the BARE skin, by region — *Your hands are bloodied.* What
   * a garment carries is the garment's line (and the dressed impression's
   * upkeep clause), so only parts nothing covers are spoken for here.
   */
  public soilLookLine(viewer: Stuff | null = null): string {
    const regions: Array<[string, string[]]> = [
      ['hands', this.handSites()],
      ['feet', this.footSites()],
    ];
    const claimed = new Set(regions.flatMap(([, keys]) => keys));
    const rest = this.soilSites().filter((s) => s !== WHOLE_SITE && !claimed.has(s));
    const bySite = new Map<string, string[]>();
    for (const site of rest) {
      const region = site.split('.').pop() ?? site;
      bySite.set(region, [...(bySite.get(region) ?? []), site]);
    }
    regions.push(...bySite.entries());
    const possessive = viewer === (this as unknown as Stuff) ? 'Your' : 'Their';
    const lines: string[] = [];
    for (const [region, keys] of regions) {
      const bare = keys.filter((k) => this.outermostAt(k) === null);
      let worst = '';
      let worstLoad = 0;
      for (const k of bare) {
        const load = this.soilAt(k);
        if (load > worstLoad) {
          worstLoad = load;
          worst = k;
        }
      }
      if (!worst) continue;
      const phrase = this.soilPhrase(worst);
      if (!phrase) continue;
      const verb = region.endsWith('s') ? 'are' : 'is';
      lines.push(`${possessive} ${region} ${verb} ${phrase}.`);
    }
    return lines.join(' ');
  }

  // ── biological reserve readers — the contract surface ──
  // The convenience readers that spare consumers the reserve keys (the
  // `Combustible.getFuelRemaining` / `Caster.getMana` pattern): a
  // combat tempo read, an encumbrance margin, an authored brain or
  // script checking "is this body tired/hungry/thirsty" all come here.
  // Metabolic hooks the underlying keyed reads, so each carries the
  // metabolism reconcile — never a stale value. Always present (the
  // constructor installs them), hence non-null. See the reserve
  // landscape table in `lib/reserve.ts`.

  /** The endurance reserve (exertion capacity), reconciled. */
  public getEndurance(): Reserve {
    return this.getReserve('endurance')!;
  }

  /** The satiation reserve (food fuel), reconciled. */
  public getSatiation(): Reserve {
    return this.getReserve('satiation')!;
  }

  /** The hydration reserve (the tighter recovery leash), reconciled. */
  public getHydration(): Reserve {
    return this.getReserve('hydration')!;
  }

  /**
   * ⭐⭐ **The flesh reserve — body condition, which is fat cover, which
   * is a STOCK.**
   *
   * > **`satiation` is hours; `flesh` is months.** Satiation is the flow;
   * > this is the stock the flow deposits into.
   *
   * ⚠ It is the raw number, and almost nobody should be reading it. What
   * a person standing in front of an animal gets is
   * {@link Creature.bodyConditionBand} — *by eye* a coarse band, and a
   * precise score only by laying hands on it, because real body condition
   * scoring is palpation of spine and ribs. **Precision costs an act.**
   */
  public getFlesh(): Reserve {
    return this.getReserve('flesh')!;
  }

  /**
   * ⭐⭐ **The lean reserve — muscle, the second stock.** Fat is what you
   * ate; lean is what you did. Moved up by overload (`ExertingMixin`),
   * relaxed back by idleness (`Metabolic.partitionLean`), frozen by
   * absence. Read it as a band inside {@link bodyBuildPhrase}; the raw
   * number is for the body's own economy.
   */
  public getLean(): Reserve {
    return this.getReserve('lean')!;
  }

  /** The amino pool — filled by the `protein` tag, spent by muscle gain. */
  public getProtein(): Reserve {
    return this.getReserve('protein')!;
  }

  /**
   * Conditioning — the stock the `wind` Discipline's band is a threshold
   * over. Seeded empty; earned by duration at a sustainable pace; fades
   * while you play and never while you are away.
   */
  public getWind(): Reserve {
    return this.getReserve('wind')!;
  }

  /** The years clock — full to empty over a dialled month of active play
   * on a diet with no citrus in it; its floor is scurvy. */
  public getVitaminC(): Reserve {
    return this.getReserve('vitamin-c')!;
  }

  /** ⭐ The donation reserve — how much lost blood the body can still make
   * good (D11). Full on a fresh body; `drawBlood` spends it and the
   * metabolism slice regrows it slowly. Read as pallor, never a number. */
  public getMarrow(): Reserve {
    return this.getReserve('marrow')!;
  }

  /**
   * ⭐ **The band, which is what a reader actually gets** (D24).
   *
   * The reserve is stored and the band is derived — the same relationship
   * soil moisture already has, and the honest-opacity model exactly: one
   * real number underneath, three fidelities of reading over it.
   *
   * ⚠ **Not `getConditionBand`, and the collision is why this is named
   * `flesh` at all.** `VitalsMixin.getConditionBand` already means
   * something different and correct — how degraded a body is RIGHT NOW
   * from floored reserves and open wounds. Body condition is weeks of
   * nutrition. Two real concepts, one English word, so the shipped one
   * keeps it. *"In good flesh"* is stockman's language for precisely
   * this and sits beside satiation and hydration without reading like a
   * stat.
   */
  public bodyConditionBand(): BodyConditionBand {
    const flesh = this.getReserve('flesh');
    if (!flesh) return 'good';
    const capacity = flesh.capacity.rawValue();
    const fraction = capacity > 0 ? flesh.current.rawValue() / capacity : 0;
    if (fraction < 0.12) return 'emaciated';
    if (fraction < 0.3) return 'thin';
    if (fraction < 0.72) return 'good';
    if (fraction < 0.9) return 'fleshy';
    return 'fat';
  }

  /**
   * What that band looks like — ⭐ **a percept, never a number in
   * words** (D86). A reader sees the animal and infers the husbandry;
   * they are not handed a gauge with a costume on.
   */
  public bodyConditionPhrase(): string {
    return BODY_CONDITION_PHRASE[this.bodyConditionBand()];
  }

  /** The lean band — the second axis of the build phrase. */
  public leanBand(): LeanBand {
    const lean = this.getReserve('lean');
    if (!lean) return 'ordinary';
    const capacity = lean.capacity.rawValue();
    const fraction = capacity > 0 ? lean.current.rawValue() / capacity : 0;
    if (fraction < 0.25) return 'slight';
    if (fraction < 0.6) return 'ordinary';
    if (fraction < 0.85) return 'hard';
    return 'powerful';
  }

  /**
   * ⭐⭐ **The mirror** — what a body looks like, flesh × lean, in the
   * person register. A percept, never a number in words: *wiry*, *in
   * good flesh*, *running to fat*. What `look <person>` prints, and what
   * two bodies that spent a season differently read as. Names nobody.
   */
  public bodyBuildPhrase(): string {
    return BODY_BUILD_PHRASE[this.bodyConditionBand()][this.leanBand()];
  }

  /**
   * Body mass index — mass over the species' stature squared, or `null`
   * for a body with no stature to read. ⚠ A derived number for the
   * physician's band ({@link bodyMassIndexBand}); nothing renders it.
   */
  public bodyMassIndex(): number | null {
    const stature = this.getSpecies()?.getStature() ?? 0;
    if (stature <= 0) return null;
    const mass = this.getMass().rawValue();
    if (mass <= 0) return null;
    return mass / (stature * stature);
  }

  /** The BMI band in the physician's words; `healthy` when unreadable. */
  public bodyMassIndexBand(): BmiBand {
    const bmi = this.bodyMassIndex();
    if (bmi === null) return 'healthy';
    if (bmi < 18.5) return 'underweight';
    if (bmi < 25) return 'healthy';
    if (bmi < 30) return 'overweight';
    return 'obese';
  }

  /**
   * Whole-body density from the fat fraction — fat at 900 kg/m³, lean
   * tissue at 1100. `F = 0.08 + 0.32 × flesh/100`: an emaciated body is
   * 8 % fat, an obese one 40 %. ⭐ Fat floats: the consumer is the water.
   */
  public getBodyDensity(): Quantity<'kg/m³'> {
    // ⭐ Reads the stored reserve RAW (crowded-rooms D13), as
    // `withBodyComposition` does for mass: a size is read under every
    // crossing and every move into a place — the mover's AND every
    // bystander's — and a read that reconciled made a body hunger because
    // somebody walked into its room. Flesh moves on the metabolism clock;
    // a body fits, floats and clears a door as its last reconcile left it.
    const flesh = this.reserves['flesh'];
    const fraction = flesh
      ? flesh.currentValue / Math.max(1, flesh.capacityValue)
      : 0.55;
    const fat = 0.08 + 0.32 * fraction;
    return Quantity.of(1 / (fat / 900 + (1 - fat) / 1100), 'kg/m³');
  }

  /**
   * ⭐ A body's room is its mass over its own density (size and carrying
   * D2) — fat floats and takes more room for its weight. Never its
   * material's: flesh is not what a body is made of, it is what it is.
   */
  public override getVolumeM3(): number | null {
    const kg = this.getMass().rawValue();
    const rho = this.getBodyDensity().rawValue();
    return kg > 0 && rho > 0 ? kg / rho : null;
  }

  /**
   * The body's height standing, m — the species' stature (own, else its
   * plan's); `null` for a body with none to read. Overrides `Posed`'s hook:
   * the ceiling `stand` is asked against.
   */
  public override getStature(): number | null {
    const stature = this.getSpecies()?.getStature() ?? 0;
    return stature > 0 ? stature : null;
  }

  /**
   * ⭐ May this body take `posture` where it is? (size and carrying D21)
   * `stand` is refused `ceiling-too-low` under a ceiling lower than its
   * stature; open sky has no ceiling, so never there. Asks, never changes
   * the posture. On the body, not on `Posed`: posture-as-held and
   * posture-as-allowed-here are two ideas (`lint:mixin-clusters`).
   */
  public poseRefusal(posture: string): PoseRefusal | null {
    if (posture !== Postures.Stand) return null;
    const statureM = this.getStature();
    if (statureM === null) return null;
    const room = this.getContainer();
    if (room === null || !MixinApi.isAtmospheric(room)) return null;
    const ceilingM = room.getCeilingHeight()?.rawValue() ?? null;
    if (ceilingM === null || ceilingM + 1e-9 >= statureM) return null;
    return { ok: false, reason: 'ceiling-too-low', facts: { ceilingM, statureM } };
  }

  /**
   * ⭐⭐ **Nothing sits loose on a body** (size and carrying D11; W8 — every
   * body's rule, and it fails closed). A thing arrives in a body's contents
   * only as something the body holds, wears or has placed on a worn host:
   *
   * - `how.placed` — it arrives with a placement pair on a host here (a key
   *   into a coat's pocket, a pouch hung from the belt, a coat's pocketed
   *   things following the coat, D33);
   * - it is an agent (a rider, a passenger);
   * - it is being seated (`Slotted.seatInSlots` marks it: a hand, a garment
   *   put on, a halter on a hog);
   * - or the body is admitting it ({@link admitWhile}): the restore
   *   replaying what it carried, a carrier's merge into a held stack.
   *
   * Anything else is refused `nowhere-to-carry`: a body with no capability
   * to carry (a fish, a wolf, a hog) has no honest place for a loose thing,
   * and `ContainmentApi.move` throws rather than lie. A carrier overrides
   * this (`Carrying.arrivalFor`) to place the arrival, asking `super` first
   * so the admissions are one list. **No plan escape**: a body whose
   * species row has not loaded is not let off.
   *
   * @hook
   */
  public override arrivalFor(item: Stuff & Containable, how?: { placed?: boolean }): Arrival {
    if (how?.placed === true || item.isAgent() || this.isSeating(item) || this.isAdmitting(item)) {
      return { kind: 'contents' };
    }
    return {
      kind: 'refuse',
      refusal: { ok: false, reason: 'nowhere-to-carry', facts: { item, held: [], tried: [] } },
    };
  }

  /** The things this body is admitting right now — see {@link admitWhile}. Runtime only. */
  private _admitting = new Set<string>();

  /**
   * Run `fn` with `item` admitted onto this body (D11) — the body's own
   * acts and the restore, which replays a record of what the body already
   * carried (`PersistableLogic.restoreItem`). Gated.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.SelfOnly,
      SecurityPolicies.FromModule('/platform/idea/api/PersistableLogic#PersistableLogic'),
    ),
  )
  public admitWhile<T>(item: Stuff, fn: () => T): T {
    const id = item.stuffId;
    const had = this._admitting.has(id);
    this._admitting.add(id);
    try {
      return fn();
    } finally {
      if (!had) this._admitting.delete(id);
    }
  }

  /** Is `item` being admitted onto this body right now? Read by {@link arrivalFor}. */
  public isAdmitting(item: Stuff): boolean {
    return this._admitting.has(item.stuffId);
  }

  /**
   * A restored body stands its species row up (size and carrying drive,
   * step 21: after a restart nothing has loaded it). A restore puts back
   * exactly what was captured — held, worn, pocketed, hung — so a thing
   * found LOOSE on a restored body is a broken record, never a migration
   * to perform (owner, finalize: no migrations; the pre-flip placement is
   * cut). It is said loudly to the author (an `error` diagnostic) and left
   * exactly where the record put it; nothing guesses a place for it.
   */
  public async onRestored(): Promise<void> {
    await this.ensureSpecies();
    // A record saved before organism-sleep lacks the reserve (D1).
    this.installSleepReserve();
    this.armSleepAlarm();
    const loose = this.getContents().filter(
      (c) => !c.isAgent() && c.getPlacement() === null && !this.isSlotOccupant(c),
    );
    if (loose.length === 0) return;
    const { DiagnosticApi } = await import('../../api/diagnostics');
    await DiagnosticApi.record({
      path: this.getTemplatePath() ?? this.stuffId,
      severity: 'error',
      message:
        `restored with ${loose.length} loose thing(s) (` +
        loose.map((c) => c.getTemplatePath() ?? c.stuffId).join(', ') +
        ') — a captured body holds, wears, pockets or hangs everything on it; ' +
        'this record is broken (nothing places a loose thing on a restore).',
      channel: 'location-graph',
    });
  }

  /** Does `thing` occupy one of this body's slots? */
  private isSlotOccupant(thing: Stuff): boolean {
    for (const occ of this.getAllOccupants().values()) {
      for (const o of occ) if (o.stuffId === thing.stuffId) return true;
    }
    return false;
  }

  /**
   * ⭐ **The body's envelope** (size and carrying D19) — the gap it needs
   * to pass, `{ width, height }` m, moving with `profile`:
   *
   * - height = stature × `BODY_PROFILE_HEIGHT[profile]` (upright 1.0,
   *   crouched 0.6, prone and horizontal 0.4);
   * - width = girth = `2·√(mass / (π · stature · density))`, a cylinder of
   *   the body's own density;
   * - what it wears on its back or torso (a pack — `Attired.wornBulk`) rides
   *   on top when it goes low (prone, horizontal), and trails behind it
   *   upright, where a way's face does not see it;
   * - mounted, the pair: the mount's height plus the rider's seated share
   *   (`stature × 0.6`), as wide as the wider of them.
   *
   * With no gravity — or through a way UP or DOWN (`lengthwise`), where the
   * body's length runs along the way — it fits by its narrowest way round.
   * What the hands hold is NOT here: each held thing is measured on its own
   * (`Exit.clearanceRefusal`). `bare` leaves the worn bulk out (would it
   * pass without the pack?). `null` when the body has no size to read.
   */
  public envelope(
    profile: BodyProfile,
    opts: { lengthwise?: boolean; bare?: boolean } = {},
  ): BoundaryOpening | null {
    const pair = this.mountedPair();
    if (pair !== null) {
      const mount = pair.mount.ownEnvelope('upright', { lengthwise: opts.lengthwise === true });
      const rider = pair.rider.ownEnvelope('upright', opts);
      const riderStature = pair.rider.getStature();
      if (mount === null || rider === null || riderStature === null) return null;
      return {
        width: Math.max(mount.width, rider.width),
        height: mount.height + riderStature * SEATED_SHARE,
      };
    }
    return this.ownEnvelope(profile, opts);
  }

  /**
   * The mount and its rider when this body is either (the rider in a
   * mount's slot); `null` on foot.
   */
  public mountedPair(): { mount: Creature; rider: Creature } | null {
    const self = this as unknown as Stuff;
    if (MixinApi.isMountable(self)) {
      const rider = self.getMountOccupant();
      return rider instanceof Creature ? { mount: this, rider } : null;
    }
    if (MixinApi.isSlottable(self)) {
      const host = self.getOccupiedHost();
      if (host instanceof Creature && MixinApi.isMountable(host) && host.getMountOccupant() === self) {
        return { mount: host, rider: this };
      }
    }
    return null;
  }

  /** This body's own envelope — on foot, no mount. */
  private ownEnvelope(
    profile: BodyProfile,
    opts: { lengthwise?: boolean; bare?: boolean },
  ): BoundaryOpening | null {
    const stature = this.getStature();
    const mass = this.getMass().rawValue();
    const rho = this.getBodyDensity().rawValue();
    if (stature === null || !(mass > 0) || !(rho > 0)) return null;
    const girth = 2 * Math.sqrt(mass / (Math.PI * stature * rho));
    const bulk = opts.bare === true ? null : this.wornBulk();
    const pack = bulk?.depthM ?? 0;
    const wide = girth + (bulk?.sideM ?? 0);
    const place = this.getEnclosingPlace();
    const g = place !== null && MixinApi.isAtmospheric(place)
      ? place.gravityNow().rawValue()
      : SIZE_DEFAULTS.STANDARD_GRAVITY;
    if (opts.lengthwise === true || !(g > 0)) {
      return new Dimensions(wide, girth + pack, stature).crossSection();
    }
    const height = stature * BODY_PROFILE_HEIGHT[profile];
    const low = profile === 'prone' || profile === 'horizontal';
    return { width: wide, height: low ? height + pack : height };
  }

  /**
   * Mass override that lazy-seeds the body-grounded default. When the
   * instance authored no mass of its own (still `0`), resolve
   * `species → baseMass` (own, else the plan's) and adopt it; an explicitly-authored
   * mass is the deviation that wins (the guard short-circuits and this is
   * a plain `super.getMass()`).
   *
   * Runs lazily here rather than from a post-hydrate hook: the
   * `onCreate` chain is not uniformly threaded below `CommandGiver`
   * (e.g. `Avatar.onCreate` does not `super`-call), so a read-time
   * seed is the one seam that makes mass honest for *every* reader of
   * *every* Creature subclass, the moment a body plan is resolvable. The
   * "is mass still 0?" check is the idempotency guard — no persistent
   * "seeded" flag (the project rule); a genuinely 0-mass sessile body
   * simply re-checks cheaply.
   */
  override getMass(): Quantity<'kg'> {
    const current = super.getMass();
    const frame =
      current.rawValue() !== 0
        ? current
        : (this.seedMassFromBodyPlan() ?? current);
    return this.withBodyComposition(frame);
  }

  /**
   * ⭐ **The stocks reach mass, so the tape notices.** The frame (the
   * species figure, or an authored mass) plus what the body has put on
   * or taken off: `massPerFleshPct × (flesh − seed) + massPerLeanPct ×
   * (lean − seed)`. One read, and every mass consumer — carry capacity,
   * the basal drain, thermal mass, the fist, the tailor's girth —
   * inherits it. A fresh body masses exactly its frame; a body lacking
   * the reserves (anything that is not a living body) adds nothing.
   *
   * ⚠ Reads the stored reserve values RAW (no reconcile): mass is read
   * on hot paths (`wouldExceedCeiling`), and the reconcile itself reads
   * mass for the basal drain. The stocks move on the metabolism clock,
   * which every other read already turns.
   */
  protected withBodyComposition(frame: Quantity<'kg'>): Quantity<'kg'> {
    if (frame.rawValue() <= 0) return frame;
    const seeds = Reserve.defaultBiological();
    const flesh = this.reserves['flesh'];
    const lean = this.reserves['lean'];
    let delta = 0;
    if (flesh && seeds.flesh) {
      delta +=
        dial(AppSettingKeys.bodyMassPerFleshPct, 0.3) *
        (flesh.currentValue - seeds.flesh.currentValue);
    }
    if (lean && seeds.lean) {
      delta +=
        dial(AppSettingKeys.bodyMassPerLeanPct, 0.25) *
        (lean.currentValue - seeds.lean.currentValue);
    }
    if (delta === 0) return frame;
    return Quantity.of(Math.max(0, frame.rawValue() + delta), 'kg');
  }

  /**
   * Resolve the species' `baseMass` and adopt it as this body's mass,
   * returning the seeded quantity (or `null` when there is no plan /
   * `baseMass` is absent or `0`). Does **not** read `getMass()` — the
   * zero-guard lives in {@link getMass}, so this stays recursion-free and
   * is the single place the body-grounded default is applied.
   */
  protected seedMassFromBodyPlan(): Quantity<'kg'> | null {
    const species = this.getSpecies();
    /*
     * ⭐ The SPECIES answers first, and the body plan is the fallback.
     *
     * `baseMass` is a body-SHAPE default — every quadruped shares one
     * number, so it cannot tell a cow from a collie — and a plan that
     * authors none leaves the body at zero. `quadruped` and `avian` both
     * did, so every four-legged and every winged animal massed nothing
     * until 2026-09-06. The species' own `adultMass`, walked down its
     * maturation curve, is the honest number; the plan's default stands
     * for a species that does not state one.
     */
    const speciesMass = species?.massAt(this.getAgeDays(), this.getVariant());
    if (speciesMass !== undefined && speciesMass > 0) {
      const seeded = Quantity.of(speciesMass, 'kg');
      // ⭐ An AGING body (organism-biology D8) derives its frame on every
      // read and never stores it: a calf grows into a cow along the curve,
      // where a stored seed would weigh what the calf did forever. A body
      // that does not age (a player — `getLifeStage()` is null — or a
      // species with no curve) seeds once, as before.
      if (this.getLifeStage() === null) this.setMass(seeded);
      return seeded;
    }
    // ⚠⚠ `Species.getBaseMass()`, NOT the body plan's. The species
    // accessor is *own, else the plan's* — it is documented as "the one
    // accessor every reader goes through" and names this function as one
    // of exactly three. Reaching past it to the PLAN skipped the species
    // layer, so every playable species fell back to `biped`'s 70 kg:
    // a halfling and a dragonborn massed the same, carried the same,
    // cooled at the same rate and punched with the same energy.
    //
    // It went unseen because `massAt` (the husbandry build's maturation
    // curve) answers first and is right for ANIMALS — every ranched
    // species authors `adultMass` — while no playable hominid does, so
    // `massAt` returns 0 for exactly the rows whose `baseMass` this then
    // failed to read. The bench that catches it lives in `test:gym`,
    // outside `pnpm test`, which is how it stayed red.
    const baseMass = species?.getBaseMass();
    if (baseMass !== undefined && baseMass > 0) {
      const seeded = Quantity.of(baseMass, 'kg');
      this.setMass(seeded);
      return seeded;
    }
    return null;
  }

  // The `ingest` seam now lives on `MetabolicMixin` (composed into the
  // body stack above): a living body routes consumed `{ material,
  // amount, phase }` into its digestion buffer. `drink`/`sip` fill the
  // liquid sub-volume, `eat` the solid one. See `lib/metabolism/`.
}
