/**
 * LaborEvent — one **play bucket**: an account's activity over one bucket
 * of real time (Standing Act S.1, `labor.bucketSeconds`), kept as the RAW
 * FACTS draw is computed from (standing plan D8). One document per
 * (account, bucket) in the `labor_events` collection.
 *
 * ⭐ **Raw facts, never a score.** A row holds which acts touched which
 * paths — the place each act ran in, the things it bound, the texts it
 * read, the clauses it ran — and nothing the meter decided. The week's draw
 * (Standing Act A.2–A.4) is computed from these rows at the week's close,
 * so any later meter can be recomputed from them (the metering slate's
 * open question). That is why the collection is kept across the nightly
 * wipe (`reset: keep`).
 *
 * ⭐ **The account, never the character.** Two characters of one account in
 * one bucket are one row: a unit of play is the person's, and a second
 * body does not make a second bucket. `actors` names the characters that
 * acted in it (identity paths).
 *
 * The act lists index into `paths` (and `clauses`) so a path touched by
 * every act is stored once. No act id, no time inside the bucket, no
 * argument text — counts by path, clause and bucket only.
 *
 * A plain `Document` (not Stuff): the row IS the record. Written by
 * `LaborLogic` alone (the open bucket's flushes: the roll, a sign-out, the
 * week's close, a graceful shutdown).
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';

/** One act within a bucket: indexes into the row's `paths` and `clauses`. */
export interface LaborAct {
  /** The place the act ran in (its template path's index), if any. */
  place?: number;
  /** The things the act bound (indexes into `paths`). */
  things: number[];
  /** The texts the act read (indexes into `paths`). */
  texts: number[];
  /** The bound clauses the act ran (indexes into `clauses`). */
  clauses: number[];
}

export default class LaborEvent extends Document {
  static collectionName = Collections.LaborEvents;
  static fieldMeta: FieldMeta = {
    account: { persistent: true },
    bucket: { persistent: true },
    seconds: { persistent: true },
    actors: { persistent: true },
    paths: { persistent: true },
    clauses: { persistent: true },
    acts: { persistent: true },
  };

  /** The account (`account:<id>`) — one row per account per bucket. */
  account = '';
  /** The bucket's opening instant, epoch ms (the week it falls in is read from it). */
  bucket = 0;
  /** The bucket's length in seconds when it was kept (S.1 at the time). */
  seconds = 0;
  /** The account's characters that acted in it (identity paths). */
  actors: string[] = [];
  /** Every path an act touched, each once. */
  paths: string[] = [];
  /** Every bound clause an act ran, each once (citations). */
  clauses: string[] = [];
  /** Each act's facts. */
  acts: LaborAct[] = [];
}
