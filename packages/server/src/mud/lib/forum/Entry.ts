/**
 * Entry — a node in a board's reply tree: a Thread (root) or a Post
 * (child). A plain `Document` in `Collections.ForumEntries`.
 *
 * ⭐ A board is a subject's forum surface (the floor build, D21): an entry
 * is keyed `{ subject: <the subject's path>, organizer }` — the posts are
 * the subject's record, kept with its path and read by its readers.
 *
 * **Board → Thread → Post.** A **Thread** is a root `Entry` (`parent:
 * null`) — a submission carrying a `title` + `body`. A **Post** is a
 * child `Entry` (`parent` = another entry's `_id`). The `relation` edge
 * is **organizer-scoped**: an `'open'` board uses only `'reply'`
 * (the Reddit comment tree); an `'ordered'` board uses only the typed
 * claim-graph edges `'supports'` (pro) / `'objects-to'` (con) /
 * `'responds-to'` (neutral question/clarification). The node's *role* in
 * the argument is derived from its edge — there is no separate node-type
 * field. A root Entry (the popularity thread or the argument **spine**)
 * carries no meaningful edge; it is identified by `parent === null`.
 *
 * **Votes.** Every entry (thread roots + posts) is votable; the
 * `up`/`down` denormalized aggregate (populated in Wave 2 from the
 * `forum_votes` store) drives the popularity sorts and updates live via
 * the forum subscription.
 *
 * A promoted Thread carries `promotedTo` — the path of the child subject
 * it was forked into (D23). Plain threads leave it null.
 *
 * `createdAt` is the `Document` base stamp; `editedAt` is null until an
 * edit lands.
 */

import { Refusal } from '../errors';
import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
import type { BoardOrganizer } from './Subject';

export type EntryRelation =
  | 'reply'
  | 'supports'
  | 'objects-to'
  | 'responds-to';
export type EntryState = 'active' | 'locked';

/**
 * ⭐ One reaction saved on an entry (forums D15, as amended by ruling G3):
 * the FULL emote, not a count — who reacted (an identity path), the catalog
 * emote's word (`free-form` for one in the reactor's own words, with its
 * `text`), whom it was aimed at if anyone, and the glyph the chips group by.
 * The projection ships counts per glyph and whether the reader is among
 * them — never who.
 */
export interface EntryReaction {
  /** The reactor's identity path. */
  who: string;
  /** The catalog emote's word, or `free-form`. */
  emote: string;
  /** A free-form reaction's own words. */
  text?: string;
  /** Whom the emote was aimed at (an identity path), when it was. */
  target?: string;
  /** What the chip shows: the emote's emoji, else its word. */
  glyph: string;
}

/** Why a post reads *removed by a moderator* (forums D16, ruling G4). */
export interface EntryRemoval {
  /** The reason as the remover gave it — shown on the post. */
  reason: string;
  /** When (ms since epoch). */
  at: number;
}

export default class Entry extends Document {
  static collectionName = Collections.ForumEntries;
  static fieldMeta: FieldMeta = {
    subject: { persistent: true },
    organizer: { persistent: true },
    parent: { persistent: true },
    relation: { persistent: true },
    author: { persistent: true },
    title: { persistent: true },
    body: { persistent: true },
    source: { persistent: true },
    thread: { persistent: true },
    short: { persistent: true },
    editedAt: { persistent: true },
    promotedTo: { persistent: true },
    state: { persistent: true },
    up: { persistent: true },
    down: { persistent: true },
    flair: { persistent: true },
    pinnedAt: { persistent: true },
    retractedAt: { persistent: true },
    removed: { persistent: true },
    reactions: { persistent: true },
    replies: { persistent: true },
    openObjections: { persistent: true },
  };

  /** The path of the subject whose board this entry is on. */
  subject = '';

  /** Which of the subject's boards: its open forum or its ordered one. */
  organizer: BoardOrganizer = 'open';

  /** Parent entry `_id`, or null for a root Thread. */
  parent: string | null = null;

  /**
   * Edge kind, organizer-scoped: `'reply'` on a popularity board; one of
   * `'supports'` / `'objects-to'` / `'responds-to'` on an argument board.
   * Meaningless on a root Entry (`parent === null`).
   */
  relation: EntryRelation = 'reply';

  /**
   * Author player reference — the durable id link (playerId for an
   * Avatar; empty for anonymous guests). The display name is resolved
   * FROM this id at read time (live avatar → durable Avatar template),
   * never frozen here, so a rename reflects and the byline can be made
   * viewer-aware later.
   */
  author = '';

  /** Thread title (root entries); empty for posts. */
  title = '';

  /**
   * Body, stored as **stamped** MML (`WikiApi.stamp` under `rich` on the
   * way in) — the trust boundary: nothing typed becomes a stamp after the
   * write. Rendered per reader at read (`WikiApi.renderStamped`).
   */
  body = '';

  /**
   * ⭐ The markdown as the author typed it (forums D5) — what the edit box
   * opens on. ⚠ Reaches only the author and the board's holder: it is the
   * body before any reader's spoiler gate.
   */
  source = '';

  /** The thread root's `_id` — its own on a root. Set at the write. */
  thread = '';

