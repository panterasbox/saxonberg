/** CalendarSnoozeController — `calendar snooze [<span>]`: the last reminder on your own calendar, again in a while. */

import type { CommandContext } from '../../../../../../api/command';
import { GrammarApi } from '../../../../../../api/grammar';
import { MixinApi } from '../../../../../../api/mixin';
import { Refusal } from '../../../../../../lib/errors';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';

export default class CalendarSnoozeController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    try {
      const giver = context.commandGiver;
      if (!MixinApi.isCalendarKeeping(giver)) throw new Refusal('no-calendar', {});
      const spanS = model.span ?? 0;
      giver.snoozeReminder(spanS);
      return this.sayRows(context, [{ reason: 'calendar-snoozed', facts: { span: GrammarApi.exactSpan(spanS) } }]);
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
  }
}
