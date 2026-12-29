/**
 * ⭐ Chat mode (forums W8, D24; drive 20): the channel list grouped by who
 * holds the channel's path with unread and mention badges, the stream's
 * hover menu — every control a command from the sheet — the composer bound
 * to `chat <path>` / `dm <who>` (the message and picks on `fields`, [☺]
 * putting an emote in as `;word`, a refusal keeping the line), the member
 * list, and Chat opening on the last channel read.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ForumSubjectRecord, RosterRow } from "@saxonberg/types";
import { websocketClient } from "../../../services/websocket";
import { useStore, type Frame } from "../../../store";
import { ChannelList } from "../ChannelList";
import { ChatPage } from "../ChatPage";
import { MemberList } from "../MemberList";
import { Stream } from "../Stream";
import {
  chatLineOf,
  directConversations,
  groupChannels,
  lastReadChannel,
  POST_CHANNELS,
  sendCommandFor,
  unreadOf,
  type ChatPlace,
} from "../chatView";
import { keptLineFor } from "../../editor/kept";

const ME = "/platform/agent/Avatar/p-me";
const T0 = Date.now() - 60_000;

function subject(path: string, over: Partial<ForumSubjectRecord> = {}): ForumSubjectRecord {
  return {
    id: path,
    path,
    title: path,
    parent: null,
    audience: { kind: "public", label: "public" },
    surfaces: ["open-chat"],
    closed: null,
    openObjections: 0,
    followed: true,
    ...over,
  };
}

let seq = 0;
function line(path: string, body: string, over: Partial<Frame> = {}): Frame {
  seq += 1;
  return {
    id: `f${seq}`,
    topic: "speech.channel",
    body: `[${path}] <player stuff-id="s-remy">Remy</player>: <msg>${body}</msg>`,
    timestamp: T0 + seq * 1000,
    tags: [`channel:${path}`, "audience:witness"],
    channelId: path,
    frameId: 10 + seq,
    ...over,
  };
}

const SUBJECTS = [
  subject("/compact/legislature/floor", { chatReadAt: T0 }),
  subject("/compact/legislature/capital", { chatReadAt: T0 - 5_000 }),
  subject(`${POST_CHANNELS}/help`),
  subject("/forum/tavern-talk", { surfaces: ["open-forum"] }),
  subject("/compact/legislature/quiet", { followed: false }),
];

beforeEach(() => {
  const range = Range.prototype as unknown as { getClientRects?: () => unknown; getBoundingClientRect?: () => unknown };
  range.getClientRects ??= () => [];
  range.getBoundingClientRect ??= () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
  vi.spyOn(websocketClient, "draftRead").mockResolvedValue(null);
  vi.spyOn(websocketClient, "draftWrite").mockImplementation(() => undefined);
  useStore.setState({
    frames: [],
    selfIdentityPath: ME,
    selfAvatarId: "s-me",
    chatView: { place: null, dmReadAt: {}, since: 0 },
    reactableTopics: new Set(["speech.channel"]),
    emoteCatalogue: new Map([["wave", { verb: "wave", emoji: "👋", searchTerms: [], tags: [], slots: [] }]]),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the channel list (requirements § The screen, § Names)", () => {
  it("groups your channels by who holds the path; a board is no channel, a channel you left is not yours", () => {
    const g = groupChannels(SUBJECTS);
    expect(g.compact.map((s) => s.path)).toEqual(["/compact/legislature/capital", "/compact/legislature/floor"]);
    expect(g.post.map((s) => s.path)).toEqual([`${POST_CHANNELS}/help`]);
    expect(g.commons).toEqual([]);
    expect(g.yours).toEqual([]);
    expect(g.shared).toEqual([]);
  });

  it("names the rest in Post mode's words: /forum, Your boards, Shared with you (owner, after W7)", () => {
    const chat = (path: string, extra: Partial<ForumSubjectRecord> = {}): ForumSubjectRecord => ({
      ...SUBJECTS[0]!,
      id: path,
      path,
      surfaces: ["open-chat"],
      ...extra,
    });
    const g = groupChannels([
      chat("/forum/general"),
      chat("/forum/tavern-talk", { held: true }),
      chat("/home/bo/subjects/club"),
      chat("/home/bo/subjects/left", { followed: false }),
    ]);
    expect(g.commons.map((s) => s.path)).toEqual(["/forum/general"]);
    expect(g.yours.map((s) => s.path)).toEqual(["/forum/tavern-talk"]);
    expect(g.shared.map((s) => s.path)).toEqual(["/home/bo/subjects/club"]);
  });

  it("unread counts someone else's lines after your read mark, and the badge counts those naming you", () => {
    const floor = "/compact/legislature/floor";
    const frames = [
      line(floor, "old", { timestamp: T0 - 1 }),
      line(floor, "we should sit weekly"),
      line(floor, `<mention who="${ME}">@me</mention> thoughts?`),
      line(floor, "mine", { tags: [`channel:${floor}`, "audience:actor"] }),
    ];
    useStore.setState({ frames });
    render(<ChannelList subjects={SUBJECTS} place={null} onPlace={() => undefined} />);
    const row = screen.getByText("floor").closest("button")!;
    expect(row.getAttribute("data-unread")).toBe("2");
    expect(within(row).getByTestId("mention-badge").textContent).toBe("@1");
    expect(screen.getByText("Compact")).toBeTruthy();
    expect(screen.getByText("Saxonberg Post")).toBeTruthy();
    expect(unreadOf(frames, T0).length).toBe(2);
  });

  it("the open channel counts nothing — you are reading it", () => {
    const floor = "/compact/legislature/floor";
    useStore.setState({ frames: [line(floor, "new")] });
    render(<ChannelList subjects={SUBJECTS} place={{ kind: "channel", path: floor }} onPlace={() => undefined} />);
    expect(screen.getByText("floor").closest("button")!.getAttribute("data-unread")).toBe("0");
  });

  it("Direct messages come last, one per person, from the lines you hold; picking one names its place", () => {
    const dm: Frame = {
      id: "d1",
      topic: "speech.comms",
      body: `<player stuff-id="s-remy">Remy</player> → you: <msg>hi</msg>`,
      timestamp: T0 + 100_000,
      tags: ["audience:target"],
    };
    const mine: Frame = {
      id: "d2",
      topic: "speech.comms",
      body: `<player stuff-id="s-me">Me</player> → <player stuff-id="s-remy">Remy</player>: <msg>hey</msg>`,
      timestamp: T0 + 90_000,
      tags: ["audience:actor"],
    };
    useStore.setState({ frames: [mine, dm] });
    const convos = directConversations([mine, dm], "s-me");
    expect(convos).toHaveLength(1);
    expect(convos[0]!.place).toEqual({ kind: "dm", key: "s-remy", name: "Remy" });
    const onPlace = vi.fn();
    render(<ChannelList subjects={SUBJECTS} place={null} onPlace={onPlace} />);
    expect(screen.getByText("Direct messages")).toBeTruthy();
    const row = screen.getByText("Remy").closest("button")!;
    expect(row.getAttribute("data-unread")).toBe("1");
    fireEvent.click(row);
    expect(onPlace).toHaveBeenCalledWith(convos[0]!.place);
  });

  it("Chat opens on the last channel read — the newest chatReadAt", () => {
    expect(lastReadChannel(SUBJECTS)).toBe("/compact/legislature/floor");
    expect(lastReadChannel([subject("/a")])).toBeNull();
  });
});

describe("the stream's hover menu: every control is a command from the sheet", () => {
  const floor = "/compact/legislature/floor";
  it("reads who, when and the message; React · Reply for anyone's line; Edit · Delete on yours; Pin for the holder", () => {
    const theirs = line(floor, "we should sit weekly");
    const mine = line(floor, "agreed", {
      body: `[floor] You: <msg>agreed</msg>`,
      tags: [`channel:${floor}`, "audience:actor"],
    });
    const parsed = chatLineOf(theirs);
    expect(parsed.senderName).toBe("Remy");
    const onSend = vi.fn();
    const onReply = vi.fn();
    render(<Stream lines={[theirs, mine]} mayPin onReply={onReply} onSend={onSend} onPreview={() => undefined} />);
    const [a, b] = screen.getAllByTestId("chat-line");
    expect(within(a!).queryByText("Edit")).toBeNull();
    expect(within(b!).getByText("You")).toBeTruthy();
    fireEvent.click(within(a!).getByText("Reply"));
    expect(onReply).toHaveBeenCalledWith("Remy");
    fireEvent.click(within(a!).getByText("Pin"));
    expect(onSend).toHaveBeenLastCalledWith(`chat pin ${theirs.frameId}`);
    // Five controls: the rarer ones fold behind ⋯ (W12b).
    fireEvent.click(b!.querySelector('[data-control="more"]')!);
    expect(b!.querySelector('[role="menu"]')).toBeTruthy();
    fireEvent.click(within(b!).getByText("Delete"));
    expect(onSend).toHaveBeenLastCalledWith(`chat delete ${mine.frameId}`);
    fireEvent.click(within(a!).getByText("React"));
    fireEvent.click(screen.getByTestId("emote-picker").querySelector('[data-emote="wave"]')!);
    expect(onSend).toHaveBeenLastCalledWith(`react --msg ${theirs.frameId} wave`);
  });

  it("⭐ a history line naming YOUR body is yours: it groups with your own copy and offers Edit (W12b)", () => {
    useStore.setState({ selfAvatarId: "s-remy" });
    const mine = line(floor, "first", { body: `[floor] You: <msg>first</msg>`, tags: [`channel:${floor}`, "audience:actor"] });
    const fromHistory = line(floor, "second");
    render(<Stream lines={[mine, fromHistory]} mayPin={false} onReply={() => undefined} onSend={() => undefined} onPreview={() => undefined} />);
    const [a, b] = screen.getAllByTestId("chat-line");
    expect(a!.getAttribute("data-group-start")).toBe("true");
    expect(b!.getAttribute("data-group-start")).toBe("false");
    expect(b!.getAttribute("data-own")).toBe("true");
    const more = b!.querySelector('[data-control="more"]');
    if (more) fireEvent.click(more);
    expect(b!.querySelector('[data-control="Edit"]')).not.toBeNull();
    useStore.setState({ selfAvatarId: null });
  });

  it("a pinned line shows its mark and offers Unpin; a reader who may not pin sees neither", () => {
    const pinned = line(floor, "x", { body: `[floor] <player stuff-id="s-remy">Remy</player>: <msg pinned="true">x</msg>` });
    const { unmount } = render(<Stream lines={[pinned]} mayPin onReply={() => undefined} onSend={() => undefined} onPreview={() => undefined} />);
    expect(screen.getByTestId("chat-line").textContent).toContain("📌");
    expect(screen.getByText("Unpin")).toBeTruthy();
    unmount();
    render(<Stream lines={[pinned]} mayPin={false} onReply={() => undefined} onSend={() => undefined} onPreview={() => undefined} />);
    expect(screen.queryByText("Unpin")).toBeNull();
    expect(screen.queryByText("Pin")).toBeNull();
  });

  it("Edit opens a box on the line; it sends `chat edit <#>` with the message on fields", async () => {
    const mine = line(floor, "agred", { body: `[floor] You: <msg>agred</msg>`, tags: [`channel:${floor}`, "audience:actor"] });
    const sent = vi.spyOn(websocketClient, "sendCommandForOutcome").mockResolvedValue({ status: "ok", notes: [] } as never);
    render(<Stream lines={[mine]} mayPin={false} onReply={() => undefined} onSend={() => undefined} onPreview={() => undefined} />);
    const more = screen.getByTestId("chat-line").querySelector('[data-control="more"]');
    if (more) fireEvent.click(more);
    fireEvent.click(screen.getByText("Edit"));
    const box = (await screen.findByTestId("chat-line")).querySelector(".ProseMirror") as HTMLElement & {
      editor?: { commands: { setContent: (s: string) => void; keyboardShortcut: (k: string) => boolean } };
    };
    act(() => box.editor!.commands.setContent("agreed"));
    await act(async () => {
      box.editor!.commands.keyboardShortcut("Enter");
    });
    expect(sent).toHaveBeenCalledWith(`chat edit ${mine.frameId}`, { fields: { message: "agreed" } });
  });
});

describe("the composer (drive 20; D20)", () => {
  const floor = "/compact/legislature/floor";
  const editorOf = (): HTMLElement & {
    editor?: { commands: { setContent: (s: string) => void; keyboardShortcut: (k: string) => boolean }; getText: () => string };
  } => screen.getByTestId("chat-page").querySelector(".ProseMirror") as never;

  it("opens on the last channel read, says *Message #floor*, and Enter sends `chat <path>` with the message on fields", async () => {
    const sent = vi.spyOn(websocketClient, "sendCommandForOutcome").mockResolvedValue({ status: "ok", notes: [] } as never);
    await act(async () => {
      render(<ChatPage subjects={SUBJECTS} onSend={() => undefined} onPreview={() => undefined} />);
    });
    expect(useStore.getState().chatView.place).toEqual({ kind: "channel", path: floor });
    expect(screen.getByTestId("chat-page").textContent).toContain("Message #floor");
    act(() => editorOf().editor!.commands.setContent("we should sit weekly"));
    await act(async () => {
      editorOf().editor!.commands.keyboardShortcut("Enter");
    });
    expect(sent).toHaveBeenCalledWith(`chat ${floor}`, { fields: { message: "we should sit weekly" } });
  });

  it("a refused line keeps its text, with the reason and *Your line is kept in the composer.*", async () => {
    const REFUSAL = "New accounts can't post links for their first 1 hour.";
    vi.spyOn(websocketClient, "sendCommandForOutcome").mockResolvedValue({
      status: "declined",
      notes: [{ kind: "refused", reason: "x", line: REFUSAL }],
    } as never);
    useStore.setState({ chatView: { place: { kind: "channel", path: floor }, dmReadAt: {}, since: 0 } });
    await act(async () => {
      render(<ChatPage subjects={SUBJECTS} onSend={() => undefined} onPreview={() => undefined} />);
    });
    act(() => editorOf().editor!.commands.setContent("see https://example.com"));
    await act(async () => {
      editorOf().editor!.commands.keyboardShortcut("Enter");
    });
    expect((await screen.findByRole("alert")).textContent).toBe(`${REFUSAL} Your line is kept in the composer.`);
    expect(editorOf().editor!.getText()).toBe("see https://example.com");
  });

  it("[☺] puts the picked catalog emote in as `;word`; the pins strip sends `chat pins <path>`", async () => {
    useStore.setState({
      chatView: { place: { kind: "channel", path: floor }, dmReadAt: {}, since: 0 },
      frames: [line(floor, "x", { body: `[floor] <player stuff-id="s-remy">Remy</player>: <msg pinned="true">x</msg>` })],
    });
    const onSend = vi.fn();
    await act(async () => {
      render(<ChatPage subjects={SUBJECTS} onSend={onSend} onPreview={() => undefined} />);
    });
    fireEvent.mouseDown(screen.getByTestId("composer-emotes"));
    fireEvent.click(screen.getByTestId("emote-picker").querySelector('[data-emote="wave"]')!);
    expect(editorOf().editor!.getText()).toContain(";wave");
    fireEvent.click(screen.getByTestId("pins-strip"));
    expect(onSend).toHaveBeenCalledWith(`chat pins ${floor}`);
  });

  it("provisional words (owner, after W8/W9): no pinned line hides the strip; nothing picked; no channels; no members", async () => {
    useStore.setState({ chatView: { place: { kind: "channel", path: floor }, dmReadAt: {}, since: 0 }, frames: [line(floor, "x")] });
    const { unmount } = render(<ChatPage subjects={SUBJECTS} onSend={() => undefined} onPreview={() => undefined} />);
    expect(screen.queryByTestId("pins-strip")).toBeNull();
    unmount();
    useStore.setState({ chatView: { place: null, dmReadAt: {}, since: 0 }, frames: [] });
    const picked = render(<ChatPage subjects={[]} onSend={() => undefined} onPreview={() => undefined} />);
    expect(screen.getByTestId("chat-pick").textContent).toBe("Pick a channel.");
    picked.unmount();
    render(<ChannelList subjects={[]} place={null} onPlace={() => undefined} />);
    expect(screen.getByTestId("channels-empty").textContent).toBe("No channels yet.");
    render(<MemberList members={[]} />);
    expect(screen.getByTestId("members-empty").textContent).toBe("No one here.");
  });

  it("⭐ a person is written to by who they are while they are on, and by name once they have signed out", () => {
    const remy: ChatPlace = { kind: "dm", key: "s-remy", name: "Remy Vale" };
    const row = (over: Partial<RosterRow>): RosterRow => ({ handle: "r", header: "Remy Vale", address: "@r1", recognized: true, ...over });
    expect(sendCommandFor(remy, [row({})])).toBe("dm @r1");
    expect(sendCommandFor(remy, [])).toBe('dm "Remy Vale"');
    // Two by one name: only the body the line came from says which.
    expect(sendCommandFor(remy, [row({}), row({ handle: "r2", address: "@r2" })])).toBe("dm #s-remy");
    // A stranger is a description, and a description is nobody's name.
    expect(sendCommandFor({ kind: "dm", key: "s-x", name: "a weaver" }, [])).toBe("dm #s-x");
    expect(sendCommandFor({ kind: "dm", key: "~h", name: "~h", send: "chat ~h" }, [])).toBe("chat ~h");
  });

  it("⭐ what you say to somebody signed out stays in their conversation", () => {
    const at = (id: string, body: string, own: boolean, t: number): Frame => ({
      id, topic: "speech.comms", body, timestamp: T0 + t, tags: [own ? "audience:actor" : "audience:target"],
    });
    const theirs = at("1", `<player stuff-id="s-remy">Remy</player> → you: <msg>hi</msg>`, false, 1);
    const mine = at("2", `<player stuff-id="s-me">Me</player> → Remy: <msg>gone?</msg>`, true, 2);
    const stranger = at("3", `<player stuff-id="s-me">Me</player> → Wren: <msg>hello</msg>`, true, 3);
    const convos = directConversations([theirs, mine, stranger], "s-me");
    expect(convos.map((c) => [c.place.name, c.lines.map((f) => f.id)])).toEqual([["Wren", ["3"]], ["Remy", ["1", "2"]]]);
  });

  it("⭐ a read-only channel says so and has no box, except for its holder", async () => {
    const feed = subject("/compact/court/verdicts", { followed: true, readOnly: true });
    render(<ChannelList subjects={[feed]} place={null} onPlace={() => undefined} />);
    expect(screen.getByTestId("read-only").textContent).toBe("read-only");
    useStore.setState({ chatView: { place: { kind: "channel", path: feed.path }, dmReadAt: {}, since: 0 } });
    const page = render(<ChatPage subjects={[feed]} onSend={() => undefined} onPreview={() => undefined} />);
    expect(page.container.textContent).not.toContain("Message #verdicts");
    page.unmount();
    await act(async () => {
      render(<ChatPage subjects={[{ ...feed, held: true }]} onSend={() => undefined} onPreview={() => undefined} />);
    });
    expect(screen.getByTestId("chat-page").textContent).toContain("Message #verdicts");
  });

  it("a direct conversation sends `dm` with the message on fields", async () => {
    const sent = vi.spyOn(websocketClient, "sendCommandForOutcome").mockResolvedValue({ status: "ok", notes: [] } as never);
    useStore.setState({ chatView: { place: { kind: "dm", key: "s-remy", name: "Remy" }, dmReadAt: {}, since: 0 } });
    await act(async () => {
      render(<ChatPage subjects={SUBJECTS} onSend={() => undefined} onPreview={() => undefined} />);
    });
    expect(screen.queryByTestId("pins-strip")).toBeNull();
    // The DM composer names the person (owner, after W8/W9).
    expect(screen.getByTestId("chat-page").textContent).toContain("Message Remy");
    act(() => editorOf().editor!.commands.setContent("hi"));
    await act(async () => {
      editorOf().editor!.commands.keyboardShortcut("Enter");
    });
    expect(sent).toHaveBeenCalledWith("dm Remy", { fields: { message: "hi" } });
    expect(useStore.getState().chatView.dmReadAt["s-remy"]).toBeGreaterThan(0);
  });
});

describe("the members and the kept line", () => {
  it("marks the present ones", () => {
    render(
      <MemberList
        members={[
          { id: "/platform/agent/Avatar/a", name: "Remy", present: true },
          { id: "/platform/agent/Avatar/b", name: "dev", present: false },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items.map((i) => `${i.getAttribute("data-present")}:${i.textContent}`)).toEqual(["true:Remy", "false:dev"]);
  });

  it("a chat or dm line is a *line*; `chat edit` an *edit*", () => {
    expect(keptLineFor("chat /compact/legislature/floor")).toBe("Your line is kept in the composer.");
    expect(keptLineFor("dm Remy")).toBe("Your line is kept in the composer.");
    expect(keptLineFor("chat edit 12")).toBe("Your edit is kept in the composer.");
  });
});
