/**
 * CalendarAddController — `calendar add <date> [<time>] <what> [--zone
 * <iana>] [--every week] [--remind <span>] [--as <holder>]`: a wall-clock entry
 * (front-page-sources W8 C3).
 *
 * IO only: the words go to the holder unread and its `Agenda` judges them
 * — a bad date, time or zone, a time with no zone, no label — each refused
 * by its own row. Game-clock entries are code-written (medicine); there is
 * no game-date parser.
 */

import type { CommandContext } from '../../../../../../api/command';
import { GrammarApi } from '../../../../../../api/grammar';
import { Mml } from '../../../../../../api/mml';
import type { CalendarEntry } from '../../../../../../lib/calendar/CalendarEntry';
import type { ReasonLine } from '../../../../../../lib/command/CommandController';
import { Refusal } from '../../../../../../lib/errors';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';

export default class CalendarAddController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    try {
      const holder = await this.holderOf(model, context);
      if (model.remind !== undefined && holder.kind !== 'own') throw new Refusal('calendar-reminds-its-keeper', {});
      const agenda = await this.amend(holder, {
        kind: 'add',
        words: {
          date: model.date ?? '',
          words: model.words ?? '',
          ...(model.zone !== undefined ? { zone: model.zone } : {}),
          ...(model.every !== undefined ? { every: model.every } : {}),
          ...(model.remind !== undefined ? { remindS: model.remind } : {}),
          source: 'calendar',
        },
      });
      // The Agenda appends: the new entry is the last.
      const entry = agenda.getEntries().at(-1);
      if (!entry) return;
      const reminder = this.reminderLine(entry);
      if (reminder !== null) return this.sayRows(context, [reminder]);
      return this.tell(
        context,
        `Added to ${this.whose(holder)}: ${Mml.escape(entry.wallInWords())}: ` +
          `${Mml.escape(entry.getLabel())} [${Mml.escape(entry.getId())}]`,
      );
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
  }

  /** *Added: The show, Saturday the 2nd of January at 10:00 — reminder 30 minutes before.* */
  private reminderLine(entry: CalendarEntry): ReasonLine | null {
    const aheadS = entry.getReminderS();
    const when = entry.getWallTime();
    if (aheadS === null || when === null) return null;
    return {
      reason: 'calendar-reminder-added',
      facts: {
        label: entry.getLabel(),
        day: when.dayInWords(),
        ...(when.isTimed() ? { time: when.at } : {}),
        span: GrammarApi.exactSpan(aheadS),
      },
    };
  }
}
