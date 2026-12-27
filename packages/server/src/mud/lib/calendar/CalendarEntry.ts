/**
 * CalendarEntry — one dated line on a calendar, on one of two clocks, and
 * optionally repeating (front-page-sources W8, C2).
 *
 * ⭐ **One calendar, held by anything.** A body keeps one (`CalendarMixin`,
 * in its snapshot), a publishing organization keeps one (its `calendar`
 * document), a program keeps one (inside its own record). Every one of
 * them is a list of these, read by the same rules — an {@link Agenda}.
 *
 * Two clocks, never mixed:
 *   - **`game`** — `whenGameS`, a world-clock second. What medicine writes
 *     (*remove stitches in two weeks*); it pings its keeper when it comes
 *     due. An entry stored before the clock was named has only
 *     `whenGameS` and reads as `game` (no migration).
 *   - **`wall`** — `on` (a civil date), optionally `at` (`HH:MM`) and the
 *     IANA `zone` it is told in: a moment in the visitor's real week
 *     (D16, {@link WallTime}). The show and the Office's dated events are
 *     on this clock. Nothing in the fiction reads it. It says nothing when
 *     it comes unless it carries a **reminder** (`remindS`), and only a
 *     person's own calendar takes one: an organization has nobody to remind.
 *
 * ⭐ `every: 'week'` repeats a wall entry on the weekday of its `on` date,
 * **starting** on that date — *the show returns Jan 2, weekly* is one
 * entry, and the break before it is simply the weeks before `on`. A weekly
 * occurrence keeps its wall time across a DST change (it is 10:00 in the
 * host's zone every week, whatever UTC says).
 *
 * The next occurrence is DERIVED, never stored. ⚠ An occurrence at exactly
 * now is still the next one (the show is starting); a timed one a second
 * past is gone. A date-only occurrence lasts until its date has ended
 * everywhere (D18).
 *
 * A value object: immutable, read off whatever its holder stores.
 */

import { WallTime, type WallTimeProblem } from '../time/WallTime';
import { WorldClockApi } from '../../api/worldclock';

/** Which clock an entry is on. */
export type CalendarClock = 'game' | 'wall';

/** How an entry repeats — the `calendar add --every` enum. */
export const CALENDAR_REPEATS = ['week'] as const;
export type CalendarRepeat = (typeof CALENDAR_REPEATS)[number];

/** An entry as it persists on its holder. */
export interface CalendarEntryStored {
  id: string;
  /** What to show ("Remove stitches", "The Cafe Hour"). */
  label: string;
  /** Who/what wrote it (`'medicine'`, `'calendar'`) — provenance, not a gate. */
  source: string;
  /** Game-time (seconds) it was added. */
  addedAtS: number;
  /** Game-time (seconds) the ping fired, if it has (game entries only). */
  firedAtS?: number;
  /** Absent on an entry stored before the clock was named: `game`. */
  clock?: CalendarClock;
  /** Game-time (seconds) the entry is FOR — the `game` clock. */
  whenGameS?: number;
  /** The civil date, `YYYY-MM-DD` — the `wall` clock (a weekly one's first). */
  on?: string;
  /** The time of day, `HH:MM`; absent for a date-only wall entry. */
  at?: string;
  /** The IANA zone `at` is told in. */
  zone?: string;
  /** Repeats (wall entries only). */
  every?: CalendarRepeat;
  /** How long before each occurrence its keeper asked to be told, real seconds. */
  remindS?: number;
  /** When it was written, wall-clock ms; no reminder is owed from before it. */
  remindFromMs?: number;
  /** When it last reminded its keeper, wall-clock ms. */
  remindedAtMs?: number;
  /** Put off till then, wall-clock ms. */
  snoozedUntilMs?: number;
}

const WEEK_MS = 7 * 86_400_000;

const DAY_NAMES = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
] as const;

export class CalendarEntry {
  constructor(private readonly data: Readonly<CalendarEntryStored>) {}

  getId(): string {
    return this.data.id;
  }

  getLabel(): string {
    return this.data.label;
  }

  getSource(): string {
    return this.data.source;
  }

  /** The entry's clock; an entry stored without one is a game entry. */
  getClock(): CalendarClock {
    return this.data.clock ?? 'game';
  }

  isWall(): boolean {
    return this.getClock() === 'wall';
  }

  /** A game entry's second, or null on the wall clock. */
  getWhenGameS(): number | null {
    return this.isWall() ? null : (this.data.whenGameS ?? null);
  }

  /** Is a game entry's date at or behind `nowS` (a wall entry never is)? */
  isOverdueAt(nowS: number): boolean {
    const when = this.getWhenGameS();
    return when !== null && when <= nowS;
  }

  /** Has a game entry's ping fired? */
  hasFired(): boolean {
    return this.data.firedAtS !== undefined;
  }

  /** How it repeats, or null for a one-off. */
  getRepeat(): CalendarRepeat | null {
    return this.isWall() ? (this.data.every ?? null) : null;
  }

  /** A wall entry's first moment, or null on the game clock. */
  getWallTime(): WallTime | null {
    if (!this.isWall()) return null;
    return new WallTime(this.data.on ?? '', this.data.at ?? '', this.data.zone ?? '');
  }

  /** Why this entry is not one, or `null` when it is (a game entry always is). */
  problem(): WallTimeProblem | null {
    return this.getWallTime()?.problem() ?? null;
  }

