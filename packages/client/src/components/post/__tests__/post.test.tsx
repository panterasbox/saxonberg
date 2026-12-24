/**
 * ⭐ Post mode (forums W7, D24): the board list grouped by who holds the
 * board's path, the feed as Reddit rows (Hot · New · Top, pinned first),
 * the thread's per-entry controls — every one a command from the sheet —
 * and Create post, whose refusal keeps the text with its kept line.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ForumEntryRecord, ForumSubjectRecord } from "@saxonberg/types";
import { websocketClient } from "../../../services/websocket";
import { useStore } from "../../../store";
import { BoardList } from "../BoardList";
import { Feed } from "../Feed";
import { Thread } from "../Thread";
import { CreatePost, postCommand } from "../CreatePost";
import { feedPaths, followedBoards, unreadByBoard, ageOf, postViewForRef, threadRootOf } from "../postView";
import { Browse, browseGroups, followCommand } from "../../social/Browse";
import { MmlRenderer, RefOpenerContext } from "../../MmlRenderer";
import { sortFeed } from "../sort";
import { keptLineFor } from "../../editor/kept";

const HOUR = 3_600_000;

function subject(path: string, over: Partial<ForumSubjectRecord> = {}): ForumSubjectRecord {
  return {
    id: path,
    path,
    title: path,
    parent: null,
    audience: { kind: "public", label: "public" },
    surfaces: ["open-forum"],
    closed: null,
    openObjections: 0,
    followed: true,
    ...over,
  };
}

function entry(id: string, over: Partial<ForumEntryRecord> = {}): ForumEntryRecord {
  return {
    id,
    short: id.slice(-4),
    parent: null,
    subject: "/forum/tavern-talk",
    author: "p-remy",
    authorName: "Remy",
    title: `Thread ${id}`,
    body: "<p>hello</p>",
    up: 1,
    down: 0,
    score: 1,
    displayScore: 1,
    state: "active",
    promotedTo: null,
    createdAt: Date.now() - HOUR,
    ...over,
  };
}

beforeEach(() => {
  const range = Range.prototype as unknown as { getClientRects?: () => unknown; getBoundingClientRect?: () => unknown };
  range.getClientRects ??= () => [];
  range.getBoundingClientRect ??= () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
  vi.spyOn(websocketClient, "draftRead").mockResolvedValue(null);
  vi.spyOn(websocketClient, "draftWrite").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});


/** An entry's control by its key (the button shows its word and an icon). */
function ctl(el: HTMLElement, key: string): HTMLElement {
  // A rarer control sits behind ⋯ (W12b): open it when the bar does not show it.
  const more = el.querySelector('[data-control="more"]');
  if (el.querySelector(`[data-control="${key}"]`) === null && more !== null) fireEvent.click(more);
  const found = el.querySelector(`[data-control="${key}"]`);
  if (found === null) throw new Error(`no control ${key}`);
  return found as HTMLElement;
}

