/**
 * CalendarControllerBase — what the `calendar` controllers share
 * (front-page-sources W8 C3): the one calendar, held by anything.
 *
 * ⭐ Controllers are IO. Each binds its line, calls ONE holder's seam and
 * renders the answer — a refusal passed on to its reason row unworded.
 * Whose calendar it is comes from `--as`, by path:
 *   - none — your own (the Calendar on your line, `CalendarMixin`);
 *   - `/platform/programs/<name>` — a program's (`StreamApi`; the pen);
 *   - a body's path — its elections' dates (`FloorApi.calendarOf`; derived,
 *     so nobody writes it — front-page D8);
 *   - any other path — a publishing organization's (`PressApi`; a
 *     publishing position, the `press post --as` rule).
 * The path names the holder; the holder's own logic decides who may write.
 * The same resolver names what `calendar follow` follows (front-page D9).
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { MessageApi } from '../../../../../../api/message';
import { MixinApi } from '../../../../../../api/mixin';
import { Mml } from '../../../../../../api/mml';
import { PressApi } from '../../../../../../api/press';
import { StreamApi } from '../../../../../../api/stream';
import { AppApi } from '../../../../../../api/app';
import { FloorApi, type BodyCalendar } from '../../../../../../api/floor';
import { GrammarApi, type NameEntry } from '../../../../../../api/grammar';
import { WorldClockApi } from '../../../../../../api/worldclock';
import { Refusal } from '../../../../../../lib/errors';
import { AppSettingKeys } from '../../../../../../lib/config/AppSettings';
import { PACIFIC_ZONE } from '../../../../../../lib/update/BuildVersion';
import { Quantity } from '../../../../../../lib/quantity';
import { DefaultCalendar } from '../../../../../../lib/time/DefaultCalendar';
import { PROGRAMS_BRANCH } from '../../../../../../lib/livestream/Program';
import type { Agenda, CalendarChange } from '../../../../../../lib/calendar/Agenda';
import type { CalendarEntry, CalendarRepeat } from '../../../../../../lib/calendar/CalendarEntry';
import type { CalendarKeeping } from '../../../../../../lib/calendar/Calendar';
import type { FollowedCalendar, FollowedEntry } from '../../../../../../lib/calendar/FollowedCalendars';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';

export interface CalendarModel extends CommandModel {
  /** `--as <path>` — whose calendar; absent for your own. */
  as?: string;
  /** `calendar add`'s date, `YYYY-MM-DD`. */
  date?: string;
  /** `calendar add`'s rest: an optional leading `HH:MM`, then the label. */
  words?: string;
  zone?: string;
  every?: CalendarRepeat;
  /** `calendar add --remind`: how long before it, real seconds. */
  remind?: number;
  /** `calendar snooze`: for how long, real seconds. */
  span?: number;
  /** `calendar delete`'s entry id. */
  id?: string;
  /** `calendar follow` / `unfollow`'s holder, by path or by name. */
  path?: string;
}

/** Whose calendar a line names. */
export type CalendarHolder =
  | { kind: 'own'; calendar: Stuff & CalendarKeeping }
  | { kind: 'program'; name: string; path: string }
  | { kind: 'organization'; path: string }
  | { kind: 'body'; path: string; calendar: BodyCalendar };

const TOPIC = 'act.deed';

export abstract class CalendarControllerBase extends CommandController<CalendarModel> {
  /**
   * The holder `--as` names, or your own calendar; throws `no-calendar`
   * when you name none and keep none.
   */
  protected async holderOf(model: CalendarModel, context: CommandContext): Promise<CalendarHolder> {
    const as = this.pathOf(model.as);
    if (as.length > 0) return this.holderAt(as);
    return { kind: 'own', calendar: this.ownCalendar(context) };
  }

  /** The giver's own: whatever app on their line keeps one; throws `no-calendar` when none does. */
  protected ownCalendar(context: CommandContext): Stuff & CalendarKeeping {
    const giver = context.commandGiver;
    const own = MixinApi.isAetherHost(giver) ? giver.getHostedApp((a) => MixinApi.isCalendarKeeping(a)) : null;
    if (own === null) throw new Refusal('no-calendar', {});
    return own;
  }

