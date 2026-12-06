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
 *
 * ⭐ **Closed by an act, its totals are written and its ballots kept** —
 * each in its mode's closed form (privacy-holes D9; `Ballot`), so a recount
 * can be made and no secret one names a voter.
 *
 * ⭐ **Not here yet, and why** — who may vote, how a ballot weighs and how a
 * vote ends would each hold one value on every row today (any account · one
 * each · by an act); the legislature build adds them (votes.md § The four
 * settings).
 *
 * ⚠ Written only by `VoteLogic`.
 *
 * Module category: a record class (the `Hire` category).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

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
}
