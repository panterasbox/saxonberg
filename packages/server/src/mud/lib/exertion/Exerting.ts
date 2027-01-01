/**
 * ExertingMixin — ⭐⭐ **one exertion event, every producer.**
 *
 * The body did not know it was working. Five places debited endurance
 * in `%` points before the nutrition-and-fitness build — mining, farming,
 * the smelt, the loaded traverse, the limp — and the quern, the anvil,
 * the loom and a spell cost nothing at all. This mixin is the one verb
 * they all call instead: `exert({ durationS, powerW })` — metabolic
 * watts over game-seconds, which is joules, which is a unit the engine
 * already speaks.
 *
 * Three chokepoints emit it, one per producer family, and none of them
 * knows what the body does with it:
 *
 *   - **`SchedulerRegistry`** at a durative activity's completion (and
 *     pro-rata at a cancel), reading an optional `effortW` the activity
 *     declares. An activity that declares none is not work — a search,
 *     a dressing — and is excluded by construction, not by a type test.
 *   - **`LocomotionLogic.engageAround`** after a successful self-powered
 *     traverse, via {@link Exerting.exertTraverse}: the walk's watts
 *     scaled by the mode's `costMultiplier` and the load. Riders and
 *     `forceMove` never reach it — the walked-vs-rode exclusion stays
 *     structural.
 *   - **`Character.onExchangeResolved`** — one combat exchange, via
 *     {@link Exerting.exertExchange}.
 *
 * And four things read it, in order, inside `exert`:
 *
 *   1. **Endurance** (now) — only the EXCESS over what the body can
 *      sustain debits. That is the aerobic threshold: a walk is free,
 *      a conditioned body holds a run, and the felt cost of every
 *      shipped act is preserved at its reference duration by the watts
 *      each site declares (`Exerting.felt-cost.test.ts` pins them).
 *   2. **Wind** (over sessions) — duration at a pace you can hold.
 *   3. **Lean** (over months) — overload against the body's own ceiling,
 *      paid for in protein. A load you have outgrown trains nothing.
 *   4. **Heat** — `1 − η` of the work, deposited on the thermal seam
 *      ({@link depositWorkHeat} → `ThermalRegulation.absorbHeatLoad`).
 *
 * ⭐ **Reach is a body read, not a number.** {@link Exerting.canSustainPace}
 * is what breaks a fresh body's run to a walk; {@link Exerting.canExert}
 * is the double-shift refusal; the climb's rest line is the same read
 * narrated. Nothing here renders a figure.
 *
 * Every rate is a per-read dial (`body.*` / `exertion.*`, shipped in
 * `platform/documents/settings/body/body.settings.yaml`), so `config` turns a season up
 * inside one session. See docs/subsystems/exertion.md.
 */

import { FeltLadder } from '../creature/FeltLadder';
import { URGE_BANDS, type UrgeBand } from '../metabolism/Elimination';
import { SLEEP_RESERVE_KEY } from '../reserve/Reserved';
import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Reserved } from '../reserve/Reserved';
import type { LocomotionMode } from '../../platform/idea/LocomotionMode';
import { Quantity } from '../quantity';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { MixinApi } from '../../api/mixin';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import type { Vitals } from '../vitals/Vitals';
import { SubscriptionApi } from '../../api/subscription';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';
import { LOAD_BEARING_DEFAULTS } from '../encumbrance/LoadBearing';
import {
  COMPETENCE_BANDS,
  type CompetenceBandName,
} from '../advancement/CompetenceBand';
import { DirtKinds } from '../cleanliness/DirtKind';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';

/** One exertion: metabolic watts held for game-seconds. */
export interface Exertion {
  /** Game-seconds the effort lasted. */
  durationS: number;
  /** Metabolic power (W) over that duration. */
  powerW: number;
}

