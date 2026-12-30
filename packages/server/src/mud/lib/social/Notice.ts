/**
 * Notice — one entry in what reached a person (forums D8, N6; the inbox
 * build, D1, D5): somebody mentioned you, a bill of yours carried, an app
 * told you something. The value a `notice` document holds, for either list.
 *
 * ⭐ An entry stores its reason row and its facts, never a sentence:
 * `SocialLogic` words it when it is shown, so the terminal, the toast and
 * the `inbox` listing always say the same words.
 *
 * A named value object (the `Light` / `Quantity` shape) over a stored
 * record, which `SocialLogic` validates before building one; it decides
 * nothing about who is told, which is `SocialLogic`'s.
 *
 * ⚠ `from` is absent for an anonymous line and for one written under a hood:
 * neither sender's identity reaches the record, so nothing read from it, the
 * document itself included (`cat ~/phone/1`), can name them.
 */

import { Mml } from '../../api/mml';
import type { NoticeOpens } from '@saxonberg/types';

/** Which list an entry is in: what the game told you, or what your apps did. */
export type NoticeList = 'inbox' | 'phone';

/** What a stored fact may be: words or a number, never a live thing. */
export type NoticeFact = string | number;

/** An entry as it is stored (the `notice` kind's fields). */
export interface NoticeRecord {
  /** Its number in its list's folder, the sequencer's, not the listing's. */
  n: number;
  list: NoticeList;
  /** The `news` row's path: an inbox entry's. */
  kind?: string;
  /** The app that sent it (its row's path): a phone entry's. */
  app?: string;
  /** Which of the app's declared notifications it is. */
  key?: string;
  /** Who a message is from, as the list prints them: a person, or a business. A caption; `from` is the attribution. */
  who?: string;
  /** The reason row that words it. */
  reason: string;
  /** What that row needs. `who`, when `from` is there, is how the line named them. */
  facts: Readonly<Record<string, NoticeFact>>;
  /** The account it belongs to (a user id); absent on a character's own. */
  account?: string;
  /** The sender's identity path; absent for an anonymous line, and for one written under a hood. */
  from?: string;
  /**
   * Everybody else a direct message was for, by identity path, but whoever it
   * called by the hood they wore; empty when it was for this person alone, or
   * its sender was hooded. Absent on anything that cannot be answered.
   */
  cohort?: readonly string[];
  /** The path it is about (a channel's, a board's), or `dm:<sender>`. */
  place?: string;
  /** The feed it was forwarded from (the channel's path): an entry of no kind, by its follower's choice. */
  via?: string;
  /** The act that said the channel line it quotes; its words are replaced when that line is taken out. */
  line?: string;
  /** The followed thread (its root entry id). */
  thread?: string;
  /** The first words of the line it is about, what a spoiler covered left out. */
  excerpt?: string;
  /** What opens the thing it is about, run by its reader; absent when reading it is all there is. */
  opens?: NoticeOpens;
  /** Real milliseconds: filed, or (a thread) last stamped. */
  at: number;
  /** Real milliseconds: marked read. */
  readAt?: number;
}

/**
 * Something that waits on a person until it is done: which reason row says
 * it, what that row needs, and the command that opens it. Read where it is
 * kept, at every asking; never filed, so it cannot outlast the thing itself.
 */
export interface WaitingOn {
  reason: string;
  facts: Readonly<Record<string, NoticeFact>>;
  runs: string;
}

export class Notice {
  constructor(
    private readonly record: NoticeRecord,
    private readonly words: Mml | null = null,
  ) {}

  /** The record, to store. */
  toRecord(): NoticeRecord {
    return { ...this.record };
  }

  /** The same entry, worded. */
  wordedAs(words: Mml): Notice {
    return new Notice(this.record, words);
  }

  getN(): number {
    return this.record.n;
  }

  /** The `news` row's path; null for a phone entry. */
  getKind(): string | null {
    return this.record.kind ?? null;
  }

  /** The row of the app that sent it; null for an inbox entry. */
  getApp(): string | null {
    return this.record.app ?? null;
  }

  /** Who a message is from, as the list prints them, or null. */
  getSender(): string | null {
    return this.record.who ?? null;
  }

  getThread(): string | null {
    return this.record.thread ?? null;
  }

  getAt(): number {
    return this.record.at;
  }

  getReadAt(): number | null {
    return this.record.readAt ?? null;
  }

  getExcerpt(): string | null {
    return this.record.excerpt ?? null;
  }

  isUnread(): boolean {
    return this.record.readAt === undefined;
  }

  /** The line, as its reason row words it: `Remy mentioned you in #floor`. */
  line(): Mml {
    if (this.words === null) throw new TypeError(`Notice.line: entry ${this.record.n} (${this.record.reason}) was never worded`);
    return this.words;
  }

  /** The line with its sender before it, when it has one: `Remy: you coming tonight?` */
  signedLine(): Mml {
    const who = this.getSender();
    return who === null ? this.line() : Mml.compose`${who}: ${this.line()}`;
  }

  /**
   * The line as a sentence of its own: with a full stop, unless its row
   * already ends one (`Your bill 7 is law.`, or one before a last aside in
   * brackets: `You have 12 … on Twitch. (standing)`).
   */
  sentence(): Mml {
    const line = this.line();
    const ended = /[.!?](\s*\([^()]*\))?$/.test(Mml.stripTags(line.toString()).trimEnd());
    return ended ? line : Mml.compose`${line}.`;
  }

  /** How long ago, in the inbox's short words: `0m`, `2m`, `1h`, `3d`. */
  age(now: number): string {
    const m = Math.floor(Math.max(0, now - this.record.at) / 60000);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h`;
    return `${Math.floor(h / 24)}d`;
  }
}
