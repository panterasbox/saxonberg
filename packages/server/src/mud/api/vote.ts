/**
 * VoteApi — one substrate for every vote (the owner, 2026-12-04; court plan
 * D29): a question put to a vote, 2–6 answers, **one vote per account**,
 * and a **secret ballot** where the vote is secret (every vote today).
 *
 * Its uses today:
 *
 * - an **ordinary poll** — *poll* is the player's word for an advisory vote:
 *   the host of a show asks it (`poll ask`), anyone with an account votes
 *   (`poll vote`), its tallies are live, and whoever asked it ends it
 *   (`poll end`);
 * - an **advisory jury** — the court's clerk asks it when a case is
 *   contested ({@link VoteApi.askFor}, `about` the case) and ends it at the
 *   verdict or the lapse ({@link VoteApi.endFor}); its tallies are hidden
 *   until it closes, everywhere — no read here returns them while it is open.
 *
 * ⭐ **Who may ask is decided in the logic** (D10), never by a validator on
 * the view: today the host — the body whose stream runs a program whose
 * pen it holds (`StreamApi.programGate`). A seat that names its show is a
 * later build (G2), and one more leg there.
 *
 * ⭐ **Each secrecy mode is stored honestly** (privacy-holes D9): a vote is
 * `public`, `secret-changeable` (every vote the game asks today) or
 * `secret-final`, and its ballots are stored so that the store itself keeps
 * the promise — a changeable ballot under a keyed slip (random once
 * closed), a final vote's voters apart from its answers. On a secret vote
 * no static, return value or log line names a voter. Closed by an act, a
 * vote's totals are written and its ballots kept in the mode's closed form.
 *
 * Statics take numbers and words: the asker or voter is the execution
 * context's actor (`lint:object-verbs`). The call-shape types keep the
 * player's word (`PollRow`, `PollTotals`, …): they are what the `poll` verb
 * and the overlay read.
 *
 * A thin forwarding shell: the logic lives in the hot-reloadable
 * {@link VoteLogic} singleton at `/platform/idea/api/vote`.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { Refusal } from '../lib/errors';
import type { VoteSecrecy } from '../lib/vote/Vote';
import { VoteLogic } from '../platform/idea/api/VoteLogic';
import type { StreamPoll } from '@saxonberg/types';

/**
 * ⭐ One poll as anyone may read it. `tally` and `numbered` are null while
 * the tallies are hidden — an advisory jury that is still open.
 */
export interface PollRow {
  poll: number;
  question: string;
  /** An advisory jury — derived: the vote is about a court case. */
  jury: boolean;
  /** The case a jury advises (from the vote's `about`); null on an ordinary poll. */
  case: number | null;
  /** Taking votes, or ended. */
  state: 'open' | 'closed';
  /** The answers, numbered, as a voter reads them: `1 harbor · 2 mill · 3 bridge`. */
  choices: string;
  /** The count per answer — `harbor 4 · mill 2 · bridge 1` — or null while hidden. */
  tally: string | null;
  /** The same, numbered — `1 harbor 4 · 2 mill 2 · 3 bridge 1` — or null while hidden. */
  numbered: string | null;
}

/** A poll's totals once it has ended. */
export interface PollTotals {
  poll: number;
  answers: string[];
  /** One count per answer, in the answers' order. */
  counts: number[];
  /** The totals in words: `harbor 4 · mill 2 · bridge 1`. */
  words: string;
}

/** A poll asked or voted in — its number. */
export interface PollDone {
  poll: number;
}

/** `ask`'s answer: the poll opened (its number and its numbered answers in words), or the refusal. */
export type PollAsked = (PollDone & { question: string; choices: string }) | Refusal;

/** Only the court's own logic asks, ends and reads a vote that is about something (today: its advisory jury). */
const FromCourt = SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic');

const LOGIC_PATH = '/platform/idea/api/vote';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/VoteLogic', import.meta.url));

