/**
 * CalendarFollowController — `calendar follow <path>`: follow a public
 * calendar — an organization's, a program's or a body's — by the path
 * `--as` takes (front-page D9), or by its name (`calendar follow the
 * Compact`; owner, W5b).
 *
 * IO only: the base's one resolver names the holder (or finds none — the
 * path keeps no calendar anyone may follow), and the body's
 * `CalendarMixin` decides whether it is followed already.
 */

import type { CommandContext } from '../../../../../../api/command';
import { MixinApi } from '../../../../../../api/mixin';
import { Refusal } from '../../../../../../lib/errors';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';

export default class CalendarFollowController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    try {
      const giver = context.commandGiver;
      if (!MixinApi.isCalendarKeeping(giver)) throw new Refusal('no-calendar', {});
      const typed = (model.path ?? '').trim();
      // Bare `calendar follow` names nothing: the usage line, not a refusal of a path.
      if (typed.length === 0) throw new Refusal('calendar-follow-what', {});
      const defaults = await this.defaultFollows();
      const calendar = await this.followableNamed(context, typed, [...defaults, ...giver.calendarFollows(defaults)], this.nowMs());
      if (calendar === undefined) return;
      if (calendar === null) throw new Refusal('calendar-not-followable', {});
      const took = giver.followCalendar(calendar.path, defaults);
      return this.sayRows(context, [
        { reason: took ? 'calendar-followed' : 'calendar-already-followed', facts: { holder: calendar.name } },
      ]);
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
  }
}