export interface Exerting {
  /** The one verb every producer calls. See the module doc for what it does. */
  exert(e: Exertion): void;
  /**
   * Would this effort leave the body under the exhaustion floor? The
   * double-shift refusal: every step verb asks before it starts.
   */
  canExert(powerW: number, durationS: number): boolean;
  /** The one refusal line, owned here so every verb says the same thing. */
  exhaustionRefusal(): string;
  /**
   * Can the body hold this pace right now? True when the mode's power is
   * within what it can sustain, or while endurance is still above the
   * pace floor. What breaks a fresh body's run to a walk.
   */
  canSustainPace(mode: LocomotionMode): boolean;
  /** Metabolic watts this body sustains indefinitely — the base, raised by wind. */
  sustainableW(): number;
  /** Peak metabolic watts — mass × peak W/kg × the lean margin. */
  ceilingW(): number;
  /** The metabolic power of one traverse in `mode`, load included. */
  traversePowerW(mode: LocomotionMode): number;
  /** The locomotion emit: one traverse in `mode`, narrating the climb's rest line. */
  exertTraverse(mode: LocomotionMode): void;
  /** The combat emit: one exchange. */
  exertExchange(): void;
  /**
   * A conditioning Discipline's band — a threshold read over the named
   * body stock (`wind`, `alcohol-tolerance`), never a Transcript fold.
   */
  conditioningBand(stock: string): CompetenceBandName;
  /**
   * ⭐ The power this body is putting out NOW, W — the last exertion's,
   * fading over half a minute after it. What a held breath reads to know
   * how fast it is burning (underwater D10).
   */
  currentPowerW(): number;
  /**
   * ⭐ How fast the heart is going, beats a minute: what it beats at rest and,
   * for the power being put out now, its share of the way up to the most this
   * body's heart can do. `null` for a body with no blood to move. A read;
   * nothing is decided by it.
   */
  pulse(): number | null;
  /** The lean margin on peak power and carry capacity: 0.6 at lean 0, 1.4 at lean 100. */
  leanMargin(): number;
  /**
   * The metabolic watts that cost a FRESH body `debitPct` of endurance
   * over `durationS` — the bridge for an act authored in felt-cost
   * terms (the farming acts, whose durations are abstractions). Body-
   * independent by construction: it reads the base sustainable power,
   * never this body's, so a conditioned body still feels the act as
   * less.
   */
  wattsForFeltCost(debitPct: number, durationS: number): number;
  /**
   * ⭐ How the body is breathing, as a BAND — `fresh` · `tired` ·
   * `winded` (the run has broken) · `spent` (the step verbs refuse).
   * The word the shelf shows and the cue announces; never a number.
   */
  breathBand(): BreathBand;
  /**
   * ⭐ How much the body asks for sleep, as a BAND (sleep D8) — `none`
   * without the `sleep` reserve, or for a body that does not sleep.
   */
  sleepinessBand(): SleepinessBand;
  /**
   * The three bands the reserves answer for — breath, hunger, thirst —
   * as words. What the shelf's BODY row renders (the build phrase joins
   * it on `Creature`). Never a number.
   */
  bodyState(): BodyState;
  /**
   * Note the body's state to the player: pokes the live self card when
   * any band has turned over, and says the breath cue on a crossing.
   * Called after every exertion and after every metabolism reconcile.
   */
  noteBodyState(): void;
  /** The urge's cue for `band` was said by the act that knew it (the waking,
   * sanitation): note it on the ladder without saying it again. */
  noteUrgeSaid(band: UrgeBand): void;
  /** A session begins: the urge is told afresh, as it stands (sanitation W10). */
  retellUrge(): void;
}

/** The breath bands, fresh to spent — a closed, ordinal vocabulary. */
export const BREATH_BANDS = ['fresh', 'tired', 'winded', 'spent'] as const;
export type BreathBand = (typeof BREATH_BANDS)[number];

/**
 * ⭐ The cue on a breath crossing, in the register `self.body` already
 * speaks (*"You're sweating."*). Crossings only — narrating every slice
 * is a nag; the deviation is the story. Recovery gets one line for the
 * whole climb back.
 */
const BREATH_CUE: Readonly<Partial<Record<BreathBand, string>>> = {
  winded: "You're winded.",
  spent: "You're spent.",
};
const BREATH_BACK = "You've got your breath back.";

