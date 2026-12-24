/**
 * CalendarAddController — `calendar add <date> [<time>] <what> [--zone
 * <iana>] [--every week] [--as <holder>]`: a wall-clock entry
 * (front-page-sources W8 C3).
 *
 * IO only: the words go to the holder unread and its `Agenda` judges them
 * — a bad date, time or zone, a time with no zone, no label — each refused
 * by its own row. Game-clock entries are code-written (medicine); there is
 * no game-date parser.
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { Refusal } from '../../../../../../lib/errors';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';

export default class CalendarAddController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    try {
      const holder = await this.holderOf(model, context);
      const agenda = await this.amend(holder, {
        kind: 'add',
        words: {
          date: model.date ?? '',
          words: model.words ?? '',
          ...(model.zone !== undefined ? { zone: model.zone } : {}),
          ...(model.every !== undefined ? { every: model.every } : {}),
          source: 'calendar',
        },
      });
      // The Agenda appends: the new entry is the last.
      const entry = agenda.getEntries().at(-1);
      if (!entry) return;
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
}
