/**
 * What Chat mode shows (forums W8, D24) — the open channel or direct
 * conversation — and the arithmetic every part of it shares: which of your
 * channels go in which group, what is unread, what names you, and who a
 * direct conversation is with. Kept in the store, so leaving the mode and
 * coming back puts you where you were.
 *
 * ⭐⭐ **Unread is the client's arithmetic** (D11): the lines it already
 * holds, against the `chatReadAt` the subject record carries for the
 * reader. The server pushes nothing per line. A channel counts as read
 * while its `channel` subscription is open on screen.
 *
 * ⭐ Chat mode opens on the last channel you read (requirements § Defaults):
 * the newest `chatReadAt` among your channels.
 */

import React from "react";
import type { ForumChannelMemberRecord, ForumSubjectRecord, RosterRow } from "@saxonberg/types";
import type { Frame } from "../../store";
import { useStore } from "../../store";
import { asMembers, subscribeForumScope, unsubscribeForumScope } from "../../store/forumActions";
import { parseMml, type MmlNode } from "../../lib/mml/parseMml";
import { findFirstTag, findFirstTagAny } from "../../lib/templates/renderHelpers";
import { isLawSubject } from "../govern/floorWords";
import { quoteWord } from "../post/postView";

/** A channel (a subject's chat, by its path) or a direct conversation. */
export type ChatPlace =
  | { kind: "channel"; path: string }
  /**
   * A direct conversation: `key` tells it apart (the other person's id, or
   * a group's handle) and `name` is how it is shown. A group's carries the
   * command a line to it starts with (`chat <handle>`); a person's is asked as
   * the line goes ({@link sendCommandFor}), since they may have left.
   */
  | { kind: "dm"; key: string; name: string; send?: string };

export interface ChatView {
  place: ChatPlace | null;
  /**
   * When each direct conversation was last on screen, this session (epoch
   * ms, by `key`). ⚠ A direct message has no read mark on the account yet —
   * the `channel` scope reads subjects only. Until one is opened it counts
   * from `since`, so a reload does not call old messages new.
   */
  dmReadAt: Record<string, number>;
  /** When this session began (epoch ms). */
  since: number;
  /** **Browse** is open in the stage (W11): every channel you may read, to find and follow. */
  browsing?: boolean;
}

/** The Compact's root: its channels are the **Compact** group. */
export const COMPACT = "/compact";
/** The Saxonberg Post's channels (its title extent): the **Saxonberg Post** group. */
export const POST_CHANNELS = "/world/saxonberg/post";
/** The commons' root: its channels are the **`/forum`** group. */
export const COMMONS = "/forum";

/** Is `path` at or under `root`? */
function under(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}

/** A channel's name as the list and the composer say it — the last word of its path (`floor`, `help`). */
export function channelName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1) || path;
}

/** A subject with its chat lit — a channel. */
export function hasChat(s: ForumSubjectRecord): boolean {
  return s.surfaces.includes("open-chat");
}

/**
 * ⭐ Your channels, grouped by who holds the channel's path (requirements
 * § Names), in Post mode's words (owner, after W7): **Compact**,
 * **Saxonberg Post**, **`/forum`**, **Your boards** (you hold the path) and
 * **Shared with you** (the rest you may read). Each channel stands in the
 * first group it fits, in that order but with your own before the commons
 * — a board you started under `/forum` is yours, as Post mode lists it.
 * "Your" channels are the ones you hear — every channel you may read is
 * followed until you `chat leave` or `forum unfollow` it.
 */
export function groupChannels(subjects: readonly ForumSubjectRecord[]): {
  compact: ForumSubjectRecord[];
  post: ForumSubjectRecord[];
  commons: ForumSubjectRecord[];
  yours: ForumSubjectRecord[];
  shared: ForumSubjectRecord[];
} {
  // ⭐ A statute's chat is never listed (W11): laws are Browse › Laws and Govern's.
  const mine = subjects
    .filter((s) => hasChat(s) && s.followed !== false && !isLawSubject(s))
    .sort((a, b) => a.path.localeCompare(b.path));
  const out = {
    compact: [] as ForumSubjectRecord[],
    post: [] as ForumSubjectRecord[],
    commons: [] as ForumSubjectRecord[],
    yours: [] as ForumSubjectRecord[],
    shared: [] as ForumSubjectRecord[],
  };
  for (const s of mine) {
    if (under(s.path, COMPACT)) out.compact.push(s);
    else if (under(s.path, POST_CHANNELS)) out.post.push(s);
    else if (s.held === true) out.yours.push(s);
    else if (under(s.path, COMMONS)) out.commons.push(s);
    else out.shared.push(s);
  }
  return out;
}

