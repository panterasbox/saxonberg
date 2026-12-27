/**
 * FollowedCalendars — the public calendars a body follows, read now, as one
 * list (front-page D9–D11).
 *
 * ⭐ Nothing a followed calendar holds is copied onto the follower: each
 * holder is asked at the read — an organization's or a program's
 * {@link Agenda}, a body's elections (`FloorApi.calendarOf`) — and what it
 * answers is gathered here. This decides the merged view's one rule: every
 * coming entry, soonest first, marked by whose it is unless it is its
 * holder's own airing (its label is the holder's authored title) (*The weekly broadcast from the Acting PM* is not
 * told *— the weekly broadcast from the Acting PM* twice).
 *
 * A value object: immutable, built per read.
 */

import type { Mml } from '../../api/mml';

/** One coming entry of a followed calendar. */
export interface FollowedEntry {
  label: string;
  /** The instant, epoch ms (a date-only entry: 00:00 UTC of its day). */
  startMs: number;
  /** When, in words: a `<when>` for a timed entry, the date for a date-only one. */
  when: Mml;
}

/** A followed calendar as read now: its path, its holder's name in a sentence, its coming entries. */
export interface FollowedCalendar {
  path: string;
  /** `the Compact`, `the Office of the Prime Minister`. */
  name: string;
  /**
   * The holder's own title as authored, when it has one (a program's): an
   * entry whose label IS this title is the holder's own airing and is not
   * told whose. Identity, never a name match — no player's words here.
   */
  title?: string;
  entries: FollowedEntry[];
}

/** One line of the merged view. */
export interface FollowedLine {
  when: Mml;
  label: string;
  /** Whose calendar it is on — null when the label already names it. */
  whose: string | null;
  /** Real seconds until it. */
  inS: number;
}

export class FollowedCalendars {
  constructor(private readonly calendars: readonly FollowedCalendar[]) {}

  /** Is nothing followed? */
  isEmpty(): boolean {
    return this.calendars.length === 0;
  }

  /** The holders' names, in the order followed. */
  names(): string[] {
    return this.calendars.map((c) => c.name);
  }

  /** Every entry still to come after `nowMs`, soonest first, each marked whose (unless its label names its holder). */
  coming(nowMs: number): FollowedLine[] {
    const out: FollowedLine[] = [];
    for (const calendar of this.calendars) {
      for (const e of calendar.entries) {
        if (e.startMs <= nowMs) continue;
        const own = calendar.title !== undefined && e.label === calendar.title;
        out.push({ when: e.when, label: e.label, whose: own ? null : calendar.name, inS: (e.startMs - nowMs) / 1000 });
      }
    }
    return out.sort((a, b) => a.inS - b.inS);
  }
}
