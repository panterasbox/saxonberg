/**
 * Vote — one row of the `votes` collection: *a question put to a vote, its
 * answers, and — once it ends — its totals*. One substrate for every vote
 * (the owner, 2026-12-04): the show's polls, the court's advisory jury, and
 * the legislature's votes when that build comes (docs/subsystems/votes.md).
 *
 * | field | says |
 * |---|---|
 * | `n` | the number people type (`poll vote 4 2`) |
 * | `question` · `answers` | what is asked, and the 2–6 answers in order (answer 1 first) |
 * | `about` | the key of the thing the vote belongs to (`court:case:7`); null on an ordinary poll. Non-null: its owner ends it |
 * | `tallyWhileOpen` | are its tallies read while it is open — true for a show's poll, false for a jury |
 * | `secrecy` | how its ballots are stored — `public`, `secret-final` or `secret-changeable` ({@link VoteSecrecy}); absent on an old row reads as `secret-changeable` |
 * | `opener` | who asked it — an identity path; null: its owner's logic (the court's clerk) |
 * | `host` | the player whose overlay shows it; null on a vote that has an owner |
 * | `openedAt` · `closedAt` | when it opened; when it ended (null while open) |
 * | `totals` | the count per answer, written when it ends (null while open) |
 * | `counting` | how a ballot weighs — `standing` (its holder's standing, ramped by how long it has been held: floor D10); absent = one each (`heads`) |
 * | `electorate` | who may cast — `compact` (an account's Compact character only: floor D14); absent = any account |
 * | `method` | `ranked` (each ballot ranks the answers; counted in rounds at the close: floor D30); absent = one answer each (`plurality`) |
 * | `weighs` | whose roll a standing-counted vote counts and how a member weighs ({@link RollRef}) — read at the close of a ranked vote |
 * | `closesAtS` | the game second it ends on its own (closed on the first read at or after it); absent = ended by an act |
 * | `rounds` | a closed ranked vote's rounds — each one's totals, never a name or a ballot's weight (G5) |
 * | `wipedWithAccounts` | `true` on a vote that dies with the accounts at the nightly reset (floor D32); absent on every poll and jury, which the reset keeps |
 *
 * ⭐ **Closed by an act, its totals are written and its ballots kept** —
 * each in its mode's closed form (privacy-holes D9; `Ballot`), so a recount
 * can be made and no secret one names a voter.
 *
 * ⭐ **The settings a poll and a jury never use are left off their rows**
 * (floor P2 flag 4): `counting`, `electorate`, `method`, `weighs`,
 * `closesAtS`, `rounds` and `wipedWithAccounts` are absent — never stored
 * null — on every vote but the legislature's, and read through their
 * getters, which give the poll's value for an absent one.
 *
 * ⚠ Written only by `VoteLogic`.
 *
 * Module category: a record class (the `Hire` category).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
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
const LEGISLATURE_FIELDS = ['counting', 'electorate', 'method', 'weighs', 'closesAtS', 'rounds', 'wipedWithAccounts'] as const;

export default class Vote extends Document {
  static collectionName = Collections.Votes;
  static fieldMeta: FieldMeta = {
    n: { persistent: true },
    question: { persistent: true },
    answers: { persistent: true },
    about: { persistent: true },
    tallyWhileOpen: { persistent: true },
    secrecy: { persistent: true },
    opener: { persistent: true },
    host: { persistent: true },
    openedAt: { persistent: true },
    closedAt: { persistent: true },
    totals: { persistent: true },
    counting: { persistent: true },
    electorate: { persistent: true },
    method: { persistent: true },
    weighs: { persistent: true },
    closesAtS: { persistent: true },
    rounds: { persistent: true },
    wipedWithAccounts: { persistent: true },
  };

  n = 0;
  question = '';
  answers: string[] = [];
  about: string | null = null;
  tallyWhileOpen = true;
  secrecy: VoteSecrecy = 'secret-changeable';
  opener: string | null = null;
  host: string | null = null;
  openedAt = 0;
  closedAt: number | null = null;
  totals: number[] | null = null;
  counting: VoteCounting | null = null;
  electorate: VoteElectorate | null = null;
  method: VoteMethod | null = null;
  weighs: RollRef | null = null;
  closesAtS: number | null = null;
  rounds: RankedRound[] | null = null;
  wipedWithAccounts: true | null = null;

  /**
   * How its ballots are stored. ⭐ A row from before the modes has no
   * `secrecy` (or a stale value) — it reads as `secret-changeable`, which is
   * how every such vote was taken.
   */
  public getSecrecy(): VoteSecrecy {
    return Vote.isSecrecy(this.secrecy) ? this.secrecy : 'secret-changeable';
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

  /** Who may cast — absent (every poll and jury): any account. */
  public getElectorate(): VoteElectorate {
    return this.electorate === 'compact' ? 'compact' : 'account';
  }

  /** One answer each, or a ranking — absent (every poll and jury): one answer. */
  public getMethod(): VoteMethod {
    return this.method === 'ranked' ? 'ranked' : 'plurality';
  }

  /**
   * ⭐ Has its time come — a vote that ends on its own at `closesAtS`,
   * still open at game second `nowS`? (Closed on read: floor D11's shape.)
   */
  public isDue(nowS: number): boolean {
    return this.isOpen() && this.closesAtS !== null && nowS >= this.closesAtS;
  }

  /**
   * ⭐ A field a poll or a jury does not use is left off the row, never
   * stored null — so a copy of the store shows which votes are the
   * legislature's, and the nightly reset's `wipedWithAccounts: null` keeps
   * exactly the rest.
   */
  protected override toDocument(): Record<string, unknown> {
    const doc = super.toDocument();
    for (const field of LEGISLATURE_FIELDS) {
      if (doc[field] === null || doc[field] === undefined) delete doc[field];
    }
    return doc;
  }
}