  /**
   * ⭐ What the entry is called in a command (forums, after W5: *"Short from
   * the random end"*): the shortest END of its id, 4 characters at least,
   * that no other entry had when it was written. Set at the write, never
   * changed — `#6b29` names this entry for good.
   */
  short = '';

  /** Last-edit timestamp, or null. */
  editedAt: Date | null = null;

  /** The path of the child subject this thread was promoted to, or null. */
  promotedTo: string | null = null;

  /** `'active'` or `'locked'` (no further replies). */
  state: EntryState = 'active';

  /** Denormalized upvote count (Wave 2). */
  up = 0;

  /** Denormalized downvote count (Wave 2). */
  down = 0;

  /** A thread root's flair — one of its board's flairs, or null (forums D16). */
  flair: string | null = null;

  /** When the board's holder pinned this thread root, or null. */
  pinnedAt: Date | null = null;

  /**
   * When its author retracted it, or null. A retracted entry's `body`,
   * `source` and `title` are empty — the sealed text is kept only in the
   * `entry-retracted` event (the append-only log courts read).
   */
  retractedAt: Date | null = null;

  /** Why the board's holder or a moderator removed it, or null — sealed the same way. */
  removed: EntryRemoval | null = null;

  /** The reactions saved on it, each the full emote (ruling G3). */
  reactions: EntryReaction[] = [];

  /**
   * ⭐ A thread root's reply count, every depth (forums W4's comment count;
   * the audit fix wave) — kept where a reply is written, so a board listing
   * reads one number per row and never the replies. A retracted or removed
   * reply still counts (its row still stands in the thread, as *retracted*);
   * a move changes the board, not the thread. 0 on a post.
   */
  replies = 0;

  /**
   * ⭐ A thread root's open objections on an argument board (the forums
   * /finalize audit, P35) — kept by the write that changes it (a claim
   * attached to the thread), counted by the SAME rule the lens rows flag
   * (`objects-to` with no answering child), so a subject's rail badge is a
   * sum over its roots and never a read of every argument. A seal leaves it
   * (a sealed entry still stands in the tree); a move carries it with the
   * root. 0 on a post, and on a popularity board.
   */
  openObjections = 0;

  /** Whether it still stands — what a quote of it shows: removed, retracted, or standing. */
  standing(): 'stands' | 'retracted' | 'removed' {
    if (this.getRemoval() !== null) return 'removed';
    return this.isRetracted() ? 'retracted' : 'stands';
  }

  /** How many replies a thread root has, every depth. */
  getReplies(): number {
    return this.replies;
  }

  /** A thread root's open objections on an argument board. */
  getOpenObjections(): number {
    return this.openObjections;
  }

  /** Its short id as commands print and take it (`6b29`). */
  getShort(): string {
    return this.short;
  }

  /** The path of the subject this entry is posted on. */
  getSubject(): string {
    return this.subject;
  }

  getOrganizer(): BoardOrganizer {
    return this.organizer;
  }

  getParent(): string | null {
    return this.parent;
  }

  /** The typed edge to this entry's parent (organizer-scoped). */
  getRelation(): EntryRelation {
    return this.relation;
  }

  /** Last-edit timestamp, or null if never edited. */
  getEditedAt(): Date | null {
    return this.editedAt;
  }

  /** True for a root Thread (no parent). */
  isRoot(): boolean {
    return this.parent === null;
  }

  getAuthor(): string {
    return this.author;
  }

  getTitle(): string {
    return this.title;
  }

  getBody(): string {
    return this.body;
  }

  getSource(): string {
    return this.source;
  }

  /** The root entry's id of the thread this entry is in (its own on a root). */
  getThread(): string {
    return this.thread;
  }

  getState(): EntryState {
    return this.state;
  }

  getPromotedTo(): string | null {
    return this.promotedTo;
  }

  getFlair(): string | null {
    return this.flair;
  }

  isPinned(): boolean {
    return this.pinnedAt !== null;
  }

  isLocked(): boolean {
    return this.state === 'locked';
  }

  isRetracted(): boolean {
    return this.retractedAt !== null;
  }

  getRemoval(): EntryRemoval | null {
    return this.removed;
  }

  /** Is its text sealed — retracted by its author or removed? */
  isSealed(): boolean {
    return this.retractedAt !== null || this.removed !== null;
  }

  /**
   * ⭐ What a sealed entry reads to everyone (forums § What others see): *retracted
   * by its author*, or *removed by a moderator — <the reason>*; null while
   * it stands. A removal wins over a retraction.
   */
  sealedLine(): string | null {
    if (this.removed !== null) return `removed by a moderator — ${this.removed.reason}`;
    return this.retractedAt !== null ? 'retracted by its author' : null;
  }

  getReactions(): readonly EntryReaction[] {
    return this.reactions;
  }

  /** Net popularity score (`up − down`). */
  getScore(): number {
    return this.up - this.down;
  }

  /** @hook An entry gone since it was read is no entry (sweep-2 D215). */
  protected override goneRefusal(): Error {
    return new Refusal('forum-no-such-entry', { entry: this._id ?? '' });
  }
}
