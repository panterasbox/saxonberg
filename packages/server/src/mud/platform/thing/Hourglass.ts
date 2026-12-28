/**
 * Hourglass — sand that takes one length of time to fall, whoever asks and
 * whatever for. Turned over, it runs its interval; turned again before it is
 * through, it starts afresh. Sand makes no sound: whoever wants to know
 * whether it has run out looks at it.
 */

import type { CommandContributions } from '../../api/command';
import Good from '../../lib/stuff/Good';
import { RemindingMixin, type Reminder, type ReminderKind } from '../../lib/time/Reminding';
import type { FieldMeta } from '../../lib/mixin';

const HourglassBase = RemindingMixin(Good);

export default class Hourglass extends HourglassBase {
  static commandContributions: CommandContributions = {
    self: [],
    inventory: ['platform/cmd/device/clock/timer.yaml'],
    environment: ['platform/cmd/device/clock/timer.yaml'],
    peers: [],
  };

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
  override canKeep(kind: ReminderKind, spanS = this.intervalS): boolean {
    return kind === 'span' && spanS === this.intervalS;
  }

  override keepsOnlyOne(): boolean {
    return true;
  }

  /** The glass has one span in it, whatever was asked for. */
  override remindIn(_spanS: number, label: string): Reminder<'span'> {
    return super.remindIn(this.intervalS, label);
  }

  /** What it looks like, and whether the sand is falling. */
  override getLong(): string {
    return this.reminders('span').length === 0 ? super.getLong() : `${super.getLong()} The sand is running.`;
  }
}
