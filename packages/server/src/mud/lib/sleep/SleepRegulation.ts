/**
 * SleepRegulationMixin — **sleep pressure on the body's own clock**
 * (organism-sleep D1–D7, D11, D12): the `sleep` reserve every body carries,
 * integrated in closed form from its own stamp (drained awake by the hour's
 * phase, refilled asleep by posture × the rest read), the rule an animal
 * sleeps by (bed down, a bout, sleep on or wake), the alarm on the game
 * clock that carries a watched body between reads, and the placement of a
 * span nobody lived onto the kind's rhythm in one step.
 *
 * ⭐ The sibling of {@link ThermalRegulationMixin}: a concern with its own
 * state, its own clock and its own rules, composed into `Creature` beside
 * the heat it shares a body with. It composes OUTER of the layers it drives
 * and reads — `Reserved` (the stock), `Vitals` (asleep/awake, the rest
 * read), `Posed` (where it lies), `Metabolic` (the clock its stamp shares),
 * `Attended` (who is watching), `ThermalRegulation` and `Exerting` (the two
 * reads it brings current first) — so those are its base constraint, and it
 * narrows to `Containable`/`Container` (composed outside it) through
 * `MixinApi`.
 *
 * ⚠⚠ R2: an animal's metabolism is never read on this path — the stored
 * reserve, never `getReserve`; a self-sleeper's own change of state settles
 * only its sleep (`_sleepChangeOnly`).
 *
 * Moved out of `Creature` on owner review of !768. Operational reference:
 * `docs/subsystems/sleep.md`.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type { Vitals, SleepAnswer, WakeCause } from '../vitals/Vitals';
import type { Reserved } from '../reserve/Reserved';
import type { Posed } from '../character/Posed';
import type { Attended } from '../creature/Attended';
import type { Organism } from '../species/Organism';
import type { Attired } from '../slot/Attired';
import type { Exerting, SleepinessBand } from '../exertion/Exerting';
import type { ThermalRegulation } from '../thermal/ThermalRegulation';
import type { MetabolicMixin } from '../metabolism/Metabolic';
import { Reserve, SLEEP_RESERVE_KEY } from '../reserve/Reserved';
import { SHIPPED_SLEEP_DIALS, type SleepDials, type SleepHabit } from './SleepHabit';
import Line from '../spatial/Line';
import { Postures } from '../slot/Postured';
import { POSTURE_REST_BASE } from '../character/Posed';
import { Quantity } from '../quantity';
import { DefaultCalendar } from '../time/DefaultCalendar';
import { TemplatePaths } from '../paths';
import { AppSettingKeys } from '../config/AppSettings';
import { MixinApi } from '../../api/mixin';
import { AppApi } from '../../api/app';
import { StuffApi } from '../../api/stuff';
import { ExecutionContextApi } from '../../api/execution-context';
import { WorldClockApi, type ClockHandle } from '../../api/worldclock';
import { CommandApi } from '../../api/command';
import { GrammarApi } from '../../api/grammar';
import { MessageApi } from '../../api/message';
import { DiagnosticApi } from '../../api/diagnostics';

/** Numeric AppSetting read, falling back to the seeded literal. */
function dial(key: string, fallback: number): number {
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

/** The calendar hour (0–24, fractional) of game second `s` — the calendar's
 * own read (D7), as `NPC.onWatch` and `frequents` take it. */
function hourOfDay(s: number): number {
  const d = DefaultCalendar.singleton().decompose(Quantity.of(s, 's'));
  return d.hour + d.minute / 60 + d.second / 3600;
}

/**
 * The metabolism layer as a class — for its protected clock and rest read
 * (`metabolicNowSeconds`, `currentRestQuality`), which the sleep stock
 * shares and a subclass may pin (the `Forkable` shape).
 */
type MetabolicBody = InstanceType<ReturnType<typeof MetabolicMixin>>;

/** What sleep regulation composes over (inner → its base constraint). */
type SleepHost = Stuff &
  MetabolicBody &
  Vitals &
  Reserved &
  Posed &
  Attended &
  Organism &
  Attired &
  Exerting &
  ThermalRegulation;

/** One stretch of the last day, all asleep or all awake. */
interface SleepRun {
  readonly asleep: boolean;
  readonly lengthS: number;
}

/** A day, game seconds. */
const DAY_S = 86_400;

/** The sleep stock's public surface (organism-sleep D1–D7). */
export interface SleepRegulation {
  /** The game second the `sleep` stock was last integrated to (`0` unseeded). */
  sleepStampS: number;
  /** The game second of the next sleep alarm (`0` none). */
  sleepNextAtS: number;
  /** A nap's chosen length, game seconds (`0` none — a kind's bout, or no bout). */
  sleepBoutS: number;
  /** Install the `sleep` reserve if absent (D1) — the composer's constructor calls it. */
  installSleepReserve(): void;
  /** Bring the `sleep` stock current on its own clock (D2). */
  reconcileSleep(): void;
  /** Does this body's sleep happen of itself (D4)? */
  sleepsOfItself(): boolean;
  /** May this body lie down now (D11)? */
  mayLieDown(): boolean;
  /** Is this body's sleep due now (D7)? Pure. */
  sleepCall(): boolean;
  /** Begin a bout from now — of `lengthS` game seconds (a nap), else the kind's length (D5). */
  beginBout(lengthS?: number): void;
  /** Is the bout this body is sleeping over? */
  boutOver(): boolean;
  /** Bed down in the kind's cover, else where it stands (D11, D12). */
  bedDown(): void;
  /** The `sleep` level, %, brought current — null without the reserve. */
  sleepLevelPct(): number | null;
  /** ⭐ How long this body slept in the last day, seconds; `null` when its kind does not sleep. */
  sleptLastDayS(): number | null;
  /**
   * ⭐ How much sleep it is short of, seconds in a bed of its own: what it
   * would take to bring it to where a rested body of its kind is at this hour.
   */
  sleepShortS(): number;
  /** Set (or clear, `0`) the next sleep alarm, armed on the game clock (D5). */
  setSleepNextAtS(value: number): void;
  /** A night slept off stage: one step of a night's refill. */
  sleepOffStage(sec: number): void;
}

// mixin-order: outside ExertingMixin -- sleepinessBand: this layer wraps the inner one's
// mixin-order: outside ThermalRegulationMixin -- comeIntoView, reconcileThermalRegulation: this layer wraps the inner one's
// mixin-order: outside AttendedMixin -- comeIntoView: this layer wraps the inner one's
// mixin-order: outside MetabolicMixin -- reconcileMetabolism: this layer wraps the inner one's
// mixin-order: outside VitalsMixin -- fallAsleep, wake: this layer wraps the inner one's
export function SleepRegulationMixin<TBase extends NestingConstructor<SleepHost>>(Base: TBase) {
  return class SleepRegulationMixin extends Base implements SleepRegulation {
    static _mixinName = 'SleepRegulationMixin';

    /**
     * ⭐ A restored body (D1): stand its species up (the habit reads it),
     * give a record saved before organism-sleep the reserve, and arm the
     * alarm.
     *
     * @hook The innermost `onRestored` on its host: no layer inside it
     *   declares one (its base is a body, not a `Persistable`), so it chains
     *   nothing — a guarded probe for an inner one would be duck typing. A
     *   layer outside it (`Creature`) chains `super.onRestored()`.
     */
    public async onRestored(): Promise<void> {
      await this.ensureSpecies();
      // A record saved before organism-sleep lacks the reserve (D1).
      this.installSleepReserve();
      this.armSleepAlarm();
    }

    /**
     * ⭐ Every body carries sleep pressure (organism-sleep D1): the `sleep`
     * reserve, full, theme `biological`, with no floor effect — 0 is
     * *exhausted* and nothing worse. A body whose species does not sleep (a
     * construct, a shade) carries it and never reads it. Install-if-absent,
     * so a record saved before this build gains it on restore.
     *
     * Called by the composer's constructor, after the biological reserves
     * (the `Reserved.installBiologicalReserves` shape — no mixin in the
     * kernel takes a constructor), and by {@link onRestored}.
     */
    public installSleepReserve(): void {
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
      sleepBoutS: { persistent: true, runtimeState: true },
      sleepRuns: { persistent: true, runtimeState: true },
    };

    /** The game second the `sleep` stock was last integrated to (`0` unseeded). */
    public sleepStampS = 0;

    /** The game second of the next sleep alarm (`0` none) — asleep, the bout's end (D5). */
    public sleepNextAtS = 0;

    /**
     * ⭐ A nap's chosen length, game seconds (one-clock D3) — `0` for a
     * kind's bout or none. Set by every {@link beginBout}, cleared by every
     * wake; read only by the nap's waking line (*"You wake after twenty
     * minutes…"*). Its own field because the asleep record accrues no
     * `elapsed` (the row has no progression law). A span, not a moment: no
     * `clock`.
     */
    public sleepBoutS = 0;

    /**
     * The last day, asleep and awake by turns: how long each lasted, oldest
     * first, the last ending at {@link sleepStampS}. Lengths and not moments,
     * so nothing here moves when the body's clocks do.
     */
    public sleepRuns: SleepRun[] = [];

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
      if (MixinApi.isContainable(this) && this.awayFromStorySinceS() > 0) return;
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
          if (this.sleepPlace() === null) return;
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
        // ⭐ A chosen sleep with a bout — an NPC gone to bed (D14, D16), or a
        // person's nap (`sleep --for`, one-clock D3) — ends at the bout's
        // end; a bare `sleep` has none and lasts until woken.
        const napS = this.sleepBoutS;
        this.setSleepNextAtS(0);
        if (napS > 0) {
          if (this.wake('nap').ok) this.napEnded(napS);
        } else {
          this.wake('self');
        }
      }
    }

    /**
     * ⭐ The nap's waking line (one-clock D3, G6): the `nap-ends` row, the
     * same words for every length. `wake` is synchronous and the row loads on
     * use, so the line is fired and caught (the Equanimity jolt's shape): it
     * lands a tick after the room's *"X wakes."*.
     */
    private napEnded(lengthS: number): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isSensor(self)) return;
      void (async () => {
        const worded = await CommandApi.wordReason('nap-ends', { span: GrammarApi.spanInWords(lengthS) });
        if (worded === null) throw new Error("the row 'nap-ends' did not word");
        MessageApi.scene(self).topic(worded.topic).toSelf(worded.line).send();
      })().catch((err: unknown) => {
        void DiagnosticApi.record({
          path: self.getTemplatePath() ?? self.stuffId,
          channel: 'sleep',
          severity: 'error',
          message: `the nap's waking line failed for ${self.getIdentityPath() ?? self.stuffId}: ${err instanceof Error ? err.message : String(err)}`,
        }).catch(() => {
          // @quiet the report is best-effort; the sleeper is awake either way
        });
      });
    }

    /** `lengthS` more, asleep or awake, up to the stamp; what is over a day old is dropped. */
    private noteRun(asleep: boolean, lengthS: number): void {
      const last = this.sleepRuns[this.sleepRuns.length - 1];
      const runs =
        last !== undefined && last.asleep === asleep
          ? [...this.sleepRuns.slice(0, -1), { asleep, lengthS: last.lengthS + lengthS }]
          : [...this.sleepRuns, { asleep, lengthS }];
      let room = DAY_S;
      const kept: SleepRun[] = [];
      for (let i = runs.length - 1; i >= 0 && room > 0; i--) {
        const held = Math.min(room, runs[i]!.lengthS);
        kept.unshift({ asleep: runs[i]!.asleep, lengthS: held });
        room -= held;
      }
      this.sleepRuns = kept;
    }

    public sleptLastDayS(): number | null {
      this.reconcileSleep();
      if (this.sleepHabit() === null) return null;
      return this.sleepRuns.reduce((sum, r) => sum + (r.asleep ? r.lengthS : 0), 0);
    }

    public sleepShortS(): number {
      const level = this.sleepLevelPct();
      const habit = this.sleepHabit();
      const nowS = this.metabolicNowSeconds();
      if (level === null || habit === null || nowS === null) return 0;
      const rested = habit.placedAt(hourOfDay(nowS), this.sleepDials()).levelPct;
      const refillPctPerH = this.sleepDials().refillPctPerH * habit.refillScale();
      return refillPctPerH > 0 ? (Math.max(0, rested - level) / refillPctPerH) * 3600 : 0;
    }

    /** The stock from `from` to `to` (D2): drained awake, refilled asleep. */
    private integrateSleep(from: number, to: number, habit: SleepHabit | null): void {
      if (!this.isLivingBody()) return;
      if (!this.reserves[SLEEP_RESERVE_KEY]) return;
      if (!habit) return;
      this.noteRun(this.isSleeping(), to - from);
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
      this.sleepRuns = [];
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
      const lines: Stuff[] = MixinApi.isContainer(this) ? [...this.getContents()] : [];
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

    /**
     * Begin a bout from now: its end is the alarm (D5). `lengthS` is a nap's
     * chosen length in game seconds (`sleep --for`, one-clock D3); without
     * it, the kind's bout. Every bout records its chosen length
     * (`sleepBoutS`, `0` for the kind's).
     */
    public beginBout(lengthS?: number): void {
      const nowS = this.metabolicNowSeconds();
      if (nowS === null) return;
      if (lengthS !== undefined && Number.isFinite(lengthS) && lengthS > 0) {
        this.sleepBoutS = lengthS;
        this.setSleepNextAtS(nowS + lengthS);
        return;
      }
      const habit = this.sleepHabit();
      if (!habit) return;
      this.sleepBoutS = 0;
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
      const place = this.sleepPlace();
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
      if (StuffApi.findAllByTemplatePath('/platform/idea/registry/EventRegistry').length === 0) return;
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

    /**
     * A self-sleeper's own change of state reads no metabolism (R2). Given a
     * nap's length (`sleep --for`, one-clock D3), the body asleep begins a
     * bout of it — the shipped machinery wakes it at the end.
     */
    public override fallAsleep(lengthS?: number): SleepAnswer {
      const answer = this.sleepChange(() => super.fallAsleep(lengthS));
      if (answer.ok && lengthS !== undefined) this.beginBout(lengthS);
      return answer;
    }

    /** A self-sleeper's own change of state reads no metabolism (R2). */
    public override wake(cause: WakeCause, by?: Stuff): SleepAnswer {
      const answer = this.sleepChange(() => super.wake(cause, by));
      // ⭐ Woken for any reason, the bout is over for EVERY body (one-clock
      // D3): its end is void and its next alarm armed (D5) — a self-sleeper
      // lies down again only when the alarm says; a person's is cleared, so
      // a later bare `sleep` is not ended by a nap shaken short.
      if (!this.isSleeping()) {
        this.sleepBoutS = 0;
        this.armSleepAlarm();
      }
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

    /** Where this body is — `Containable` composes outside this layer, so narrowed. */
    private sleepPlace(): (Stuff & Container) | null {
      return MixinApi.isContainable(this) ? this.getContainer() : null;
    }

    /** This body's habit — null when its kind does not sleep. */
    private sleepHabit(): SleepHabit | null {
      const species = this.getSpecies();
      return this.doesSleep() && MixinApi.hasSleep(species) ? species.getSleepHabit() : null;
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
      const species = this.getSpecies();
      const habit = this.doesSleep() && MixinApi.hasSleep(species) ? species.getSleepHabit() : null;
      if (!habit) return;
      const hours = Math.min(sec, dial(AppSettingKeys.sleepNightSec, 28_800)) / 3600;
      this.noteRun(true, hours * 3600);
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
  };
}
