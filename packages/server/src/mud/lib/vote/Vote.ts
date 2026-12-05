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
 * | `secret` | a secret ballot: nothing may ever name a voter. True on every vote today |
 * | `opener` | who asked it — an identity path; null: its owner's logic (the court's clerk) |
 * | `host` | the player whose overlay shows it; null on a vote that has an owner |
 * | `openedAt` · `closedAt` | when it opened; when it ended (null while open) |
 * | `totals` | the count per answer, written when it ends (null while open) |
 *
 * ⭐ **Closed by an act, only totals are kept**: while the vote is open its
 * votes are `Ballot` rows; when it ends they are counted into `totals` and
 * deleted. A continuous vote (later) keeps its ballots.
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

export default class Vote extends Document {
  static collectionName = Collections.Votes;
  static fieldMeta: FieldMeta = {
    n: { persistent: true },
    question: { persistent: true },
    answers: { persistent: true },
    about: { persistent: true },
    tallyWhileOpen: { persistent: true },
    secret: { persistent: true },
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
  secret = true;
  opener: string | null = null;
  host: string | null = null;
  openedAt = 0;
  closedAt: number | null = null;
  totals: number[] | null = null;

  /** Is it still taking votes? */
  public isOpen(): boolean {
    return this.closedAt === null;
  }
}
