/** TimerCancelController — `timer cancel [<label>]`: that one, or with no label the one nearest its end. */

import type { CommandContext } from '../../../../../api/command';
import { GrammarApi } from '../../../../../api/grammar';
import { MixinApi } from '../../../../../api/mixin';
import { TimerControllerBase, type TimerModel } from './TimerControllerBase';

export default class TimerCancelController extends TimerControllerBase {
  async execute(model: TimerModel, context: CommandContext): Promise<void> {
    const keepers = this.timekeepers(model, context, (it) => MixinApi.isTimer(it));
    const running = keepers.flatMap((k) => [...k.timers()]);
    const label = (model.label ?? '').trim();
    const which = label === '' ? running[0] : running.find((t) => t.label === label);
    if (which === undefined) return this.sayRows(context, this.listed(running));
    keepers.find((k) => k.cancelTimer(which.label) !== null);
    return this.sayRows(context, [{ reason: 'timer-cancelled', facts: { what: which.label || GrammarApi.exactSpan(which.spanS) } }]);
  }
}
