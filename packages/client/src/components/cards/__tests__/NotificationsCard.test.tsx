/**
 * The notifications card and the log card (the inbox build): what a row and a
 * button send, what each state says, the screen of apps, and the toast that
 * opens what it is about.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { AppScreen as Screen, NoticeRow, NotificationsAnswer } from "@saxonberg/types";
import { useStore } from "../../../store/index";
import { NotificationsBody } from "../NotificationsBody";
import { AppScreen } from "../AppScreen";
import { LogBody } from "../LogBody";
import { SendsNow } from "../noticeOpener";
import { Toast, subjectOf } from "../../frame/Toast";
import { CardBody } from "../CardBodies";
import type { CardState } from "../../../store/cardFeedSlice";

const NOW = Date.now();
const HOUR = 3_600_000;

function entry(n: number, over: Partial<NoticeRow> = {}): NoticeRow {
  return { n, text: `entry ${n}`, at: NOW - n * HOUR, unread: true, reads: `inbox read ${n}`, ...over };
}

function phone(over: Partial<Screen> = {}): Screen {
  return {
    heading: "Hollis Pal",
    entries: [entry(1, { app: "Messages", text: "Remy: you coming tonight?", reads: "notifications read 1" })],
    readsAll: "notifications read all",
    apps: [
      { name: "Messages", unread: 1, opens: "messages", commands: [{ verb: "dm", description: "Send a direct message" }] },
      { name: "Clock", unread: 0, commands: [{ verb: "timer", description: "Be told when time has gone by" }] },
      { name: "Plus", unread: 0, lapsed: true, commands: [] },
    ],
    more: "apps",
    ...over,
  };
}

function answer(over: Partial<NotificationsAnswer> = {}): NotificationsAnswer {
  return {
    shows: "inbox",
    inbox: {
      waiting: [{ text: "3 applications are waiting for you.", runs: "house applications" }],
      entries: [
        entry(1, { text: "Security: Change your password." }),
        entry(2, { text: "Remy mentioned you in #floor", excerpt: "agreed", opens: { runs: "chat history /compact/floor", channel: "/compact/floor" } }),
        entry(3, { text: "Your bill 7 is law.", unread: false, opens: { runs: "bill 7" } }),
      ],
      readsAll: "inbox read all",
    },
    phone: phone(),
    ...over,
  };
}

const sent = vi.fn();
const show = (a: NotificationsAnswer): void => {
  render(<NotificationsBody answer={a} onSendCommand={sent} />);
};

beforeEach(() => {
  sent.mockReset();
  useStore.setState({ inbox: null, clientState: {}, toasts: [], frames: [], chatView: { place: null, dmReadAt: {}, since: 0 } });
});
afterEach(cleanup);

describe("the notifications card", () => {
  it("⭐ the inbox: what waits with its command, the new above the read, and Read all", () => {
    show(answer());
    fireEvent.click(screen.getByTestId("waiting-open"));
    expect(sent).toHaveBeenLastCalledWith("house applications");
    expect(within(screen.getByTestId("notices-new")).getAllByTestId("notice-row")).toHaveLength(2);
    expect(within(screen.getByTestId("notices-earlier")).getAllByTestId("notice-row")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("read-all"));
    expect(sent).toHaveBeenLastCalledWith("inbox read all");
  });

  it("⭐ a row marks itself read and opens what it is about; one already read only opens", () => {
    show(answer());
    const [alert, mention, law] = screen.getAllByTestId("notice-row");
    fireEvent.click(alert!);
    expect(sent).toHaveBeenLastCalledWith("inbox read 1");
    fireEvent.click(mention!);
    expect(sent).toHaveBeenLastCalledWith("inbox read 2\ncockpit mode chat");
    expect(useStore.getState().chatView.place).toEqual({ kind: "channel", path: "/compact/floor" });
    fireEvent.click(law!);
    expect(sent).toHaveBeenLastCalledWith("bill 7");
  });

  it("a command in the words is set as one, with none of the terminal's backticks", () => {
    show(answer({ inbox: { waiting: [{ text: "Case 12 awaits the court: `court case 12`.", runs: "court case 12" }], entries: [], readsAll: "" } }));
    expect(screen.getByTestId("notifications-waiting").textContent).toContain("Case 12 awaits the court: court case 12.");
    expect(screen.getByText("court case 12").tagName).toBe("CODE");
  });

  it("⭐ a folded spoiler stays folded, a command inside it too", () => {
    const text = "Bo: see <spoiler level=\"1\">the `quit` trick</spoiler> or `help`";
    show(answer({ inbox: { waiting: [], entries: [entry(1, { text })], readsAll: "inbox read all" } }));
    const fold = document.querySelector("[data-spoiler-level]")!;
    expect(fold.getAttribute("data-open")).toBe("false");
    expect(fold.textContent).toBe("the `quit` trick");
    expect(screen.queryByText("quit")).toBeNull();
    expect(screen.getByText("help").tagName).toBe("CODE");
  });

  it("says when there is nothing, and shows the first twenty of a long list", () => {
    show(answer({ inbox: { waiting: [], entries: [], readsAll: "inbox read all" } }));
    expect(screen.getByTestId("notices-empty").textContent).toBe("Your inbox is empty.");
    cleanup();
    show(answer({ inbox: { waiting: [], entries: Array.from({ length: 45 }, (_, i) => entry(i + 1)), readsAll: "inbox read all" } }));
    expect(screen.getAllByTestId("notice-row")).toHaveLength(20);
    fireEvent.click(screen.getByTestId("notice-more"));
    expect(screen.getAllByTestId("notice-row")).toHaveLength(45);
  });

  it("⭐ a tab turns at once and runs its command, with no sheet between", () => {
    const now = vi.fn();
    render(
      <SendsNow.Provider value={now}>
        <NotificationsBody answer={answer()} onSendCommand={sent} />
      </SendsNow.Provider>,
    );
    fireEvent.click(screen.getByTestId("notifications-tab-phone"));
    expect(now).toHaveBeenCalledWith("notifications");
    expect(sent).not.toHaveBeenCalled();
    expect(screen.getByTestId("app-screen-heading").textContent).toBe("Hollis Pal");
  });

  it("⭐ the tabs count what the bell counts, a dead phone's too", () => {
    useStore.setState({ inbox: { unread: 3, mentions: 0, phone: 2, total: 5, alerts: 0 } });
    show(answer({ shows: "phone", phone: phone({ refusal: "Notifications can't reach your line: your Hollis Pal is dead. Charge it.", entries: [], apps: [] }) }));
    expect(screen.getByTestId("notifications-tab-phone").textContent).toBe("Phone2");
    expect(screen.getByTestId("app-screen-refusal").textContent).toContain("Charge it.");
    expect(screen.queryByTestId("app-tiles")).toBeNull();
    expect(screen.queryByTestId("get-apps")).toBeNull();
  });

  it("⭐ on the air it is a husk", () => {
    useStore.setState({ clientState: { "stream.state": { phase: "live" } } });
    const card: CardState = {
      instanceId: "c", cardId: "notifications", key: "notifications", live: true, pinned: true, openedAt: 1, records: [],
      private: true, payload: { kind: "notifications", answer: answer() },
    };
    const { container } = render(<CardBody card={card} onSendCommand={sent} />);
    expect(container.textContent).not.toContain("Remy");
    expect(screen.getByTestId("private-card-husk")).toBeTruthy();
  });
});

describe("the screen of apps", () => {
  it("⭐ a tile runs the command that opens it, or unfolds to what it gives to type", () => {
    const seed = vi.fn();
    useStore.setState({ seedPrimaryDraft: seed });
    render(<AppScreen screen={phone()} empty="none" onSendCommand={sent} />);
    const tiles = screen.getAllByTestId("app-tile");
    expect(tiles.map((t) => t.getAttribute("data-app"))).toEqual(["Messages", "Clock", "Plus"]);
    expect(within(tiles[0]!).getByTestId("app-unread").textContent).toBe("1");
    expect(within(tiles[1]!).queryByTestId("app-unread")).toBeNull();
    expect(tiles[2]!.textContent).toContain("lapsed");
    fireEvent.click(tiles[0]!);
    expect(sent).toHaveBeenLastCalledWith("messages");
    fireEvent.click(tiles[1]!);
    fireEvent.click(screen.getByTestId("app-command-timer"));
    expect(seed).toHaveBeenCalledWith("timer ");
    expect(sent).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("get-apps"));
    expect(sent).toHaveBeenLastCalledWith("apps");
  });
});

describe("the log card", () => {
  it("⭐ shows a level and above", () => {
    render(
      <LogBody
        lines={[
          { at: NOW, level: "info", category: "eval", text: "3 lines run" },
          { at: NOW, level: "warn", category: "shell", text: "unknown variable: $foo" },
          { at: NOW, level: "error", category: "command", text: "wear broke. Reference 7QF2." },
        ]}
      />,
    );
    expect(screen.getAllByTestId("log-line")).toHaveLength(3);
    fireEvent.click(screen.getByTestId("log-level-warn"));
    expect(screen.getAllByTestId("log-line").map((l) => l.getAttribute("data-level"))).toEqual(["warn", "error"]);
  });

  it("says when it is empty, in `log`'s words", () => {
    render(<LogBody lines={[]} />);
    expect(screen.getByTestId("log-empty").textContent).toMatch(/^Your log is empty\. It keeps what the game told you/);
  });
});

describe("a toast", () => {
  const frame = (over: Record<string, unknown>) => ({ id: "f", topic: "session.inbox", body: "x", ...over }) as never;

  it("⭐ is about what its frame says: a command, its channel, or its conversation", () => {
    expect(subjectOf(frame({ payload: { opens: { runs: "standing" } } }))).toEqual({ opens: { runs: "standing" } });
    expect(subjectOf(frame({ topic: "speech.channel", payload: { channelId: "/compact/verdicts" } }))).toEqual({
      opens: { runs: "chat history /compact/verdicts", channel: "/compact/verdicts" },
    });
    expect(subjectOf(frame({ topic: "speech.comms", payload: {} }))).toEqual({ direct: true });
    expect(subjectOf(frame({}))).toEqual({});
  });

  it("⭐ names what a click would send, for the pointer and the focus, as a card's row does; and nothing once it is gone", () => {
    const named = vi.fn();
    render(<Toast onCommandClick={sent} onCommandPreview={named} />);
    act(() => {
      useStore.getState().pushToast({ id: "a", body: "x", opens: { runs: "pay mallory 100" } });
      useStore.getState().pushToast({ id: "b", body: "y", direct: true });
      useStore.getState().pushToast({ id: "c", body: "z" });
    });
    const [pay, dm, plain] = screen.getAllByTestId("toast");
    fireEvent.mouseEnter(pay!);
    expect(named).toHaveBeenLastCalledWith("pay mallory 100");
    fireEvent.mouseLeave(pay!);
    expect(named).toHaveBeenLastCalledWith(null);
    fireEvent.focus(dm!);
    expect(named).toHaveBeenLastCalledWith("cockpit mode chat");
    named.mockClear();
    fireEvent.mouseEnter(plain!);
    expect(named).not.toHaveBeenCalled();
    // It goes by itself with the focus still on it.
    act(() => useStore.getState().dismissToast("b"));
    expect(named).toHaveBeenLastCalledWith(null);
    expect(sent).not.toHaveBeenCalled();
  });

  it("⭐ opens it when clicked, and a direct message opens its conversation", () => {
    render(<Toast onCommandClick={sent} />);
    act(() => useStore.getState().pushToast({ id: "a", body: "You have 12 capital standing", opens: { runs: "standing" } }));
    fireEvent.click(screen.getByTestId("toast"));
    expect(sent).toHaveBeenLastCalledWith("standing");
    expect(screen.queryByTestId("toast")).toBeNull();
    act(() => {
      useStore.setState({
        frames: [{ id: "b", topic: "speech.comms", body: `<player stuff-id="s-remy">Remy</player> → you: <msg>hi</msg>`, timestamp: NOW }],
      });
      useStore.getState().pushToast({ id: "b", body: "Remy: hi", direct: true });
    });
    fireEvent.click(screen.getByTestId("toast"));
    expect(sent).toHaveBeenLastCalledWith("cockpit mode chat");
    expect(useStore.getState().chatView.place).toMatchObject({ kind: "dm", name: "Remy" });
  });
});
