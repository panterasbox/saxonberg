/**
 * ⭐ The screen pass (forums W11), after the owner saw the screens:
 *
 *  - every control without a text label says what it does, and the command
 *    a click sends — through the one tooltip, never a native `title`;
 *  - every name says who it is: a person tooltip asked only when it opens,
 *    kept per person, one request in flight, never for an anonymous author,
 *    and a stranger's carries nothing private;
 *  - the terminal is a slim dock under Chat's and Post's page.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ForumEntryRecord, PersonTip } from "@saxonberg/types";
import { websocketClient } from "../../../services/websocket";
import { useStore, type Frame } from "../../../store";
import { clearTooltipCaches, personTip } from "../../../services/tooltipSource";
import { personDoc, joinedWords } from "../../doc/docs";
import { tipOf } from "../../tooltip/__tests__/tipOf";
import { Feed } from "../../post/Feed";
import { Thread } from "../../post/Thread";
import { Stream } from "../../chat/Stream";
import { Rail } from "../../frame/Rail";
import { MmlRenderer } from "../../MmlRenderer";
import { PersonName, scoreCommandFor } from "../PersonName";
import { dockHeightAfter, DOCK_MIN_PX } from "../../../layouts/ModeStage";

const HOUR = 3_600_000;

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

const STRANGER: PersonTip = { name: "a tall weaver", relation: { kind: "stranger" }, here: true, physical: ["human", "she/her"] };

beforeEach(() => {
  clearTooltipCaches();
  vi.spyOn(websocketClient, "draftRead").mockResolvedValue(null);
  vi.spyOn(websocketClient, "draftWrite").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("every control says what it does (W11)", () => {
  it("▲, ▼ and the score; Sort, Follow and Create post on the feed", () => {
    render(
      <Feed
        heading="/forum/tavern-talk"
        records={[entry("6b29a1b2")]}
        sort="hot"
        onSort={() => undefined}
        board="/forum/tavern-talk"
        onCreate={() => undefined}
        follow={{ path: "/forum/tavern-talk", followed: false }}
        noBoards={false}
        onOpenThread={() => undefined}
        onOpenBoard={() => undefined}
        onSend={() => undefined}
        onPreview={() => undefined}
      />,
    );
    const up = document.querySelector('[data-vote="up"]')!;
    expect(tipOf(up)).toEqual({ text: "Upvote", command: "forum vote 6b29a1b2 up" });
    expect(tipOf(document.querySelector('[data-vote="down"]')!)).toEqual({ text: "Downvote", command: "forum vote 6b29a1b2 down" });
    expect(tipOf(screen.getByTestId("score"))?.text).toBe("Score");
    expect(tipOf(screen.getByTestId("feed-sort"))?.text).toBe("Sort");
    expect(tipOf(screen.getByTestId("follow-board"))).toEqual({ text: "Follow", command: "forum follow /forum/tavern-talk" });
    expect(tipOf(screen.getByTestId("create-post"))).toEqual({ text: "Create post", command: "forum post /forum/tavern-talk" });
  });

  it("the score is a number, never `…` — while the display gate holds it too", () => {
    render(
      <Feed
        heading="Home"
        records={[entry("aaaa0001", { score: 3, displayScore: null })]}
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
    expect(screen.getByTestId("score").textContent).toBe("3");
  });

  it("each entry control and react chip on a thread", () => {
    act(() => {
      useStore.setState({ selfIdentityPath: "/platform/agent/Avatar/p-remy" });
    });
    const root = entry("t1", {
      source: "hello",
      reactions: [{ glyph: "👍", count: 2, mine: false }],
    } as Partial<ForumEntryRecord>);
    render(
      <Thread
        records={[root]}
        rootId="t1"
        sort="hot"
        board={{
          id: "/forum/tavern-talk",
          path: "/forum/tavern-talk",
          title: "tavern-talk",
          parent: null,
          audience: { kind: "public", label: "public" },
          surfaces: ["open-forum"],
          closed: null,
          openObjections: 0,
          held: true,
        }}
        held={[]}
        onOpenBoard={() => undefined}
        onSend={() => undefined}
        onPreview={() => undefined}
      />,
    );
    const words = (label: string) => tipOf(document.querySelector(`[data-control="${label}"]`)!);
    expect(words("reply")).toEqual({ text: "Reply", command: "forum reply t1" });
    expect(words("quote")).toEqual({ text: "Quote", command: "forum reply t1 --quote t1" });
    expect(words("react")?.text).toBe("React");
    // The rarer controls sit behind ⋯ — "More" (W12b).
    expect(words("more")?.text).toBe("More");
    fireEvent.click(document.querySelector('[data-control="more"]')!);
    // In the menu each item says its own word (its tooltip would cover the items beneath).
    const item = (label: string) => document.querySelector(`[role="menu"] [data-control="${label}"]`)?.textContent;
    expect(item("pin")).toBe("Pin");
    expect(item("lock")).toBe("Lock");
    expect(item("history")).toBe("History");
    expect(item("remove")).toBe("Remove");
    // A chip with no catalogue verb yet is disabled: its tooltip rides a wrapper.
    const chip = document.querySelector('[data-chip="👍"]')!;
    expect(tipOf(chip.closest("[data-tip-wrap]") ?? chip)?.text).toBe("👍 2");
    act(() => {
      useStore.setState({ selfIdentityPath: null });
    });
  });

  it("the chat line's hover menu and the mode rail", () => {
    const line: Frame = {
      id: "f1",
      topic: "speech.channel",
      body: `[/forum/help] <player stuff-id="s-remy">Remy</player>: <msg>hi</msg>`,
      timestamp: Date.now(),
      tags: ["channel:/forum/help", "audience:witness"],
      channelId: "/forum/help",
      frameId: 12,
    } as Frame;
    render(<Stream lines={[line]} mayPin onReply={() => undefined} onSend={() => undefined} onPreview={() => undefined} />);
    expect(tipOf(screen.getByText("Pin"))).toEqual({ text: "Pin", command: "chat pin 12" });
    expect(tipOf(screen.getByText("Reply"))?.text).toBe("Reply");
    cleanup();
    render(<Rail mode="chat" onCommandClick={() => undefined} onCommandPreview={() => undefined} />);
    expect(tipOf(screen.getByTestId("rail-mode-post"))).toEqual({ text: "Post", command: "cockpit mode post" });
  });
});

describe("a click is the act a tooltip previews (W11)", () => {
  it("a click before the tooltip opens means it never opens; a click on an open one closes it", () => {
    vi.useFakeTimers();
    render(<Rail mode="chat" onCommandClick={() => undefined} onCommandPreview={() => undefined} />);
    const post = screen.getByTestId("rail-mode-post");
    fireEvent.mouseEnter(post);
    fireEvent.click(post);
    act(() => void vi.advanceTimersByTime(1000));
    expect(useStore.getState().tipStack).toHaveLength(0);
    fireEvent.mouseEnter(post);
    act(() => void vi.advanceTimersByTime(1000));
    expect(useStore.getState().tipStack).toHaveLength(1);
    fireEvent.click(post);
    expect(useStore.getState().tipStack).toHaveLength(0);
  });
});

describe("who's who — the person tooltip (W11)", () => {
  it("is asked once per person: two opens share one request, and the answer is kept", async () => {
    const ask = vi.spyOn(websocketClient, "personTip").mockResolvedValue(STRANGER);
    const spec = personTip("/platform/agent/Avatar/p-remy", "Remy", "score @p-remy");
    const [a, b] = await Promise.all([spec.resolve!(), spec.resolve!()]);
    await spec.resolve!();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(a.header?.name).toBe("a tall weaver");
    expect(b.command).toBe("score @p-remy");
  });

  it("no answer is not kept: the next open asks again", async () => {
    const ask = vi.spyOn(websocketClient, "personTip").mockResolvedValue(null);
    const spec = personTip("#s-nobody", "Nobody");
    expect((await spec.resolve!()).miss).toBe("Nothing to tell about them.");
    await Promise.resolve();
    await spec.resolve!();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("is asked only when the tooltip opens — after the hover delay, never on render", () => {
    vi.useFakeTimers();
    const ask = vi.spyOn(websocketClient, "personTip").mockResolvedValue(STRANGER);
    render(<PersonName who="/platform/agent/Avatar/p-remy" name="Remy" onSend={() => undefined} />);
    expect(ask).not.toHaveBeenCalled();
    fireEvent.mouseEnter(screen.getByText("Remy"));
    expect(ask).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(250));
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("words: your relationship, the card, New here, standing — and Not in the world now", () => {
    const now = Date.now();
    const doc = personDoc(
      {
        name: "Remy",
        relation: { kind: "contact", label: "friends" },
        here: true,
        physical: ["human", "male", "he/him"],
        facts: ["From Canada"],
        joinedAt: now - 2 * 86_400_000 - 1000,
        standing: ["renown: known"],
      },
      "Remy",
      "score @p-remy",
    );
    expect(doc.header).toEqual({ name: "Remy", kindWord: "person" });
    expect(doc.facts?.map((f) => f.value)).toEqual([
      "In your contacts as friends",
      "human, male, he/him",
      "From Canada",
      "New here · joined 2 days ago",
      "renown: known",
    ]);
    expect(personDoc({ name: null, relation: { kind: "introduced" }, here: false }, "Remy").facts?.map((f) => f.value)).toEqual([
      "Introduced",
      "Not in the world now.",
    ]);
    expect(joinedWords(now - 1000, now)).toBe("joined today");
  });

  it("a stranger's tooltip carries nothing private — no label, no name you were never told", () => {
    const doc = personDoc(STRANGER, "Remy");
    const said = JSON.stringify(doc);
    expect(doc.facts?.[0]?.value).toBe("A stranger");
    expect(said).not.toContain("contacts");
    expect(doc.header?.name).toBe("a tall weaver");
  });

  it("every name carries one: a byline, a chat speaker, a mention — never an anonymous author", () => {
    render(
      <Feed
        heading="Home"
        records={[entry("aaaa0001"), entry("aaaa0002", { author: "", authorName: "someone" })]}
        sort="new"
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
    const people = [...document.querySelectorAll("[data-person]")].map((e) => e.getAttribute("data-person"));
    expect(people).toEqual(["/platform/agent/Avatar/p-remy"]);
    cleanup();

    const named: Frame = {
      id: "f1",
      topic: "speech.channel",
      body: `[/forum/help] <player stuff-id="s-remy">Remy</player>: <msg>hi</msg>`,
      timestamp: Date.now(),
      tags: ["channel:/forum/help", "audience:witness"],
      channelId: "/forum/help",
      frameId: 12,
    } as Frame;
    const anon: Frame = { ...named, id: "f2", frameId: 13, body: `[/forum/help] Someone: <msg>psst</msg>` };
    const onSend = vi.fn();
    render(<Stream lines={[named, anon]} mayPin={false} onReply={() => undefined} onSend={onSend} onPreview={() => undefined} />);
    const [a, b] = screen.getAllByTestId("chat-line");
    expect(a!.querySelector("[data-person]")?.getAttribute("data-person")).toBe("#s-remy");
    expect(b!.querySelector("[data-person]")).toBeNull();
    fireEvent.click(within(a!).getByText("Remy"));
    expect(onSend).toHaveBeenCalledWith("score #s-remy");
    cleanup();

    vi.spyOn(websocketClient, "personTip").mockResolvedValue(STRANGER);
    render(
      <MmlRenderer
        text={`hi <mention who="/platform/agent/Avatar/p-ava">@Ava</mention>`}
        onCommandClick={() => undefined}
        onCommandPreview={() => undefined}
      />,
    );
    const mention = document.querySelector("[data-mention]")!;
    act(() => {
      fireEvent.focus(mention);
    });
    const top = useStore.getState().tipStack.at(-1);
    expect(top?.key).toBe("person:/platform/agent/Avatar/p-ava");
    act(() => useStore.getState().closeAllTips());
  });

  it("a click opens their card: `score @<id>` for a player, `score #<id>` for a line's body", () => {
    expect(scoreCommandFor("/platform/agent/Avatar/p-remy")).toBe("score @p-remy");
    expect(scoreCommandFor("#s-remy")).toBe("score #s-remy");
    expect(scoreCommandFor("/world/x/agent/gus")).toBeNull();
  });
});

describe("the terminal dock (W11 — Slim dock under the page)", () => {
  it("grows as its edge is dragged up, held between a floor and most of the window", () => {
    expect(dockHeightAfter(176, 500, 400, 1000)).toBe(276);
    expect(dockHeightAfter(176, 500, 900, 1000)).toBe(DOCK_MIN_PX);
    expect(dockHeightAfter(176, 900, 0, 1000)).toBe(800);
  });
});