export const HUNGER_BANDS = ['full', 'fed', 'hungry', 'starving'] as const;
export type HungerBand = (typeof HUNGER_BANDS)[number];
export const THIRST_BANDS = ['fine', 'thirsty', 'parched'] as const;
export type ThirstBand = (typeof THIRST_BANDS)[number];

/**
 * ⭐ How much the body asks for sleep (sleep D8) — the BODY row's fifth
 * word, read off a person's `sleep` reserve. `none` says nothing.
 */
export const SLEEPINESS_BANDS = ['none', 'drowsy', 'weary', 'exhausted'] as const;
export type SleepinessBand = (typeof SLEEPINESS_BANDS)[number];

/** The cue on a sleepiness crossing (sleep D8) — once per worsening. */
const SLEEPINESS_CUE: Readonly<Partial<Record<SleepinessBand, string>>> = {
  drowsy: 'You are drowsy.',
  weary: 'You are weary.',
  exhausted: 'You are exhausted.',
};
const SLEEPINESS_BACK = 'You feel rested.';

/**
 * ⭐ The urge's cue (sanitation, the transcript) — once each on the way
 * down. There is no recovery line: going is its own (*That's better.*).
 */
const URGE_CUE: Readonly<Partial<Record<UrgeBand, string>>> = {
  could: 'You could use a restroom.',
  need: 'You really need to go.',
  now: 'You need to go now.',
};

/** The urge at its deepest when it is a gut infection's (sanitation D8). */
const URGE_CRAMP = 'Your stomach cramps. You need to go now.';

/** A fresh urge ladder, its seed already `none` (see `_urgeLadder`). */
function seededUrgeLadder(): FeltLadder<UrgeBand> {
  const ladder = new FeltLadder(URGE_BANDS, 'could');
  ladder.note('none');
  return ladder;
}

/** The reserve bands as words — the shelf's BODY row. */
export interface BodyState {
  breath: BreathBand;
  hunger: HungerBand;
  thirst: ThirstBand;
  /** Present only when it says something (sleep S6) — and only on a body
   * that carries the `sleep` reserve and sleeps. */
  sleepiness?: Exclude<SleepinessBand, 'none'>;
  /** How steady the mind is (mind D16) — present only below steady, and only for a person. */
  mind?: 'unsettled' | 'frayed' | 'ragged';
  /** ⭐ The urge (sanitation) — present only at *could use a restroom* or
   * deeper, and only on a body that makes waste. */
  relief?: Exclude<UrgeBand, 'none'>;
}

/**
 * The band thresholds over `current / capacity`: untrained < 20 % ≤
 * novice < 40 % ≤ competent < 60 % ≤ proficient < 80 % ≤ expert.
 */
const CONDITIONING_BAND_AT: readonly number[] = [0, 0.2, 0.4, 0.6, 0.8];

/**
 * Joules of work above the sustainable rate that sweat a full LOAD (filthy)
 * into the innermost layer at the trunk — an hour at 200 W over is about a
 * soiled shirt (cleanliness D6).
 */
const SWEAT_J_PER_LOAD = 1_800_000;

/** Reference mass for a body that has none (the metabolism figure). */
const REFERENCE_MASS_KG = 70;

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

type ExertingHost = Stuff & Reserved;