  /** A typed path, without its trailing slashes. */
  protected pathOf(typed: string | undefined): string {
    return (typed ?? '').trim().replace(/\/+$/, '');
  }

  /**
   * ⭐ The public calendar at `path`: a program's by its branch, a body's
   * when the floor keeps one there, else an organization's (whose own read
   * refuses a path that publishes nothing).
   */
  protected async holderAt(path: string): Promise<CalendarHolder> {
    if (path.startsWith(`${PROGRAMS_BRANCH}/`)) {
      return { kind: 'program', name: path.slice(PROGRAMS_BRANCH.length + 1), path };
    }
    const body = await FloorApi.calendarOf(path);
    if (!(body instanceof Refusal)) return { kind: 'body', path, calendar: body };
    return { kind: 'organization', path };
  }

  /**
   * ⭐ The calendars everyone follows unless they unfollow one (front-page
   * D9) — the ones *Coming up* reads: the default body's (the Compact's),
   * the front page's publishers' (`press.frontPage`) and the featured
   * broadcast's (`stream.featuredProgram`), in that order. Read at every
   * read, so a newly stocked one is followed at once.
   */
  protected async defaultFollows(): Promise<string[]> {
    const out: string[] = [];
    const body = await FloorApi.calendarOf();
    if (!(body instanceof Refusal)) out.push(body.path);
    for (const entry of AppApi.setting(AppSettingKeys.pressFrontPage).split(',')) {
      const path = this.pathOf(entry);
      if (path.length > 0) out.push(path);
    }
    const featured = AppApi.setting(AppSettingKeys.streamFeaturedProgram).trim().toLowerCase();
    if (featured.length > 0) out.push(`${PROGRAMS_BRANCH}/${featured}`);
    return out;
  }

  /**
   * ⭐ A followable calendar, read now (front-page D11): its holder's name
   * and its coming dated entries — or null when nothing at `path` keeps a
   * calendar anyone may follow. Nothing is copied: each read asks the
   * holder. A body's open vote is one entry, *<seat> — the vote closes*.
   */
  protected async followable(path: string, nowMs: number): Promise<FollowedCalendar | null> {
    const holder = await this.holderAt(path);
    if (holder.kind === 'own') return null;
    if (holder.kind === 'body') {
      const entries: FollowedEntry[] = [];
      for (const row of holder.calendar.rows) {
        if (row.closesAtMs === undefined || row.entry === undefined) continue;
        entries.push({
          label: row.entry,
          startMs: row.closesAtMs,
          when: Mml.when(row.closesAtMs, 'entry'),
        });
      }
      return { path, name: holder.calendar.name, entries };
    }
    let agenda: Agenda;
    let name: string;
    let title: string | undefined;
    if (holder.kind === 'program') {
      const listing = await StreamApi.programListing(holder.name);
      const read = listing !== null ? await StreamApi.programCalendar(holder.name) : null;
      if (listing === null || read === null) return null;
      agenda = read;
      // A title is said mid-sentence: *the weekly broadcast from the Acting PM*.
      title = listing.title;
      name = listing.title.replace(/^The /, 'the ');
    } else {
      try {
        ({ agenda, name } = await PressApi.calendarOf(holder.path));
      } catch (err) {
        if (err instanceof Refusal) return null;
        throw err;
      }
    }
    const entries = agenda.upcoming(nowMs).map((o): FollowedEntry => {
      const zone = agenda.find(o.id)?.getWallTime()?.zone || PACIFIC_ZONE;
      return {
        label: o.label,
        startMs: o.startMs,
        when: o.atMs !== undefined ? Mml.when(o.atMs, 'entry', Mml.whenWords(o.atMs, 'entry', zone)) : Mml.text(o.on),
      };
    });
    return title === undefined ? { path, name, entries } : { path, name, title, entries };
  }

