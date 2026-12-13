/**
 * CalendarController — `calendar [--as <holder>]`: read a calendar
 * (clinical-medicine D12; front-page-sources W8 C3; one-clock W6).
 *
 * Your own by default, and then it leads with ⭐ **the day ahead** — the
 * phone's clock app (one-clock D4): the world's time and date, the next
 * sunrise or sunset where you stand, the hours of the business you stand
 * in, then your entries — every span in REAL time, the one place the game
 * speaks it. Game entries are a clinician's dated reminders, wall entries
 * the ones you added; overdue first. With `--as`, an organization's or a
 * program's calendar, as it always was.
 *
 * IO only: the sky (`CelestialApi`), the house (`openingChangeAfter`) and
 * the entry (`realSecondsUntil`) decide; this picks the rows and words
 * each span through `GrammarApi.aboutSpan`.
 */

import type { CommandContext } from '../../../../../../api/command';
import { CelestialApi } from '../../../../../../api/celestial';
import { EmploymentApi } from '../../../../../../api/employment';
import { GrammarApi } from '../../../../../../api/grammar';
import { Mml } from '../../../../../../api/mml';
import { WorldClockApi } from '../../../../../../api/worldclock';
import { Refusal } from '../../../../../../lib/errors';
import { Quantity } from '../../../../../../lib/quantity';
import { DefaultCalendar } from '../../../../../../lib/time/DefaultCalendar';
import type { ReasonLine } from '../../../../../../lib/command/CommandController';
import type { CalendarKeeping } from '../../../../../../lib/calendar/Calendar';
import type { Container } from '../../../../../../lib/spatial/Container';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';

export default class CalendarController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    try {
      const holder = this.holderOf(model, context);
      if (holder.kind === 'own') return await this.dayAhead(holder.body, context);
      const agenda = await this.calendarOf(holder);
      const nowMs = this.nowMs();
      const nowS = this.nowS();
      const entries = agenda.inReadingOrder(nowMs, nowS);
      if (entries.length === 0) return this.tell(context, `Nothing on ${this.whose(holder)}.`);
      const lines = entries.map((e) => this.entryLine(e, nowMs, nowS));
      return this.tell(context, `${this.whose(holder)}:\n${lines.join('\n')}`);
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
  }

  /** ⭐ Your own calendar, led by the day ahead (one-clock D4). */
  private async dayAhead(body: Stuff & CalendarKeeping, context: CommandContext): Promise<void> {
    const nowMs = this.nowMs();
    const nowS = this.nowS();
    const now = Quantity.of(nowS, 's');
    const cal = DefaultCalendar.singleton();
    const lines: ReasonLine[] = [
      {
        reason: 'calendar-now',
        facts: {
          time: cal.formatDate(now, '{hh}:{mm}'),
          date: cal.formatDate(now, '{weekday} the {dayOrdinal} of {month}'),
        },
      },
    ];
    const here = context.location;
    if (here) {
      const sun = await this.sunLine(here, now);
      if (sun) lines.push(sun);
      const place = await this.placeLine(here, now);
      if (place) lines.push(place);
    }
    const entries = body.getCalendar().inReadingOrder(nowMs, nowS);
    if (entries.length === 0) {
      lines.push({ reason: 'calendar-empty', facts: {} });
    } else {
      lines.push({ reason: 'calendar-entries', facts: {} });
      for (const entry of entries) {
        const real = entry.realSecondsUntil(nowMs, nowS);
        lines.push({
          reason: 'calendar-entry-in',
          facts: {
            line: Mml.fromMarkup(this.entryLine(entry, nowMs, nowS)),
            ...(real !== null ? { span: GrammarApi.aboutSpan(real) } : {}),
          },
        });
      }
    }
    return this.sayRows(context, lines);
  }

  /**
   * The next sunrise or sunset where you stand — whichever the sky says
   * comes next — or none on a polar day or night (the sky answers a time
   * not after now when neither comes).
   */
  private async sunLine(here: Stuff & Container, now: Quantity<'s'>): Promise<ReasonLine | null> {
    const day = await CelestialApi.isDayAt(here, now);
    const next = day ? await CelestialApi.nextSunset(here, now) : await CelestialApi.nextSunrise(here, now);
    if (!next.greaterThan(now)) return null;
    const span = GrammarApi.aboutSpan(WorldClockApi.toRealSeconds(next.subtract(now).rawValue()));
    return { reason: 'calendar-sun', facts: { which: day ? 'Sunset' : 'Sunrise', span } };
  }

  /**
   * The hours of the business you stand in, as its next change — or none
   * when no business keeps this place or it authored no hours.
   */
  private async placeLine(here: Stuff & Container, now: Quantity<'s'>): Promise<ReasonLine | null> {
    const house = EmploymentApi.businessAt(here.getTemplatePath() ?? '');
    if (!house) return null;
    const change = house.openingChangeAfter(now.rawValue(), await CelestialApi.currentSeason(here, now));
    if (!change) return null;
    const place = GrammarApi.cap(house.getPresentation());
    if (change.kind === 'always') return { reason: 'calendar-place-always', facts: { place } };
    const span = GrammarApi.aboutSpan(WorldClockApi.toRealSeconds(change.inS));
    return { reason: change.kind === 'closes' ? 'calendar-place-closes' : 'calendar-place-opens', facts: { place, span } };
  }
}
