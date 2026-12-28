/**
 * ClockDriftingMixin — a timepiece that KEEPS ITS OWN TIME, and so goes wrong:
 * its face is what it was set to and what it has made of the time since.
 *
 * It folds in `TimekeepingMixin` (the read it answers) and offers `adjust`. A
 * timepiece that copies the true hour, off the sun or the aether, is plain
 * `Timekeeping`: there is nothing in it to set.
 *
 * ⭐ **The drift is the mechanism's.** The face is `setTo + run + gained`:
 * `run` is how long it has gone since it was set, and `gained` what it made of
 * that. How fast it goes now is {@link ClockDrifting.rateNow}: an uneven beat
 * that runs one piece fast and its twin slow for good, a balance that goes
 * slow warm and fast cold, wear, and being carried about on a wrist. A row
 * states how much each of them costs (`beatError`, `tempCoeff`, `wearError`,
 * `motionError`, seconds a day), by extending an escapement's kind row.
 *
 * ⭐ **It does not know what drives it.** It asks one question,
 * {@link ClockDrifting.secondsRun}, and counts only what the answer grew by. By
 * default it never stops. Whatever can stop it (a spring that runs down, a
 * battery that goes flat) answers instead, from outside it in the stack or on
 * the class. Stopped, the run stands still and the face shows the hour it
 * stopped.
 *
 * It is settled when it is read, never on a timer.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Visible } from '../description/Visible';
import type { CommandContributions } from '../../api/command';
import { Seeded } from '../Seeded';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { TimekeepingMixin } from './Timekeeping';
import { TemplatePaths } from '../paths';
import { Time } from './Time';

const S_PER_DAY = 86_400;
/** The temperature a timepiece is regulated at, K. */
const REGULATED_AT_K = 293;
/** Samples of its own temperature over each stretch of a gap. */
const TEMP_SUBSTEPS = 4;

const ADJUST = ['platform/cmd/device/adjust.yaml'];

export interface ClockDrifting {
  currentReading(): Time | null;
  /** Set the hands to a minute of the day; the drift starts again from there. */
  setTime(minutes: number): void;
  /** What the dial has counted, in seconds: the hour it was set to and all it has run since, right or wrong. It does not wrap at midnight. */
  dialS(): number;
  /**
   * ⭐ How fast it goes now, as a share of true time: `1.001` gains a second
   * in every thousand. Off its own beat and grade, how warm it is, how worn,
   * and whether somebody is wearing it.
   */
  rateNow(): number;
  /** Which of two keeps the worse time as they go now, fast or slow. */
  isFurtherOutThan(other: ClockDrifting): boolean;
  /**
   * How long it has run in all, game seconds: a count that only grows, and
   * stands still while it is stopped. Where it starts does not matter.
   *
   * @hook Default: the world's clock, so it never stops. What drives it
   *   answers for it.
   */
  secondsRun(): number;
}

export function ClockDriftingMixin<TBase extends MixinConstructor<Stuff & Visible>>(Base: TBase) {
  return class ClockDriftingMixin extends TimekeepingMixin(Base) implements ClockDrifting {
    static _mixinName = 'ClockDriftingMixin';

    /** `inventory` for one in the hand, `environment` for one that stands or hangs where you are. */
    static commandContributions: CommandContributions = {
      self: [],
      inventory: ADJUST,
      environment: ADJUST,
      peers: [],
    };

    /** The minute of the day it was last set to. */
    public setTo = 0;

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

    /** How long it has run since it was last set, seconds. */
    public runSeconds = 0;
    /** What it has gained on true time in that, seconds; it loses below `0`. */
    public gainedSeconds = 0;

    /** {@link secondsRun} as of the last settle; `null` until it first goes. */
    public countedRunS: number | null = null;
    /** The game second of the last settle. */
    public settledAtS = 0;

    static fieldMeta: FieldMeta = {
      setTo: { persistent: true, authorable: true },
      beatError: { persistent: true, authorable: true },
      tempCoeff: { persistent: true, authorable: true },
      wearError: { persistent: true, authorable: true },
      motionError: { persistent: true, authorable: true },
      beatSign: { persistent: true, runtimeState: true },
      runSeconds: { persistent: true, runtimeState: true },
      gainedSeconds: { persistent: true, runtimeState: true },
      countedRunS: { persistent: true, runtimeState: true },
      settledAtS: { persistent: true, runtimeState: true, clock: 's' },
    };

    /** What the dial shows. A host that can hide it (a lid) says so by overriding this. */
    currentReading(): Time | null {
      return Time.ofMinutes(this.dialS() / 60);
    }

    /** What it looks like, and what its dial reads, where the dial can be seen. */
    getLong(): string {
      const reading = this.currentReading();
      return reading === null ? super.getLong() : `${super.getLong()} The dial reads ${reading.format()}.`;
    }

    dialS(): number {
      this.settleDial();
      return this.setTo * 60 + this.runSeconds + this.gainedSeconds;
    }

    setTime(minutes: number): void {
      this.settleDial();
      this.setTo = new Time(minutes).minutes;
      this.runSeconds = 0;
      this.gainedSeconds = 0;
    }

    secondsRun(): number {
      return WorldClockApi.getNow().rawValue();
    }

    rateNow(): number {
      return this.rateAt(this.temperatureOver(null));
    }

    isFurtherOutThan(other: ClockDrifting): boolean {
      return Math.abs(this.rateNow() - 1) > Math.abs(other.rateNow() - 1);
    }

    /** Count what it has run since it was last read, and what it made of it. */
    private settleDial(): void {
      // No world clock, as in a bare harness: nothing goes.
      if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) return;
      const run = this.secondsRun();
      const ranS = this.countedRunS === null ? 0 : run - this.countedRunS;
      if (ranS > 0) {
        this.gainedSeconds += ranS * (this.rateAt(this.temperatureOver({ from: this.settledAtS, to: this.settledAtS + ranS })) - 1);
        this.runSeconds += ranS;
      }
      this.countedRunS = run;
      this.settledAtS = WorldClockApi.getNow().rawValue();
    }

    /** The rate at one temperature of its own, K; everything else as it stands. */
    private rateAt(temperatureK: number): number {
      const self = this as unknown as Stuff;
      // A finer making is a truer beat: each grade up halves what is wrong with it.
      const finer = MixinApi.isGraded(self) ? self.getGrade().getOrdinal() - 1 : 0;
      const wear = MixinApi.isDurable(self) ? 1 - self.getCondition() : 0;
      const secondsADay =
        (this.beatError * this.beat()) / 2 ** finer +
        this.tempCoeff * (temperatureK - REGULATED_AT_K) -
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
     * Its own temperature over `gap`, or now, K. On a wrist it lies between
     * the skin and the air, and takes half of each.
     */
    private temperatureOver(gap: { from: number; to: number } | null): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isThermal(self)) return REGULATED_AT_K;
      let own = self.getTemperature().rawValue();
      const past = gap === null ? null : self.temperatureTrajectory(gap.from, gap.to);
      const span = past === null ? 0 : past.window().toS - past.window().fromS;
      if (past !== null && span > 0) own = past.integrate((k) => k, TEMP_SUBSTEPS) / span;
      const wearer = this.wearer();
      if (wearer === null || !MixinApi.isThermal(wearer)) return own;
      return (own + wearer.getSurfaceTemperature().rawValue()) / 2;
    }
  };
}
