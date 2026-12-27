/**
 * TimerMixin — counts a span down: *tell me when this long has gone by*.
 *
 * Spans are REAL seconds, and an entry keeps the moment it is due on the wall
 * clock, so it is still due then after a restart and while nobody is here.
 * The mixin keeps the entries, one past its moment included until the host
 * says it is done with it; how the end is told, and to whom, is the host's.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import { WorldClockApi } from '../../api/worldclock';

/** One span running down. */
export interface TimerEntry {
  /** What it is for, `''` for nothing said. */
  readonly label: string;
  /** How long it was set for, real seconds. */
  readonly spanS: number;
  /** When it is due, wall-clock milliseconds. */
  readonly dueMs: number;
}

/** One that is running, and how much of it is left. */
export interface RunningTimer extends TimerEntry {
  /** Whole real seconds to go. */
  readonly leftS: number;
}

export interface Timer {
  /** The timers still running, soonest first. */
  timers(): readonly RunningTimer[];
  /** Whether it can count this span at all (sand has one length in it). */
  canTime(spanS: number): boolean;
  /** Start one. A second under the same label replaces the first. */
  startTimer(spanS: number, label: string): TimerEntry;
  /** Stop one before its time; the one stopped, or `null` when nothing by that label runs. */
  cancelTimer(label: string): TimerEntry | null;
  /** The timers that have run out and been told to nobody yet, first out first. */
  runOut(): readonly TimerEntry[];
  /** Done with: its end has been told. */
  dropTimer(entry: TimerEntry): void;
}

export function TimerMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class TimerMixin extends Base implements Timer {
    static _mixinName = 'TimerMixin';

    static fieldMeta: FieldMeta = {
      timerEntries: { persistent: true, runtimeState: true },
    };

    /** Every timer set and not yet done with. */
    public timerEntries: TimerEntry[] = [];

    timers(): readonly RunningTimer[] {
      const now = WorldClockApi.wallNowMs();
      return this.timerEntries
        .filter((t) => t.dueMs > now)
        .sort((a, b) => a.dueMs - b.dueMs)
        .map((t) => ({ ...t, leftS: Math.ceil((t.dueMs - now) / 1000) }));
    }

    canTime(_spanS: number): boolean {
      return true;
    }

    startTimer(spanS: number, label: string): TimerEntry {
      if (!Number.isFinite(spanS) || spanS <= 0) {
        throw new RangeError(`Timer.startTimer: a timer needs a span, got ${spanS}`);
      }
      const entry: TimerEntry = { label, spanS, dueMs: WorldClockApi.wallNowMs() + spanS * 1000 };
      this.timerEntries = [...this.timerEntries.filter((t) => t.label !== label), entry];
      return entry;
    }

    cancelTimer(label: string): TimerEntry | null {
      const now = WorldClockApi.wallNowMs();
      const entry = this.timerEntries.find((t) => t.label === label && t.dueMs > now) ?? null;
      if (entry !== null) this.dropTimer(entry);
      return entry;
    }

    runOut(): readonly TimerEntry[] {
      const now = WorldClockApi.wallNowMs();
      return this.timerEntries.filter((t) => t.dueMs <= now).sort((a, b) => a.dueMs - b.dueMs);
    }

    dropTimer(entry: TimerEntry): void {
      this.timerEntries = this.timerEntries.filter((t) => t.label !== entry.label || t.dueMs !== entry.dueMs);
    }
  };
}