  /**
   * ⭐ The next occurrence on the entry's OWN clock — `now` in epoch ms
   * for a wall entry, in game seconds for a game one — or null when it has
   * none left. The number is the occurrence's start in the same unit.
   */
  nextOccurrenceAfter(now: number): number | null {
    if (!this.isWall()) {
      const when = this.data.whenGameS;
      return when !== undefined && when >= now ? when : null;
    }
    return this.occurrenceAfter(now)?.startMs() ?? null;
  }

  /**
   * ⭐ How long until this entry, in REAL seconds — the clock app's *(in
   * about 9 hours)* (one-clock D4). A game entry's span is world time
   * turned real by the one conversion ({@link WorldClockApi.toRealSeconds});
   * a wall entry's is real already. Null when it is due or past: an
   * overdue game entry, a wall entry with no occurrence left, or a
   * date-only one whose date has begun.
   */
  realSecondsUntil(nowMs: number, nowS: number): number | null {
    const when = this.getWhenGameS();
    if (when !== null) return when > nowS ? WorldClockApi.toRealSeconds(when - nowS) : null;
    const next = this.occurrenceAfter(nowMs)?.startMs() ?? null;
    return next !== null && next > nowMs ? (next - nowMs) / 1000 : null;
  }

  /**
   * A wall entry's next occurrence as its dated moment (its civil date,
   * and its time when it has one), or null — none left, a game entry, or
   * an entry its `problem()` refuses.
   */
  occurrenceAfter(nowMs: number): WallTime | null {
    const first = this.getWallTime();
    if (!first || first.problem()) return null;
    if (this.getRepeat() !== 'week') return first.hasPassedAt(nowMs) ? null : first;
    // Jump to the week before now's, then walk: a DST shift moves an
    // occurrence by an hour, never by a week, so three steps always land.
    const weeks = Math.max(0, Math.floor((nowMs - first.startMs()) / WEEK_MS) - 1);
    for (let k = weeks; k <= weeks + 3; k++) {
      const occurrence = first.plusDays(7 * k);
      if (!occurrence.hasPassedAt(nowMs)) return occurrence;
    }
    throw new Error(`CalendarEntry: no weekly occurrence found after ${nowMs}`);
  }

  /**
   * A wall entry in words, in its own zone: `2027-01-02 10:00
   * America/Los_Angeles`, or `Saturdays at 10:00 America/Los_Angeles, from
   * 2027-01-02` for a weekly one. Empty for a game entry (its date is the
   * world calendar's to format).
   */
  wallInWords(): string {
    const moment = this.getWallTime();
    if (!moment || moment.problem()) return '';
    const time = moment.isTimed() ? `${moment.at} ${moment.zone}` : '';
    if (this.getRepeat() === 'week') {
      const days = DAY_NAMES[moment.weekday()]!;
      return `${days}${time ? ` at ${time}` : ''}, from ${moment.on}`;
    }
    return time ? `${moment.on} ${time}` : moment.on;
  }

  /** How long before it its keeper asked to be told, real seconds, or `null`. */
  getReminderS(): number | null {
    return this.data.remindS ?? null;
  }

  /** When it last reminded its keeper, wall-clock ms, or `null`. */
  getRemindedAtMs(): number | null {
    return this.data.remindedAtMs ?? null;
  }

  /**
   * ⭐ When this entry is next to remind its keeper, wall-clock ms, or `null`
   * for never: when it was put off till, else its span before the first
   * occurrence they have not been told of. It may be past, and is then owed —
   * once, however many weeks of it went by.
   */
  nextReminderMs(): number | null {
    const snoozed = this.data.snoozedUntilMs ?? null;
    const asked = this.askedReminderMs();
    if (snoozed === null || asked === null) return snoozed ?? asked;
    return Math.min(snoozed, asked);
  }

  private askedReminderMs(): number | null {
    if (this.data.remindS === undefined) return null;
    const aheadMs = this.data.remindS * 1000;
    const told = this.data.remindedAtMs;
    let next = this.occurrenceAfter(told ?? this.data.remindFromMs ?? 0);
    while (next !== null && told !== undefined && next.startMs() - aheadMs <= told) {
      next = this.getRepeat() === 'week' ? next.plusDays(7) : null;
    }
    return next === null ? null : next.startMs() - aheadMs;
  }

  /** How long until the occurrence a reminder at `nowMs` is about, real seconds; `null` once it has begun, and for a game entry. */
  leadS(nowMs: number): number | null {
    const next = this.occurrenceAfter(nowMs)?.startMs() ?? null;
    return next !== null && next > nowMs && next - nowMs <= (this.data.remindS ?? 0) * 1000 ? (next - nowMs) / 1000 : null;
  }

  /** The same entry, its keeper told of it at `nowMs`. */
  remindedAt(nowMs: number): CalendarEntry {
    const { snoozedUntilMs: _done, ...rest } = this.data;
    return new CalendarEntry({ ...rest, remindedAtMs: nowMs });
  }

  /** The same entry, put off till `untilMs`. */
  snoozedUntil(untilMs: number): CalendarEntry {
    return new CalendarEntry({ ...this.data, snoozedUntilMs: untilMs });
  }

  /** The stored shape. */
  toData(): CalendarEntryStored {
    return { ...this.data };
  }

  /** The same entry with its ping stamped at `nowS`. */
  firedAt(nowS: number): CalendarEntry {
    return new CalendarEntry({ ...this.data, firedAtS: nowS });
  }
}
