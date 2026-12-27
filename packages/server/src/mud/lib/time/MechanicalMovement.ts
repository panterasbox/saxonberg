/**
 * MechanicalMovementMixin — the *movement* of a mechanical timepiece: a
 * windable mainspring, a hand-set point, and honest drift. It is the
 * clockwork that sits inside a `Timekeeping` face, and it is what offers
 * the `wind` and `adjust` verbs.
 *
 * The taxonomy: `Timekeeping` is the base capability (a thing you can
 * look at to read a clock face). The *movement* varies. A mechanical
 * movement drifts and stops: its face is what it was set to and what it has
 * made of the time since, gated on a depleting mainspring `Reserve`. A future aether / accurate
 * movement would be plain `Timekeeping` reading true time straight — no
 * mainspring, no set-point — so it composes NO `MechanicalMovementMixin`
 * and therefore affords neither `wind` nor `adjust`. That fall-out is the
 * whole point: the mechanical verbs belong to the movement, not to any
 * concrete class.
 *
 * ⭐ **This mixin is both the GATE and the CONFERRER.** The two views are the
 * platform's, so the kernel may name them, and every composer — a pocket
 * watch, a wristwatch, a clock in any pack — is windable and settable with
 * nothing more to say. ⚠ A composing class that declares its own
 * `commandContributions` adds to these (each class in the chain contributes
 * its own static); it never has to repeat them.
 *
 * Composition: the mixin folds in `TimekeepingMixin` (the read contract it
 * re-defines with its drift physics) over `ReservedMixin` (the mainspring,
 * reached through the documented `Reserved` cast — the `Foldable` /
 * `BistateInternal` idiom), so a composing class is `isTimekeeping` and
 * `isReserved` for free.
 *
 * ⭐ **The drift is the mechanism's.** The displayed face is `setTo + run +
 * gained`: `run` is the game-time the mainspring has *permitted* the movement
 * to go since it was last set, and `gained` what the movement made of it. How
 * fast it goes now is {@link MechanicalMovement.rateNow}: an uneven beat that
 * runs one watch fast and its twin slow for good, a balance spring that goes
 * slow warm and fast cold, wear, and being carried about on a wrist. A row
 * states how much each of them costs (`beatError`, `tempCoeff`, `wearError`,
 * `motionError`, seconds a day), by extending an escapement's kind row.
 *
 * The spring depletes lazily against elapsed game-time; when it floors, the
 * run freezes, so a fully-unwound movement shows its stop-time until it is
 * wound again. The full mainspring is installed lazily on first touch (and a
 * stored `reserves` record from hydrate is honoured wholesale), so no mixin
 * constructor is needed.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Visible } from '../description/Visible';
import { Seeded } from '../Seeded';
import { MixinApi } from '../../api/mixin';
import type { CommandContributions } from '../../api/command';
import { TimekeepingMixin } from './Timekeeping';
import { ReservedMixin, Reserve, type Reserved } from '../reserve/Reserved';
import { Time } from './Time';
import { Quantity } from '../quantity';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';

/** Mechanical-movement dials. Playtest-tuned, not plan decisions. */
const MOVEMENT = {
  /**
   * Fully-wound mainspring run capacity (game-seconds). A large default
   * so a carried, daily-wound movement never floors — it only drifts.
   */
  MAINSPRING_CAP_SEC: 172_800, // two game-days of run
  /** Guard: ignore an implausibly large reconcile gap (a resumed box). */
  MAX_REASONABLE_GAP_SEC: 90 * 86_400,
  /** The temperature a movement is regulated at, K. */
  REGULATED_AT_K: 293,
  /** Samples of the watch's own temperature over each stretch of a gap. */
  TEMP_SUBSTEPS: 4,
} as const;

/** Seconds in a day: the rows state what a movement gains or loses in one. */
const S_PER_DAY = 86_400;

const MAINSPRING = 'mainspring';

/** The two verbs a movement offers, named once. */
const TIMEPIECE = [
  'platform/cmd/device/wind.yaml',
  'platform/cmd/device/adjust.yaml',
];

/**
 * Public shape added by MechanicalMovementMixin. The inter-Stuff contract
 * is the read (`currentReading`, from Timekeeping), the two mechanical
 * operations (`wind`, `setTime`), the mainspring gauge and the rate.
 */
export interface MechanicalMovement {
  currentReading(): Time | null;
  /** Wind the mainspring back to full — the movement resumes ticking. */
  wind(): void;
  /** Set the displayed time; resets the drift anchor to now. */
  setTime(minutes: number): void;
  /** Remaining mainspring run capacity (game-seconds). */
  mainspringRemaining(): number;
  /**
   * ⭐ How fast it goes now, as a share of true time: `1.001` gains a second
   * in every thousand. Off the movement's own beat and grade, how warm it is,
   * how worn, and whether somebody is wearing it.
   */
  rateNow(): number;
  /** Which of two keeps the worse time as they go now, fast or slow. */
  isFurtherOutThan(other: MechanicalMovement): boolean;
}

