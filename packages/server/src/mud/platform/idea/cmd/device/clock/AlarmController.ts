/**
 * AlarmController — `alarm <HH:MM> [<label>] [--every day] [with <timekeeper>]`
 * sets one, by the clock it is set on; bare `alarm` says what is set.
 */

import type { CommandContext } from '../../../../../api/command';
import type { ReasonLine } from '../../../../../lib/command/CommandController';
import type { Reminder } from '../../../../../lib/time/Reminding';
import { TimekeeperControllerBase, type TimekeeperModel } from './TimekeeperControllerBase';

interface AlarmModel extends TimekeeperModel {
  /** `HH:MM`. */
  time?: string;
  label?: string;
  /** `--every day`, the one word it takes. */
  every?: 'day';
}

export default class AlarmController extends TimekeeperControllerBase<AlarmModel> {
  async execute(model: AlarmModel, context: CommandContext): Promise<void> {
    const keepers = this.keepersOf('hour', model, context);
    const [keeper] = keepers;
    if (keeper === undefined) return this.nothingToKeepTimeWith(context);
    const typed = model.time;
    if (typed === undefined) {
      const set = keepers.flatMap((k) => [...k.reminders('hour')]);
      return this.sayRows(context, set.length === 0 ? [{ reason: 'alarms-none', facts: {} }] : set.map((a) => this.line(a)));
    }
    const asked = keeper.remindAt(typed, model.label ?? '', model.every !== undefined);
    if (!asked.ok) return this.refuse(context, asked);
    return this.sayRows(context, [this.line(asked.reminder)]);
  }

  private line(a: Reminder<'hour'>): ReasonLine {
    return {
      reason: 'alarm-set',
      facts: { at: a.at.format(), ...(a.daily ? { daily: 'yes' } : {}), ...(a.label === '' ? {} : { label: a.label }) },
    };
  }
}
