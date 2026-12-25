/**
 * CalendarController — `calendar [--as <holder>]`: read a calendar
 * (clinical-medicine D12; front-page-sources W8 C3; one-clock W6).
 *
 * Your own by default, and then it leads with ⭐ **the day ahead** — the
 * phone's clock app (one-clock D4): the world's time and date, the next
 * sunrise or sunset where you stand, the hours of the business you stand
 * in, then your entries — every span in REAL time, the one place the game
 * speaks it. Game entries are a clinician's dated reminders, wall entries
 * the ones you added; overdue first. ⭐ The calendars you follow lead your
 * entries (front-page D11) — each one's coming entries, read from its
 * holder now and marked by whose — and one closing line names them. With
 * `--as`, an organization's or a program's calendar, as it always was, or a
 * body's: its elections' dates (front-page D8).
 *
 * IO only: the sky (`CelestialApi`), the house (`openingChangeAfter`) and
 * the entry (`realSecondsUntil`) decide; this picks the rows and words
 * each span through `GrammarApi.aboutSpan`. The holidays (culture-language
 * D6) are the culture catalogue's answer, counted in GAME days (G13) — the
 * one span on the card that is not real time.
 */

import type { CommandContext } from '../../../../../../api/command';
import { CelestialApi } from '../../../../../../api/celestial';
import { CultureApi } from '../../../../../../api/culture';
import { EmploymentApi } from '../../../../../../api/employment';
import { GrammarApi } from '../../../../../../api/grammar';
import { Mml } from '../../../../../../api/mml';
import { WorldClockApi } from '../../../../../../api/worldclock';
import { Refusal } from '../../../../../../lib/errors';
import { Quantity } from '../../../../../../lib/quantity';
import { DefaultCalendar } from '../../../../../../lib/time/DefaultCalendar';
import type { ReasonLine } from '../../../../../../lib/command/CommandController';
import type { CalendarKeeping } from '../../../../../../lib/calendar/Calendar';
import type { BodyCalendar } from '../../../../../../api/floor';
import { PACIFIC_ZONE } from '../../../../../../lib/update/BuildVersion';
import type { Container } from '../../../../../../lib/spatial/Container';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';
import { FollowedCalendars, type FollowedCalendar } from '../../../../../../lib/calendar/FollowedCalendars';

export default class CalendarController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    try {
      const holder = await this.holderOf(model, context);
      if (holder.kind === 'own') return await this.dayAhead(holder.body, context);
      if (holder.kind === 'body') return await this.bodyCalendar(holder.calendar, context);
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
    lines.push(...(await this.holidayLines(nowS)));
    const entries = body.getCalendar().inReadingOrder(nowMs, nowS);
    const followed = new FollowedCalendars(await this.followedCalendars(body, nowMs));
    const coming = followed.coming(nowMs);
    if (entries.length === 0 && coming.length === 0) {
      lines.push({ reason: 'calendar-empty', facts: {} });
    } else {
      lines.push({ reason: 'calendar-entries', facts: {} });
      for (const line of coming) {
        lines.push({
          reason: 'calendar-entry-in',
          facts: {
            line: Mml.compose`${line.when}: ${line.label}`,
            ...(line.whose !== null ? { whose: line.whose } : {}),
            span: GrammarApi.aboutSpan(line.inS),
          },
        });
      }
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
    if (!followed.isEmpty()) lines.push({ reason: 'calendar-follows', facts: { names: followed.names().join(', ') } });
    return this.sayRows(context, lines);
  }

  /**
   * ⭐ The calendars this body follows (front-page D9), each read from its
   * holder now — a follow whose holder keeps no calendar any more is
   * skipped, never named.
   */
  private async followedCalendars(body: Stuff & CalendarKeeping, nowMs: number): Promise<FollowedCalendar[]> {
    const out: FollowedCalendar[] = [];
    for (const path of body.calendarFollows(await this.defaultFollows())) {
      const calendar = await this.followable(path, nowMs);
      if (calendar !== null) out.push(calendar);
    }
    return out;
  }

  /**
   * ⭐ A body's calendar (front-page D8): its seats' elections — a dated
   * row while a vote is open, an undated one while nominations are — told
   * in the fallback zone, the zone named once.
   */
  private async bodyCalendar(calendar: BodyCalendar, context: CommandContext): Promise<void> {
    if (calendar.rows.length === 0) return this.tell(context, `Nothing on ${Mml.escape(calendar.name)}'s calendar.`);
    const lines: ReasonLine[] = [{ reason: 'calendar-holder-head', facts: { holder: GrammarApi.cap(calendar.name) } }];
    for (const row of calendar.rows) {
      if (row.phase === 'vote' && row.openedAtMs !== undefined && row.closesAtMs !== undefined) {
        lines.push({
          reason: 'calendar-body-vote',
          facts: { seat: row.label, opened: this.dayAndTime(row.openedAtMs), closes: this.dayAndTime(row.closesAtMs), zone: PACIFIC_ZONE },
        });
      } else {
        lines.push({ reason: 'calendar-body-nominations', facts: { seat: row.label } });
      }
    }
    return this.sayRows(context, lines);
  }

  /** *Tue 2027-01-12 18:00* — the entry form without its zone, which the row names once. */
  private dayAndTime(atMs: number): string {
    const words = Mml.whenWords(atMs, 'entry', PACIFIC_ZONE);
    const zone = ` ${PACIFIC_ZONE}`;
    if (!words.endsWith(zone)) throw new Error(`CalendarController: the entry form no longer ends in its zone (${words})`);
    return words.slice(0, -zone.length);
  }

  /**
   * The next sunrise or sunset where you stand — the sky decides which
   * (`CelestialApi.nextSunChange`) — or none on a polar day or night.
   */
  private async sunLine(here: Stuff & Container, now: Quantity<'s'>): Promise<ReasonLine | null> {
    const next = await CelestialApi.nextSunChange(here, now);
    if (!next) return null;
    const span = GrammarApi.aboutSpan(WorldClockApi.toRealSeconds(next.inS));
    return { reason: next.which === 'sunset' ? 'calendar-sunset' : 'calendar-sunrise', facts: { span } };
  }

  /**
   * ⭐ Today's holidays, a line each; else the next day that has any, a
   * line each — or nothing when no culture keeps one (D6, G13).
   */
  private async holidayLines(nowS: number): Promise<ReasonLine[]> {
    const { today, next, inDays } = await CultureApi.cultures().nextHoliday(nowS);
    if (today.length > 0) {
      return today.map((h) => ({ reason: 'calendar-holiday-today', facts: { holiday: h.label() } }));
    }
    return next.map((h) => ({
      reason: 'calendar-holiday-next',
      facts: { holiday: h.label(), day: h.day, month: h.month, days: inDays },
    }));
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
