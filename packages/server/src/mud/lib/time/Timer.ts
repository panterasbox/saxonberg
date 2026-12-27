/**
 * TimerMixin — counts a span down: *tell me when this long has gone by*.
 *
 * Spans are REAL seconds, and an entry keeps the moment it is due on the wall
 * clock, so it is still due then after a restart and while nobody is here.
 * The mixin keeps the entries; how the end is told is the host's.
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

export interface Timer {
  /** The timers still running, soonest first. */
  timers(): readonly TimerEntry[];
  /** Start one. A second under the same label replaces the first. */
  startTimer(spanS: number, label: string): TimerEntry;
  /** Stop one before its time; the one stopped, or `null` when nothing by that label runs. */
  cancelTimer(label: string): TimerEntry | null;
}

export function TimerMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class TimerMixin extends Base implements Timer {
    static _mixinName = 'TimerMixin';

    static fieldMeta: FieldMeta = {
      timerEntries: { persistent: true, runtimeState: true },
    };

    /** Every timer set and not yet done with. */
    public timerEntries: TimerEntry[] = [];

    timers(): readonly TimerEntry[] {
      const now = WorldClockApi.wallNowMs();
      return this.timerEntries.filter((t) => t.dueMs > now).sort((a, b) => a.dueMs - b.dueMs);
    }

    startTimer(spanS: number, label: string): TimerEntry {
      if (!Number.isFinite(spanS) || spanS <= 0) {
        throw new RangeError(`Timer.startTimer: a timer needs a span, got ${spanS}`);
      }
      const entry: TimerEntry = { label, spanS, dueMs: WorldClockApi.wallNowMs() + spanS * 1000 };
      this.timerEntries = [...this.timers().filter((t) => t.label !== label), entry];
      return entry;
    }

    cancelTimer(label: string): TimerEntry | null {
      const entry = this.timers().find((t) => t.label === label) ?? null;
      this.timerEntries = this.timers().filter((t) => t !== entry);
      return entry;
    }
  };
}
