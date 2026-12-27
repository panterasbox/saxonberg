/**
 * TimerController — `timer <span> [<label>] [with <timekeeper>]` starts one
 * (or, with nothing to time it by, sets you counting); bare `timer` says what
 * is running.
 */

import type { CommandContext } from '../../../../../api/command';
import { GrammarApi } from '../../../../../api/grammar';
import { MixinApi } from '../../../../../api/mixin';
import { Character } from '../../../../../lib/character/Character';
import { TimerControllerBase, type TimerModel } from './TimerControllerBase';

export default class TimerController extends TimerControllerBase {
  async execute(model: TimerModel, context: CommandContext): Promise<void> {
    const keepers = this.timekeepers(model, context, (it) => MixinApi.isTimer(it));
    const spanS = model.span;
    if (spanS === undefined) return this.sayRows(context, this.listed(keepers.flatMap((k) => [...k.timers()])));
    const named = model.timekeeper !== undefined;
    const keeper = keepers.find((k) => named || k.canTime(spanS));
    if (keeper !== undefined) {
      const set = keeper.startTimer(spanS, (model.label ?? '').trim());
      return this.sayRows(context, [{ reason: 'timer-set', facts: { ...this.labelled(set), span: GrammarApi.exactSpan(set.spanS) } }]);
    }
    const giver = context.commandGiver;
    if (named || !(giver instanceof Character)) return this.nothingToKeepTimeWith(context);
    const begun = await giver.countOff(spanS);
    if (!begun.ok) return this.refuse(context, { ok: false, reason: 'cannot-count-now' });
    if (begun.status !== 'completed-sync') context.note(begun.note);
    return this.sayRows(context, [{ reason: 'timer-counting', facts: {} }]);
  }
}