describe("the board list (requirements § The screen)", () => {
  const subjects = [
    subject("/forum/general"),
    subject("/forum/tavern-talk", { held: true }),
    subject("/home/ava/subjects/notes", { held: true }),
    subject("/compact/legislature/floor", { surfaces: ["ordered-forum", "open-chat"] }),
    subject("/compact/legislature/capital"),
    subject("/test/help", { surfaces: ["open-chat"] }),
  ];

  it("lists only the boards you CHOSE to follow — never a statute, never one you only may read (W11)", () => {
    const chosen = [
      ...subjects.map((x) => (x.path === "/forum/general" ? { ...x, followed: false } : x)),
      subject("/forum/never", { followed: undefined }),
      subject("/compact/legislature/floor/votes-act", { surfaces: ["ordered-forum"] }),
    ];
    expect(followedBoards(chosen).map((x) => x.path)).toEqual([
      "/compact/legislature/capital",
      "/compact/legislature/floor",
      "/forum/tavern-talk",
      "/home/ava/subjects/notes",
    ]);
  });

  it("a board's unread is the new replies its held feed rows say, once per thread", () => {
    const a = entry("t1", { subject: "/forum/tavern-talk", newCount: 2 });
    const b = entry("t2", { subject: "/forum/tavern-talk", newCount: 1 });
    const reply = entry("r1", { subject: "/forum/tavern-talk", parent: "t1", newCount: 5 });
    const unread = unreadByBoard([a, b, a, reply, entry("t3", { subject: "/forum/general" })]);
    expect(unread.get("/forum/tavern-talk")).toBe(3);
    expect(unread.has("/forum/general")).toBe(false);
  });

  it("Home reads the open boards you CHOSE to follow, /forum the commons' — an argument board stands in neither", () => {
    // Never chosen: no `followed` at all (heard by default, not on Home).
    const chosen = subjects.map(({ followed: _never, ...s }) =>
      s.path === "/forum/general" ? { ...s, followed: false } : s.path === "/forum/tavern-talk" ? { ...s, followed: true } : s,
    );
    expect(feedPaths({ kind: "home" }, chosen)).toEqual(["/forum/tavern-talk"]);
    expect(feedPaths({ kind: "all" }, subjects)).toEqual(["/forum/general", "/forum/tavern-talk"]);
    expect(feedPaths({ kind: "board", path: "/forum/x" }, subjects)).toEqual(["/forum/x"]);
  });

  it("renders Browse, Home and the boards you follow (with their unread), and picks a place", () => {
    const onPlace = vi.fn();
    const onBrowse = vi.fn();
    act(() => {
      useStore.setState({ forumRecords: { s1: [entry("t1", { subject: "/forum/tavern-talk", newCount: 2 })] } });
    });
    const followed = subjects.map((x) => (x.path === "/forum/general" ? { ...x, followed: false } : x));
    render(<BoardList subjects={followed} place={{ kind: "home" }} browsing={false} onPlace={onPlace} onBrowse={onBrowse} />);
    const list = screen.getByTestId("board-list");
    expect(list.textContent).toBe("BrowseHomecapitalfloortavern-talk2notes");
    expect(within(list).getByTestId("board-unread").textContent).toBe("2");
    fireEvent.click(within(list).getByText("tavern-talk"));
    expect(onPlace).toHaveBeenCalledWith({ kind: "board", path: "/forum/tavern-talk" });
    fireEvent.click(within(list).getByText("Browse"));
    expect(onBrowse).toHaveBeenCalled();
    act(() => {
      useStore.setState({ forumRecords: {} });
    });
    cleanup();
  });
});