// mixin-order: outside MetabolicMixin -- onMetabolismReconciled: this layer wraps the inner one's
// mixin-order: outside EliminationMixin -- onMetabolismReconciled: this layer wraps the inner one's
export function ExertingMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class ExertingMixin extends Base implements Exerting {
    // ⚠ Widened to `string`: a pinned literal here collapses the mixin
    // chain's inferred type hundreds of files away.
    static _mixinName: string = 'ExertingMixin';

    /** The last exertion's power and when it was (game-seconds), for {@link currentPowerW}. */
    private _lastPowerW = 0;
    private _lastPowerAtS: number | null = null;

    public currentPowerW(): number {
      const nowS = exertionNowS();
      if (this._lastPowerAtS === null || nowS === null) return 0;
      const fade = Math.max(0, 1 - (nowS - this._lastPowerAtS) / CURRENT_POWER_FADE_S);
      return this._lastPowerW * fade;
    }

    public pulse(): number | null {
      const self = this as unknown as Stuff;
      if (!MixinApi.isVitals(self) || !MixinApi.isOrganism(self) || !MixinApi.hasPhysiology(self.getSpecies())) return null;
      const beating = self.getVitalSign('heartRate').rawValue();
      const most = self.getVitalBand('heartRate').survivableMax;
      const share = Math.min(1, this.currentPowerW() / Math.max(1, this.ceilingW()));
      return beating + Math.max(0, most - beating) * share;
    }

    public exert(e: Exertion): void {
      const self = this as unknown as ExertingHost;
      const durationS = Math.max(0, e.durationS);
      const powerW = Math.max(0, e.powerW);
      if (durationS <= 0 || powerW <= 0) return;
      this._lastPowerW = powerW;
      this._lastPowerAtS = exertionNowS();
      const windBefore = this.conditioningBand('wind');
      const sustain = this.sustainableW();

      // 1. Endurance — the excess only. Effort under the aerobic threshold
      //    costs nothing; that is what keeps a walk free.
      //
      //    ⭐⭐ SOFT LIMIT: an exertion spends you down to the spent line
      //    (`exertion.exhaustionFloorPct`) and never past it. A ladder, a
      //    set or an exchange leaves you SPENT — every step verb refuses
      //    at the same line (`canExert`), the run has long since broken to
      //    a walk, and walking, talking, buying and resting all go on.
      //    It never leaves you COLLAPSED: `collapse` (endurance 0) is the
      //    faint that `requiresConscious` reads on fifty-odd verbs,
      //    walking included, and work is not allowed to be the thing
      //    that puts a person there. Collapse stays the acute conditions'
      //    (starvation, dehydration, blood) and the wound's (the limp).
      const excessJ = Math.max(0, powerW - sustain) * durationS;
      // ⭐ (cleanliness D6) Hard work SWEATS — by the excess, never by the
      // clock: the one deposit that lands on the INNERMOST layer (the
      // shirt under the coat). Effort under the threshold leaves nothing.
      if (excessJ > 0 && MixinApi.isHygienic(self)) {
        const trunk = self.trunkSite();
        const load = excessJ / SWEAT_J_PER_LOAD;
        if (trunk && load > 0.001) self.soilBodyPart(trunk, DirtKinds.SWEAT, load, null, 'inner');
      }
      const endurance = self.getReserve('endurance');
      if (excessJ > 0 && endurance) {
        const perPct = dial(AppSettingKeys.exertionJoulesPerEndurancePct, 1500);
        if (perPct > 0) {
          const floor = dial(AppSettingKeys.exertionExhaustionFloorPct, 10);
          const room = Math.max(0, endurance.current.rawValue() - floor);
          const debit = Math.min(excessJ / perPct, room);
          if (debit > 0) self.adjustReserve('endurance', Quantity.of(-debit, '%'));
        }
      }

      // 2. Wind — duration at a pace you can hold. A heavy act counts for
      //    its duration and no more; a stroll under the floor counts not
      //    at all.
      if (
        self.hasReserve('wind') &&
        sustain > 0 &&
        powerW >= dial(AppSettingKeys.bodyWindFloorFraction, 0.5) * sustain
      ) {
        const gain =
          dial(AppSettingKeys.bodyWindGainPerHour, 6) *
          (durationS / 3600) *
          Math.min(1, powerW / sustain);
        if (gain > 0) self.adjustReserve('wind', Quantity.of(gain, '%'));
      }

      // 3. Lean — overload against the body's own ceiling, paid in
      //    protein. A load that no longer clears the threshold trains
      //    nothing: the mill stops making you stronger.
      if (self.hasReserve('lean')) {
        const ceiling = this.ceilingW();
        if (
          ceiling > 0 &&
          powerW >= dial(AppSettingKeys.bodyOverloadFraction, 0.7) * ceiling
        ) {
          const gain =
            dial(AppSettingKeys.bodyLeanGainPerHour, 2) *
            (durationS / 3600) *
            (powerW / ceiling);
          const perLean = dial(AppSettingKeys.bodyProteinPerLeanPct, 1.5);
          const protein = self.hasReserve('protein')
            ? (self.getReserve('protein')?.current.rawValue() ?? 0)
            : Infinity;
          const affordable = perLean > 0 ? protein / perLean : gain;
          const banked = Math.min(gain, affordable);
          if (banked > 0) {
            self.adjustReserve('lean', Quantity.of(banked, '%'));
            if (self.hasReserve('protein') && perLean > 0) {
              self.adjustReserve('protein', Quantity.of(-banked * perLean, '%'));
            }
          }
        }
      }

      // 4. Heat — the work you did not get out as work.
      const efficiency = dial(AppSettingKeys.exertionEfficiency, 0.25);
      this.depositWorkHeat(powerW * durationS * (1 - efficiency), durationS);

      // 5. Structure — ⭐ real work re-breaks a half-knit bone (D15). The
      //    body was carrying a fracture whose function had come back but
      //    whose structure had not, and it was not ready for this.
      const asStuff = self as unknown as Stuff;
      if (MixinApi.isVitals(asStuff)) {
        const rebroken = (asStuff as unknown as Vitals).stressStructures(
          powerW,
        );
        if (rebroken.length > 0) {
          MessageApi.scene(asStuff)
            .topic('act.deed')
            .toSelf(
              Mml.compose`Something gives — a bone you thought mended was not ready for that, and it goes again.`,
            )
            .send();
        }
      }

      if (this.conditioningBand('wind') !== windBefore) {
        this.onConditioningBandCrossed('wind');
      }
      this.noteBodyState();
    }

    public canExert(powerW: number, durationS: number): boolean {
      const self = this as unknown as ExertingHost;
      const endurance = self.getReserve('endurance');
      if (!endurance) return true;
      const excessJ = Math.max(0, powerW - this.sustainableW()) * Math.max(0, durationS);
      const perPct = dial(AppSettingKeys.exertionJoulesPerEndurancePct, 1500);
      const debit = perPct > 0 ? excessJ / perPct : 0;
      const floor = dial(AppSettingKeys.exertionExhaustionFloorPct, 10);
      return endurance.current.rawValue() - debit >= floor;
    }

    public exhaustionRefusal(): string {
      return "You're too tired for that.";
    }

    public canSustainPace(mode: LocomotionMode): boolean {
      const self = this as unknown as ExertingHost;
      // ⭐ Reach ANDs with function: a body whose locomotion is
      // impaired by a wound cannot hold a pace above a walk however
      // conditioned it is — fitness is not a bandage.
      if (MixinApi.isVitals(self) && self.capacity('locomotion') !== 'full') {
        return false;
      }
      if (this.traversePowerW(mode) <= this.sustainableW()) return true;
      const endurance = self.getReserve('endurance');
      if (!endurance) return true;
      return (
        endurance.current.rawValue() >= dial(AppSettingKeys.exertionPaceFloorPct, 50)
      );
    }

    public sustainableW(): number {
      const self = this as unknown as ExertingHost;
      const wind = self.hasReserve('wind') ? this.stockFraction('wind') : 0;
      return (
        dial(AppSettingKeys.exertionBaseSustainableW, 300) *
        (1 + dial(AppSettingKeys.bodyWindSustainGain, 1.5) * wind)
      );
    }

    public ceilingW(): number {
      const self = this as unknown as ExertingHost;
      // Every body is Tangible; the predicate keeps a test fixture that
      // composes only the reserves honest rather than duck-typed.
      const mass = MixinApi.isTangible(self)
        ? self.getMass().rawValue() || REFERENCE_MASS_KG
        : REFERENCE_MASS_KG;
      return mass * dial(AppSettingKeys.bodyPeakWPerKg, 12) * this.leanMargin();
    }

    /** The breath cue's crossings — runtime only, so the first note is silent. */
    private _breathLadder = new FeltLadder(BREATH_BANDS, 'winded');
    /** The sleepiness cue's crossings (sleep D8) — runtime only. */
    private _sleepinessLadder = new FeltLadder(SLEEPINESS_BANDS, 'drowsy');
    /**
     * The urge's crossings (sanitation) — runtime only, and ⭐ seeded at
     * `none` rather than by the first read: a need is news at a session's
     * first beat (*"After a night's logout, on the first beat: You could use
     * a restroom."*), where breath and sleepiness stay quiet.
     */
    private _urgeLadder = seededUrgeLadder();
    private _notedBodyState: string | null = null;

    public breathBand(): BreathBand {
      const self = this as unknown as ExertingHost;
      const endurance = self.getReserve('endurance');
      if (!endurance) return 'fresh';
      const cap = endurance.capacity.rawValue();
      const pct = cap > 0 ? (endurance.current.rawValue() / cap) * 100 : 0;
      if (pct <= dial(AppSettingKeys.exertionExhaustionFloorPct, 10)) return 'spent';
      if (pct < dial(AppSettingKeys.exertionPaceFloorPct, 50)) return 'winded';
      if (pct < dial(AppSettingKeys.exertionFreshPct, 70)) return 'tired';
      return 'fresh';
    }

    public sleepinessBand(): SleepinessBand {
      // The STORED level (organism-sleep D2): `getReserve` would reconcile
      // the metabolism, which an animal's read must never do. The stock is
      // brought current by `SleepRegulation.reconcileSleep` before this runs.
      const me = this as unknown as Stuff;
      const r = MixinApi.isReserved(me) ? me.reserves[SLEEP_RESERVE_KEY] : undefined;
      if (!r) return 'none';
      if (MixinApi.isVitals(me) && !me.doesSleep()) return 'none';
      const cap = r.capacityValue;
      const pct = cap > 0 ? (r.currentValue / cap) * 100 : 0;
      if (pct < dial(AppSettingKeys.sleepExhaustedPct, 10)) return 'exhausted';
      if (pct < dial(AppSettingKeys.sleepWearyPct, 40)) return 'weary';
      if (pct < dial(AppSettingKeys.sleepDrowsyPct, 70)) return 'drowsy';
      return 'none';
    }

    public bodyState(): BodyState {
      const self = this as unknown as ExertingHost;
      const pct = (key: string): number | null => {
        const r = self.getReserve(key);
        if (!r) return null;
        const cap = r.capacity.rawValue();
        return cap > 0 ? (r.current.rawValue() / cap) * 100 : 0;
      };
      // The satiation lines are metabolism's own: surplus above 70 banks
      // flesh, deficit at 25 draws on it; hydration throttles recovery
      // under 30. The words sit on those lines rather than inventing new ones.
      const sat = pct('satiation');
      const hunger: HungerBand =
        sat === null || sat >= 70 ? 'full' : sat >= 25 ? 'fed' : sat > 0 ? 'hungry' : 'starving';
      const hyd = pct('hydration');
      const thirst: ThirstBand =
        hyd === null || hyd >= 30 ? 'fine' : hyd > 0 ? 'thirsty' : 'parched';
      const sleepiness = this.sleepinessBand();
      const relief = this.urgeBandOf();
      return {
        breath: this.breathBand(),
        hunger,
        thirst,
        ...(sleepiness !== 'none' ? { sleepiness } : {}),
        ...(relief !== 'none' ? { relief } : {}),
      };
    }

    /**
     * ⭐ The urge's cue for `band` was said by the act that knew it — the
     * waking (*You wake. You need to go now.*) — so the ladder notes it
     * without saying it again (sanitation).
     */
    public noteUrgeSaid(band: UrgeBand): void {
      this._urgeLadder.note(band);
    }

    /**
     * ⭐ A session begins (sanitation W10): the night a logout bills is
     * reconciled before anybody is listening, so its *You could use a
     * restroom.* was said to nobody. The ladder starts again from nothing and
     * says the urge as it stands — the first beat's line.
     */
    public retellUrge(): void {
      this._urgeLadder = seededUrgeLadder();
      const urge = this.urgeBandOf();
      if (this._urgeLadder.note(urge) !== 'worse' || !URGE_CUE[urge]) return;
      try {
        MessageApi.scene(this as unknown as Stuff)
          .topic('self.body')
          .toSelf(Mml.compose`${urge === 'now' && this.isCrampingBody() ? URGE_CRAMP : URGE_CUE[urge]!}`)
          .send();
      } catch {
        // @quiet a bare body (no Sensor) has no cue surface
      }
    }

    /** Is the urge a cramp — a gut infection's water in the bowel (sanitation D8)? */
    private isCrampingBody(): boolean {
      const me = this as unknown as Stuff;
      return MixinApi.isElimination(me) && me.isCramping();
    }

    /** The urge, on a body that makes waste; `none` on any other (sanitation). */
    private urgeBandOf(): UrgeBand {
      const me = this as unknown as Stuff;
      return MixinApi.isElimination(me) && me.producesWaste() ? me.urgeBand() : 'none';
    }

    public noteBodyState(): void {
      const self = this as unknown as Stuff;
      if (self.isDestroyed()) return;
      const breath = this.breathBand();
      const sleepiness = this.sleepinessBand();
      const state = JSON.stringify(this.bodyState());
      // The first read of a session seeds silently; only a CHANGE speaks.
      // Going DOWN names the band you have reached — and only DEEPER than
      // you have been since you last got it back (found by the underwater
      // browser walk: a swimmer treading at the edge of spent heard
      // "You're spent." on every beat); coming back up says so once.
      // Spent → winded is still short of breath and says nothing. The rule
      // is the shared ladder's (`FeltLadder`), and sleepiness speaks by it
      // too (sleep D8).
      const lines: string[] = [];
      const b = this._breathLadder.note(breath);
      if (b === 'worse' && BREATH_CUE[breath]) lines.push(BREATH_CUE[breath]!);
      if (b === 'recovered') lines.push(BREATH_BACK);
      const z = this._sleepinessLadder.note(sleepiness);
      if (z === 'worse' && SLEEPINESS_CUE[sleepiness]) lines.push(SLEEPINESS_CUE[sleepiness]!);
      if (z === 'recovered') lines.push(SLEEPINESS_BACK);
      const urge = this.urgeBandOf();
      if (this._urgeLadder.note(urge) === 'worse' && URGE_CUE[urge]) {
        // ⭐ A gut infection's urge is a cramp (sanitation D8), said each time
        // it comes back after going.
        lines.push(urge === 'now' && this.isCrampingBody() ? URGE_CRAMP : URGE_CUE[urge]!);
      }
      for (const line of lines) {
        try {
          MessageApi.scene(self)
            .topic('self.body')
            .toSelf(Mml.compose`${line}`)
            .send();
        } catch {
          // @quiet a bare body (no Sensor) has no cue surface; the state still notes
        }
      }
      if (this._notedBodyState !== null && state !== this._notedBodyState) {
        const subject = self.getIdentityPath();
        if (subject) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject });
      }
      this._notedBodyState = state;
    }

    /** Metabolism has integrated a gap — breath may have come back. */
    protected onMetabolismReconciled(): void {
      const parent = (Base.prototype as { onMetabolismReconciled?: () => void })
        .onMetabolismReconciled;
      if (typeof parent === 'function') parent.call(this);
      this.noteBodyState();
    }

    public wattsForFeltCost(debitPct: number, durationS: number): number {
      const base = dial(AppSettingKeys.exertionBaseSustainableW, 300);
      if (durationS <= 0 || debitPct <= 0) return base;
      return (
        base +
        (dial(AppSettingKeys.exertionJoulesPerEndurancePct, 1500) * debitPct) /
          durationS
      );
    }

    public leanMargin(): number {
      const self = this as unknown as ExertingHost;
      if (!self.hasReserve('lean')) return 1;
      return 0.6 + 0.8 * this.stockFraction('lean');
    }

    public traversePowerW(mode: LocomotionMode): number {
      const self = this as unknown as ExertingHost;
      let loadFactor = 1;
      if (MixinApi.isLoadBearing(self)) {
        const ratio = self.getLoadRatio();
        const over = Math.max(0, ratio - LOAD_BEARING_DEFAULTS.LIGHT_LOAD_FLOOR);
        if (Number.isFinite(over)) {
          loadFactor += dial(AppSettingKeys.exertionLoadPowerPerRatio, 1 / 6) * over;
        }
      }
      // ⭐ A slow body pays more to cross (organism-biology D9): every band
      // of suppressed expression — a chilled trout's `sluggish`, a dose —
      // adds its share of the traverse. A body with none pays nothing more.
      const bands = MixinApi.isVitals(self) ? self.expressionSuppression() : 0;
      const slowFactor = 1 + Math.max(0, bands) * dial(AppSettingKeys.exertionSuppressedPowerPerBand, 0.5);
      return dial(AppSettingKeys.exertionWalkW, 300) * mode.getCostMultiplier() * loadFactor * slowFactor;
    }

    public exertTraverse(mode: LocomotionMode): void {
      const self = this as unknown as ExertingHost;
      const powerW = this.traversePowerW(mode);
      // ⭐ The climb without the rest — the same read narrated. A body
      // whose sustainable power is under the climb's stops for breath;
      // a conditioned one pays nothing and says nothing.
      if (mode.getName() === 'climb' && powerW > this.sustainableW()) {
        MessageApi.scene(self)
          .topic('act.deed')
          .toSelf(Mml.compose`You have to stop on the way to get your breath.`)
          .send();
      }
      this.exert({
        durationS: dial(AppSettingKeys.exertionTraverseNominalS, 60),
        powerW,
      });
    }

    public exertExchange(): void {
      // ⭐ A fight asks work in proportion to the body's skin — the same read
      // its sweat is capped by (`ThermalRegulation.skinFactor`) — so a small
      // body heats in a fight no faster than a person; 70 kg is unchanged.
      const self = this as unknown as Stuff;
      const skin = MixinApi.isThermalRegulation(self) ? self.skinFactor() : 1;
      this.exert({
        durationS: dial(AppSettingKeys.exertionCombatExchangeS, 6),
        powerW: dial(AppSettingKeys.exertionCombatExchangeW, 700) * skin,
      });
    }

    public conditioningBand(stock: string): CompetenceBandName {
      const self = this as unknown as ExertingHost;
      if (!self.hasReserve(stock)) return 'untrained';
      const fraction = this.stockFraction(stock);
      let at = 0;
      for (let i = 0; i < CONDITIONING_BAND_AT.length; i++) {
        if (fraction >= CONDITIONING_BAND_AT[i]!) at = i;
      }
      return COMPETENCE_BANDS[at] ?? 'untrained';
    }

    /** `current / capacity` of a stock, in `[0, 1]`; 0 when absent. */
    protected stockFraction(key: string): number {
      const self = this as unknown as ExertingHost;
      const r = self.getReserve(key);
      if (!r) return 0;
      const cap = r.capacity.rawValue();
      if (cap <= 0) return 0;
      return Math.max(0, Math.min(1, r.current.rawValue() / cap));
    }

    /**
     * ⭐ **Exertion is heat.** `1 − η` of every exertion lands on the
     * body's internal heat load (`ThermalRegulation.absorbHeatLoad`),
     * which the thermal slice sheds by sweating — costing hydration,
     * damped by what the body wears (a coat halves the shedding), and
     * stopped past the wet-bulb ceiling. So a shift at the anvil in a
     * coat is a wetter, thirstier shift, with no wiring of its own: the
     * heat build already prices all of that. Also the place an exertion
     * will deposit sweat on a `Soilable` body the day room-condition
     * ships one.
     */
    protected depositWorkHeat(joules: number, overS = 0): void {
      if (joules <= 0) return;
      const self = this as unknown as Stuff;
      // Over the work's own duration: the body sheds while it works.
      if (MixinApi.isThermalRegulation(self)) self.absorbHeatLoad(joules, overS);
    }

    /**
     * A conditioning stock's band crossed a threshold in either
     * direction. Re-derive conferrals so a band-gated verb (none ship on
     * `wind` today; the swim is the first) appears or goes without an
     * append to the Transcript.
     */
    protected onConditioningBandCrossed(_stock: string): void {
      const self = this as unknown as Stuff;
      if (MixinApi.isAdvancing(self)) void self.refreshConferrals();
    }
  };
}

/** How long an effort keeps a body breathing hard after it, game-seconds. */
const CURRENT_POWER_FADE_S = 30;

/** Game-seconds now, or null before the world clock exists (a unit test). */
function exertionNowS(): number | null {
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return null;
  return WorldClockApi.getNow().rawValue();
}
