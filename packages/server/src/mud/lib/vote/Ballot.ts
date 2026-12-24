/**
 * Ballot — one row of the `ballots` collection: *one ballot on one vote,
 * stored as the vote's secrecy mode keeps it* (privacy-holes D9; court plan
 * D29 before it).
 *
 * | field | says |
 * |---|---|
 * | `vote` | the vote's PATH (paths D8: a vote is the `vote` document under what asked it) — on every row; no path leads from the vote to a ballot |
 * | `voter` | the account, as moderation writes it (`account:<userId>`) — on a **public** vote's ballot, and on an open **secret, final** vote's roll row |
 * | `slip` | a **secret, changeable** vote's key for the ballot: a keyed digest of the vote and the account while it is open (`PersistApi.keyedDigest`), a random value once it has closed |
 * | `answer` | the answer's number (1 is the first) — absent on a roll row and an urn row |
 * | `urn` · `rev` | a **secret, final** vote's answers, each inserted at a random position, and the urn's revision — on that vote's one urn row |
 * | `subject` · `sinceS` | a **standing-counted public** ballot's holder (the identity path whose standing weighs it) and the real second it took its answer — the ramp's start (floor D10, D14) |
 * | `ranking` | a **ranked** vote's ballot: the answers in the order ranked (1 is the first answer). ⭐ No ballot ever carries a weight (G5) |
 * | `wipedWithAccounts` | `true` on a ballot of a vote that dies with the accounts at the nightly reset (floor D32) |
 *
 * ⭐ **Each mode stored honestly** — the row keeps the promise, not only
 * the projection:
 *
 * | mode | while open | once closed |
 * |---|---|---|
 * | public | `{ vote, voter, answer }`, one per account; voting again replaces it | kept as it is |
 * | secret, changeable | `{ vote, slip, answer }`, one per account; voting again replaces it | each `slip` replaced by a random value — nobody, the key's holder included, can pair an account with an answer; kept |
 * | secret, final | a roll row `{ vote, voter }` per voter (a second ballot is refused) and one urn row `{ vote, urn, rev }` | the roll deleted; the urn kept |
 *
 * ⭐ **A standing-counted public vote** (a bill's: floor D6) keeps
 * `{ vote, voter, subject, answer, sinceS }`; a holder who drops their
 * position keeps an answerless `{ vote, voter }` row — it weighs and counts
 * nothing, and says the account once held one (G8). **A ranked vote** is
 * secret and changeable: `{ vote, slip, ranking }` while open, each ranking
 * re-inserted alone and shuffled at the close.
 *
 * ⭐ **A field this mode does not keep is not stored** — null here, and
 * left off the row ({@link Ballot.toDocument}), so a copy of the store
 * shows exactly what the mode keeps.
 *
 * ⚠ Stated limits (votes.md, `schema/ballots.yaml`): whoever holds the
 * server's secret and a copy taken while a changeable vote is open can
 * recompute a slip; two copies taken one ballot apart show that ballot of
 * a final vote; a crash between a final vote's roll and its urn leaves a
 * voter on the roll with no answer (the roll is longer than the urn).
 *
 * ⚠ Written only by `VoteLogic`.
 *
 * Module category: a record class (the `Hire` category).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

export default class Ballot extends Document {
  static collectionName = Collections.Ballots;
  static fieldMeta: FieldMeta = {
    vote: { persistent: true },
    voter: { persistent: true },
    slip: { persistent: true },
    answer: { persistent: true },
    urn: { persistent: true },
    rev: { persistent: true },
    subject: { persistent: true },
    sinceS: { persistent: true },
    ranking: { persistent: true },
    wipedWithAccounts: { persistent: true },
  };

  vote = '';
  voter: string | null = null;
  slip: string | null = null;
  answer: number | null = null;
  urn: number[] | null = null;
  rev: number | null = null;
  subject: string | null = null;
  sinceS: number | null = null;
  ranking: number[] | null = null;
  wipedWithAccounts: true | null = null;

  /** A secret, final vote's urn row. */
  public isUrn(): boolean {
    return Array.isArray(this.urn);
  }

  /** A public ballot: the voter beside the answer. */
  public isPublic(): boolean {
    return this.voter !== null && this.answer !== null;
  }

  /** A secret, final vote's roll row: who has voted, and no answer. */
  public isRoll(): boolean {
    return this.voter !== null && this.answer === null && !this.isUrn();
  }

  /**
   * ⭐ A field this ballot's mode does not keep is left off the row, not
   * stored as null: the store shows only what the mode keeps.
   */
  protected override toDocument(): Record<string, unknown> {
    const doc = super.toDocument();
    for (const field of ['voter', 'slip', 'answer', 'urn', 'rev', 'subject', 'sinceS', 'ranking', 'wipedWithAccounts'] as const) {
      if (doc[field] === null || doc[field] === undefined) delete doc[field];
    }
    // ⭐ A secret row carries no time (D92): when a slip, a roll row or an
    // urn was written is when somebody voted. Only a public ballot — the
    // voter beside the answer, nothing hidden — keeps its timestamps.
    if (!this.isPublic()) {
      delete doc.createdAt;
      delete doc.updatedAt;
    }
    return doc;
  }
}