export function MechanicalMovementMixin<TBase extends MixinConstructor<Stuff & Visible>>(
  Base: TBase,
) {
  return class MechanicalMovementMixin extends TimekeepingMixin(
    ReservedMixin(Base),
  ) {
    static _mixinName = 'MechanicalMovementMixin';

    /**
     * `inventory` because a watch is carried and wound in the hand;
     * `environment` because one lying on a table still winds. Not `peers`:
     * a timepiece is not something you stand beside.
     */
    static commandContributions: CommandContributions = {
      self: [],
      inventory: TIMEPIECE,
      environment: TIMEPIECE,
      peers: [],
    };

    /**
     * Clock-face minute-of-day the movement was last set to.
     */
    public setTo = 0;

    /**
     * Game-time (seconds) at which the movement was last set — the drift
     * anchor. Seed it in the past to make the movement already-wrong.
     */
    public setAt = 0;

    /** How far out of beat it is, seconds a day either way, at a fair grade. */
    public beatError = 0;
    /** What a kelvin over its regulated temperature does, seconds a day: a steel balance spring loses. */
    public tempCoeff = 0;
    /** What it loses worn right out, seconds a day. */
    public wearError = 0;
    /** What being worn and moved about does, seconds a day. */
    public motionError = 0;

    /** Which way it is out of beat, `1` fast or `-1` slow; `0` until it first goes. */
    public beatSign = 0;

    /** What it has gained on true time since it was last set, seconds; it loses below `0`. */
    public gainedSeconds = 0;

    /**
     * Accumulated game-seconds the movement has actually run since it was
     * last set — grows lazily, freezes when the mainspring floors.
     */
    public runSeconds = 0;

    /**
     * Game-time (seconds) of the last mainspring reconcile; 0 = unseeded.
     */
    public springStamp = 0;

    static fieldMeta: FieldMeta = {
      setTo: { persistent: true, authorable: true },
      setAt: { persistent: true, authorable: true, clock: 's' },
      beatError: { persistent: true, authorable: true },
      tempCoeff: { persistent: true, authorable: true },
      wearError: { persistent: true, authorable: true },
      motionError: { persistent: true, authorable: true },
      beatSign: { persistent: true, runtimeState: true },
      gainedSeconds: { persistent: true, runtimeState: true },
      runSeconds: { persistent: true, runtimeState: true },
      springStamp: { persistent: true, runtimeState: true, clock: 's' },
    };

    /**
     * The face reading: reconcile the mainspring, then what it was set to and
     * what it has made of the run since. When the spring has floored, both
     * are frozen, so the reading holds at the stop-time.
     * Returns null only when no world clock is running (a bare harness);
     * a host with a lid (e.g. a pocket watch) re-defines this to gate on
     * it. Re-defines `TimekeepingMixin.currentReading`.
     */
    currentReading(): Time | null {
      this.reconcileMainspring();
      return Time.ofMinutes(this.setTo + (this.runSeconds + this.gainedSeconds) / 60);
    }

    /** What it looks like, and what its dial reads, where the dial can be seen. */
    getLong(): string {
      const reading = this.currentReading();
      return reading === null ? super.getLong() : `${super.getLong()} The dial reads ${reading.format()}.`;
    }

    public rateNow(): number {
      return this.rateAt(this.temperatureOver(null));
    }

    public isFurtherOutThan(other: MechanicalMovement): boolean {
      return Math.abs(this.rateNow() - 1) > Math.abs(other.rateNow() - 1);
    }

    /** The rate at one temperature of its own, K; everything else as it stands. */
    private rateAt(temperatureK: number): number {
      const self = this as unknown as Stuff;
      // A finer making is a truer beat: each grade up halves what is wrong with it.
      const finer = MixinApi.isGraded(self) ? self.getGrade().getOrdinal() - 1 : 0;
      const wear = MixinApi.isDurable(self) ? 1 - self.getCondition() : 0;
      const secondsADay =
        (this.beatError * this.beat()) / 2 ** finer +
        this.tempCoeff * (temperatureK - MOVEMENT.REGULATED_AT_K) -
        this.wearError * wear +
        (this.wearer() !== null ? this.motionError : 0);
      return 1 + secondsADay / S_PER_DAY;
    }

    /**
     * Which way it is out of beat. Settled the first time it goes, off the
     * piece itself, and kept with it: two of a make differ, and neither
     * changes its mind.
     */
    private beat(): number {
      if (this.beatSign === 0) {
        const self = this as unknown as Stuff;
        this.beatSign = Seeded.unit(Seeded.ofString(self.stuffId), Seeded.ofString('beat')) < 0.5 ? -1 : 1;
      }
      return this.beatSign;
    }

    /** Whoever is wearing it, or `null`: in a hand or a pocket it is only carried. */
    private wearer(): Stuff | null {
      const self = this as unknown as Stuff;
      const host = MixinApi.isSlottable(self) ? self.getOccupiedHost() : null;
      return host !== null && MixinApi.isAttired(host) && host.wears(self) ? host : null;
    }

    /**
     * The movement's own temperature over `gap`, or now, K. On a wrist it lies
     * between the skin and the air, and takes half of each.
     */
    private temperatureOver(gap: { from: number; to: number } | null): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isThermal(self)) return MOVEMENT.REGULATED_AT_K;
      let own = self.getTemperature().rawValue();
      const past = gap === null ? null : self.temperatureTrajectory(gap.from, gap.to);
      const span = past === null ? 0 : past.window().toS - past.window().fromS;
      if (past !== null && span > 0) own = past.integrate((k) => k, MOVEMENT.TEMP_SUBSTEPS) / span;
      const wearer = this.wearer();
      if (wearer === null || !MixinApi.isThermal(wearer)) return own;
      return (own + wearer.getSurfaceTemperature().rawValue()) / 2;
    }

    /** Wind the mainspring back to full — the movement resumes ticking. */
    wind(): void {
      // Capture any run accrued right up to the wind before refilling.
      this.reconcileMainspring();
      const reserved = this as unknown as Reserved;
      const existing = reserved.getReserve(MAINSPRING);
      const cap =
        existing?.capacity ?? Quantity.of(MOVEMENT.MAINSPRING_CAP_SEC, 's');
      reserved.setReserve(
        new Reserve(
          MAINSPRING,
          cap,
          cap,
          existing?.theme ?? 'mechanical',
          existing?.floorEffect ?? 'stopped',
        ),
      );
      // Re-anchor the reconcile stamp so winding doesn't retroactively
      // "catch up" the idle interval while the movement was stopped.
      this.springStamp = this.nowSeconds() ?? this.springStamp;
    }

    /** Set the displayed time; resets the drift anchor to now. */
    setTime(minutes: number): void {
      this.setTo = new Time(minutes).minutes;
      const now = this.nowSeconds();
      this.setAt = now ?? this.setAt;
      this.springStamp = now ?? this.springStamp;
      this.runSeconds = 0;
      this.gainedSeconds = 0;
    }

    /** Remaining mainspring run capacity (game-seconds). */
    mainspringRemaining(): number {
      return (
        (this as unknown as Reserved).getReserve(MAINSPRING)?.current.rawValue() ??
        0
      );
    }

    /**
     * Install a full mainspring on first touch, unless one is already
     * present (a stored `reserves` record from hydrate, or an explicit
     * test seed) — a freshly-constructed movement runs. Idempotent.
     */
    protected ensureMainspring(): void {
      const reserved = this as unknown as Reserved;
      if (reserved.hasReserve(MAINSPRING)) return;
      reserved.setReserve(
        new Reserve(
          MAINSPRING,
          Quantity.of(MOVEMENT.MAINSPRING_CAP_SEC, 's'),
          Quantity.of(MOVEMENT.MAINSPRING_CAP_SEC, 's'),
          'mechanical',
          'stopped',
        ),
      );
    }

    /**
     * Deplete the mainspring against elapsed game-time (the
     * `Campfire.reconcileFuel` pattern). The consumed seconds accumulate
     * into `runSeconds`, and what the movement made of them into
     * `gainedSeconds`; when the spring can't cover the whole gap, only the
     * covered part advances — so both freeze at the stop.
     */
    protected reconcileMainspring(): void {
      this.ensureMainspring();
      const now = this.nowSeconds();
      if (now === null) return;
      if (this.springStamp === 0) {
        this.springStamp = now;
        return;
      }
      const elapsed = now - this.springStamp;
      if (elapsed <= 0 || elapsed > MOVEMENT.MAX_REASONABLE_GAP_SEC) {
        this.springStamp = now;
        return;
      }
      const available = this.mainspringRemaining();
      const consumed = Math.min(elapsed, available);
      if (consumed > 0) {
        this.gainedSeconds += consumed * (this.rateAt(this.temperatureOver({ from: this.springStamp, to: this.springStamp + consumed })) - 1);
        this.runSeconds += consumed;
        (this as unknown as Reserved).adjustReserve(
          MAINSPRING,
          Quantity.of(-consumed, 's'),
        );
      }
      this.springStamp = now;
    }

    /** In-session game-time (seconds), or null when no world clock runs. */
    protected nowSeconds(): number | null {
      if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
        return null;
      }
      return WorldClockApi.getNow().rawValue();
    }
  };
}
