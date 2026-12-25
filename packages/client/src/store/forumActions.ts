/**
 * forumActions — the IO boundary for the forum slice, peer to
 * `reactionActions` / `consoleActions`. The store stays pure state; this
 * file wires the forum source's `subscription-result` / `-delta` /
 * `-error` envelopes into store actions and offers the outbound ops.
 *
 * Writes ride the command bus as REAL command strings (the GUI builds the
 * same strings the CLI types — scriptable / aliasable / replayable). Votes
 * + navigation are plain strings; post/reply carry the multi-line body on
 * the `fields` side-channel.
 */

import type {
  ForumChannelMemberRecord,
  ForumEntryRecord,
  ForumSubjectRecord,
  ForumChange,
  ForumSubscriptionScope,
  ForumSubscriptionSnapshot,
  SubscriptionDeltaEnvelope,
  SubscriptionErrorEnvelope,
  SubscriptionResultEnvelope,
} from "@saxonberg/types";
import { SUBSCRIPTION_SOURCES } from "@saxonberg/types";
import { useStore, type ForumProjectedRecord } from "./index";
import { websocketClient } from "../services/websocket";

/**
 * Narrow a subscription's records to the kind its scope produces.
 *
 * ⭐ The store holds ONE `forumRecords` map because two maps could
 * disagree about which subscription is which. The narrowing happens
 * here, at the read, by asking the record about its own shape — a cast
 * would assert the scope's kind rather than check it, and a `subjects`
 * subscription rendered as entries is a blank board with no error.
 */
export function asSubjects(
  records: readonly ForumProjectedRecord[] | undefined,
): ForumSubjectRecord[] {
  return (records ?? []).filter(
    (r): r is ForumSubjectRecord => "surfaces" in r,
  );
}

export function asEntries(
  records: readonly ForumProjectedRecord[] | undefined,
): ForumEntryRecord[] {
  return (records ?? []).filter(
    (r): r is ForumEntryRecord => !("surfaces" in r) && !("present" in r),
  );
}

/** A `channel` subscription's members (forums W8). */
export function asMembers(
  records: readonly ForumProjectedRecord[] | undefined,
): ForumChannelMemberRecord[] {
  return (records ?? []).filter(
    (r): r is ForumChannelMemberRecord => "present" in r,
  );
}

let installed = false;

/** Register the forum envelope handlers exactly once (app bootstrap). */
export function registerForumHandlers(): void {
  if (installed) return;
  installed = true;
  // ⭐ One wire for every source (navigation-server D1): only the forum
  // source's subscriptions are this slice's.
  const mine = (id: string): boolean =>
    websocketClient.sourceOf(id) === SUBSCRIPTION_SOURCES.forum;
  websocketClient.onEnvelope("subscription-result", (env) => {
    const e = env as SubscriptionResultEnvelope<ForumSubscriptionSnapshot>;
    if (!mine(e.subscriptionId)) return;
    useStore
      .getState()
      .applyForumResult(e.subscriptionId, e.snapshot.scope, e.snapshot.records);
  });
  websocketClient.onEnvelope("subscription-delta", (env) => {
    const e = env as SubscriptionDeltaEnvelope;
    if (!mine(e.subscriptionId)) return;
    useStore.getState().applyForumDelta(e.subscriptionId, e.changes as ForumChange[]);
  });
  // Errors are non-fatal for v1 — log + drop the dead subscription's cache.
  websocketClient.onEnvelope("subscription-error", (env) => {
    const e = env as SubscriptionErrorEnvelope;
    if (!mine(e.subscriptionId)) return;
    console.warn(
      `forum subscription ${e.subscriptionId} error: ${e.reason}`,
      e.detail,
    );
    useStore.getState().clearForumSubscription(e.subscriptionId);
  });
}

/** Open a forum subscription for the given scope; returns the subscriptionId. */
export function subscribeForumScope(scope: ForumSubscriptionScope): string {
  return websocketClient.subscribeForum(scope);
}

export function unsubscribeForumScope(subscriptionId: string): void {
  websocketClient.unsubscribe(subscriptionId);
  useStore.getState().clearForumSubscription(subscriptionId);
}

// ── Outbound forum COMMANDS (real command strings) ───────────────────

/** Cast a vote — a plain command string; the score updates via a delta. */
export function castForumVote(entryId: string, direction: "up" | "down"): void {
  websocketClient.sendCommand(`forum vote ${entryId} ${direction}`);
}

/** Post a thread; the multi-line body rides the `fields` side-channel. */
export function postForumThread(
  subject: string,
  body: string,
  title?: string,
): void {
  const verb = title
    ? `forum post ${subject} --title ${quote(title)}`
    : `forum post ${subject}`;
  // The body field is dual-source; the GUI supplies it via `fields` (the
  // command string still carries a real verb + selectors).
  websocketClient.sendCommand(verb, { fields: { body } });
}

/** Reply to an entry; the body rides the `fields` side-channel. */
export function replyForumEntry(entryId: string, body: string): void {
  websocketClient.sendCommand(`forum reply ${entryId}`, { fields: { body } });
}

/** The three argument-board contribution valences → reply flags. */
export type ArgumentValence = "pro" | "con" | "rebut";

/**
 * Attach a typed claim on an argument board — a real
 * `forum reply <parent> --pro|--con|--rebut` string with the body on the
 * `fields` side-channel (the same path the CLI types).
 */
export function attachArgumentClaim(
  parentId: string,
  valence: ArgumentValence,
  body: string,
): void {
  websocketClient.sendCommand(`forum reply ${parentId} --${valence}`, {
    fields: { body },
  });
}

/** Mark an ordered board matured (its holder only, server-side). */
export function matureArgument(subject: string): void {
  websocketClient.sendCommand(`forum mature ${subject}`);
}

/**
 * Point the forum at a board: a subject's PATH and which of its two boards
 * (D49). Called from within the forum layout, so it sets only the nav
 * target — the layout is the server-authoritative `cockpit.layout` axis
 * and is not flipped here (no client-side auto-switch). An empty path is
 * the landing list.
 *
 * ⚠ The organizer travels beside the path: a subject lighting both forum
 * surfaces has one path and two boards, and a path-only subscription gets
 * the server's default (the open one) however you got here.
 */
export function openForumBoard(
  subject: string,
  organizer?: "open" | "ordered" | null,
): void {
  useStore.getState().setForumNav({
    subject: subject === "" ? null : subject,
    organizer: organizer ?? null,
    threadId: null,
  });
}

export function openForumThread(threadId: string): void {
  useStore.getState().setForumNav({ threadId });
}

function quote(s: string): string {
  // Minimal shell-style quoting for a title that may contain spaces.
  return `"${s.replace(/"/g, '\\"')}"`;
}
