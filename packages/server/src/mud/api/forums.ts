/**
 * ForumsApi — thin facade over the ForumsLogic singleton.
 *
 * Stable caller-facing surface for the `forum` controller and the Wave 3
 * subscription engine. Entry CRUD + thread promotion over a
 * subject's forum surface; identity, holder and readers defer to the
 * subject at its path (`SubjectApi`, the floor build D21). The live
 * subscription surface (subscribe/unsubscribe/cancel) is folded in here
 * too — one forum-facing Api — forwarding to the separate
 * {@link ForumSubscriptionRegistry} runtime singleton.
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link ForumsLogic} singleton at `/platform/idea/api/forums`,
 * reached synchronously via `StuffApi.singletonSync`. `dest /platform/idea/api/forums`
 * reloads it.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import type { Stuff } from '../lib/stuff/Stuff';
import type Entry from '../lib/forum/Entry';
import type Subject from '../lib/forum/Subject';
import type { BoardOrganizer } from '../lib/forum/Subject';
import type { VoteValue } from '../lib/forum/Vote';
import type { SubjectAnswer } from './subject';
import { ForumsLogic } from '../platform/idea/api/ForumsLogic';

/** Sort orders for the popularity organizer. */
export type EntrySort = 'new' | 'top' | 'hot' | 'controversial';

/** The current vote state of an entry for one voter (`null` = no vote). */
export type VoteState = VoteValue | null;

/**
 * A board — a subject's forum surface: the subject, and which of its two
 * organizers (D21). The common forum read unit.
 */
export interface BoardView {
  subject: Subject;
  organizer: BoardOrganizer;
}

/** A board named in a command: the board, or why none (`subject-*`, `forum-no-board`). */
export type BoardNamed =
  | { ok: true; board: BoardView }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** A thread root plus its full reply tree (flat, parent-linked). */
export interface ThreadView {
  root: Entry;
  posts: Entry[];
}

/**
 * A node in the computed **argument lens** — the entry plus the one
 * structural fact the neutral default lens derives: whether it is an
 * **open objection** (an `objects-to` with no answering child). The lens
 * reads pure relations; it never reads `up`/`down` and stores no order.
 */
export interface ArgumentLensNode {
  entry: Entry;
  openObjection: boolean;
}

/** The typed edges legal for the `'argument'` organizer (pro/con/neutral). */
export type ArgumentRelation = 'supports' | 'objects-to' | 'responds-to';

/**
 * ⭐ A holder's or an author's act on a thread or a post, answered (forums
 * W4): the reason row that words it and its facts. A refusal is thrown as a
 * `Refusal`, worded by its row the same way.
 */
export interface ForumAnswer {
  ok: true;
  reason: string;
  facts: Record<string, unknown>;
}

/** Whether an entry still stands — what a quote of it shows (`entryStanding`). */
export type EntryStanding = 'stands' | 'retracted' | 'removed' | 'gone';

/** One version of an entry, for `forum history` (oldest is 1). */
export interface EntryVersion {
  /** 1-based, oldest first. */
  v: number;
  /** When this version was written (ms since epoch). */
  at: number;
  /** Its first line as typed; empty when the entry's text is sealed. */
  firstLine: string;
  /** The version standing now. */
  current: boolean;
}

/** An entry's edit history — every version, oldest first (forums D16). */
export interface EntryHistory {
  entry: string;
  versions: EntryVersion[];
}

/**
 * What `react <expression> --post <entry>` saves (ruling G3): the catalog
 * emote's word (or `free-form` with its `text`) and whom it was aimed at.
 */
export interface EntryReactionSpec {
  emote: string;
  text?: string;
  /** The identity path of whom the emote was aimed at, when it was. */
  target?: string;
}
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

const LOGIC_PATH = '/platform/idea/api/forums';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ForumsLogic', import.meta.url),
);

function logic(): ForumsLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'ForumsLogic',
      ) as typeof ForumsLogic | null) ?? ForumsLogic)(),
  );
}

/** An entry named by a word (`ForumsApi.findEntry`): the one it names, or why none. */
export type EntryFound =
  | { ok: true; entry: Entry }
  | { ok: false; reason: string; facts: Record<string, unknown> };

/** Who names entries by a typed word, and prints them short: the forum's controllers, `react`, the wiki's references. */
const EntryWordCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/cmd/social/gathering/forum/ForumControllerBase#ForumControllerBase', {
    includeSubclasses: true,
  }),
  SecurityPolicies.FromModule('/platform/idea/cmd/social/speech/ReactController'),
  SecurityPolicies.FromModule('/platform/idea/registry/WikiRegistry'),
);