/** The channel you read last — the newest `chatReadAt` among your channels — or null. */
export function lastReadChannel(subjects: readonly ForumSubjectRecord[]): string | null {
  let best: ForumSubjectRecord | null = null;
  for (const s of subjects) {
    if (!hasChat(s) || s.chatReadAt === undefined) continue;
    if (best === null || s.chatReadAt > (best.chatReadAt ?? 0)) best = s;
  }
  return best?.path ?? null;
}

/** A channel's lines among the frames held: its `channel:<path>` tag (a backfilled line too), else the live payload. */
export function channelFrames(frames: readonly Frame[], path: string): Frame[] {
  const tag = `channel:${path}`;
  return frames.filter((f) => f.tags?.includes(tag) || f.channelId === path);
}

/** A line you sent — the actor's own copy. */
export function isOwn(f: Frame): boolean {
  return f.tags?.includes("audience:actor") ?? false;
}

/** Does a line name `identity` in a mention? */
export function mentions(f: Frame, identity: string | null): boolean {
  return identity !== null && f.body.includes(`who="${identity}"`);
}

/** The unread lines among `lines` — someone else's, after `readAt` (none read: every one). */
export function unreadOf(lines: readonly Frame[], readAt: number | undefined): Frame[] {
  return lines.filter((f) => !isOwn(f) && f.timestamp > (readAt ?? 0));
}

/** A line as the stream shows it: who said it and the message's own MML. */
export interface ChatLine {
  frame: Frame;
  /** The speaker as the line names them (`You` on your own copy). */
  sender: MmlNode[];
  /** The speaker's name as text, when the line names a body (for a reply's `@`). */
  senderName: string | null;
  /** The `<msg>` region's children — the message itself. */
  message: MmlNode[];
  pinned: boolean;
}

/** The text of a node list. */
function textOf(nodes: readonly MmlNode[]): string {
  return nodes.map((n) => (n.kind === "text" ? n.text : textOf(n.children))).join("");
}

/**
 * Read a chat or direct line's parts out of its body: the speaker (an actor
 * tag, or the text before the colon — `You`, a handle) and the `<msg>`
 * region. A line with no `<msg>` (a hand-composed one) is all message.
 */
export function chatLineOf(frame: Frame): ChatLine {
  const tree = parseMml(frame.body);
  const msg = findFirstTag(tree, "msg");
  const actor = findFirstTagAny(tree, ["player", "npc", "thing"]);
  let sender: MmlNode[] = actor ? [actor] : [];
  if (!actor && msg) {
    // `[floor] You: …` / `[floor] A weaver: …` — the words before the colon.
    const flat = textOf(tree);
    const before = flat.slice(0, flat.indexOf(":")).replace(/^\[[^\]]*\]\s*/, "").trim();
    if (before) sender = [{ kind: "text", text: before }];
  }
  return {
    frame,
    sender,
    senderName: actor ? textOf(actor.children).trim() || null : null,
    message: msg ? msg.children : tree,
    pinned: msg?.attrs.pinned === "true",
  };
}

