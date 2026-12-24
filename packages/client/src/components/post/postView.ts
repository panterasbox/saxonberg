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
import type { RefOpener } from "../MmlRenderer";
import { isLawSubject } from "../govern/floorWords";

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
  /** **Browse** is open in the stage (W11): every board you may read, to find and follow. */
  browsing?: boolean;
}

export const DEFAULT_POST_VIEW: PostView = { place: { kind: "home" }, thread: null, sort: "hot", creating: false };

/** The commons' root: its boards are the `/forum (all)` feed. */
export const COMMONS = "/forum";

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
 * ⭐ The board list (W11, owner: *"You only wanna show your active subs"*):
 * the boards you CHOSE to follow, by path — never a statute (a law's board
 * is in Browse › Laws and in Govern). Discovery is Browse's.
 */
export function followedBoards(subjects: readonly ForumSubjectRecord[]): ForumSubjectRecord[] {
  return subjects
    .filter((s) => hasBoard(s) && s.followed === true && !isLawSubject(s))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * A board's unread on the list (W11): the *new* replies the feed rows held
 * for it say — the client's arithmetic over what it already holds (D11),
 * never a read of its own. A board whose feed is not open counts nothing.
 */
export function unreadByBoard(roots: readonly ForumEntryRecord[]): Map<string, number> {
  const out = new Map<string, number>();
  const seen = new Set<string>();
  for (const r of roots) {
    if (r.parent !== null || seen.has(r.id)) continue;
    seen.add(r.id);
    const n = r.newCount ?? 0;
    if (n > 0) out.set(r.subject, (out.get(r.subject) ?? 0) + n);
  }
  return out;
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

/**
 * ⭐ Where Post mode opens a reference clicked elsewhere (owner, after the
 * walk: in Chat mode a board, law, thread or post opens in Post mode, not a
 * `forum read` the chat filter hides): a board or a law is that board; a
 * thread or a post opens the thread it is in (the source answers a post's
 * id with its thread). `null` — not Post mode's to open (wiki, help, bill).
 */
export function postViewForRef(kind: string, to: string): Partial<PostView> | null {
  if (kind === "board" || kind === "law") return { place: { kind: "board", path: to }, thread: null, creating: false, browsing: false };
  if (kind === "thread" || kind === "post") return { thread: to, creating: false, browsing: false };
  return null;
}

/**
 * ⭐ Chat's opener for a reference (owner, after the walk) — desktop Chat's
 * stage and the phone's chat both provide it through `RefOpenerContext`: a
 * board, law, thread or post sets Post mode's view and switches to it; any
 * other kind answers `false` and its click sends its command as everywhere.
 */
export function usePostModeOpener(send: (command: string) => void): RefOpener {
  const setPostView = useStore((s) => s.setPostView);
  return React.useCallback<RefOpener>(
    (kind, to) => {
      const view = postViewForRef(kind, to);
      if (view === null) return false;
      setPostView(view);
      send("cockpit mode post");
      return true;
    },
    [setPostView, send],
  );
}

/** The root of a thread's records — what a thread opened by one of its posts shows from. */
export function threadRootOf(records: readonly ForumEntryRecord[] | null, opened: string): string {
  return records?.find((r) => r.parent === null)?.id ?? opened;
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
