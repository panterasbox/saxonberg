/**
 * PollApi — polls (the court build): a question put to whoever has an
 * account, 2–6 answers, **one vote per account** and a **secret ballot**.
 *
 * Two kinds of one record:
 *
 * - an **ordinary poll** — the host of a show asks it (`poll ask`), anyone
 *   with an account votes (`poll vote`), its tallies are live, and whoever
 *   asked it ends it (`poll end`);
 * - an **advisory jury** — the court's clerk asks it when a case is
 *   contested ({@link PollApi.askFor}) and ends it at the verdict or the
 *   lapse ({@link PollApi.endFor}); its tallies are hidden until it closes,
 *   everywhere — no read here returns them while it is open.
 *
 * ⭐ **Who may ask is decided in the logic** (D10), never by a validator on
 * the view: today the host — the body whose stream runs a program whose
 * pen it holds (`StreamApi.programGate`). A seat that names its show is a
 * later build (G2), and one more leg there.
 *
 * ⭐ **Only totals are recorded** (D8): votes are ballots, keyed by the
 * account hashed with the poll's own salt; when the poll ends they are
 * counted into its totals and deleted. No static returns a ballot or a
 * voter.
 *
 * Statics take numbers and words: the asker or voter is the execution
 * context's actor (`lint:object-verbs`).
 *
 * A thin forwarding shell: the logic lives in the hot-reloadable
 * {@link PollLogic} singleton at `/platform/idea/api/poll`.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { Refusal } from '../lib/errors';
import { PollLogic } from '../platform/idea/api/PollLogic';
import type { StreamPoll } from '@saxonberg/types';

/**
 * ⭐ One poll as anyone may read it. `tally` and `numbered` are null while
 * the tallies are hidden — an advisory jury that is still open.
 */
export interface PollRow {
  poll: number;
  question: string;
  /** An advisory jury. */
  jury: boolean;
  /** The case a jury advises; null on an ordinary poll. */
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

/** Only the court's own logic asks, ends and reads an advisory jury. */
const FromCourt = SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic');

const LOGIC_PATH = '/platform/idea/api/poll';
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/PollLogic', import.meta.url));

/** Resolve the HMR-able PollLogic singleton (sync). */
function logic(): PollLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'PollLogic') as typeof PollLogic | null) ?? PollLogic)(),
  );
}

export class PollApi {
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
   * account (D8) — any character of it; voting again replaces it until the
   * poll closes. Refused for a guest (no account), a closed poll, a poll or
   * an answer that does not exist.
   */
  public static vote(which: string, answer: string): Promise<PollDone | Refusal> {
    return logic().vote(which, answer);
  }

  /**
   * End an ordinary poll: its totals are recorded and its ballots deleted.
   * Only who asked it ends it; a jury's poll is the court's.
   */
  public static end(which: string): Promise<PollTotals | Refusal> {
    return logic().end(which);
  }

  /**
   * ⭐ The clerk asks an advisory jury for case `forCase`: tallies hidden
   * until it closes. Its number.
   */
  @CallSecurity(FromCourt)
  public static askFor(question: string, answers: readonly string[], forCase: number): Promise<number> {
    return logic().askFor(question, answers, forCase);
  }

  /** The clerk ends a jury's poll (at the verdict or the lapse): its totals, recorded. */
  @CallSecurity(FromCourt)
  public static endFor(poll: number): Promise<PollTotals> {
    return logic().endFor(poll);
  }

  /** A poll's recorded totals — null while it is open (a jury's tallies are hidden until it closes). */
  @CallSecurity(FromCourt)
  public static totalsOf(poll: number): Promise<PollTotals | null> {
    return logic().totalsOf(poll);
  }
}

SecurityApi.decorateApiClass(PollApi);
