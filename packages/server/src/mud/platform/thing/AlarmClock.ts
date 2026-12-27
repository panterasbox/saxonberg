/**
 * AlarmClock — a clock with a bell in it: it keeps its own time
 * (`ClockDrifting`), runs down until it is wound (`Windable`), and has one hour
 * the bell is set for. It rings by its own hands, so it is as right as it is
 * kept.
 */

import type { CommandContributions } from '../../api/command';
import Good from '../../lib/stuff/Good';
import { RemindingMixin, type AnyReminder, type ReminderKind } from '../../lib/time/Reminding';
import { ClockDriftingMixin } from '../../lib/time/ClockDrifting';
import { WindableMixin } from '../../lib/time/Windable';
import { ReservedMixin } from '../../lib/reserve/Reserved';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';
import { AudibleMixin } from '../../lib/perception/Audible';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Container } from '../../lib/spatial/Container';
import { GrammarApi } from '../../api/grammar';

const AlarmClockBase = WindableMixin(
  ThermalMixin(
    ReservedMixin(
      RemindingMixin(
        DurableMixin(
          CraftedMixin(
            ClockDriftingMixin(
              AudibleMixin(Good),
            ),
          ),
        ),
      ),
    ),
  ),
);

export default class AlarmClock extends AlarmClockBase {
  static commandContributions: CommandContributions = {
    self: [],
    inventory: ['platform/cmd/device/clock/alarm.yaml'],
    environment: ['platform/cmd/device/clock/alarm.yaml'],
    peers: [],
  };

  static fieldMeta: FieldMeta = {
    loudnessDb: { persistent: true, authorable: true },
  };

  /** How loud the bell is, dB at the clock: over a shout, so that it wakes a sleeper. */
  public loudnessDb = 95;

  /** An hour its bell is set for; it counts nothing down. */
  override canKeep(kind: ReminderKind): boolean {
    return kind === 'hour';
  }

  /** One bell, one hour: setting it again moves the hand. */
  override keepsOnlyOne(): boolean {
    return true;
  }

  /** What its own dial has counted. */
  override reminderClockS(): number {
    return this.dialS();
  }

  /** At the pace it goes now; never, when it will have run down first. */
  override gameSecondsUntil(dueS: number): number | null {
    const waitS = (dueS - this.reminderClockS()) / this.rateNow();
    return waitS > this.runLeftS() ? null : waitS;
  }

  /** The bell, to whoever is in earshot of the clock. */
  override goOff(_reminder: AnyReminder): boolean {
    const name = this.getShortDescription();
    this.emit({ db: this.loudnessDb, character: 'bell', description: `${GrammarApi.articleFor(name)} ${name} clangs` });
    return true;
  }

  override wind(): void {
    super.wind();
    this.settleReminders();
  }

  override setTime(minutes: number): void {
    super.setTime(minutes);
    this.resetHours();
  }

  /** Set down somewhere, or back in the world after a restart: it waits for its hour again. */
  public onMoved(_from: (Stuff & Container) | null, _to: (Stuff & Container) | null): void {
    this.settleReminders();
  }

  /** What it looks like, what the dial reads, and what the bell is set for. */
  override getLong(): string {
    const [set] = this.reminders('hour');
    return set === undefined ? super.getLong() : `${super.getLong()} It is set for ${set.at.format()}.`;
  }
}
