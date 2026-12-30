/**
 * Vote — *a question put to a vote, its answers, and — once it ends — its
 * totals*, as the vote logic reads its `vote` document (paths D8, S5). One
 * substrate for every vote (the owner, 2026-12-04): the show's polls, the
 * court's advisory jury and the legislature's votes
 * (docs/subsystems/votes.md). ⭐ Its identity is its PATH: a vote lies under
 * what asked it (`<case>/jury`, `<subject>/polls/<n>`,
 * `<body>/bills/<n>/votes/<version>`, `<body>/elections/<n>/vote`), and
 * its ballots are keyed by that path in `ballots` — never a document.
 *
 * | field | says |
 * |---|---|
 * | `path` · `parent` · `n` | where it is kept, what asked it, and its number under that parent (a named vote is 1) |
 * | `question` · `answers` | what is asked, and the 2–6 answers in order (answer 1 first) |
 * | `owned` | its parent's keeper runs it (the court's jury, the floor's votes): only that keeper ends it |
 * | `tallyWhileOpen` | are its tallies read while it is open — true for a show's poll, false for a jury |
 * | `secrecy` | how its ballots are stored — `public`, `secret-final` or `secret-changeable` ({@link VoteSecrecy}) |
 * | `opener` | who asked it — an identity path; null: its parent's keeper |
 * | `host` | the player whose overlay shows it; null on an owned vote |
 * | `openedAt` · `closedAt` | when it opened; when it ended (null while open) |
 * | `totals` | the count per answer, written when it ends (null while open) |
 * | `electorate` | who may cast — `account` (any account) or `compact` (an account's Compact character only: floor D14) |
 * | `counting` | how a ballot weighs — `standing` (floor D10); absent = one each (`heads`) |
 * | `method` | `ranked` (counted in rounds at the close: floor D30); absent = one answer each |
 * | `weighs` | whose roll a standing-counted vote counts and how a member weighs ({@link RollRef}) |
 * | `closesAtS` | the real second (epoch, front-page D1) it ends on its own (closed on the first read at or after it) |
 * | `rounds` | a closed ranked vote's rounds — each one's totals, never a name or a ballot's weight (G5) |
 * | `wipedWithAccounts` | `true` on a vote that dies with the accounts at the nightly reset (floor D32) |
 *
 * ⭐ **The settings a poll and a jury never use are left off their
 * documents** (floor P2 flag 4): `counting`, `method`, `weighs`,
 * `closesAtS`, `rounds` and `wipedWithAccounts` — read through the getters,
 * which give the poll's value for an absent one.
 *
 * ⚠ Built and filed only by `VoteLogic`. Module category: a named value
 * object (the record is the `vote` document).
 */

import type { Stock } from '../standing/InfluenceStanding';

/** The fewest and the most answers a vote may have (the requirements: 2–6). */
export const VOTE_MIN_ANSWERS = 2;
export const VOTE_MAX_ANSWERS = 6;

/**
 * ⭐ How a vote's ballots are stored (privacy-holes D9) — each mode stored
 * honestly, so the row itself keeps the promise:
 *
 * - `public` — who voted how, kept;
 * - `secret-changeable` — a voter may change their ballot until close; the
 *   row carries a keyed slip, not the account, and the slip is replaced by
 *   a random value at close (today's mode, every poll and jury);
 * - `secret-final` — one ballot, never changed; who has voted and the
 *   answers are stored apart and never joined.
 *
 * No command offers a mode yet (separation-of-powers-slate § 7v).
 */
export type VoteSecrecy = 'public' | 'secret-final' | 'secret-changeable';

/** How a ballot weighs: one each, or its holder's standing ramped by how long it has been held (floor D10). */
export type VoteCounting = 'heads' | 'standing';

/** Who may cast: any account, or an account's Compact character only (floor D14). */
export type VoteElectorate = 'account' | 'compact';

/** One answer per ballot, or a ranking of the answers counted in rounds (floor D30). */
export type VoteMethod = 'plurality' | 'ranked';

/**
 * ⭐⭐ **Whose roll a vote counts, and how a member weighs** (bodies plan
 * B5, D125) — self-contained, so the vote row alone says whose ballots
 * weigh what at its close:
 *
 * - `{ kind: 'stock', stock }` — every account whose Compact character has
 *   standing in the stock (a house of the Compact's legislature);
 * - `{ kind: 'position', organization, position }` — the holders of an
 *   organization's seat, on the durable record (`EmploymentApi.rollOf`);
 * - `{ kind: 'group', group }` — the members of the group kept at the
 *   path `group` (paths D5).
 *
 * `weighs` is `standing` (a stock roll's default: each member's scalar) or
 * `heads` (one each). The roll is read by `VoteLogic.rollOf`, and nowhere
 * else. ⚠ Two characters of one account are one roll row — a vote keeps
 * one ballot per account.
 */
export interface RollRef {
  source:
    | { kind: 'stock'; stock: Stock }
    | { kind: 'position'; organization: string; position: string }
    | { kind: 'group'; group: string };
  weighs: 'standing' | 'heads';
}

/**
 * ⭐ One round of a ranked count (G5): the weight standing behind each
 * answer (answer 1 first; 0 for one already dropped), the weight of the
 * ballots with no continuing answer, the answers dropped after it, and —
 * on the last round — the winner or the tied. Never a name, never one
 * ballot's weight.
 */
