/**
 * Ballot — one row of the `ballots` collection: *one account's vote on one
 * open vote* (court plan D29, superseding D8's salted hash).
 *
 * | field | says |
 * |---|---|
 * | `vote` | the vote's number |
 * | `voter` | the account, as moderation writes it: `account:<userId>` |
 * | `answer` | the answer's number (1 is the first) |
 *
 * ⭐ **One vote per account** is the unique `(vote, voter)` index: a second
 * vote from any character of the account writes the same row again
 * (voting again replaces it until close). A row per vote, never a list on
 * the vote — concurrent votes on one row would fork it.
 *
 * ⭐ **Secrecy is the projection's, not the row's.** The row stores who
 * voted; on a `secret` vote (every vote today) no static, return value, log
 * line or projection ever names a voter — the ballots are only counted.
 * On a vote that is not secret, who voted how may be read; no read path
 * for it exists yet (votes.md § The four settings — the attach point).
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
    answer: { persistent: true },
  };

  vote = 0;
  voter = '';
  answer = 0;
}
