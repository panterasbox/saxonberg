/**
 * AlarmClock — a clock with a bell in it: a mechanical movement (`wind`,
 * `adjust`, drift) and one hour the bell is set for. It rings by its own
 * hands, so it is as right as it is kept.
 */

import Good from '../../lib/stuff/Good';
import { AlarmMixin, type AlarmEntry } from '../../lib/time/Alarm';
import { MechanicalMovementMixin } from '../../lib/time/MechanicalMovement';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';
import { AudibleMixin } from '../../lib/perception/Audible';
import type { Time } from '../../lib/time/Time';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Container } from '../../lib/spatial/Container';
import { GrammarApi } from '../../api/grammar';

const AlarmClockBase = ThermalMixin(
  MechanicalMovementMixin(
    DurableMixin(
      CraftedMixin(
        AudibleMixin(
          AlarmMixin(Good),
        ),
      ),
    ),
  ),
);

export default class AlarmClock extends AlarmClockBase {
  static fieldMeta: FieldMeta = {
    loudnessDb: { persistent: true, authorable: true },
  };

  /** How loud the bell is, dB at the clock: over a shout, so that it wakes a sleeper. */
  public loudnessDb = 95;

  /** What the dial has counted: the hour it was set to, and all it has run since, right or wrong. */
  override alarmClockS(): number {
    this.reconcileMainspring();
    return this.setTo * 60 + this.runSeconds + this.gainedSeconds;
  }

  /** At the pace it goes now; never, when the spring will run down first. */
  override gameSecondsUntil(dueS: number): number | null {
    const waitS = (dueS - this.alarmClockS()) / this.rateNow();
    return waitS > this.mainspringRemaining() ? null : waitS;
  }

  /** The bell, to whoever is in earshot of the clock. */
  override goOff(_entry: AlarmEntry): boolean {
    const name = this.getShortDescription();
    this.emit({ db: this.loudnessDb, character: 'bell', description: `${GrammarApi.articleFor(name)} ${name} clangs` });
    return true;
  }

  override wind(): void {
    super.wind();
    this.armAlarms();
  }

  override setTime(minutes: number): void {
    super.setTime(minutes);
    this.resetAlarms();
  }

  /** Set down somewhere, or back in the world after a restart: it waits for its hour again. */
  public onMoved(_from: (Stuff & Container) | null, _to: (Stuff & Container) | null): void {
    this.armAlarms();
  }

  /** One bell, one hour: setting it again moves the hand. */
  override setAlarm(at: Time, label: string, daily: boolean): AlarmEntry {
    for (const was of this.alarms()) this.cancelAlarm(was.at.format());
    return super.setAlarm(at, label, daily);
  }

  /** What it looks like, what the dial reads, and what the bell is set for. */
  override getLong(): string {
    const reading = this.currentReading();
    const [set] = this.alarms();
    return [
      super.getLong(),
      ...(reading === null ? [] : [`The dial reads ${reading.format()}.`]),
      ...(set === undefined ? [] : [`It is set for ${set.at.format()}.`]),
    ].join(' ');
  }
}