describe("Browse and Search (W11 — discovery apart from the lists)", () => {
  const all = [
    subject("/forum/general", { followed: false }),
    subject("/forum/tavern-talk"),
    subject("/compact/legislature/capital", { followed: undefined }),
    subject("/compact/legislature/floor/votes-act", { surfaces: ["ordered-forum", "open-chat"], followed: undefined }),
    subject("/home/ava/subjects/notes", { held: true }),
    subject("/home/bo/subjects/club", { followed: undefined }),
    subject("/test/help", { surfaces: ["open-chat"] }),
  ];

  it("groups every board you may read by where it is — /forum, Compact, Laws, yours, Shared with you", () => {
    const groups = browseGroups(all, "board", "");
    expect(groups.map((g) => [g.label, g.rows.map((r) => r.path)])).toEqual([
      ["/forum", ["/forum/general", "/forum/tavern-talk"]],
      ["Compact", ["/compact/legislature/capital"]],
      ["Laws", ["/compact/legislature/floor/votes-act"]],
      ["Your boards", ["/home/ava/subjects/notes"]],
      ["Shared with you", ["/home/bo/subjects/club"]],
    ]);
  });

  it("Search filters by name over what the client holds; a channel Browse lists channels", () => {
    expect(browseGroups(all, "board", "TAV").flatMap((g) => g.rows.map((r) => r.path))).toEqual(["/forum/tavern-talk"]);
    expect(browseGroups(all, "board", "zzz")).toEqual([]);
    expect(browseGroups(all, "channel", "").flatMap((g) => g.rows.map((r) => r.path))).toEqual([
      "/compact/legislature/floor/votes-act",
      "/test/help",
    ]);
  });

  it("Follow is the real command: `forum follow|unfollow` for a board, `chat join|leave` for a channel", () => {
    expect(followCommand(all[0]!, "board")).toBe("forum follow /forum/general");
    expect(followCommand(all[1]!, "board")).toBe("forum unfollow /forum/tavern-talk");
    expect(followCommand(all[6]!, "channel")).toBe("chat leave /test/help");
    expect(followCommand({ ...all[6]!, followed: false }, "channel")).toBe("chat join /test/help");
  });

  it("renders the groups and the box; a row's Follow sends, its name opens", () => {
    const onSend = vi.fn();
    const onOpen = vi.fn();
    render(<Browse kind="board" subjects={all} onOpen={onOpen} onSend={onSend} onPreview={() => undefined} />);
    const page = screen.getByTestId("browse");
    const general = page.querySelector('[data-browse="/forum/general"]') as HTMLElement;
    fireEvent.click(within(general).getByTestId("browse-follow"));
    expect(onSend).toHaveBeenCalledWith("forum follow /forum/general");
    fireEvent.click(within(general).getByText("general"));
    expect(onOpen).toHaveBeenCalledWith("/forum/general");
    fireEvent.change(screen.getByTestId("browse-search"), { target: { value: "club" } });
    expect(page.querySelectorAll("[data-browse]").length).toBe(1);
    fireEvent.change(screen.getByTestId("browse-search"), { target: { value: "nothing-here" } });
    expect(screen.getByTestId("browse-empty").textContent).toBe("Nothing by that name.");
    cleanup();
  });
});

