/**
 * StopwatchMixin — counts up: *how long has that been*. One hand, started,
 * stopped and lapped, in REAL seconds off the wall clock, so it is still
 * running after a restart.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import { WorldClockApi } from '../../api/worldclock';

export interface Stopwatch {
  isStopwatchRunning(): boolean;
  /** Stopped, and with nothing on it. */
  isStopwatchAtZero(): boolean;
  /** How long it has run since it was last at zero, real seconds. */
  stopwatchSeconds(): number;
  /** The laps marked this run, real seconds since the start, oldest first. */
  laps(): readonly number[];
  /** Start it from zero. */
  startStopwatch(): void;
  /** Mark a lap; how long it had run, or `null` when it is not running. */
  lapStopwatch(): number | null;
  /** Stop the hand where it is; how long it ran, or `null` when it is not running. */
  stopStopwatch(): number | null;
}

export function StopwatchMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class StopwatchMixin extends Base implements Stopwatch {
    static _mixinName = 'StopwatchMixin';

    static fieldMeta: FieldMeta = {
      stopwatchFromMs: { persistent: true, runtimeState: true },
      stopwatchRanS: { persistent: true, runtimeState: true },
      stopwatchLaps: { persistent: true, runtimeState: true },
    };

    /** When it was started, wall-clock milliseconds; `0` while it is stopped. */
    public stopwatchFromMs = 0;
    /** What it stood at when it was stopped, seconds. */
    public stopwatchRanS = 0;
    /** The laps of this run, seconds. */
    public stopwatchLaps: number[] = [];

    isStopwatchRunning(): boolean {
      return this.stopwatchFromMs > 0;
    }

    isStopwatchAtZero(): boolean {
      return !this.isStopwatchRunning() && this.stopwatchRanS === 0;
    }

    stopwatchSeconds(): number {
      return this.isStopwatchRunning() ? Math.max(0, WorldClockApi.wallNowMs() - this.stopwatchFromMs) / 1000 : this.stopwatchRanS;
    }

    laps(): readonly number[] {
      return [...this.stopwatchLaps];
    }

    startStopwatch(): void {
      this.stopwatchFromMs = WorldClockApi.wallNowMs();
      this.stopwatchRanS = 0;
      this.stopwatchLaps = [];
    }

    lapStopwatch(): number | null {
      if (!this.isStopwatchRunning()) return null;
      const at = this.stopwatchSeconds();
      this.stopwatchLaps = [...this.stopwatchLaps, at];
      return at;
    }

    stopStopwatch(): number | null {
      if (!this.isStopwatchRunning()) return null;
      this.stopwatchRanS = this.stopwatchSeconds();
      this.stopwatchFromMs = 0;
      return this.stopwatchRanS;
    }
  };
}
