/**
 * CalendarUnfollowController — `calendar unfollow <path>`: stop following a
 * public calendar, a default included — which then stays unfollowed
 * (front-page D9).
 *
 * IO only: the base's resolver names the holder; your own
 * calendar decides whether it was followed. A follow whose holder
 * keeps no calendar any more can still be dropped — it is named by its path.
 */

import type { CommandContext } from '../../../../../../api/command';
import { Refusal } from '../../../../../../lib/errors';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';

export default class CalendarUnfollowController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    try {
      const own = this.ownCalendar(context);
      const typed = (model.path ?? '').trim();
      const defaults = await this.defaultFollows();
      const follows = own.calendarFollows(defaults);
      const calendar = typed.length > 0 ? await this.followableNamed(context, typed, [...defaults, ...follows], this.nowMs()) : null;
      if (calendar === undefined) return;
      // A path you follow whose holder keeps no calendar now is still yours to drop.
      const path = calendar?.path ?? (typed.startsWith('/') ? this.pathOf(typed) : '');
      if (calendar === null && !follows.includes(path)) {
        throw new Refusal('calendar-not-followable', {});
      }
      const holder = calendar?.name ?? path;
      const dropped = own.unfollowCalendar(path, defaults);
      return this.sayRows(context, [{ reason: dropped ? 'calendar-unfollowed' : 'calendar-not-following', facts: { holder } }]);
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
  }
}
