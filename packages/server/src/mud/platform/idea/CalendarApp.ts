/**
 * CalendarApp — the Calendar, on a person's line: their own dates, the public
 * calendars they follow, and what it reminds them of.
 *
 * It is the calendar (`CalendarMixin`), kept by the app on the person's record
 * while it is installed: uninstalled, it is forgotten. What came due while
 * they were not there to be told is told when they next can be.
 *
 * Another body of the same person (a shade, a wire body) runs its own
 * Calendar, which starts out following what this one follows and holds none
 * of its entries.
 */

import App from './App';
import { CalendarMixin } from '../../lib/calendar/Calendar';
import { ForkableMixin } from '../../lib/persistence/Forkable';
import { TemplatePaths } from '../../lib/paths';
import type { CommandContributions } from '../../api/command';
import type { Stuff } from '../../lib/stuff/Stuff';

export default class CalendarApp extends ForkableMixin(CalendarMixin(App)) {
  static readonly TEMPLATE_PATH = TemplatePaths.calendarApp;

  static commandContributions: CommandContributions = {
    self: ['platform/cmd/social/gathering/calendar.yaml'],
    peers: [],
    environment: [],
  };

  /** The person whose line it is on. */
  override calendarKeeper(): Stuff | null {
    return this.getHost();
  }

  override onRestored(): void {
    super.onRestored();
    this.rescheduleCalendarPing();
  }

  override onReached(): void {
    this.tellDueCalendarEntries();
  }
}
