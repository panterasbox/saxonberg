/**
 * AlarmController — `alarm <HH:MM> [<label>] [--every day] [with <timekeeper>]`
 * sets one, by the clock it is set on; bare `alarm` says what is set.
 */

import type { CommandContext } from '../../../../../api/command';
import { MixinApi } from '../../../../../api/mixin';
import type { ReasonLine } from '../../../../../lib/command/CommandController';
import type { AlarmEntry } from '../../../../../lib/time/Alarm';
import { Time } from '../../../../../lib/time/Time';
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
    const keepers = this.timekeepers(model, context, (it) => MixinApi.isAlarm(it));
    const [keeper] = keepers;
    if (keeper === undefined) return this.nothingToKeepTimeWith(context);
    const typed = model.time;
    if (typed === undefined) {
      const set = keepers.flatMap((k) => [...k.alarms()]);
      return this.sayRows(context, set.length === 0 ? [{ reason: 'alarms-none', facts: {} }] : set.map((a) => this.line(a)));
    }
    let at: Time;
    try {
      at = Time.parse(typed);
    } catch {
      // Not an hour: the row says how one is written.
      return this.refuse(context, { ok: false, reason: 'bad-time', facts: { value: typed } });
    }
    return this.sayRows(context, [this.line(keeper.setAlarm(at, (model.label ?? '').trim(), model.every !== undefined))]);
  }

  private line(a: AlarmEntry): ReasonLine {
    return {
      reason: 'alarm-set',
      facts: { at: a.at.format(), ...(a.daily ? { daily: 'yes' } : {}), ...(a.label === '' ? {} : { label: a.label }) },
    };
  }
}
