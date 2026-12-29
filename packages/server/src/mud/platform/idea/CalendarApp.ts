/**
 * CalendarApp — the Calendar, on a person's line: their own dates, the public
 * calendars they follow, and what it reminds them of.
 *
 * It is the calendar (`CalendarMixin`), kept by the app on the person's record
 * while it is installed: uninstalled, it is forgotten. What came when nobody
 * could show it to them, away or with a dead phone, is on their phone's list
 * as a reminder they missed.
 *
 * Another body of the same person (a shade, a wire body) runs its own
 * Calendar, which starts out following what this one follows and holds none
 * of its entries.
 */

import App from './App';
import { CalendarMixin } from '../../lib/calendar/Calendar';
import { TemplatePaths } from '../../lib/paths';
import type { CommandContributions } from '../../api/command';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { CalendarEntry } from '../../lib/calendar/CalendarEntry';
import { MixinApi } from '../../api/mixin';

export default class CalendarApp extends CalendarMixin(App) {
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

  /** A calendar on a phone shows nothing where the line does not reach them. */
  override canShowCalendar(keeper: Stuff): boolean {
    return super.canShowCalendar(keeper) && MixinApi.isHasLine(keeper) && keeper.canBeShown();
  }

  /** It came and nobody could show it: it is on their list. */
  override missedCalendarEntry(entry: CalendarEntry): boolean {
    const at = entry.getWallTime()?.at;
    void this.notify('missed', { what: entry.getLabel(), ...(at ? { when: at } : {}) }).catch((err: unknown) =>
      console.error(`CalendarApp: a missed reminder was not kept (${this.getTemplatePath() ?? this.stuffId})`, err),
    );
    return true;
  }

  override onRestored(): void {
    super.onRestored();
    this.rescheduleCalendarPing();
  }

  override async onReached(): Promise<void> {
    this.tellDueCalendarEntries();
    await super.onReached();
  }
}
