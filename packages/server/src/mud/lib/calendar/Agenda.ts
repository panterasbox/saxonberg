/**
 * Agenda — a calendar's entries, read and changed by one set of rules
 * whoever holds them (front-page-sources W8, C1–C2).
 *
 * ⭐ The ONE calendar. A body's (`CalendarMixin`), a publishing
 * organization's (its `calendar` document) and a program's (its record's
 * `calendar` field) are each an `Agenda` over the stored entries — so a
 * weekly show and the Office's dated event are added, removed and read
 * the same way, and the front page's *Coming up* merges them by one
 * ordering.
 *
 * A value object: immutable; each change answers the next agenda, which
 * the holder stores by its own path. A refused change THROWS a
 * {@link Refusal} naming its reason row (D17a's shape), before anything
 * is stored.
 */

import { Refusal } from '../errors';
import { WallTime } from '../time/WallTime';
import { SecurityApi } from '../../api/security';
import { WorldClockApi } from '../../api/worldclock';
import {
  CalendarEntry,
  type CalendarEntryStored,
  type CalendarRepeat,
} from './CalendarEntry';

/** A wall entry as a person types it (`calendar add <date> [<time>] <label>`). */
export interface CalendarWords {
  /** `YYYY-MM-DD`. */
  date: string;
  /** The rest of the line: an optional leading `HH:MM`, then the label. */
  words: string;
  /** The IANA zone a time is told in — required with a time. */
  zone?: string;
  every?: CalendarRepeat;
  /** Remind its keeper this long before, real seconds. */
  remindS?: number;
  /** Provenance (`'calendar'` for the verb). */
  source: string;
}

/** One change to a calendar (W8 C3): an entry added from words, or one removed by id. */
export type CalendarChange =
  | { kind: 'add'; words: CalendarWords }
  | { kind: 'remove'; id: string };

/** One coming occurrence of one entry, on the wall clock. */
export interface CalendarOccurrence {
  /** The entry's id. */
  id: string;
  label: string;
  /** Its civil date, `YYYY-MM-DD`. */
  on: string;
  /** The instant, epoch ms — present only for a timed occurrence. */
  atMs?: number;
  /** The ordering key: the instant, or 00:00 UTC of a date-only one. */
  startMs: number;
}

/** A leading `HH:MM` on the words — the time, when one is given. */
const LEADING_TIME_RE = /^(\d{1,2}:\d{2})(?:\s+|$)/;

export class Agenda {
  /** The longest label an entry keeps. */
  static readonly LABEL_MAX = 500;
  /** The most entries one calendar keeps. */
  static readonly ENTRIES_MAX = 500;

  private readonly entries: readonly CalendarEntryStored[];

  constructor(stored: readonly CalendarEntryStored[] | null | undefined) {
    this.entries = Array.isArray(stored) ? stored : [];
  }

  /** Every entry, in the order written. */
  getEntries(): CalendarEntry[] {
    return this.entries.map((e) => new CalendarEntry(e));
  }

  /** The stored shape. */
  toData(): CalendarEntryStored[] {
    return this.entries.map((e) => ({ ...e }));
  }

  /** The entry `id`, or null. */
  find(id: string): CalendarEntry | null {
    const found = this.entries.find((e) => e.id === id);
    return found ? new CalendarEntry(found) : null;
  }

  /** This agenda with `entry` added (or replaced, by id). */
  with(entry: CalendarEntry): Agenda {
    const data = entry.toData();
    if (data.label.length > Agenda.LABEL_MAX) throw new Refusal('kept-too-long', { limit: Agenda.LABEL_MAX });
    const others = this.entries.filter((e) => e.id !== data.id);
    if (others.length >= Agenda.ENTRIES_MAX) throw new Refusal('kept-full', { limit: Agenda.ENTRIES_MAX });
    return new Agenda([...others, data]);
  }