/** Resolve the HMR-able VoteLogic singleton (sync). */
function logic(): VoteLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'VoteLogic') as typeof VoteLogic | null) ?? VoteLogic)(),
  );
}

export class VoteApi {
  /** The open polls, lowest number first — tallies live, or null for an open jury. */
  public static list(): Promise<PollRow[]> {
    return logic().list();
  }

  /**
   * ⭐ The open polls one overlay shows (G5): host `hostPlayerId`'s own
   * ordinary polls, and the advisory juries when that host is in the jury
   * pool — an open jury's tally null, as everywhere. Read with nobody
   * acting (the broadcast feed).
   */
  public static onAir(hostPlayerId: string): Promise<StreamPoll[]> {
    return logic().onAir(hostPlayerId);
  }

  /**
   * One poll by the number typed, open or closed (G6): its totals once it
   * is closed. Refused when there is no such poll.
   */
  public static one(which: string): Promise<PollRow | Refusal> {
    return logic().one(which);
  }

  /**
   * ⭐ Ask an ordinary poll: the question, and its answers as typed (one
   * word each, or a quoted phrase). Refused unless the acting body is the
   * host of a show (D10, G2), and unless there are 2–6 answers.
   */
  public static ask(question: string, answers: string): Promise<PollAsked> {
    return logic().ask(question, answers);
  }

  /**
   * Vote on an open poll: answer `answer` (its number). One vote per
   * account (D8, D29) — any character of it; voting again replaces it until the
   * poll closes. Refused for a guest (no account), a closed poll, a poll or
   * an answer that does not exist.
   */
  public static vote(which: string, answer: string): Promise<PollDone | Refusal> {
    return logic().vote(which, answer);
  }

  /**
   * End an ordinary poll: its totals are recorded and its ballots sealed in
   * the vote's secrecy mode and kept.
   * Only who asked it ends it; a vote that is about something is its
   * owner's (a jury's is the court's).
   */
  public static end(which: string): Promise<PollTotals | Refusal> {
    return logic().end(which);
  }

  /**
   * ⭐ The clerk asks a vote about `about` — the key of what it belongs to
   * (`court:case:7`, an advisory jury): secret, its tallies hidden until it
   * closes, ended only by its owner. Its number.
   */
  @CallSecurity(FromCourt)
  public static askFor(question: string, answers: readonly string[], about: string): Promise<number> {
    return logic().askFor(question, answers, about);
  }

  /** The clerk ends a vote it asked (a jury's, at the verdict or the lapse): its totals, recorded. */
  @CallSecurity(FromCourt)
  public static endFor(vote: number): Promise<PollTotals> {
    return logic().endFor(vote);
  }

  /** A vote's recorded totals — null while it is open (a jury's tallies are hidden until it closes). */
  @CallSecurity(FromCourt)
  public static totalsOf(vote: number): Promise<PollTotals | null> {
    return logic().totalsOf(vote);
  }

  /**
   * ⭐ Open an ordinary poll in a named secrecy mode, asked as the acting
   * body (who may then `poll end` it): the test world's staging of the
   * modes no command offers yet (privacy-holes N13). Its number.
   */
  @TestOnly('No command opens a vote by mode yet; a poll is asked with `poll ask`, and is secret and changeable.')
  public static askForTest(question: string, answers: readonly string[], secrecy: VoteSecrecy): Promise<number> {
    return logic().askForTest(question, answers, secrecy);
  }

  /**
   * ⭐ Every row the ballot store holds for vote `vote`, exactly as stored —
   * the drive's read that each mode keeps its promise where it is stored
   * (privacy-holes N13).
   */
  @TestOnly('Nothing in the game reads a ballot row; `poll <#>` reads a vote and its totals.')
  public static storedBallotsForTest(vote: number): Promise<Record<string, unknown>[]> {
    return logic().storedBallotsForTest(vote);
  }
}

SecurityApi.decorateApiClass(VoteApi);
