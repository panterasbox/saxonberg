/**
 * Ballot — one row of the `poll_ballots` collection: *one account's vote on
 * one open poll* (court plan, new substrate 3; D8).
 *
 * | field | says |
 * |---|---|
 * | `poll` | the poll's number |
 * | `voter` | `sha256(poll.salt + ':' + userId)` — the account, hashed with the poll's own salt |
 * | `answer` | the answer's number (1 is the first) |
 *
 * ⭐ **One vote per account** is the unique `(poll, voter)` index: a second
 * vote from any character of the account writes the same row again
 * (voting again replaces it until close). A row per vote, never a list on
 * the poll — concurrent votes on one row would fork it.
 *
 * ⭐ **A secret ballot**: nothing reads a ballot out — not its voter, not its
 * answer. The ballots are counted, and when the poll ends they are
 * counted into `Poll.totals` and deleted. The hash keeps a casual read of
 * the database from naming a voter; it is not a defense against the
 * operator, and nothing here claims one.
 *
 * ⚠ Written only by `PollLogic`.
 *
 * Module category: a record class (the `Hire` category).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

export default class Ballot extends Document {
  static collectionName = Collections.PollBallots;
  static fieldMeta: FieldMeta = {
    poll: { persistent: true },
    voter: { persistent: true },
    answer: { persistent: true },
  };

  poll = 0;
  voter = '';
  answer = 0;
}