  /**
   * ⭐ A wall entry from the words a person typed: the date, then an
   * optional leading `HH:MM`, then the label. Judged as ONE moment by
   * {@link WallTime} — a time with no zone is refused, never assumed.
   * Answers the new agenda and its entry; throws the refusal otherwise.
   */
  adding(words: CalendarWords, addedAtS: number): { agenda: Agenda; entry: CalendarEntry } {
    const date = words.date.trim();
    if (date.length === 0) throw new Refusal('calendar-needs-date', {});
    const rest = words.words.trim();
    const timed = LEADING_TIME_RE.exec(rest);
    const at = timed ? timed[1]! : '';
    const label = (timed ? rest.slice(timed[0].length) : rest).trim();
    const moment = new WallTime(date, at, words.zone ?? '');
    const problem = moment.problem();
    if (problem) throw new Refusal(problem.reason, problem.facts);
    if (label.length === 0) throw new Refusal('calendar-needs-label', {});
    const entry = new CalendarEntry({
      id: this.freshId(),
      label,
      source: words.source,
      addedAtS,
      clock: 'wall',
      on: moment.on,
      ...(moment.isTimed() ? { at: moment.at } : {}),
      ...(moment.zone.length > 0 ? { zone: moment.zone } : {}),
      ...(words.every ? { every: words.every } : {}),
      ...(words.remindS !== undefined ? { remindS: words.remindS, remindFromMs: WorldClockApi.wallNowMs() } : {}),
    });
    return { agenda: this.with(entry), entry };
  }

  /**
   * ⭐ One change, judged: the next agenda, or the thrown refusal. The one
   * seam every holder runs its writes through (the body, the publisher,
   * the program), so a change means the same thing on each.
   */
  applying(change: CalendarChange, addedAtS: number): Agenda {
    return change.kind === 'add' ? this.adding(change.words, addedAtS).agenda : this.without(change.id);
  }

  /** The entry its keeper was reminded of last, or `null` when none has. */
  lastReminded(): CalendarEntry | null {
    let last: CalendarEntry | null = null;
    for (const entry of this.getEntries()) {
      if ((entry.getRemindedAtMs() ?? 0) > (last?.getRemindedAtMs() ?? 0)) last = entry;
    }
    return last;
  }

  /** This agenda without the entry `id`; throws `calendar-no-such-entry`. */
  without(id: string): Agenda {
    const key = id.trim();
    if (!this.entries.some((e) => e.id === key)) {
      throw new Refusal('calendar-no-such-entry', { id: key });
    }
    return new Agenda(this.entries.filter((e) => e.id !== key));
  }

  /**
   * ⭐ The coming wall occurrences after `nowMs`, soonest first — one per
   * entry (a weekly entry's next), at most `limit`.
   */
  upcoming(nowMs: number, limit = Number.POSITIVE_INFINITY): CalendarOccurrence[] {
    const out: CalendarOccurrence[] = [];
    for (const entry of this.getEntries()) {
      const occurrence = entry.occurrenceAfter(nowMs);
      if (!occurrence) continue;
      out.push({
        id: entry.getId(),
        label: entry.getLabel(),
        on: occurrence.on,
        ...(occurrence.isTimed() ? { atMs: occurrence.startMs() } : {}),
        startMs: occurrence.startMs(),
      });
    }
    out.sort((a, b) => a.startMs - b.startMs);
    return out.slice(0, limit);
  }

  /**
   * The entries in reading order: game entries overdue first, then the
   * rest by date; then wall entries by their next occurrence, those with
   * none left last.
   */
  inReadingOrder(nowMs: number, nowS: number): CalendarEntry[] {
    const entries = this.getEntries();
    const due = (e: CalendarEntry): number => e.getWhenGameS() ?? 0;
    const game = entries
      .filter((e) => e.getWhenGameS() !== null)
      .sort((a, b) => {
        const ao = a.isOverdueAt(nowS) ? 0 : 1;
        const bo = b.isOverdueAt(nowS) ? 0 : 1;
        return ao !== bo ? ao - bo : due(a) - due(b);
      });
    const next = (e: CalendarEntry): number => e.nextOccurrenceAfter(nowMs) ?? Number.POSITIVE_INFINITY;
    const wall = entries.filter((e) => e.isWall()).sort((a, b) => next(a) - next(b));
    return [...game, ...wall];
  }

  /** The soonest wall occurrence after `nowMs` (epoch ms), or null. */
  nextOccurrenceAfter(nowMs: number): number | null {
    return this.upcoming(nowMs, 1)[0]?.startMs ?? null;
  }

  /** A short id nobody on this calendar has — eight base58 characters, typeable. */
  private freshId(): string {
    for (;;) {
      const id = SecurityApi.uuid(8);
      if (!this.entries.some((e) => e.id === id)) return id;
    }
  }
}
