/**
 * What Post mode shows (forums W7, D24) — the place in the board list
 * (Home, the `/forum` commons, or one board), the open thread, the feed's
 * sort, and whether **Create post** is open — and the live records each
 * reads. Kept in the store, so leaving the mode and coming back puts you
 * where you were.
 *
 * ⭐ Post mode opens on **Home**, sorted **Hot** (requirements § Defaults).
 */

import React from "react";
import type { ForumEntryRecord, ForumSubjectRecord, ForumSubscriptionScope } from "@saxonberg/types";
import { useStore } from "../../store";
import { asEntries, subscribeForumScope, unsubscribeForumScope } from "../../store/forumActions";
import type { ForumSort } from "./sort";

/** Where in the board list: Home (followed), the `/forum` commons, or one board. */
export type PostPlace = { kind: "home" } | { kind: "all" } | { kind: "board"; path: string };

/** The feed's three orders (the requirements' **Hot / New / Top**). */
export type PostSort = Extract<ForumSort, "hot" | "new" | "top">;

export const POST_SORTS: readonly { sort: PostSort; label: string }[] = [
  { sort: "hot", label: "Hot" },
  { sort: "new", label: "New" },
  { sort: "top", label: "Top" },
];

export interface PostView {
  place: PostPlace;
  /** The open thread's root id, or null for the feed. */
  thread: string | null;
  sort: PostSort;
  /** Create post is open (on a board). */
  creating: boolean;
}

export const DEFAULT_POST_VIEW: PostView = { place: { kind: "home" }, thread: null, sort: "hot", creating: false };

/** The commons' root: its boards are the `/forum (all)` feed. */
export const COMMONS = "/forum";
/** The Compact's root: its boards are the **Compact** group. */
export const COMPACT = "/compact";

/** A subject with a board on it — what Post mode lists. */
export function hasBoard(s: ForumSubjectRecord): boolean {
  return s.surfaces.includes("open-forum") || s.surfaces.includes("ordered-forum");
}

/** A subject whose open board can stand in a Reddit feed (an argument board is not ranked). */
export function hasOpenBoard(s: ForumSubjectRecord): boolean {
  return s.surfaces.includes("open-forum");
}

/** Is `path` at or under `root`? */
export function under(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}

/**
 * ⭐ The board list's groups, by who holds the board's path (requirements
 * § The screen): the Compact's boards under `/compact`, the boards the
 * reader holds, and (owner, after W7) **Shared with you** — a board the
 * reader may read that is none of those and not in the `/forum` commons
 * (whose boards the `/forum` feed already lists). Home and `/forum` are
 * feeds, not lists.
 */
export function groupBoards(subjects: readonly ForumSubjectRecord[]): {
  yours: ForumSubjectRecord[];
  compact: ForumSubjectRecord[];
  shared: ForumSubjectRecord[];
} {
  const boards = subjects.filter(hasBoard).sort((a, b) => a.path.localeCompare(b.path));
  return {
    compact: boards.filter((s) => under(s.path, COMPACT)),
    yours: boards.filter((s) => s.held === true && !under(s.path, COMPACT)),
    shared: boards.filter((s) => s.held !== true && !under(s.path, COMPACT) && !under(s.path, COMMONS)),
  };
}

/** A board's name as a list or a feed row says it: the last word of its path (`tavern-talk`). */
export function boardName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1) || path;
}

/**
 * The boards a place's feed reads: Home the ones the reader CHOSE to follow
 * (`forum follow` — owner, after W7: *Home is what you chose*), `/forum` the
 * commons', a board itself.
 */
export function feedPaths(place: PostPlace, subjects: readonly ForumSubjectRecord[]): string[] {
  if (place.kind === "board") return [place.path];
  const open = subjects.filter(hasOpenBoard);
  const picked =
    place.kind === "home" ? open.filter((s) => s.followed === true) : open.filter((s) => under(s.path, COMMONS));
  return picked.map((s) => s.path).sort();
}

/**
 * Keep one forum scope per board in `paths` open for as long as the caller
 * is mounted, and answer their thread roots together — a feed across
 * boards is the union of the boards' own live listings.
 */
export function useBoardFeeds(paths: readonly string[]): ForumEntryRecord[] {
  const key = paths.join("\n");
  const [ids, setIds] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (key === "") {
      setIds([]);
      return;
    }
    const opened = key.split("\n").map((path) => {
      const scope: ForumSubscriptionScope = { kind: "board", id: path, organizer: "open" };
      return subscribeForumScope(scope);
    });
    setIds(opened);
    return () => {
      for (const id of opened) unsubscribeForumScope(id);
    };
  }, [key]);
  const records = useStore((s) => s.forumRecords);
  return React.useMemo(
    () => ids.flatMap((id) => asEntries(records[id]).filter((r) => r.parent === null)),
    [ids, records],
  );
}

/** Keep a thread's scope open while it is shown; answer its records (root and every reply). */
export function useThreadRecords(threadId: string | null): ForumEntryRecord[] | null {
  const [id, setId] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (threadId === null) {
      setId(null);
      return;
    }
    const opened = subscribeForumScope({ kind: "thread", id: threadId });
    setId(opened);
    return () => unsubscribeForumScope(opened);
  }, [threadId]);
  const records = useStore((s) => (id === null ? undefined : s.forumRecords[id]));
  return React.useMemo(() => (records === undefined ? null : asEntries(records)), [records]);
}

/** An entry's short id as commands print it (`#6b29`), from the record. */
export function shortOf(r: ForumEntryRecord): string {
  return r.short ?? r.id;
}

/** How long ago, as a feed row says it (the screen's `3h`): `0m`, `5m`, `3h`, `2d`. */
export function ageOf(createdAt: number, now: number = Date.now()): string {
  const s = Math.max(0, Math.floor((now - createdAt) / 1000));
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  if (s < 86_400 * 365) return `${Math.floor(s / 86_400)}d`;
  return `${Math.floor(s / (86_400 * 365))}y`;
}

/** Quote a command word that has spaces or quotes in it. */
export function quoteWord(s: string): string {
  return /[\s"\\]/.test(s) || s === "" ? `"${s.replace(/(["\\])/g, "\\$1")}"` : s;
}