  /**
   * ⭐ What `calendar follow` / `unfollow` names (owner, front-page W5b): a
   * path, as `--as` takes it, or a calendar's NAME — *the Compact* (a body's
   * `calendarName`), a program's title, an organization's masthead. One
   * rule, not two: a name only picks a PATH, by the platform's naming rule
   * (`GrammarApi.nameAmong` — a leading article dropped, case ignored, every
   * word answered), and the path's holder is read by {@link followable}
   * exactly as a typed path is. A name is matched among the calendars the
   * reader already sees named — the defaults and what they follow
   * (`candidates`) — so the read costs one keyed read per follow, never a
   * search of every publisher. Null when nothing matches (the caller's
   * shipped refusal); a tie is asked through {@link named}, and `undefined`
   * means the line is already answered (the prompt was cancelled).
   */
  protected async followableNamed(
    context: CommandContext,
    typed: string,
    candidates: readonly string[],
    nowMs: number,
  ): Promise<FollowedCalendar | null | undefined> {
    const words = typed.trim();
    if (words.startsWith('/')) return this.followable(this.pathOf(words), nowMs);
    const entries: Array<NameEntry<FollowedCalendar>> = [];
    for (const path of new Set(candidates)) {
      const calendar = await this.followable(path, nowMs);
      if (calendar === null) continue;
      const names = [calendar.name, ...(calendar.title !== undefined ? [calendar.title] : [])];
      entries.push({
        value: calendar,
        keywords: names.map((n) => GrammarApi.withoutArticle(n).toLowerCase()),
        title: calendar.name,
      });
    }
    const answer = GrammarApi.nameAmong(words, entries);
    if (answer.kind === 'none') return null;
    return (await this.named(context, answer, 'calendar', words)) ?? undefined;
  }

  /** The holder's calendar as it stands; throws its refusal. */
  protected async calendarOf(holder: Exclude<CalendarHolder, { kind: 'body' }>): Promise<Agenda> {
    if (holder.kind === 'own') return holder.calendar.getCalendar();
    if (holder.kind === 'organization') return (await PressApi.calendarOf(holder.path)).agenda;
    const agenda = await StreamApi.programCalendar(holder.name);
    if (!agenda) throw new Refusal('no-such-program', { name: holder.name });
    return agenda;
  }

  /**
   * ⭐ One change to the holder's calendar, through the holder's own seam —
   * your own calendar's, the publisher's `PressApi`, the program's
   * `StreamApi` — each deciding who may; answers the calendar as it now
   * stands, or throws the holder's refusal.
   */
  protected async amend(holder: CalendarHolder, change: CalendarChange): Promise<Agenda> {
    if (holder.kind === 'own') return holder.calendar.amendCalendar(change);
    // ⭐ A body's calendar is its elections' (front-page D8): nobody writes it.
    if (holder.kind === 'body') throw new Refusal('calendar-derived', { holder: GrammarApi.cap(holder.calendar.name) });
    if (holder.kind === 'organization') return PressApi.amendCalendar(holder.path, change);
    const answer = await StreamApi.amendProgram(holder.name, { calendar: change });
    if (!answer.ok) throw new Refusal(answer.reason, answer.facts);
    return answer.program.getCalendar();
  }

  /** Whose calendar, in words. */
  protected whose(holder: CalendarHolder): string {
    if (holder.kind === 'own') return 'your calendar';
    if (holder.kind === 'body') return `${holder.calendar.name}'s calendar`;
    return `${holder.path}'s calendar`;
  }

  /**
   * One entry as a line: a game entry on the world's calendar
   * (`DefaultCalendar.formatDate`, never a raw second count), a wall entry
   * in its own zone; its id in brackets, so `calendar delete` can name it.
   */
  protected entryLine(entry: CalendarEntry, nowMs: number, nowS: number): string {
    const label = Mml.escape(entry.getLabel());
    const id = Mml.escape(entry.getId());
    const when = entry.getWhenGameS();
    if (when !== null) {
      const date = DefaultCalendar.singleton().formatDate(Quantity.of(when, 's'));
      return `${date}: ${label}${entry.isOverdueAt(nowS) ? ' — overdue' : ''} [${id}]`;
    }
    const gone = entry.occurrenceAfter(nowMs) === null ? ' — past' : '';
    return `${Mml.escape(entry.wallInWords())}: ${label}${gone} [${id}]`;
  }

  /** The wall clock's now — the staged one in a test world (front-page D1). */
  protected nowMs(): number {
    return WorldClockApi.wallNowMs();
  }

  protected nowS(): number {
    return WorldClockApi.getNow().rawValue();
  }

  /** Say `markup` (already escaped) to the giver. */
  protected tell(context: CommandContext, markup: string): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.fromMarkup(markup))
      .send();
  }
}
