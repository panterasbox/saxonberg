/**
 * Program — what a broadcast's standing record IS (stream arrival D10):
 * one document at `/platform/programs/<short-name>`, served by
 * `ProgramCatalogue` (`StreamApi.programs()`), written by `StreamLogic`
 * alone through `DocumentApi.saveProgram`.
 *
 * ⭐ **Nobody is *the* streamer; the unit is the program.** A program has
 * an owner — a titled path whose pen edits it (a player's own home, or an
 * institution's branch: `/compact/…`, `/corpo/<key>`, `/studio/<group>`) —
 * a title, a weekly slot (`WeeklySlot`, wall time — front-page-sources
 * D19) with an optional *returns on* date for a break, and the video feeds
 * that carry it. The next show is derived from the slot, never stored. A feed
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
import { WeeklySlot, type WeeklySlotData } from './WeeklySlot';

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
  /** When it airs each week, or `null` when unsaid (D19). */
  slot: WeeklySlotData | null;
  /** `YYYY-MM-DD` — no show before this date (a break); empty for none. */
  returnsOn: string;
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

  /** When it airs each week, or `null` when unsaid. */
  getSlot(): WeeklySlot | null {
    const slot = this.data.slot;
    return slot ? new WeeklySlot(slot.day, slot.time, slot.zone) : null;
  }

  /** No show before this date (`YYYY-MM-DD`); empty for no break. */
  getReturnsOn(): string {
    return this.data.returnsOn;
  }

  /** ⭐ The next show (epoch ms), derived from the slot and the break; `null` with no slot. */
  nextShowAt(nowMs: number): number | null {
    return this.getSlot()?.nextAfter(nowMs, this.data.returnsOn) ?? null;
  }

  /** The schedule in words, in the host's zone; empty with no slot. */
  scheduleInWords(): string {
    const slot = this.getSlot();
    if (!slot) return '';
    const back = this.data.returnsOn;
    return back.length > 0 ? `${slot.inWords()}, back on ${back}` : slot.inWords();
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
      slot: this.data.slot ? { ...this.data.slot } : null,
      returnsOn: this.data.returnsOn,
      feeds: { ...this.data.feeds },
      runner: this.data.runner,
    };
  }

  /** The same program with `patch` applied — the next record to save. */
  with(patch: Partial<ProgramData>): Program {
    return new Program(this.name, { ...this.toData(), ...patch });
  }
}
