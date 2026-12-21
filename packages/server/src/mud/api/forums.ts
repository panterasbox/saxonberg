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

  /** The neutral default lens over a subtree rooted at `root`. */
  static async readArgumentThread(root: Entry): Promise<ArgumentLensNode[]> {
    return logic().readArgumentThread(root);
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