export class ForumsApi {
  /** `forum on` — light a board on the subject `word` names (the pen at its path). */
  static async lightBoard(
    actor: Stuff,
    word: string,
    organizer: BoardOrganizer = 'open',
  ): Promise<SubjectAnswer> {
    return logic().lightBoard(actor, word, organizer);
  }

  /**
   * The board a word names (G3): its subject by path or leaf among those
   * `actor` may read, its open forum when lit, else its ordered one
   * (`organizer` asks for one).
   */
  static async resolveBoard(
    actor: Stuff,
    word: string,
    organizer?: BoardOrganizer,
  ): Promise<BoardNamed> {
    return logic().resolveBoard(actor, word, organizer);
  }

  /** The board an entry is posted on, or null when its subject is gone. */
  static async boardOf(entry: Entry): Promise<BoardView | null> {
    return logic().boardOf(entry);
  }

  /**
   * ⭐ The entry a word names for the acting person (forums, after W5): its
   * short id (`6b29`, `#6b29…` — the end of its id, stored at the write), its
   * full id, or the start of one short id, among the entries they may read — or `forum-no-such-entry`, or
   * `entry-ambiguous` asking which. Gated to the forum's controllers, `react`
   * and the wiki's reference resolver.
   */
  @CallSecurity(EntryWordCallers)
  static async findEntry(asTyped: string): Promise<EntryFound> {
    return logic().findEntry(asTyped);
  }

  static async getEntry(id: string): Promise<Entry | null> {
    return logic().getEntry(id);
  }

  static async readBoard(board: BoardView, sort?: EntrySort): Promise<Entry[]> {
    return logic().readBoard(board, sort ?? 'new');
  }

  static async readThread(root: Entry, sort?: EntrySort): Promise<ThreadView> {
    return logic().readThread(root, sort ?? 'new');
  }

  /** The neutral default lens over a whole argument board (spine + tree). */
  static async readArgumentLens(board: BoardView): Promise<ArgumentLensNode[]> {
    return logic().readArgumentLens(board);
  }

  /**
   * ⭐ How many open objections each ordered board among `subjects` holds
   * (forums W12c) — the subject list's badge for every board in ONE read of
   * its thread roots' kept counts, each recounted where a claim is attached
   * by the same rule {@link readArgumentLens} flags (the /finalize audit, P36).
   * Keyed by subject path; a subject with no ordered board is absent.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry'))
  static async openObjectionsOf(subjects: readonly Subject[]): Promise<Map<string, number>> {
    return logic().openObjectionsOf(subjects);
  }

  /** The neutral default lens over a subtree rooted at `root`. */
  static async readArgumentThread(root: Entry): Promise<ArgumentLensNode[]> {
    return logic().readArgumentThread(root);
  }

  /**
   * ⭐ Whether the entry `id` still stands (forums N5): what a `quote` of it
   * shows — the words frozen in the quote while it stands, never the sealed
   * text of one its author retracted or a moderator removed. Asks the
   * entry's owner, not the store — and the reader: an entry they may not
   * read is `gone` to them.
   */
  // A component runs inside the renderer's call, so the caller the gate sees
  // is the renderer: it is the only code that runs the `quote` component.
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/lib/wiki/components/quote#component'),
      SecurityPolicies.FromModule('/platform/idea/WikiRenderer'),
    ),
  )
  static async entryStanding(id: string): Promise<EntryStanding> {
    return logic().entryStanding(id);
  }

  /**
   * For each thread root the reader has a read mark on (`readTo`: root id →
   * ms, forums D11), how many replies came after it — one query reading only
   * those replies. Roots with none are absent. A root's whole count is its
   * own (`Entry.getReplies`, kept where a reply is written).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry'))
  static async freshCounts(readTo: ReadonlyMap<string, number>): Promise<Map<string, number>> {
    return logic().freshCounts(readTo);
  }

  static async getVoteState(entry: Entry, voter: string): Promise<VoteState> {
    return logic().getVoteState(entry, voter);
  }

  static async displayScoreFor(entry: Entry): Promise<number | null> {
    return logic().displayScoreFor(entry);
  }

  /**
   * ⭐ An entry's body rendered for the ACTING reader (forums D4) — the
   * `forum` verb's text read: spoilers over their ceiling deleted, over
   * their appetite folded. The stored body is stamped MML and is never
   * shown as it lies.
   */
  @CallSecurity(
    SecurityPolicies.FromModule(
      '/platform/idea/cmd/social/gathering/forum/ForumControllerBase#ForumControllerBase',
      { includeSubclasses: true },
    ),
  )
  static async renderBody(entry: Entry): Promise<string> {
    return logic().renderBody(entry);
  }
}

SecurityApi.decorateApiClass(ForumsApi);