describe("the feed (drive 19)", () => {
  const old = entry("aaaa0001", { score: 40, up: 40, displayScore: 40, createdAt: Date.now() - 48 * HOUR });
  const fresh = entry("aaaa0002", { score: 2, up: 2, displayScore: 2, createdAt: Date.now() - HOUR });
  const pinned = entry("aaaa0003", { pinned: true, score: 0, up: 0, displayScore: 0, createdAt: Date.now() - 72 * HOUR });

  it("Hot, New and Top reorder; a pinned thread stays first", () => {
    expect(sortFeed([old, fresh, pinned], "new").map((r) => r.id)).toEqual(["aaaa0003", "aaaa0002", "aaaa0001"]);
    expect(sortFeed([old, fresh, pinned], "top").map((r) => r.id)).toEqual(["aaaa0003", "aaaa0001", "aaaa0002"]);
    expect(sortFeed([old, fresh, pinned], "hot")[0]!.id).toBe("aaaa0003");
  });

  it("a row is score, title, flair, author, age, comments, new-since-you-read and a snippet; votes are `forum vote`", () => {
    const onSend = vi.fn();
    const onOpenThread = vi.fn();
    const row = entry("6b29a1b2c3d4e5f6a7b8c9d0", {
      title: "Weekly sittings?",
      flair: "proposal",
      score: 42,
      displayScore: 42,
      commentCount: 12,
      newCount: 2,
      snippet: "Should the Capital House meet weekly? …",
      createdAt: Date.now() - 3 * HOUR,
    });
    render(
      <Feed
        heading="/forum/tavern-talk"
        records={[row]}
        sort="hot"
        onSort={() => undefined}
        board="/forum/tavern-talk"
        onCreate={() => undefined}
        follow={{ path: "/forum/tavern-talk", followed: false }}
        noBoards={false}
        onOpenThread={onOpenThread}
        onOpenBoard={() => undefined}
        onSend={onSend}
        onPreview={() => undefined}
      />,
    );
    const item = document.querySelector(`[data-thread="${row.id}"]`)!;
    expect(item.textContent).toContain("Weekly sittings?proposal");
    expect(item.textContent).toContain("by Remy · 3h");
    expect(item.textContent).toContain("12 comments● 2 new");
    expect(item.textContent).toContain("Should the Capital House meet weekly? …");
    expect(within(item as HTMLElement).getByTestId("score").textContent).toBe("42");
    fireEvent.click(within(item as HTMLElement).getByLabelText("upvote"));
    expect(onSend).toHaveBeenCalledWith(`forum vote ${row.id} up`);
    fireEvent.click(within(item as HTMLElement).getByText("Weekly sittings?"));
    expect(onOpenThread).toHaveBeenCalledWith(row);
    expect(screen.getByTestId("create-post").textContent).toBe("+ Create post");
    expect(Array.from(screen.getByTestId("feed-sort").querySelectorAll("option")).map((o) => o.textContent)).toEqual([
      "Hot",
      "New",
      "Top",
    ]);
  });

  it("a thread read to the end shows no new mark; a feed across boards names each row's board", () => {
    render(
      <Feed
        heading="Home"
        records={[entry("bbbb0001", { commentCount: 1, newCount: 0 })]}
        sort="hot"
        onSort={() => undefined}
        board={null}
        onCreate={null}
        follow={null}
        noBoards={false}
        onOpenThread={() => undefined}
        onOpenBoard={() => undefined}
        onSend={() => undefined}
        onPreview={() => undefined}
      />,
    );
    expect(screen.queryByTestId("new-count")).toBeNull();
    expect(screen.queryByTestId("create-post")).toBeNull();
    expect(screen.queryByTestId("follow-board")).toBeNull();
    // ⭐ The board's NAME, not its path (owner, after W7).
    expect(screen.getByTestId("post-feed").textContent).toContain("tavern-talk · by Remy · 1h");
    expect(screen.getByTestId("post-feed").textContent).not.toContain("/forum/tavern-talk");
  });

  it("a board's header follows and unfollows it with the sheet's words (owner, after W7)", () => {
    const onSend = vi.fn();
    const props = {
      heading: "/forum/tavern-talk",
      records: [],
      sort: "hot" as const,
      onSort: () => undefined,
      board: "/forum/tavern-talk",
      onCreate: null,
      noBoards: false,
      onOpenThread: () => undefined,
      onOpenBoard: () => undefined,
      onSend,
      onPreview: () => undefined,
    };
    const { rerender } = render(<Feed {...props} follow={{ path: "/forum/tavern-talk", followed: false }} />);
    fireEvent.click(screen.getByTestId("follow-board"));
    expect(screen.getByTestId("follow-board").textContent).toBe("Follow");
    expect(onSend).toHaveBeenLastCalledWith("forum follow /forum/tavern-talk");
    rerender(<Feed {...props} follow={{ path: "/forum/tavern-talk", followed: true }} />);
    fireEvent.click(screen.getByTestId("follow-board"));
    expect(screen.getByTestId("follow-board").textContent).toBe("Unfollow");
    expect(onSend).toHaveBeenLastCalledWith("forum unfollow /forum/tavern-talk");
  });

  it("the empty states: no posts (Create post beside it where you may post), no boards", () => {
    const props = {
      heading: "Home",
      records: [],
      sort: "hot" as const,
      onSort: () => undefined,
      board: null,
      follow: null,
      onOpenThread: () => undefined,
      onOpenBoard: () => undefined,
      onSend: () => undefined,
      onPreview: () => undefined,
    };
    const { rerender } = render(<Feed {...props} onCreate={null} noBoards />);
    expect(screen.getByTestId("feed-empty").textContent).toBe(
      "No boards yet — start one with subject make /forum/<name>.",
    );
    // Home with nothing followed (owner, after the walk).
    rerender(<Feed {...props} onCreate={null} noBoards home />);
    expect(screen.getByTestId("feed-empty").textContent).toBe("You follow no boards yet.");
    rerender(<Feed {...props} board="/forum/x" onCreate={() => undefined} noBoards={false} />);
    expect(screen.getByTestId("feed-empty").textContent).toBe("No posts yet.+ Create post");
    rerender(<Feed {...props} onCreate={null} noBoards={false} />);
    expect(screen.getByTestId("feed-empty").textContent).toBe("No posts yet.");
  });

  it("ages read as the screen's `3h`", () => {
    const now = 1_000_000_000;
    expect(ageOf(now - 5 * 60_000, now)).toBe("5m");
    expect(ageOf(now - 3 * HOUR, now)).toBe("3h");
    expect(ageOf(now - 50 * HOUR, now)).toBe("2d");
  });
});

