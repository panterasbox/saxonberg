/**
 * How a board's threads are ordered on the client — Hot · New · Top (and
 * the old forum view's Controversial). The server ships every record's
 * true score; sorting is the reader's, over the live set, so a vote moves
 * a row without a round trip.
 *
 * ⚠ The Hot rule mirrors the server's (`ForumsLogic`'s `hotScore`, used by
 * `forum read --sort hot`): log-scaled net score plus a linear recency
 * term, ~12.5h worth one unit of log10(score). Change both or neither.
 */

import type { ForumEntryRecord } from "@saxonberg/types";

export type ForumSort = "new" | "top" | "hot" | "controversial";

/** Recency window, in seconds: an entry's age adds `createdAt_s / WINDOW` to its Hot rank. */
const HOT_RECENCY_WINDOW_SECONDS = 45_000;

const sign = (n: number): number => (n > 0 ? 1 : n < 0 ? -1 : 0);

/** The Hot rank: log-scaled votes + a linear recency term. */
export function hotRank(r: ForumEntryRecord): number {
  return (
    sign(r.score) * Math.log10(Math.max(Math.abs(r.score), 1)) +
    r.createdAt / 1000 / HOT_RECENCY_WINDOW_SECONDS
  );
}

const controversy = (r: ForumEntryRecord): number =>
  r.up > 0 && r.down > 0
    ? (r.up + r.down) * (Math.min(r.up, r.down) / Math.max(r.up, r.down))
    : 0;

/** `records` in `mode`'s order (a new array). */
export function sortRecords(records: readonly ForumEntryRecord[], mode: ForumSort): ForumEntryRecord[] {
  const list = [...records];
  switch (mode) {
    case "top":
      return list.sort((a, b) => b.score - a.score);
    case "hot":
      return list.sort((a, b) => hotRank(b) - hotRank(a));
    case "controversial":
      return list.sort((a, b) => controversy(b) - controversy(a));
    case "new":
    default:
      return list.sort((a, b) => b.createdAt - a.createdAt);
  }
}

/** A board's feed: pinned threads first (newest first among them), then the rest in `mode`'s order. */
export function sortFeed(records: readonly ForumEntryRecord[], mode: ForumSort): ForumEntryRecord[] {
  const pinned = sortRecords(records.filter((r) => r.pinned === true), "new");
  return [...pinned, ...sortRecords(records.filter((r) => r.pinned !== true), mode)];
}
