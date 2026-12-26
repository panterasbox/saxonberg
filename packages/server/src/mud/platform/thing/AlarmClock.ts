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
import { Time } from '../../lib/time/Time';

const AlarmClockBase = ThermalMixin(
  MechanicalMovementMixin(
    DurableMixin(
      CraftedMixin(
        AlarmMixin(Good),
      ),
    ),
  ),
);

export default class AlarmClock extends AlarmClockBase {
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