export interface RankedRound {
  totals: number[];
  exhausted: number;
  dropped: number[];
  winner: number | null;
  tied: number[];
}

/** The fields a poll and a jury never use — left off their rows, never stored null. */
const LEGISLATURE_FIELDS = ['counting', 'method', 'weighs', 'closesAtS', 'rollAt', 'rounds', 'wipedWithAccounts'] as const;

export default class Vote {
  /** Where it is kept — its identity, and its ballots' key. */
  public readonly path: string;
  parent: string;
  n: number;
  question: string;
  answers: string[];
  owned: boolean;
  tallyWhileOpen: boolean;
  secrecy: VoteSecrecy;
  opener: string | null;
  host: string | null;
  openedAt: number;
  closedAt: number | null;
  totals: number[] | null;
  electorate: VoteElectorate;
  counting: VoteCounting | null;
  method: VoteMethod | null;
  weighs: RollRef | null;
  closesAtS: number | null;
  /**
   * ⭐ The real instant (epoch ms) its roll was read as of — its own close,
   * however late that close is taken (#319). Written once, with `closedAt`,
   * so a close cut off half way is finished against the same roll. The
   * instant and never the roll: a weight beside a name is what a secret vote
   * does not keep.
   */
  rollAt: number | null;
  rounds: RankedRound[] | null;
  wipedWithAccounts: true | null;

  /** A vote read from its document (`data`) at `path` — or a new one, to be filed there. */
  constructor(path: string, data: Readonly<Record<string, unknown>>) {
    const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    this.path = path;
    this.parent = str(data.parent) ?? '';
    this.n = num(data.n) ?? 0;
    this.question = typeof data.question === 'string' ? data.question : '';
    this.answers = Array.isArray(data.answers) ? data.answers.map(String) : [];
    this.owned = data.owned === true;
    this.tallyWhileOpen = data.tallyWhileOpen !== false;
    this.secrecy = Vote.isSecrecy(data.secrecy) ? data.secrecy : 'secret-changeable';
    this.opener = str(data.opener);
    this.host = str(data.host);
    this.openedAt = num(data.openedAt) ?? 0;
    this.closedAt = num(data.closedAt);
    this.totals = Array.isArray(data.totals) ? data.totals.map(Number) : null;
    this.electorate = data.electorate === 'compact' ? 'compact' : 'account';
    this.counting = data.counting === 'standing' ? 'standing' : null;
    this.method = data.method === 'ranked' ? 'ranked' : null;
    this.weighs = data.weighs !== null && typeof data.weighs === 'object' ? (data.weighs as RollRef) : null;
    this.closesAtS = num(data.closesAtS);
    this.rollAt = num(data.rollAt);
    this.rounds = Array.isArray(data.rounds) ? (data.rounds as RankedRound[]) : null;
    this.wipedWithAccounts = data.wipedWithAccounts === true ? true : null;
  }

  /**
   * ⭐ The document it is filed as: `open` exactly while it takes ballots,
   * and every field a poll or a jury does not use left off — never stored
   * null — so a copy of the store shows which votes are the legislature's,
   * and the nightly reset's `wipedWithAccounts: null` keeps exactly the rest.
   */
  public toData(): Record<string, unknown> {
    const doc: Record<string, unknown> = {
      parent: this.parent,
      open: this.isOpen(),
      question: this.question,
      answers: [...this.answers],
      owned: this.owned,
      tallyWhileOpen: this.tallyWhileOpen,
      secrecy: this.secrecy,
      opener: this.opener,
      host: this.host,
      openedAt: this.openedAt,
      closedAt: this.closedAt,
      totals: this.totals,
      electorate: this.electorate,
      counting: this.counting,
      method: this.method,
      weighs: this.weighs,
      closesAtS: this.closesAtS,
      rollAt: this.rollAt,
      rounds: this.rounds,
      wipedWithAccounts: this.wipedWithAccounts,
    };
    for (const field of LEGISLATURE_FIELDS) {
      if (doc[field] === null || doc[field] === undefined) delete doc[field];
    }
    return doc;
  }

  /** How its ballots are stored (a document without a known mode reads as `secret-changeable`). */
  public getSecrecy(): VoteSecrecy {
    return this.secrecy;
  }

  /** Is `word` one of the three modes? (A union, not a list content may extend: the modes are a design.) */
  private static isSecrecy(word: unknown): word is VoteSecrecy {
    return word === 'public' || word === 'secret-final' || word === 'secret-changeable';
  }

  /** Is it still taking votes? */
  public isOpen(): boolean {
    return this.closedAt === null;
  }

  /** How its ballots weigh — absent (every poll and jury): one each. */
  public getCounting(): VoteCounting {
    return this.counting === 'standing' ? 'standing' : 'heads';
  }

  /** Who may cast — every vote states it (`account` unless the asker said `compact`). */
  public getElectorate(): VoteElectorate {
    return this.electorate;
  }

  /** One answer each, or a ranking — absent (every poll and jury): one answer. */
  public getMethod(): VoteMethod {
    return this.method === 'ranked' ? 'ranked' : 'plurality';
  }

  /**
   * ⭐ Has its time come — a vote that ends on its own at `closesAtS`,
   * still open at real second `nowS`? (Closed on read: floor D11's shape.)
   */
  public isDue(nowS: number): boolean {
    return this.isOpen() && this.closesAtS !== null && nowS >= this.closesAtS;
  }
}
