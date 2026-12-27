/** AlarmCancelController — `alarm cancel <HH:MM|label>`, whichever clock in reach has it. */

import type { CommandContext } from '../../../../../api/command';
import { MixinApi } from '../../../../../api/mixin';
import { TimekeeperControllerBase, type TimekeeperModel } from './TimekeeperControllerBase';

interface AlarmCancelModel extends TimekeeperModel {
  which?: string;
}

export default class AlarmCancelController extends TimekeeperControllerBase<AlarmCancelModel> {
  async execute(model: AlarmCancelModel, context: CommandContext): Promise<void> {
    const keepers = this.timekeepers(model, context, (it) => MixinApi.isAlarm(it));
    if (keepers.length === 0) return this.nothingToKeepTimeWith(context);
    const which = (model.which ?? '').trim();
    for (const keeper of keepers) {
      const gone = which === '' ? null : keeper.cancelAlarm(which);
      if (gone !== null) return this.sayRows(context, [{ reason: 'alarm-cancelled', facts: { at: gone.at.format() } }]);
    }
    if (which === '' || keepers.every((k) => k.alarms().length === 0 && !/^\d/.test(which))) {
      return this.sayRows(context, [{ reason: 'alarms-none', facts: {} }]);
    }
    return this.refuse(context, { ok: false, reason: 'no-such-alarm', facts: { which } });
  }
}
