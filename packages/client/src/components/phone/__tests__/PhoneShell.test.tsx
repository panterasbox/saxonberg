/**
 * The phone (client-surface W6, AC 11): chat first; swipe right for the
 * channels, left for who's here; a long press on a line names react ·
 * reply · tell · look; explore's button bar puts the exits first; a card
 * appears inline and opens as a sheet with the terminal kept as a strip.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { CardState } from "../../../store/cardFeedSlice";
import { useStore } from "../../../store/index";
import { PhoneShell } from "../PhoneShell";
import { lineActions } from "../LinePressMenu";
import { websocketClient } from "../../../services/websocket";

const base = {
  frames: [],
  onSendCommand: () => {},
  onSendPromptResponse: () => {},
  onCancelPrompt: () => {},
  onCommandClick: () => {},
  onCommandSend: () => {},
  onCommandPreview: () => {},
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(websocketClient, "resolveAffordances").mockImplementation(() => undefined as never);
  useStore.setState({
    cards: {},
    frames: [
      { id: "a", topic: "speech.channel", body: "[Help] Ada: hi", timestamp: 1, channelId: "/test/help", channelName: "Help", tags: ["channel:/test/help"], frameId: 7, speaker: { stuffId: "ada-1", displayName: "Ada Vask" } },
      { id: "b", topic: "speech.vocal", body: "Dave says hello", timestamp: 2 },
    ],
    clientState: {
      "console.tabs": [{ name: "Chat", muted: [], facets: { topics: ["speech.channel"] } }],
    },
    prompts: [],
    activeSlotByBar: {},
    primaryBarId: null,
    affordances: {},
    connection: { link: "connected" } as never,
  });
});

describe("PhoneShell", () => {
  it("⭐ chat is the default when no mode is stored — the terminal shows the chat view", () => {
    render(<PhoneShell {...base} storedMode={null} />);
    expect(screen.getByTestId("phone-shell").getAttribute("data-phone-mode")).toBe("chat");
    const text = screen.getByTestId("terminal").textContent ?? "";
    expect(text).toContain("Ada: hi");
    expect(text).not.toContain("Dave says hello");
    expect(screen.getByTestId("target-chip")).toBeTruthy();
    expect(screen.queryByTestId("button-bar")).toBeNull();
  });

  it("⭐ swipe right opens the channels; swipe left, who's here", () => {
    render(<PhoneShell {...base} storedMode="chat" />);
    const root = screen.getByTestId("phone-shell");
    fireEvent.touchStart(root, { touches: [{ clientX: 10 }] });
    fireEvent.touchEnd(root, { changedTouches: [{ clientX: 200 }] });
    expect(screen.getByTestId("drawer-left")).toBeTruthy();
    fireEvent.click(screen.getByTestId("drawer-scrim"));
    fireEvent.touchStart(root, { touches: [{ clientX: 300 }] });
    fireEvent.touchEnd(root, { changedTouches: [{ clientX: 100 }] });
    expect(screen.getByTestId("drawer-right")).toBeTruthy();
  });

  it("⭐ a line offers react · reply · tell · look, each naming its command", () => {
    const frame = useStore.getState().frames[0]!;
    expect(lineActions(frame).map((a) => [a.label, a.command])).toEqual([
      ["React", "react --msg 7 …"],
      ["Reply", "chat /test/help "],
      ["Tell", "tell ada "],
      ["Look", "look #ada-1"],
      ["Report", "conduct report --msg 7 …"],
    ]);
  });

  it("⭐ explore: a button bar with the exits FIRST", () => {
    useStore.setState({
      cards: {
        here: {
          instanceId: "here",
          cardId: "subject",
          key: "look",
          live: true,
          pinned: false,
          role: "here",
          openedAt: 1,
          records: [{ stuffId: "room-1", displayName: "Dave's Bar", exits: [{ direction: "north" }, { direction: "out" }] } as never],
        },
      },
      affordances: {
        "room-1": { composition: [], verbs: [{ verb: "order", source: "subject", state: "enabled" }] } as never,
      },
    });
    const sent: string[] = [];
    render(<PhoneShell {...base} storedMode="explore" onCommandClick={(c) => sent.push(c)} />);
    const buttons = Array.from(screen.getByTestId("button-bar").querySelectorAll("button")).map((b) => b.textContent);
    expect(buttons.slice(0, 3)).toEqual(["north", "out", "order"]);
    fireEvent.click(screen.getAllByTestId("button-exit")[0]!);
    expect(sent).toEqual(["go north"]);
  });

  it("⭐ the bell's card opens over the screen as it arrives, and *done* closes it", () => {
    const sent: string[] = [];
    render(<PhoneShell {...base} storedMode="explore" onCommandSend={(c) => sent.push(c)} />);
    act(() => useStore.getState().askForSheet("notifications"));
    expect(screen.queryByTestId("card-sheet")).toBeNull();
    act(() =>
      useStore.setState({
        cards: {
          n1: { instanceId: "n1", cardId: "notifications", key: "notifications", live: true, pinned: true, openedAt: Date.now() + 1, records: [] },
        },
      }),
    );
    const sheet = screen.getByTestId("card-sheet");
    // Its own control and none of the ones for arranging a card: a phone has nowhere to put it.
    expect(within(sheet).getByTestId("notifications-settings")).toBeTruthy();
    expect(within(sheet).queryByTestId("card-pin")).toBeNull();
    // It is on the sheet, so it is not under the terminal as well.
    expect(screen.queryByTestId("inline-card-n1")).toBeNull();
    fireEvent.click(within(sheet).getByLabelText("back to the terminal"));
    expect(sent).toEqual(["client-card close notifications"]);
    expect(screen.queryByTestId("card-sheet")).toBeNull();
  });

  it("⭐ a card appears inline and opens as a sheet; the terminal keeps a strip", () => {
    useStore.setState({
      cards: {
        c1: { instanceId: "c1", cardId: "who", key: "who", live: false, pinned: false, openedAt: 1, records: [] },
      },
    });
    render(<PhoneShell {...base} storedMode="explore" />);
    const inline = screen.getByTestId("inline-card-c1");
    act(() => {
      fireEvent.click(inline.querySelector("article")!);
    });
    expect(screen.getByTestId("card-sheet")).toBeTruthy();
    expect(screen.getByTestId("terminal-strip")).toBeTruthy();
  });

  it("⭐ a book opens as a sheet when it is read, and again when it is asked for after *done*", () => {
    const book = (next: string): CardState => ({
      instanceId: "b1", cardId: "book", key: "book", live: false, pinned: false, openedAt: 1, records: [],
      payload: { kind: "textPage", page: {
        title: "Low Water", heading: ["chapter 12"], called: null, page: 34, pages: 96, body: { kind: "blank", line: "Low Water is blank." }, footer: "always current",
        commands: { again: "read low --phone", page: null, back: null, next, contents: null, find: null },
      } },
    });
    render(<PhoneShell {...base} storedMode="explore" />);
    expect(screen.queryByTestId("card-sheet")).toBeNull();
    act(() => useStore.setState({ cards: { b1: book("read low --next --phone") } }));
    expect(screen.getByTestId("card-sheet").querySelector('[data-testid="reading-page"]')).toBeTruthy();
    fireEvent.click(screen.getByText("done"));
    expect(screen.queryByTestId("card-sheet")).toBeNull();
    act(() => useStore.setState({ cards: { b1: book("read low --next --phone ") } }));
    expect(screen.getByTestId("card-sheet")).toBeTruthy();
  });

  it("⭐ a book's page turns at once, and its contents still ask first", () => {
    const [asked, sent] = [vi.fn(), vi.fn()];
    render(<PhoneShell {...base} onCommandClick={asked} onCommandSend={sent} storedMode="explore" />);
    act(() => useStore.setState({ cards: { b2: {
      instanceId: "b2", cardId: "book", key: "book", live: false, pinned: false, openedAt: 1, records: [],
      payload: { kind: "textPage", page: {
        title: "Low Water", heading: ["chapter 12"], called: null, page: 34, pages: 96, body: { kind: "blank", line: "Low Water is blank." }, footer: "always current",
        commands: { again: "read low --phone", page: null, back: null, next: "read low --next --phone", contents: "read low --contents --phone", find: null },
      } },
    } as CardState } }));
    const sheet = within(screen.getByTestId("card-sheet"));
    fireEvent.click(sheet.getByTestId("book-next"));
    expect([sent.mock.calls, asked.mock.calls]).toEqual([[["read low --next --phone"]], []]);
    fireEvent.click(sheet.getByTestId("book-contents"));
    expect([sent.mock.calls.length, asked.mock.calls]).toEqual([1, [["read low --contents --phone"]]]);
  });

  it("⭐ chat's feed is the conversation: the room card is not inline there, but is in explore", () => {
    const here = {
      instanceId: "here",
      cardId: "subject",
      key: "look",
      live: true,
      pinned: false,
      role: "here",
      openedAt: 1,
      records: [{ stuffId: "room-1", displayName: "Dave's Bar" } as never],
    };
    const who = { instanceId: "c1", cardId: "who", key: "who", live: false, pinned: false, openedAt: 2, records: [] };
    useStore.setState({ cards: { here: here as never, c1: who as never } });
    const chat = render(<PhoneShell {...base} storedMode="chat" />);
    expect(screen.queryByTestId("inline-card-here")).toBeNull();
    expect(screen.getByTestId("inline-card-c1")).toBeTruthy();
    chat.unmount();
    render(<PhoneShell {...base} storedMode="explore" />);
    expect(screen.getByTestId("inline-card-here")).toBeTruthy();
  });

  it("the mode tabs hide while typing", () => {
    render(<PhoneShell {...base} storedMode="chat" />);
    expect(screen.getByTestId("mode-tabs")).toBeTruthy();
    fireEvent.focus(screen.getByPlaceholderText("Enter command..."));
    expect(screen.queryByTestId("mode-tabs")).toBeNull();
  });

  // Owner, after the walk: the phone's chat opens a board, law, thread or post in Post mode, as desktop Chat does.
  describe("⭐ a reference clicked in the phone's chat", () => {
    const refLine = (body: string) => ({
      id: "r",
      topic: "speech.channel",
      body,
      timestamp: 3,
      channelId: "/test/help",
      channelName: "Help",
      tags: ["channel:/test/help"],
      frameId: 9,
      speaker: { stuffId: "ada-1", displayName: "Ada Vask" },
    });

    it("a board opens in Post mode: the view is set and the mode switches", () => {
      useStore.setState({ postView: { place: { kind: "home" }, thread: null, sort: "hot", creating: false } });
      const frames = [refLine('see <ref kind="board" to="/forum/general">General</ref>')];
      const onCommandClick = vi.fn();
      render(<PhoneShell {...base} frames={frames} onCommandClick={onCommandClick} storedMode="chat" />);
      fireEvent.click(screen.getByText("General"));
      expect(onCommandClick).toHaveBeenCalledWith("cockpit mode post");
      expect(onCommandClick).not.toHaveBeenCalledWith("forum read /forum/general");
      expect(useStore.getState().postView.place).toEqual({ kind: "board", path: "/forum/general" });
    });

    it("a post opens the thread it is in", () => {
      const frames = [refLine('<ref kind="post" to="6b2a">Yes — Dave</ref>')];
      const onCommandClick = vi.fn();
      render(<PhoneShell {...base} frames={frames} onCommandClick={onCommandClick} storedMode="chat" />);
      fireEvent.click(screen.getByText("Yes — Dave"));
      expect(onCommandClick).toHaveBeenCalledWith("cockpit mode post");
      expect(useStore.getState().postView.thread).toBe("6b2a");
    });

    it("a help reference still sends its command", () => {
      const frames = [refLine('<ref kind="help" to="command.chat">chat help</ref>')];
      const onCommandClick = vi.fn();
      render(<PhoneShell {...base} frames={frames} onCommandClick={onCommandClick} storedMode="chat" />);
      fireEvent.click(screen.getByText("chat help"));
      expect(onCommandClick).toHaveBeenCalledWith("help command.chat");
      expect(onCommandClick).not.toHaveBeenCalledWith("cockpit mode post");
    });

    it("outside chat a board sends `forum read`, as everywhere", () => {
      const frames = [refLine('<ref kind="board" to="/forum/general">General</ref>')];
      const onCommandClick = vi.fn();
      render(<PhoneShell {...base} frames={frames} onCommandClick={onCommandClick} storedMode="explore" />);
      fireEvent.click(screen.getByText("General"));
      expect(onCommandClick).toHaveBeenCalledWith("forum read /forum/general");
      expect(onCommandClick).not.toHaveBeenCalledWith("cockpit mode post");
    });
  });
});
