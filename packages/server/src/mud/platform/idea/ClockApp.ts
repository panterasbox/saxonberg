/**
 * ClockApp — the Clock, on a person's line: a timer, a stopwatch and an alarm.
 *
 * What is set is kept by the app, on the person's record, while it is
 * installed. Each entry keeps its own moment, so nothing is lost over a
 * restart or a night away: a moment that went by meanwhile is told when the
 * person can next be told anything, once.
 *
 * ⭐ It tells nobody itself. The person's line does (`HasLine.alert`), by
 * whatever they carry; while nothing can, the app goes on owing it and tries
 * again when they may be reachable (`onReached`).
 */

import App from './App';
import { TimerMixin, type TimerEntry } from '../../lib/time/Timer';
import { StopwatchMixin } from '../../lib/time/Stopwatch';
import { AlarmMixin, type AlarmEntry } from '../../lib/time/Alarm';
import type { LineNotice } from '../../lib/augmentation/LineCarrier';
import { ExecutionContextApi } from '../../api/execution-context';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';
import { ScheduleApi, type ScheduleHandle } from '../../api/schedule';
import { WorldClockApi } from '../../api/worldclock';

/** The longest wait a real timer takes at once, ms; a longer one is asked again. */
const LONGEST_WAIT_MS = 2 ** 31 - 1;

const ClockAppBase = TimerMixin(StopwatchMixin(AlarmMixin(App)));

export default class ClockApp extends ClockAppBase {
  /** The one wait there is, for the next timer. Runtime. */
  private _timerHandle: ScheduleHandle | null = null;
  /** Telling somebody something may bring us straight back here. Runtime. */
  private _telling = false;

  override startTimer(spanS: number, label: string): TimerEntry {
    const entry = super.startTimer(spanS, label);
    this.armTimers();
    return entry;
  }

  override cancelTimer(label: string): TimerEntry | null {
    const entry = super.cancelTimer(label);
    this.armTimers();
    return entry;
  }

  /** Each alarm says its hour, and what it is for. */
  override goOff(entry: AlarmEntry): boolean {
    const hour = entry.at.format();
    return this.tell({ kind: 'alarm', about: entry.label === '' ? hour : `${hour}, ${entry.label}` });
  }

  override onRestored(): void {
    this.settle();
  }

  override onReached(): void {
    if (this.timerEntries.length > 0 || this.alarmEntries.length > 0) this.settle();
  }

  override onDestruct(): void {
    this.disarmAlarms();
    this.disarmTimers();
    super.onDestruct();
  }

  /** Tell what is due, and wait for what is next. */
  private settle(): void {
    if (this._telling) return;
    this._telling = true;
    try {
      this.armTimers();
      this.armAlarms();
    } finally {
      this._telling = false;
    }
  }

  private armTimers(): void {
    this.disarmTimers();
    for (const done of this.runOut()) {
      const about = done.label === '' ? GrammarApi.exactSpan(done.spanS) : done.label;
      if (this.tell({ kind: 'timer', about })) this.dropTimer(done);
    }
    const [next] = this.timers();
    if (next === undefined) return;
    // The app's own upkeep, begun by nobody's command.
    this._timerHandle = ExecutionContextApi.runAsSelf(() =>
      ScheduleApi.schedule(
        Math.min(LONGEST_WAIT_MS, Math.max(0, next.dueMs - WorldClockApi.wallNowMs())),
        () => {
          this._timerHandle = null;
          if (!this.isDestroyed()) this.settle();
        },
        { propagateAttribution: false },
      ),
    );
  }

  private disarmTimers(): void {
    if (this._timerHandle !== null) ScheduleApi.cancel(this._timerHandle);
    this._timerHandle = null;
  }

  private tell(notice: LineNotice): boolean {
    const person = this.getHost();
    return person !== null && MixinApi.isHasLine(person) && person.alert(notice);
  }
}
