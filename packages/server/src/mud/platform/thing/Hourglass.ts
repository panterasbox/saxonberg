/**
 * Hourglass — sand that takes one length of time to fall, whoever asks and
 * whatever for. Turned over, it runs its interval; turned again before it is
 * through, it starts afresh.
 */

import Good from '../../lib/stuff/Good';
import { TimerMixin, type TimerEntry } from '../../lib/time/Timer';
import type { FieldMeta } from '../../lib/mixin';

const HourglassBase = TimerMixin(Good);

export default class Hourglass extends HourglassBase {
  static fieldMeta: FieldMeta = {
    intervalS: { persistent: true, authorable: true },
  };

  /** How long the sand takes, in real seconds. */
  public intervalS = 0;

  getIntervalS(): number {
    return this.intervalS;
  }

  setIntervalS(value: number): void {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`Hourglass.setIntervalS: the sand takes some time, got ${value}`);
    }
    this.intervalS = value;
  }

  /** The glass has one span in it, whatever was asked for. */
  override startTimer(_spanS: number, label: string): TimerEntry {
    for (const was of this.timers()) this.cancelTimer(was.label);
    return super.startTimer(this.intervalS, label);
  }

  /** What it looks like, and whether the sand is falling. */
  override getLong(): string {
    return this.timers().length === 0 ? super.getLong() : `${super.getLong()} The sand is running.`;
  }
}
