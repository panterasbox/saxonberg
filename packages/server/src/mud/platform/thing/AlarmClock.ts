/**
 * AlarmClock — a clock with a bell in it: a mechanical movement (`wind`,
 * `adjust`, drift) and one hour the bell is set for. It rings by its own
 * hands, so it is as right as it is kept.
 */

import type { CommandContributions } from '../../api/command';
import Good from '../../lib/stuff/Good';
import { RemindingMixin, type AnyReminder, type ReminderKind } from '../../lib/time/Reminding';
import { MechanicalMovementMixin } from '../../lib/time/MechanicalMovement';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';
import { AudibleMixin } from '../../lib/perception/Audible';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Container } from '../../lib/spatial/Container';
import { GrammarApi } from '../../api/grammar';

const AlarmClockBase = ThermalMixin(
  RemindingMixin(
    MechanicalMovementMixin(
      DurableMixin(
        CraftedMixin(
          AudibleMixin(Good),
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

  /** What the dial has counted: the hour it was set to, and all it has run since, right or wrong. */
  override reminderClockS(): number {
    this.reconcileMainspring();
    return this.setTo * 60 + this.runSeconds + this.gainedSeconds;
  }

  /** At the pace it goes now; never, when the spring will run down first. */
  override gameSecondsUntil(dueS: number): number | null {
    const waitS = (dueS - this.reminderClockS()) / this.rateNow();
    return waitS > this.mainspringRemaining() ? null : waitS;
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