describe("a thread: every control is a command from the sheet", () => {
  const ROOT = "6b29a1b2c3d4e5f6a7b8c9d0";
  const MINE = "7c31a1b2c3d4e5f6a7b8c9d0";
  const theirs = entry(ROOT, { title: "Weekly sittings?", pinned: true, locked: true });
  const mine = entry(MINE, {
    parent: ROOT,
    title: "",
    author: "p-ava",
    authorName: "Ava",
    source: "my reply",
    editedAt: Date.now(),
    reactions: [{ glyph: "🙏", count: 2, mine: true }],
  });

  beforeEach(() => {
    useStore.setState({
      selfIdentityPath: "/platform/agent/Avatar/p-ava",
      emoteCatalogue: new Map([["thank", { verb: "thank", emoji: "🙏", searchTerms: [], tags: [], slots: [] }]]),
    });
  });

  function renderThread(holder: boolean, onSend = vi.fn()): ReturnType<typeof vi.fn> {
    render(
      <Thread
        records={[theirs, mine]}
        rootId={ROOT}
        sort="hot"
        board={subject("/forum/tavern-talk", holder ? { held: true } : {})}
        held={holder ? [subject("/forum/tavern-talk", { held: true }), subject("/forum/other", { held: true })] : []}
        onOpenBoard={() => undefined}
        onSend={onSend}
        onPreview={() => undefined}
      />,
    );
    return onSend;
  }

  it("reply · quote · react on every entry; edit · retract · history on yours; (edited) opens the history", () => {
    const onSend = renderThread(false);
    const root = document.querySelector(`[data-entry="${ROOT}"]`)!.firstElementChild as HTMLElement;
    const reply = document.querySelector(`[data-entry="${MINE}"]`) as HTMLElement;
    const controls = (el: HTMLElement) => Array.from(el.querySelectorAll("[data-control]")).map((b) => b.getAttribute("data-control"));
    expect(controls(root)).toEqual(["reply", "quote", "react"]);
    expect(controls(reply)).toEqual(["(edited)", "reply", "quote", "react", "more"]);
    // ⋯ holds yours: edit · history · retract (W12b).
    fireEvent.click(ctl(reply, "more"));
    expect(controls(reply)).toEqual(["(edited)", "reply", "quote", "react", "more", "edit", "history", "retract"]);
    expect(root.textContent).toContain("Locked — no new replies.");
    expect(root.textContent).toContain("📌 Weekly sittings?");
    fireEvent.click(ctl(reply, "retract"));
    expect(onSend).toHaveBeenLastCalledWith(`forum retract ${MINE}`);
    fireEvent.click(ctl(reply, "(edited)"));
    expect(onSend).toHaveBeenLastCalledWith(`forum history ${MINE}`);
    // A chip is your reaction: clicking it takes it back.
    fireEvent.click(within(reply).getByLabelText("🙏 2"));
    expect(onSend).toHaveBeenLastCalledWith(`react --remove --post ${MINE} thank`);
  });

  it("react opens the emote picker on the post; a cell sends `react <emote> --post <entry>`", () => {
    const onSend = renderThread(false);
    const root = document.querySelector(`[data-entry="${ROOT}"]`)!.firstElementChild as HTMLElement;
    fireEvent.click(ctl(root, "react"));
    const picker = screen.getByTestId("emote-picker");
    expect(picker.textContent).toContain(`reacting to #${ROOT.slice(-4)}`);
    fireEvent.click(picker.querySelector('[data-emote="thank"]')!);
    expect(onSend).toHaveBeenLastCalledWith(`react --post ${ROOT} thank`);
  });

  it("react on a session that never reacted fetches the emotes, and the picker fills", async () => {
    useStore.setState({ emoteCatalogue: new Map(), emoteCatalogueState: "idle" });
    const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ emotes: [{ verb: "smile", emoji: "🙂", searchTerms: [], tags: [], slots: [] }] })),
    );
    renderThread(false);
    const root = document.querySelector(`[data-entry="${ROOT}"]`)!.firstElementChild as HTMLElement;
    await act(async () => {
      fireEvent.click(ctl(root, "react"));
    });
    expect(fetched.mock.calls[0]![0]).toMatch(/\/api\/emotes$/);
    expect(await screen.findByText("smile")).toBeTruthy();
  });

  it("the board's holder pins, locks and moves the thread", () => {
    const onSend = renderThread(true);
    const root = document.querySelector(`[data-entry="${ROOT}"]`)!.firstElementChild as HTMLElement;
    fireEvent.click(ctl(root, "unpin"));
    expect(onSend).toHaveBeenLastCalledWith(`forum unpin ${ROOT}`);
    fireEvent.click(ctl(root, "unlock"));
    expect(onSend).toHaveBeenLastCalledWith(`forum unlock ${ROOT}`);
    fireEvent.click(ctl(root, "move"));
    fireEvent.click(within(screen.getByTestId("move-to")).getByText("/forum/other"));
    expect(onSend).toHaveBeenLastCalledWith(`forum move ${ROOT} /forum/other`);
  });

  it("remove asks for the reason, then sends `forum remove <entry> <reason>` — the holder's, or a moderator's", () => {
    const onSend = renderThread(true);
    const reply = document.querySelector(`[data-entry="${MINE}"]`) as HTMLElement;
    fireEvent.click(ctl(reply, "remove"));
    const form = screen.getByTestId("remove-form");
    expect(within(form).getByText("Remove").closest("button")!.disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText("reason"), { target: { value: "off topic" } });
    fireEvent.submit(form);
    expect(onSend).toHaveBeenLastCalledWith(`forum remove ${MINE} off topic`);
    expect(screen.queryByTestId("remove-form")).toBeNull();
  });

  it("a reader who neither holds the board nor moderates sees no remove; a moderator does", () => {
    renderThread(false);
    document.querySelectorAll('[data-control="more"]').forEach((m) => fireEvent.click(m));
    expect(document.querySelector('[data-control="remove"]')).toBeNull();
    cleanup();
    useStore.setState({ clientState: { moderates: true } });
    renderThread(false);
    document.querySelectorAll('[data-control="more"]').forEach((m) => fireEvent.click(m));
    expect(document.querySelectorAll('[data-control="remove"]').length).toBe(2);
    useStore.setState({ clientState: {} });
  });

  it("reply opens the composer and sends `forum reply <entry>` with the body in fields", async () => {
    const sent = vi.spyOn(websocketClient, "sendCommandForOutcome").mockResolvedValue({ status: "ok", notes: [] } as never);
    renderThread(false);
    const root = document.querySelector(`[data-entry="${ROOT}"]`)!.firstElementChild as HTMLElement;
    fireEvent.click(ctl(root, "quote"));
    const box = root.querySelector(".ProseMirror") as HTMLElement & { editor?: { commands: { setContent: (s: string) => void } } };
    act(() => box.editor!.commands.setContent("Yes — Dave said so."));
    await act(async () => {
      fireEvent.click(within(root).getByText("Post"));
    });
    expect(sent).toHaveBeenCalledWith(`forum reply ${ROOT} --quote ${ROOT}`, { fields: { body: "Yes — Dave said so." } });
  });
});