/** A line's time as the stream shows it (`10:02`). */
export function timeOf(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * ⭐ Your direct conversations, from the lines you hold (the boundary: no
 * search of people who are not here): a one-to-one `dm` by the other
 * person — the first body its line names that is not you — and a group's
 * thread by its handle. Newest first.
 */
export function directConversations(
  frames: readonly Frame[],
  selfStuffId: string | null,
): { place: Extract<ChatPlace, { kind: "dm" }>; lines: Frame[] }[] {
  const out = new Map<string, { place: Extract<ChatPlace, { kind: "dm" }>; lines: Frame[]; last: number }>();
  // What you said to somebody signed out: their line names them in words alone,
  // so it joins the conversation held under that name, if there is one.
  const toNobodyHere: { name: string; frame: Frame }[] = [];
  const add = (place: Extract<ChatPlace, { kind: "dm" }>, f: Frame): void => {
    const at = out.get(place.key) ?? { place, lines: [], last: 0 };
    at.lines.push(f);
    at.last = Math.max(at.last, f.timestamp);
    out.set(place.key, at);
  };
  for (const f of frames) {
    if (f.topic.startsWith("speech.comms")) {
      // A group's opening line rides the handle its follow-ups use.
      if (f.channelId) {
        add({ kind: "dm", key: f.channelId, name: f.channelId, send: `chat ${f.channelId}` }, f);
        continue;
      }
      const other = actorsOf(parseMml(f.body)).find((a) => a.attrs["stuff-id"] !== selfStuffId);
      const id = other?.attrs["stuff-id"];
      if (!other || !id) {
        const named = isOwn(f) ? / → ([^:]+):/.exec(textOf(parseMml(f.body)))?.[1]?.trim() : undefined;
        if (named) toNobodyHere.push({ name: named, frame: f });
        continue;
      }
      add({ kind: "dm", key: id, name: textOf(other.children).trim() }, f);
      continue;
    }
    // A group's thread: a chat line on a handle, not a path.
    const handle = f.tags?.find((t) => t.startsWith("channel:"))?.slice("channel:".length) ?? f.channelId;
    if (f.topic.startsWith("speech.channel") && handle && !handle.startsWith("/")) {
      add({ kind: "dm", key: handle, name: handle, send: `chat ${handle}` }, f);
    }
  }
  for (const { name, frame } of toNobodyHere) {
    const held = [...out.values()].sort((a, b) => b.last - a.last).find((c) => sameName(c.place.name, name));
    add(held?.place ?? { kind: "dm", key: `name:${name.toLowerCase()}`, name }, frame);
  }
  for (const c of out.values()) c.lines.sort((a, b) => a.timestamp - b.timestamp);
  return [...out.values()].sort((a, b) => b.last - a.last).map(({ place, lines }) => ({ place, lines }));
}

/** Every actor tag in a tree, in order. */
function actorsOf(nodes: readonly MmlNode[]): Extract<MmlNode, { kind: "tag" }>[] {
  const out: Extract<MmlNode, { kind: "tag" }>[] = [];
  for (const n of nodes) {
    if (n.kind !== "tag") continue;
    if (n.tag === "player" || n.tag === "npc" || n.tag === "thing") out.push(n);
    else out.push(...actorsOf(n.children));
  }
  return out;
}

/** The lines a place shows, from the frames held. */
export function placeFrames(frames: readonly Frame[], place: ChatPlace, selfStuffId: string | null): Frame[] {
  if (place.kind === "channel") return channelFrames(frames, place.path);
  return directConversations(frames, selfStuffId).find((c) => c.place.key === place.key)?.lines ?? [];
}

/** Are two places the same one? */
export function samePlace(a: ChatPlace | null, b: ChatPlace | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.kind === "channel") return b.kind === "channel" && a.path === b.path;
  return b.kind === "dm" && a.key === b.key;
}

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * The command a line to `place` is sent with; the message rides the `fields`
 * side-channel.
 *
 * ⭐ A person is named by who they are while `online` shows exactly one by that
 * name (`@<id>`, wherever and in whatever body). Somebody it does not show has
 * signed out, and only their NAME reaches them, as a contact of yours. A name
 * that is a description (*a weaver*) is nobody's to look up, so the body the
 * line came from is named.
 */
export function sendCommandFor(place: ChatPlace, online: readonly RosterRow[] = []): string {
  if (place.kind === "channel") return `chat ${place.path}`;
  if (place.send !== undefined) return place.send;
  const here = online.filter((r) => r.recognized && sameName(r.header.trim(), place.name));
  if (here.length === 1 && here[0]!.address !== undefined) return `dm ${here[0]!.address}`;
  const described = /^(an?|the|some|someone)\b/i.test(place.name);
  if (!place.key.startsWith("name:") && (described || here.length > 0)) return `dm #${place.key}`;
  return `dm ${quoteWord(place.name)}`;
}

/**
 * Keep a channel's `channel` subscription open while it is on screen —
 * which is also what marks it read (D11) — and answer its members, live.
 */
export function useChannelMembers(path: string | null): ForumChannelMemberRecord[] | null {
  const [id, setId] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (path === null) {
      setId(null);
      return;
    }
    const opened = subscribeForumScope({ kind: "channel", id: path });
    setId(opened);
    return () => unsubscribeForumScope(opened);
  }, [path]);
  const records = useStore((s) => (id === null ? undefined : s.forumRecords[id]));
  return React.useMemo(() => (records === undefined ? null : asMembers(records)), [records]);
}
