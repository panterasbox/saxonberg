/**
 * CalendarDeleteController — `calendar delete <id> [--as <holder>]`: take
 * an entry off a calendar (front-page-sources W8 C3). IO only: the holder
 * refuses an id it does not have (`calendar-no-such-entry`) and decides
 * who may write.
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { Refusal } from '../../../../../../lib/errors';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';

export default class CalendarDeleteController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    const id = (model.id ?? '').trim();
    try {
      const holder = await this.holderOf(model, context);
      await this.amend(holder, { kind: 'remove', id });
      return this.tell(context, `Removed [${Mml.escape(id)}] from ${this.whose(holder)}.`);
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
  }
}