describe("Create post (drive 21; D20)", () => {
  it("builds the sheet's command: the board, --title, --flair; the body rides fields", () => {
    expect(postCommand("/forum/tavern-talk", "Weekly sittings?", "proposal")).toBe(
      'forum post /forum/tavern-talk --title "Weekly sittings?" --flair proposal',
    );
    expect(postCommand("/forum/tavern-talk", "  ", "")).toBe("forum post /forum/tavern-talk");
  });

  it("a refused post keeps its text, with the reason and *Your post is kept in the composer.*; Back closes it", async () => {
    const REFUSAL = "New accounts can't post links for their first 1 hour.";
    const sent = vi
      .spyOn(websocketClient, "sendCommandForOutcome")
      .mockResolvedValue({ status: "declined", notes: [{ kind: "refused", reason: "x", line: REFUSAL }] } as never);
    const onClose = vi.fn();
    await act(async () => {
      render(<CreatePost board="/forum/tavern-talk" flairs={["proposal"]} onClose={onClose} />);
    });
    const dialog = await screen.findByRole("dialog");
    const box = dialog.querySelector(".ProseMirror") as HTMLElement & { editor?: { commands: { setContent: (s: string) => void } } };
    act(() => box.editor!.commands.setContent("see https://example.com"));
    await act(async () => {
      fireEvent.click(within(dialog).getByText("Post"));
    });
    expect(sent).toHaveBeenCalledWith("forum post /forum/tavern-talk", { fields: { body: "see https://example.com" } });
    expect((await within(dialog).findByRole("alert")).textContent).toBe(`${REFUSAL} Your post is kept in the composer.`);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByTestId("editor-back"));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("the kept line per kind (owner, after W6)", () => {
  it("post · reply · edit; nothing for a command of no named kind", () => {
    expect(keptLineFor("forum post tavern-talk")).toBe("Your post is kept in the composer.");
    expect(keptLineFor("forum reply 6b29 --quote 6b29")).toBe("Your reply is kept in the composer.");
    expect(keptLineFor("forum edit 6b29")).toBe("Your edit is kept in the composer.");
    expect(keptLineFor("inbox read all")).toBeUndefined();
  });
});

describe("a reference clicked in Chat opens in Post mode (owner, after the walk)", () => {
  it("a board or a law opens that board; a thread or a post its thread; wiki, help and bill are not Post mode's", () => {
    expect(postViewForRef("law", "/compact/legislature/floor/votes-act")).toEqual({
      place: { kind: "board", path: "/compact/legislature/floor/votes-act" },
      thread: null,
      creating: false,
      browsing: false,
    });
    expect(postViewForRef("board", "/forum/general")).toMatchObject({ place: { kind: "board", path: "/forum/general" } });
    expect(postViewForRef("thread", "6b29")).toEqual({ thread: "6b29", creating: false, browsing: false });
    expect(postViewForRef("post", "6b2a")).toEqual({ thread: "6b2a", creating: false, browsing: false });
    for (const kind of ["wiki", "help", "bill"]) expect(postViewForRef(kind, "x")).toBeNull();
  });

  it("a thread opened by one of its posts shows from its root", () => {
    const records = [entry("r00t", { parent: null }), entry("p0st", { parent: "r00t" })];
    expect(threadRootOf(records, "p0st")).toBe("r00t");
    expect(threadRootOf(null, "p0st")).toBe("p0st");
  });

  it("the screen's opener takes the click; a reference it does not open still sends its command", () => {
    const opened = vi.fn((kind: string) => kind === "law");
    const onCommandClick = vi.fn();
    render(
      <RefOpenerContext.Provider value={opened}>
        <MmlRenderer
          text={'see <ref kind="law" to="/compact/legislature/floor/votes-act">Votes Act</ref> and <ref kind="help" to="chat">chat</ref>'}
          onCommandClick={onCommandClick}
          onCommandPreview={() => undefined}
        />
      </RefOpenerContext.Provider>,
    );
    fireEvent.click(screen.getByText("Votes Act"));
    expect(opened).toHaveBeenLastCalledWith("law", "/compact/legislature/floor/votes-act");
    expect(onCommandClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("chat"));
    expect(onCommandClick).toHaveBeenLastCalledWith("help chat");
  });
});
