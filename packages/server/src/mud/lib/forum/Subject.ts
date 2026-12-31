/**
 * Subject — a place to talk, kept at a path like any paper (the floor
 * build, D18).
 *
 * ⭐ A subject is a document of kind `subject` in the document tree. Its
 * identity is its PATH; its holder is whoever holds that path (title — the
 * pen); who reads it is the path's readers (`AccessApi.mayRead`), as for any
 * document. Its posts are its record (`forum_entries`, keyed by the path).
 * This class is the document's data read into a value — what the subject IS,
 * nothing more: no statics, no store, no audience of its own. The
 * `SubjectCatalogue` serves it per path, and `SubjectApi` is every door.
 *
 * It replaces the `forum_subjects` record, the `Board` record and the
 * `Channel` record (D21): a board was one per (subject, organizer) holding a
 * name and a description, a channel row a name, a procedure and an
 * anonymity — all a subject's own facts, now its `surfaces`.
 */

/**
 * The four forum/chat surfaces a subject can light, at most one of each.
 * `ordered-chat` is reserved (the taxonomy ships, the behavior later).
 */
export type SubjectSurface =
  | 'open-forum'
  | 'ordered-forum'
  | 'open-chat'
  | 'ordered-chat';

/** Every surface, in vocabulary order — deliberation, chatter, live rooms. */
export const SUBJECT_SURFACES: readonly SubjectSurface[] = [
  'ordered-forum',
  'open-forum',
  'open-chat',
  'ordered-chat',
];

/** A forum surface's organizer: an open (vote-ranked) board or an ordered (claim-graph) one. */
export type BoardOrganizer = 'open' | 'ordered';

/** The surface each organizer reads. */
export const ORGANIZER_SURFACE: Readonly<Record<BoardOrganizer, SubjectSurface>> = {
  open: 'open-forum',
  ordered: 'ordered-forum',
};

/** The chat procedure a chat surface runs: open, or rules of order (reserved). */
export type ChannelProcedure = 'open' | 'ordered';

/**
 * ⭐⭐ **Whether a subject's chat lets somebody speak without being named.**
 * A declared stance about a message, never a disguise (a channel is not
 * looking at you): `permitted` is the default every chat had before the
 * field existed.
 */
export type ChannelAnonymity = 'permitted' | 'forbidden';

/**
 * Who may open child subjects under a subject — absent means anyone who can
 * read it. ⭐ `grant` (forums D21) makes it a **commons**: anyone may start a
 * subject directly under it and is granted title over it — honored only
 * where a parcel row sits exactly at the subject's path (`subject make`).
 */
export type SubjectChildren = 'anyone' | 'holder' | 'grant';

/**
 * ⭐ A line pinned in a subject's chat (forums D19): the line's command, its
 * text as stamped (the `<msg>` span's inside, without *(edited)*), who
 * wrote it — an identity path, ABSENT when the line was anonymous — and how
 * the line signed them to someone who does not know them (`A weaver`),
 * when, and who pinned it (an identity path, and their name as it read).
 */
export interface ChatPin {
  commandId: string;
  text: string;
  by?: string;
  handle: string;
  at: number;
  pinnedBy: string;
  pinnedByName: string;
}

/** Who may post on a subject's open chat: every reader, or only whoever holds it (the inbox build, D19). */
export type ChannelPosting = 'open' | 'holder';

/**
 * Who hears a subject's open chat before they choose: everyone who may read
 * it, or only whoever joins (the inbox build, D21). Its own fact: a channel
 * its holder turns read-only keeps the people who hear it.
 */
export type ChannelFollow = 'everyone' | 'joined';

/** One lit surface's own settings (only the open chat has any today). */
export interface SubjectSurfaceSettings {
  anonymity?: ChannelAnonymity;
  /** Absent means open. */
  posting?: ChannelPosting;
  /** Absent means everyone. */
  follow?: ChannelFollow;
  /** The open chat's pinned lines, newest pin last (forums D19). */
  pins?: ChatPin[];
}

/** A subject document's data, as stored. */
export interface SubjectData extends Record<string, unknown> {
  title: string;
  description?: string;
  surfaces: Partial<Record<SubjectSurface, SubjectSurfaceSettings>>;
  children?: 'holder' | 'grant';
  /** The flairs a post on its board may pick one of (forums D16), set by its holder. */
  flairs?: string[];
  closed?: { continuesAt?: string };
  wipedWithAccounts?: true;
}

/**
 * ⭐ Why a board refused a contribution — thrown as a `Refusal` with these
 * codes, each a platform reason row (controller-liquidity D9).
 */
export type BoardRefusalReason = 'board-unowned' | 'not-board-member' | 'not-entry-author';

export default class Subject {
  readonly #path: string;
  readonly #data: SubjectData;

  constructor(path: string, data: SubjectData) {
    this.#path = path;
    this.#data = data;
  }

  /** The subject's path — its identity. */
  getPath(): string {
    return this.#path;
  }

