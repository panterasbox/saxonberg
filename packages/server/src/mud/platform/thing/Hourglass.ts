/**
 * Hourglass — sand that takes one length of time to fall, whoever asks and
 * whatever for. Turned over, it runs its interval; turned again before it is
 * through, it starts afresh. Sand makes no sound: whoever wants to know
 * whether it has run out looks at it.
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

  /** It answers for its own span, and no other. */
  override canTime(spanS: number): boolean {
    return spanS === this.intervalS;
  }

  /** The glass has one span in it, whatever was asked for. */
  override startTimer(_spanS: number, label: string): TimerEntry {
    this.timerEntries = [];
    return super.startTimer(this.intervalS, label);
  }

  /** What it looks like, and whether the sand is falling. */
  override getLong(): string {
    return this.timers().length === 0 ? super.getLong() : `${super.getLong()} The sand is running.`;
  }
}
