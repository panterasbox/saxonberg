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
 *   contested ({@link VoteApi.askFor}, kept at the case's `jury`) and ends it at the
 *   verdict or the lapse ({@link VoteApi.endFor}); its tallies are hidden
 *   until it closes, everywhere — no read here returns them while it is open.
 * - **the legislature's votes** (floor W1) — a bill version's, public and
 *   counted by standing ({@link VoteApi.houseCount}), and a Speaker
 *   election's, secret and ranked ({@link VoteApi.rankedResult}): asked,
 *   cast and read only by `FloorLogic`. The poll surfaces never see one.
 *
 * ⭐ **Who may ask is decided in the logic** (D10), never by a validator on
 * the view: the parent's keeper (paths D8) — the court for its jury, the
 * floor for its votes, and for a show's poll whoever holds the show's
 * subject (`/compact/executive/show`, the Office of the Prime Minister's).
 *
 * ⭐⭐ **A vote is kept under what asked it** (paths D8) — a `vote` document
 * at its parent's path, numbered per parent; its ballots are keyed by that
 * path in `ballots`, and no path leads to one.
 *
 * ⭐ **Each secrecy mode is stored honestly** (privacy-holes D9): a vote is
 * `public`, `secret-changeable` (every vote the game asks today) or
 * `secret-final`, and its ballots are stored so that the store itself keeps
 * the promise — a changeable ballot under a keyed slip (random once
 * closed), a final vote's voters apart from its answers. On a secret vote
 * no static, return value or log line names a voter. Closed by an act, a
 * vote's totals are written and its ballots kept in the mode's closed form.
 *
 * Statics take numbers, paths and words: the asker or voter is the execution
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
import type { RankedRound, RollRef, VoteCounting, VoteElectorate, VoteMethod, VoteSecrecy } from '../lib/vote/Vote';
import type { HouseCount } from '../lib/vote/HouseCount';
import type { RollMember } from './standing';
import { VoteLogic } from '../platform/idea/api/VoteLogic';
import type { StreamPoll } from '@saxonberg/types';

/**
 * ⭐ One poll as anyone may read it. `tally` and `numbered` are null while
 * the tallies are hidden — an advisory jury that is still open.
 */
export interface PollRow {
  /** Its number under its parent — the parent's own (paths D8). */
  poll: number;
  /** Whose it is, in words — `the show`, `case 1 at the court` (paths W7). */
  owner: string;
  /** The words `--in` names its parent by — `show`, `cases/1`. */
  in: string;
  question: string;
  /** An advisory jury — derived: the vote is kept at a court case's `jury`. */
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

/** A poll as its embed reads it (forums, owner after W8/W9) — see {@link VoteApi.embed}. */
export interface PollEmbed {
  row: PollRow;
  /** The parent's path — `poll vote <poll> <answer> --in <parent>`. */
  parent: string;
  /** The answers, in order — each a vote button's label. */
  answers: string[];
  /** Whether whoever is acting may vote in it now (an account, the poll open). */
  votable: boolean;
}

/** A poll's totals once it has ended. */
export interface PollTotals {
  poll: number;
  /** Whose it is, in words (`the show`). */
  owner: string;
  answers: string[];
  /** One count per answer, in the answers' order. */
  counts: number[];
  /** The totals in words: `harbor 4 · mill 2 · bridge 1`. */
  words: string;
}

/** A poll voted in — its number under its parent, whose it is, and the answer taken (`mill`). */
export interface PollDone {
  poll: number;
  owner: string;
  answer: string;
}

/** `ask`'s answer: the poll opened (its number, whose, and its numbered answers in words), or the refusal. */
export type PollAsked = { poll: number; owner: string; question: string; choices: string } | Refusal;

/**
 * ⭐ Where a vote is kept (paths D8): UNDER WHAT ASKED IT — `under` the
 * parent's path, `as` its place there: a named leaf (`{ leaf: 'jury' }` —
 * a case's jury, an election's `vote`) or a folder numbered per parent
 * (`{ folder: 'polls' }` takes the next; `{ folder: 'votes', n: 2 }` a
 * bill's second version). Every asker passes one; nothing else decides it.
 */
export interface VoteWhere {
  under: string;
  as: { leaf: string; folder?: never; n?: never } | { folder: string; n?: number; leaf?: never };
}

/**
 * ⭐ A vote its owner asks and runs (floor D6, D30; the court's jury through
 * {@link VoteApi.askFor}). Every setting but the first four is absent on a
 * poll and a jury, and stored only when given.
 */
export interface OwnedVoteSpec {
  question: string;
  answers: readonly string[];
  /** Where it is kept — under what asked it (paths D8, G4). */
  where: VoteWhere;
  secrecy: VoteSecrecy;
  /** `standing`: a ballot weighs its holder's standing, ramped (D10). */
  counting?: VoteCounting;
  /** `compact`: only an account's Compact character casts (D14). */
  electorate?: VoteElectorate;
  /** `ranked`: each ballot ranks the answers; counted in rounds at the close (D30). */
  method?: VoteMethod;
  /** Whose roll the vote counts and how a member weighs (bodies D125) — a ranked vote's, read at the close. */
  weighs?: RollRef;
  /** The real second (epoch, front-page D1) it ends on its own. */
  closesAtS?: number;
  /** It dies with the accounts at the nightly reset (D32). */
  wipedWithAccounts?: boolean;
}

/** A house's rule, as the count takes it — its two shares and its ramp in real seconds (floor D10, front-page D1). */
export interface HouseRuleShares {
  carryShare: number;
  quorumShare: number;
  buildPeriodS: number;
}

/** One held position on a public vote: whose (an identity path), which answer, since which real second (front-page D1). */
export interface VotePosition {
  subject: string;
  answer: number;
  sinceS: number;
}

/**
 * ⭐ A closed ranked vote as anyone may read it (G5): each round's totals and
 * the rankings, in no order that says who cast them — never a name, never a
 * ballot's weight.
 */
export interface RankedResult {
  /** The vote's path. */
  vote: string;
  answers: string[];
  rounds: RankedRound[];
  rankings: number[][];
  /** The answer that won, or null — a tie, or an empty ballot box. */
  winner: number | null;
  /** The answers left level (a runoff among them), or none. */
  tied: number[];
}

/** Only the court's own logic asks, ends and reads a vote that is about something (today: its advisory jury). */
const FromCourt = SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic');

/** Only the legislature's logic asks and runs its votes (floor S7). */
const FromFloor = SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic');

/** The Compact-character lock asks whether an account holds an open position (floor D14). */
const FromCompact = SecurityPolicies.FromModule('/platform/idea/api/CompactLogic#CompactLogic');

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
  public static one(which: string, under?: string): Promise<PollRow | Refusal> {
    return logic().one(which, under);
  }

  /**
   * ⭐ A poll placed in a post or a release by `{{poll:<path>}}` (forums,
   * owner after W8/W9), for whoever is acting: its row (the tally everyone
   * reads, or null while hidden), its parent's path (what `poll vote … --in`
   * names), and whether they may vote in it now — the same two checks
   * {@link vote} makes (an account, an open poll). Null when there is no
   * poll at `path` or they may not read it — one answer for both, so the
   * embed says *not available to you* and never whether it exists. Gated to
   * the stamp (the wiki registry) and the `poll` component (seen as the renderer that runs it).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/registry/WikiRegistry'),
      SecurityPolicies.FromModule('/lib/wiki/components/poll#component'),
      // The renderer runs a component under its time budget, which is the frame a gate sees (as `ForumsApi.entryStanding`).
      SecurityPolicies.FromModule('/platform/idea/WikiRenderer'),
    ),
  )
  public static embed(path: string): Promise<PollEmbed | null> {
    return logic().embed(path);
  }

  /**
   * ⭐ Ask an ordinary poll under the show's subject
   * (`/compact/executive/show/polls/<n>`, numbered there): the question, and
   * its answers as typed (one word each, or a quoted phrase). Refused unless
   * the acting body holds the subject's pen — the Office of the Prime
   * Minister's, so the PM (paths D8) — and unless there are 2–6 answers.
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
  public static vote(which: string, answer: string, under?: string): Promise<PollDone | Refusal> {
    return logic().vote(which, answer, under);
  }

  /**
   * End an ordinary poll: its totals are recorded and its ballots sealed in
   * the vote's secrecy mode and kept.
   * Only who asked it ends it; a vote that is about something is its
   * owner's (a jury's is the court's).
   */
  public static end(which: string, under?: string): Promise<PollTotals | Refusal> {
    return logic().end(which, under);
  }

  /**
   * ⭐ The clerk asks a vote kept `where` — under the case it advises
   * (`<case>/jury`, an advisory jury): secret, its tallies hidden until it
   * closes, ended only by its keeper. Its path.
   */
  @CallSecurity(FromCourt)
  public static askFor(question: string, answers: readonly string[], where: VoteWhere): Promise<string> {
    return logic().askOwned({ question, answers, where, secrecy: 'secret-changeable' });
  }

  /** The clerk ends a vote it asked (a jury's, at the verdict or the lapse): its totals, recorded. */
  @CallSecurity(FromCourt)
  public static endFor(vote: string): Promise<PollTotals> {
    return logic().endFor(vote);
  }

  /** A vote's recorded totals — null while it is open (a jury's tallies are hidden until it closes). */
  @CallSecurity(FromCourt)
  public static totalsOf(vote: string): Promise<PollTotals | null> {
    return logic().totalsOf(vote);
  }

  /**
   * ⭐ Open a vote its owner runs (floor S7): a bill version's
   * standing-counted public vote, an election's ranked one. Its path.
   * `askFor` is this, for the court.
   */
  @CallSecurity(FromFloor)
  public static askOwned(spec: OwnedVoteSpec): Promise<string> {
    return logic().askOwned(spec);
  }

  /**
   * The acting body's ballot on an owned vote — a position (an answer's
   * number) or a ranking (the answers' numbers, first choice first).
   * Refused for anyone who is not their account's Compact character on a
   * Compact vote, and on a vote that is not open.
   */
  @CallSecurity(FromFloor)
  public static cast(n: string, answer: number | readonly number[]): Promise<Refusal | null> {
    return logic().cast(n, answer);
  }

  /** The acting body stops holding its position on a continuous vote — the row stays, answerless (G8). False: it held none. */
  @CallSecurity(FromFloor)
  public static drop(n: string): Promise<boolean> {
    return logic().drop(n);
  }

  /** End an owned vote (a version leaving the floor; a bill enacted or lapsed). */
  @CallSecurity(FromFloor)
  public static closeOwned(n: string): Promise<void> {
    return logic().closeOwned(n);
  }

  /** One house's count of a standing-counted vote, against `roll`, by `rule`, at real second `atS` (front-page D1) (now by default). */
  @CallSecurity(FromFloor)
  public static houseCount(n: string, roll: RollRef, rule: HouseRuleShares, atS?: number): Promise<HouseCount> {
    return logic().houseCount(n, roll, rule, atS);
  }

  /**
   * ⭐ A roll as a count reads it (bodies plan B6): every member — an
   * account, the character whose ballot counts, its weight — of a stock's
   * standing, a seat's holders or a stored group's members, weighed by
   * standing or one each. The one door for every roll kind.
   */
  @CallSecurity(FromFloor)
  public static rollOf(roll: RollRef): Promise<RollMember[]> {
    return logic().rollOf(roll);
  }

  /** Who holds which answer on a **public** vote. */
  @CallSecurity(FromFloor)
  public static positionsOf(n: string): Promise<VotePosition[]> {
    return logic().positionsOf(n);
  }

  /**
   * ⭐ The acting voter's OWN ranking on an open ranked vote — read back to
   * them alone (owner, 2026-12-11), by their own slip, never by a name; null
   * when they hold none, may not vote in it, or it is closed.
   */
  @CallSecurity(FromFloor)
  public static ownRanking(n: string): Promise<number[] | null> {
    return logic().ownRanking(n);
  }

  /** A closed ranked vote's rounds and rankings — no names, no weights (G5); null while open. */
  @CallSecurity(FromFloor)
  public static rankedResult(n: string): Promise<RankedResult | null> {
    return logic().rankedResult(n);
  }

  /** Does the account hold a position on an open standing-counted vote? (The Compact-character lock, D14.) */
  @CallSecurity(FromCompact)
  public static holdsOpenPosition(accountKey: string): Promise<boolean> {
    return logic().holdsOpenPosition(accountKey);
  }

  /** Did the account ever hold a ballot on any of these votes — a dropped one included (G8)? */
  @CallSecurity(FromFloor)
  public static everCast(ns: readonly string[], accountKey: string): Promise<boolean> {
    return logic().everCast(ns, accountKey);
  }

  /**
   * ⭐ Open an ordinary poll in a named secrecy mode, asked as the acting
   * body (who may then `poll end` it): the test world's staging of the
   * modes no command offers yet (privacy-holes N13), under the show's
   * subject. Its path.
   */
  @TestOnly('No command opens a vote by mode yet; a poll is asked with `poll ask`, and is secret and changeable.')
  public static askForTest(question: string, answers: readonly string[], secrecy: VoteSecrecy): Promise<string> {
    return logic().askForTest(question, answers, secrecy);
  }

  /**
   * ⭐ Every row the ballot store holds for vote `vote`, exactly as stored —
   * the drive's read that each mode keeps its promise where it is stored
   * (privacy-holes N13).
   */
  @TestOnly('Nothing in the game reads a ballot row; `poll <#>` reads a vote and its totals.')
  public static storedBallotsForTest(vote: string): Promise<Record<string, unknown>[]> {
    return logic().storedBallotsForTest(vote);
  }
}

SecurityApi.decorateApiClass(VoteApi);