  /** The last word of the path — how a subject is named when that is unambiguous. */
  getLeaf(): string {
    return this.#path.slice(this.#path.lastIndexOf('/') + 1);
  }

  /** The folder the subject sits in. */
  getParentPath(): string {
    const at = this.#path.lastIndexOf('/');
    return at > 0 ? this.#path.slice(0, at) : '/';
  }

  getTitle(): string {
    return this.#data.title;
  }

  getDescription(): string {
    return this.#data.description ?? '';
  }

  /** The lit surfaces, in vocabulary order. */
  getSurfaces(): SubjectSurface[] {
    return SUBJECT_SURFACES.filter((s) => this.#data.surfaces[s] !== undefined);
  }

  hasSurface(surface: SubjectSurface): boolean {
    return this.#data.surfaces[surface] !== undefined;
  }

  /** The forum surface a board reads: open when lit, else ordered, else null. */
  boardOrganizer(prefer?: BoardOrganizer): BoardOrganizer | null {
    if (prefer !== undefined) return this.hasSurface(ORGANIZER_SURFACE[prefer]) ? prefer : null;
    if (this.hasSurface('open-forum')) return 'open';
    if (this.hasSurface('ordered-forum')) return 'ordered';
    return null;
  }

  /** Is a chat lit on this subject? */
  hasChat(): boolean {
    return this.hasSurface('open-chat') || this.hasSurface('ordered-chat');
  }

  /** The chat's procedure: open when the open chat is lit. */
  chatProcedure(): ChannelProcedure {
    return this.hasSurface('open-chat') ? 'open' : 'ordered';
  }

  /** Whether the chat lets a poster withhold their name. */
  permitsAnonymity(): boolean {
    return this.#data.surfaces['open-chat']?.anonymity !== 'forbidden';
  }

  getAnonymity(): ChannelAnonymity {
    return this.permitsAnonymity() ? 'permitted' : 'forbidden';
  }

  /** ⭐ Is its chat one only its holder posts on: a feed, to whoever follows it? */
  isReadOnly(): boolean {
    return this.#data.surfaces['open-chat']?.posting === 'holder';
  }

  /** Does a reader who never chose hear its chat? */
  isFollowedByDefault(): boolean {
    return this.#data.surfaces['open-chat']?.follow !== 'joined';
  }

  /** The chat's pinned lines, newest pin last (forums D19). */
  chatPins(): readonly ChatPin[] {
    return this.#data.surfaces['open-chat']?.pins ?? [];
  }

  /** Who may open subjects under this one. */
  getChildren(): SubjectChildren {
    return this.#data.children ?? 'anyone';
  }

  /** The flairs its board offers, in the order its holder added them. */
  flairs(): readonly string[] {
    return this.#data.flairs ?? [];
  }

  /** Does its board offer `flair`? */
  hasFlair(flair: string): boolean {
    return this.flairs().includes(flair);
  }

  isClosed(): boolean {
    return this.#data.closed !== undefined;
  }

  /** Where a closed subject's conversation continues, or null. */
  continuesAt(): string | null {
    return this.#data.closed?.continuesAt ?? null;
  }

  /** Is this subject wiped with the accounts each night (a bill's)? */
  isWipedWithAccounts(): boolean {
    return this.#data.wipedWithAccounts === true;
  }

  /** The document data to write — a copy, so a change is a new subject. */
  toData(): SubjectData {
    return JSON.parse(JSON.stringify(this.#data)) as SubjectData;
  }

  /** This subject with a surface lit (its settings kept when already lit). */
  withSurface(surface: SubjectSurface, settings: SubjectSurfaceSettings = {}): Subject {
    const data = this.toData();
    data.surfaces[surface] = { ...(data.surfaces[surface] ?? {}), ...settings };
    return new Subject(this.#path, data);
  }

  /** This subject with its open chat's pins set (none clears them). */
  withChatPins(pins: readonly ChatPin[]): Subject {
    const data = this.toData();
    const chat = { ...(data.surfaces['open-chat'] ?? {}) };
    if (pins.length === 0) delete chat.pins;
    else chat.pins = pins.map((p) => ({ ...p }));
    data.surfaces['open-chat'] = chat;
    return new Subject(this.#path, data);
  }

  /** This subject with who may open children under it set. */
  withChildren(who: SubjectChildren): Subject {
    const data = this.toData();
    if (who === 'anyone') delete data.children;
    else data.children = who;
    return new Subject(this.#path, data);
  }

  /** This subject with its board's flairs set (none clears them). */
  withFlairs(flairs: readonly string[]): Subject {
    const data = this.toData();
    if (flairs.length === 0) delete data.flairs;
    else data.flairs = [...flairs];
    return new Subject(this.#path, data);
  }

  /** This subject closed, pointing where it continues. */
  withClosed(continuesAt: string | null): Subject {
    const data = this.toData();
    data.closed = continuesAt ? { continuesAt } : {};
    return new Subject(this.#path, data);
  }
}

