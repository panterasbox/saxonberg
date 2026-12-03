/**
 * Poll — one row of the `polls` collection: *a question put to whoever
 * has an account, its answers, and — once it ends — its totals* (court
 * plan, new substrate 3).
 *
 * Two kinds of one record, told apart by `jury`:
 *
 * - an **ordinary poll** — the host of a show asks it (`poll ask`), it
 *   stays open until whoever asked it ends it, and its tallies are live;
 * - an **advisory jury** — the court's clerk asks it when a case is
 *   contested and ends it when the case is decided or lapses; its tallies
 *   are hidden until it closes.
 *
 * | field | says |
 * |---|---|
 * | `n` | the poll number people type (`poll vote 4 2`) |
 * | `question` · `answers` | what is asked, and the 2–6 answers in order (answer 1 first) |
 * | `jury` · `case` | an advisory jury, and the case it advises (null on an ordinary poll) |
 * | `opener` | who asked it — an identity path; null: the court's clerk |
 * | `host` | the player whose overlay shows it; null on a jury's poll |
 * | `openedAt` · `closedAt` | when it opened; when it ended (null while open) |
 * | `totals` | the count per answer, written when it ends (null while open) |
 * | `salt` | the secret each ballot's voter is hashed with (D8); never read out |
 *
 * ⭐ **Only totals are recorded** (D8): while a poll is open its votes are
 * `Ballot` rows; when it ends they are counted into `totals` and deleted.
 *
 * ⚠ Written only by `PollLogic`.
 *
 * Module category: a record class (the `Hire` category).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

/** The fewest and the most answers a poll may have (the requirements: 2–6). */
export const POLL_MIN_ANSWERS = 2;
export const POLL_MAX_ANSWERS = 6;

export default class Poll extends Document {
  static collectionName = Collections.Polls;
  static fieldMeta: FieldMeta = {
    n: { persistent: true },
    question: { persistent: true },
    answers: { persistent: true },
    jury: { persistent: true },
    case: { persistent: true },
    opener: { persistent: true },
    host: { persistent: true },
    openedAt: { persistent: true },
    closedAt: { persistent: true },
    totals: { persistent: true },
    salt: { persistent: true },
  };

  n = 0;
  question = '';
  answers: string[] = [];
  jury = false;
  case: number | null = null;
  opener: string | null = null;
  host: string | null = null;
  openedAt = 0;
  closedAt: number | null = null;
  totals: number[] | null = null;
  salt = '';

  /** Is it still taking votes? */
  public isOpen(): boolean {
    return this.closedAt === null;
  }
}
