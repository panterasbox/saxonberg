/**
 * Program — what a broadcast's standing record IS (stream arrival D10):
 * one document at `/platform/programs/<short-name>`, served by
 * `ProgramCatalogue` (`StreamApi.programs()`), written by `StreamLogic`
 * alone through `DocumentApi.saveProgram`.
 *
 * ⭐ **Nobody is *the* streamer; the unit is the program.** A program has
 * an owner — a titled path whose pen edits it (a player's own home, or an
 * institution's branch: `/compact/…`, `/corpo/<key>`, `/studio/<group>`) —
 * a title, a calendar (the one `Agenda` — front-page-sources W8: *the show
 * returns Jan 2, weekly* is one wall entry on it), and the video feeds
 * that carry it. The next show is derived from the calendar, never stored. A feed
 * is the attacher's OWN channel, read from their linked account when it is
 * attached (D13) — `provenBy` names who proved it. A program with no feed
 * is still a program.
 *
 * ⭐ The run is the BODY's (D12): phases, timers, the segment, the agenda
 * all stay on whoever is running it. The program only names who has the
 * chair (`runner`), so *is this program on air* follows a reference.
 *
 * A value object: immutable, read off a document's data, written back as
 * data. It decides nothing — `StreamLogic` decides the pen, the proof and
 * the chair.
 */

import type { BroadcastService } from './Broadcast';
import { Agenda } from '../calendar/Agenda';
import type { CalendarEntryStored } from '../calendar/CalendarEntry';

/** A program's short name: what a link names and the path's leaf. */
export const PROGRAM_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])$/;

/** The branch every program is filed under — one keeper for one register of names. */
export const PROGRAMS_BRANCH = '/platform/programs';

/** One proven feed: the channel in the form the embed uses, and who proved it. */
export interface ProgramFeed {
  /** A lower-case Twitch login, a lower-case Kick slug, a YouTube `UC…` id. */
  channel: string;
  /** The identity path of the player whose linked account proved it. */
  provenBy: string;
  /** When it was proved (epoch ms). */
  provenAt: number;
}

/** A program's feeds, by carrier. */
export type ProgramFeeds = Partial<Record<BroadcastService, ProgramFeed>>;

/** The record's data, as stored. */
export interface ProgramData {
  title: string;
  owner: string;
  ownerName: string;
  /** When it airs — its calendar's entries (W8 C1), wall-clock. */
  calendar: CalendarEntryStored[];
  feeds: ProgramFeeds;
  runner: string | null;
}

export class Program {
  constructor(
    private readonly name: string,
    private readonly data: Readonly<ProgramData>,
  ) {}

  /** The short name — the path's leaf. */
  getName(): string {
    return this.name;
  }

  /** Where the record lives. */
  getPath(): string {
    return `${PROGRAMS_BRANCH}/${this.name}`;
  }

  /** The title; the short name when none was given. */
  getTitle(): string {
    return this.data.title || this.name;
  }

  /** The owning titled path — whose pen edits and runs it (D11). */
  getOwner(): string {
    return this.data.owner;
  }

  /** The owner's caption for a page (D11, conflict note 3). */
  getOwnerName(): string {
    return this.data.ownerName;
  }

  /** When it airs: the program's calendar (W8 C1). */
  getCalendar(): Agenda {
    return new Agenda(this.data.calendar);
  }

  /** ⭐ The next show (epoch ms): its calendar's soonest occurrence; `null` with none. */
  nextShowAt(nowMs: number): number | null {
    return this.getCalendar().nextOccurrenceAfter(nowMs);
  }

  /**
   * The schedule in words, in the host's zone — the entry the next show
   * comes from (`Saturdays at 10:00 America/Los_Angeles, from
   * 2027-01-02`); empty with nothing coming.
   */
  scheduleInWords(nowMs: number): string {
    const next = this.getCalendar().upcoming(nowMs, 1)[0];
    return next ? (this.getCalendar().find(next.id)?.wallInWords() ?? '') : '';
  }

  /** The proven feed on `carrier`, or null. */
  feedOn(carrier: BroadcastService): ProgramFeed | null {
    return this.data.feeds[carrier] ?? null;
  }

  /** Every carrier with a feed, in the carriers' order. */
  feedCarriers(): BroadcastService[] {
    return (['twitch', 'youtube', 'kick'] as const).filter((c) => this.data.feeds[c]);
  }

  /** The playerId in the chair, or null. */
  getRunner(): string | null {
    return this.data.runner;
  }

  /**
   * ⭐ Whose show it is (front-page-sources D11): the player whose home
   * owns the program (`/home/<playerId>`), else the player in the chair,
   * else nobody. An institution's program has a host only while somebody
   * runs it.
   */
  hostPlayerId(): string | null {
    const home = /^\/home\/([^/]+)$/.exec(this.data.owner);
    return home?.[1] ?? this.data.runner;
  }

  /** The record as stored. */
  toData(): ProgramData {
    return {
      title: this.data.title,
      owner: this.data.owner,
      ownerName: this.data.ownerName,
      calendar: new Agenda(this.data.calendar).toData(),
      feeds: { ...this.data.feeds },
      runner: this.data.runner,
    };
  }

  /** The same program with `patch` applied — the next record to save. */
  with(patch: Partial<ProgramData>): Program {
    return new Program(this.name, { ...this.toData(), ...patch });
  }
}
