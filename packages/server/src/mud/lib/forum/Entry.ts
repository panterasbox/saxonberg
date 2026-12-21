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
    editedAt: { persistent: true },
    promotedTo: { persistent: true },
    state: { persistent: true },
    up: { persistent: true },
    down: { persistent: true },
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

  /** Net popularity score (`up − down`). */
  getScore(): number {
    return this.up - this.down;
  }
}
