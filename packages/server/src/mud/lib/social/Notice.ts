/**
 * Notice — one line in a person's inbox (forums D8, N6): somebody mentioned
 * you, replied to your post, wrote in a thread you follow, or called the
 * whole channel. The value a `notice` document holds, and the words it is
 * shown in — the same words on the terminal, the toast and the `inbox`
 * listing, so they are written once, here.
 *
 * A named value object (the `Light` / `Quantity` shape) over a stored
 * record, which `SocialLogic` validates before building one; it decides
 * nothing about who is told — that is `SocialLogic`'s.
 *
 * ⚠ `from` is absent for an anonymous line: an `--anon` sender's identity
 * never reaches the record, so nothing read from it can name them.
 */

/** What a notice is about. `mass` is `@channel` (forums G6). */
export type NoticeKind = 'mention' | 'reply' | 'followed' | 'mass';

/** The kinds, for validation. */
export const NOTICE_KINDS: readonly NoticeKind[] = ['mention', 'reply', 'followed', 'mass'];

/** A notice as it is stored (the `notice` kind's fields). */
export interface NoticeRecord {
  /** Its number in the inbox folder — the sequencer's, not the listing's. */
  n: number;
  kind: NoticeKind;
  /** The sender's identity path; absent for an anonymous line. */
  from?: string;
  /** How the line signed the sender to this reader: `Remy`, `A weaver`. */
  fromWords?: string;
  /** The subject path (a channel's or a board's). */
  place: string;
  /** How a line names the place: `#floor`, `tavern-talk`. */
  placeWords: string;
  /** The followed thread (its root entry id). */
  thread?: string;
  /** The followed thread's title. */
  threadTitle?: string;
  /** The first words of a mention's line. */
  excerpt?: string;
  /** Real milliseconds: filed, or (followed) last stamped. */
  at: number;
  /** Real milliseconds: marked read. */
  readAt?: number;
}

export class Notice {
  constructor(private readonly record: NoticeRecord) {}

  /** The record, to store. */
  toRecord(): NoticeRecord {
    return { ...this.record };
  }

  getN(): number {
    return this.record.n;
  }

  getKind(): NoticeKind {
    return this.record.kind;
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

  /** Whether the person is told at once, with a toast, when online (D8: not for followed). */
  toasts(): boolean {
    return this.record.kind !== 'followed';
  }

  /**
   * The line, without its full stop: `Remy mentioned you in #floor` ·
   * `Wren replied to your post in tavern-talk` · `New reply in "Weekly
   * sittings?" (followed)`. A mass mention reads as a mention — `@channel`
   * mentions you.
   */
  line(): string {
    const who = this.record.fromWords ?? 'Someone';
    switch (this.record.kind) {
      case 'reply':
        return `${who} replied to your post in ${this.record.placeWords}`;
      case 'followed':
        return `New reply in "${this.record.threadTitle ?? this.record.placeWords}" (followed)`;
      default:
        return `${who} mentioned you in ${this.record.placeWords}`;
    }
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
