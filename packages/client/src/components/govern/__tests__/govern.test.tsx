/**
 * ⭐ The Govern screen (floor S19): every figure is the floor source's,
 * every label the requirements' words, every button the sheet's command.
 *
 * - the docket's four lists from the `docket` scope, kept current by a
 *   delta; `second` sends `bill second <n>`;
 * - a bill's card: its head, text, diff, houses and positions by name;
 *   `support` sends `bill support <n>`, and the veto's reason rides quoted;
 * - the elections: a statement on the record, `stand` with one, and a
 *   ranked ballot that sends the names in the order picked;
 * - the viewer's own part (`mine`, owner 2026-12-11): their position
 *   marked, their ballot read back, a seat's buttons to its holder alone;
 * - the rail: the laws are the subjects under the floor (a bill's is not),
 *   the rooms the houses' rooms this viewer may read.
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import type { BillView, ChamberView, ElectionView, FloorDocket, FloorMine, FloorSnapshot, ForumSubjectRecord, HouseFigures } from "@saxonberg/types";

const handlers = new Map<string, Array<(env: unknown) => void>>();
const subscribed: Array<{ id: string; source: string; params: unknown }> = [];
let nextId = 0;

vi.mock("../../../services/websocket", () => ({
  websocketClient: {
    subscribe: (source: string, params: unknown) => {
      const id = `sub-${++nextId}`;
      subscribed.push({ id, source, params });
      return id;
    },
    unsubscribe: () => {},
    onEnvelope: (type: string, h: (env: unknown) => void) => {
      handlers.set(type, [...(handlers.get(type) ?? []), h]);
    },
    offEnvelope: (type: string, h: (env: unknown) => void) => {
      handlers.set(type, (handlers.get(type) ?? []).filter((x) => x !== h));
    },
    sendCommand: () => {},
    subscribeForum: () => "forum-1",
  },
}));

import { useStore } from "../../../store/index";
import { GovernPage } from "../GovernPage";
import { BillPanel } from "../BillPanel";
import { GovernRail, isLawSubject } from "../GovernRail";
import { capitalHouseLine, cmd, discussionName, docketHouseLine, billHouseLine, recentLine, reopenedLine, yourBallotLine } from "../floorWords";

/** Answer the subscription to `scope` with `snapshot` (the source's `subscription-result`). */
function answer(scope: string, snapshot: FloorSnapshot, type: "subscription-result" | "subscription-delta" = "subscription-result"): void {
  const subs = subscribed.filter((s) => (s.params as { scope?: string } | undefined)?.scope === scope);
  act(() => {
    for (const s of subs) {
      for (const h of handlers.get(type) ?? []) {
        h(
          type === "subscription-result"
            ? { type, subscriptionId: s.id, rev: 0, snapshot }
            : { type, subscriptionId: s.id, rev: 1, changes: [{ op: "replace", key: scope, fields: snapshot }] },
        );
      }
    }
  });
}

/** The Compact's names for a house, from its short name (bodies W9: the names are facts the body declares). */
const names = (short: string) => ({ key: short.toLowerCase(), house: short, houseName: `${short} House`, seat: "Speaker" });

const house = (h: Partial<HouseFigures> & Pick<HouseFigures, "house">): HouseFigures => ({
  ...names(h.house),
  support: 0,
  oppose: 0,
  supportShare: 0,
  opposeShare: 0,
  present: 0,
  total: 6,
  needed: 3,
  quorumMet: false,
  carries: false,
  certification: { kind: "counting" },
  method: null,
  byHead: null,
  failedBy: null,
  recused: [],
  delegates: [],
  uncounted: 0,
  ...h,
});

const capital = house({
  house: "Capital",
  support: 1840,
  oppose: 660,
  supportShare: 61,
  opposeShare: 22,
  present: 2520,
  total: 3000,
  needed: 1000,
  quorumMet: true,
});

const docket: FloorDocket = {
  executive: "Prime Minister",
  seeking: [{ n: 14, title: "Capture labor standing from shifts worked", author: "Wren", filed: "2 Teliminus", seconder: null, houses: null, pmUntil: null }],
  floor: [
    {
      n: 12,
      title: "Consumer standing from tips",
      author: "Ash",
      filed: "1 Teliminus",
      seconder: "Wren",
      houses: [capital, house({ house: "Labor" }), house({ house: "Consumer", present: 2 })],
      pmUntil: null,
    },
  ],
  awaiting: [],
  recently: [{ n: 11, how: "lapsed-unseconded", days: 14 }],
};

const bill: BillView = {
  n: 12,
  title: "Consumer standing from tips",
  version: 1,
  author: "Ash",
  seconder: "Wren",
  versions: null,
  text: ["The Standing Act", "1.1 A tip is consumer standing."],
  textMml: ["The Standing Act", "1.1 A tip is consumer standing."],
  against: "The Standing Act",
  diff: [
    { op: " ", text: "The Standing Act" },
    { op: "-", text: "1.1 Nothing is consumer standing." },
    { op: "+", text: "1.1 A tip is consumer standing." },
  ],
  diffMml: ["The Standing Act", "1.1 Nothing is consumer standing.", "1.1 A tip is consumer standing."],
  houses: [capital, house({ house: "Labor" }), house({ house: "Consumer" })],
  pm: null,
  executive: "Prime Minister",
  supporting: [
    {
      name: "Ash",
      weights: [
        { house: "Capital", houseName: "Capital House", weight: 900 },
        { house: "Consumer", houseName: "Consumer House", weight: 1 },
      ],
    },
  ],
  opposing: [{ name: "Cal", weights: [{ house: "Capital", houseName: "Capital House", weight: 660 }] }],
  discussion: "/compact/legislature/floor/bill-12",
};

const subject = (path: string, parent: string | null, title: string, surfaces: ForumSubjectRecord["surfaces"] = ["open-forum", "open-chat"]): ForumSubjectRecord => ({
  id: path,
  path,
  title,
  parent,
  audience: { kind: "public", label: "public" },
  surfaces,
  closed: null,
  openObjections: 0,
});

/** The viewer's own part (`mine`): nothing held, no seat — as a stranger's screen hears it. */
const nobody: FloorMine = { positions: [], ballots: [], seats: [], executive: false };
const mine = (m: Partial<FloorMine>): FloorSnapshot => ({ scope: "mine", mine: { ...nobody, ...m } });

beforeEach(() => {
  handlers.clear();
  subscribed.length = 0;
  useStore.setState({ governView: { page: { kind: "docket" }, bill: null } });
});

describe("the words", () => {
  it("names a bill's discussion by the shortest part of its path this viewer reads alone (D155)", () => {
    const compact = "/compact/legislature/floor/standing-act/bill-12";
    expect(discussionName(compact, [compact])).toBe("bill-12");
    expect(discussionName(compact, [compact, "/guild/moderators/bill-12"])).toBe("standing-act/bill-12");
  });

  it("says why nominations are open again, in the owner's words", () => {
    expect(reopenedLine({ why: "nobody-standing", name: null })).toBe("Nominations closed with nobody standing. They are open again.");
    expect(reopenedLine({ why: "empty-vote", name: null })).toBe("Nobody voted. Nominations are open again.");
    expect(reopenedLine({ why: "winner-ineligible", name: "Wren" })).toBe("Wren can no longer take the seat. Nominations are open again.");
    expect(reopenedLine({ why: "empty-runoff", name: null })).toBe("Nobody voted in the runoff. Nominations are open again.");
  });

  it("a house on the docket: quorum, no quorum, held", () => {
    expect(docketHouseLine(capital)).toBe("Capital: support 61% (1,840) · oppose 22% (660) of 3,000 · quorum met");
    expect(docketHouseLine(house({ house: "Labor" }))).toBe("Labor: no quorum (0 of 6)");
    expect(docketHouseLine(house({ house: "Labor", certification: { kind: "held", reason: "not yet", since: "x" } }))).toBe(
      'Labor: held by its Speaker — "not yet"',
    );
  });

  it("a house on a bill, and the recent list", () => {
    expect(billHouseLine(capital)).toBe(
      "Capital House: support 61% · oppose 22% · quorum met (2,520 of 3,000 has taken a position; 1,000 needed) · not yet carried",
    );
    expect(billHouseLine(house({ house: "Labor" }))).toBe("Labor House: no quorum");
    // ⭐ A count failing a test says which, in the count line's own words — never "not yet carried".
    expect(billHouseLine({ ...capital, failedBy: "head" })).toBe(
      "Capital House: support 61% · oppose 22% · quorum met (2,520 of 3,000 has taken a position; 1,000 needed) · fails by head",
    );
    expect(recentLine({ n: 11, how: "lapsed-unseconded", days: 14 })).toBe("11 lapsed (no second in 14 days).");
  });

  it("Fund's row: `1 member`, else `members` (owner, 2026-12-11); the viewer's ballot read back", () => {
    expect(capitalHouseLine(3000, 14)).toBe("The Capital House — 3,000 capital · 14 members");
    expect(capitalHouseLine(900, 1)).toBe("The Capital House — 900 capital · 1 member");
    expect(capitalHouseLine(0, 0)).toBe("The Capital House — 0 capital · 0 members");
    expect(yourBallotLine(["Wren", "Ash"])).toBe("Your ballot: 1. Wren, 2. Ash");
  });

  it("commands quote what they must", () => {
    expect(cmd.veto(12, 'not "yet"')).toBe('bill veto 12 "not \\"yet\\""');
    expect(cmd.stand("capital", "Steady hands.")).toBe('election stand capital "Steady hands."');
    expect(cmd.vote("labor", ["Wren", "Ash Tree"])).toBe('election vote labor Wren "Ash Tree"');
  });
});

describe("the docket", () => {
  it("⭐ lists each bill from the docket scope; a delta replaces it; `second` sends the sheet's command", () => {
    const send = vi.fn();
    render(<GovernPage subjects={[]} onSend={send} onPreview={() => {}} />);
    expect(subscribed.map((s) => s.params)).toEqual([{ scope: "docket" }, { scope: "election" }]);
    answer("docket", { scope: "docket", docket });
    expect(screen.getByText("Consumer standing from tips — Ash · seconded by Wren")).toBeTruthy();
    expect(screen.getByText("Capital: support 61% (1,840) · oppose 22% (660) of 3,000 · quorum met")).toBeTruthy();
    expect(screen.getByText("Labor: no quorum (0 of 6)")).toBeTruthy();
    expect(screen.getByText("Awaiting the Prime Minister: none.")).toBeTruthy();
    expect(screen.getByText("11 lapsed (no second in 14 days).")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "second" }));
    expect(send).toHaveBeenCalledWith("bill second 14");

    answer("docket", { scope: "docket", docket: { ...docket, seeking: [] } }, "subscription-delta");
    expect(screen.getByText("Seeking a second: none.")).toBeTruthy();

    // A row opens the bill in the panel.
    fireEvent.click(screen.getByText("Consumer standing from tips — Ash · seconded by Wren"));
    expect(useStore.getState().governView.bill).toBe(12);
  });
});

describe("a bill's card", () => {
  it("⭐ shows text, diff, houses, positions by name; `support` sends `bill support 12`", () => {
    const send = vi.fn();
    render(<BillPanel n={12} subjects={[]} onSend={send} onPreview={() => {}} />);
    answer("bill", { scope: "bill", bill });
    expect(subscribed.map((s) => s.params)).toEqual([{ scope: "bill", bill: 12 }, { scope: "mine" }]);
    expect(screen.getByTestId("bill-head").textContent).toBe("Consumer standing from tips — version 1, filed by Ash, seconded by Wren");
    expect(screen.getByTestId("bill-text").textContent).toContain("1.1 A tip is consumer standing.");
    const diff = screen.getByTestId("bill-diff").textContent ?? "";
    expect(diff).toContain("Diff against The Standing Act:");
    expect(diff).toContain("- 1.1 Nothing is consumer standing.");
    expect(diff).not.toContain("  The Standing Act");
    expect(screen.getByTestId("bill-houses").textContent).toContain("Capital House: support 61%");
    expect(screen.getByTestId("bill-positions").textContent).toContain("Supporting: Ash (Capital 900 · Consumer 1)");
    expect(screen.getByTestId("bill-positions").textContent).toContain("Opposing: Cal (Capital 660)");
    expect(screen.queryByRole("button", { name: "second" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "support" }));
    expect(send).toHaveBeenCalledWith("bill support 12");
  });

  it("⭐ standing W10: a house's method, both tests, the recused with their stake, each delegate (the transcript)", () => {
    const labor = house({
      house: "Labor",
      support: 340,
      oppose: 120,
      quorumMet: true,
      method: { law: "Votes Act", provision: "4.1", kind: "double-majority", delegationCap: 10 },
      byHead: { yea: 4, nay: 5 },
      failedBy: "head",
      recused: [{ name: "Bobalu", stake: 99 }],
      delegates: [
        {
          name: "Tolla",
          side: "support",
          carries: [
            { name: "Wren", through: null },
            { name: "Juno", through: "Wren" },
          ],
          uncounted: 120,
          counts: 71,
        },
      ],
    });
    render(<BillPanel n={12} subjects={[]} onSend={() => {}} onPreview={() => {}} />);
    answer("bill", { scope: "bill", bill: { ...bill, houses: [capital, labor, house({ house: "Consumer" })] } });
    expect(screen.getAllByTestId("bill-count").map((l) => l.textContent)).toEqual([
      "Labor House (Votes Act 4.1 — by standing and by head)",
      "yea 340 · nay 120 by standing · 4–5 by head — fails by head",
      "recused: Bobalu (stake 99%)",
      "Tolla (yea) carries 2 delegations: Wren, Juno (through Wren)",
      "Tolla carries more than 10% of the house's standing, so each delegation Tolla carries counts at 71%.",
    ]);
  });

  it("⭐ a provision's stamped link and mention render as such (owner, after W8/W9); the plain text stays the line", () => {
    const send = vi.fn();
    render(<BillPanel n={12} subjects={[]} onSend={send} onPreview={() => {}} />);
    answer("bill", {
      scope: "bill",
      bill: {
        ...bill,
        text: ["The Standing Act", "1.1 Under [[law:votes-act]], @Ava chairs."],
        textMml: [
          "The Standing Act",
          '1.1 Under <ref kind="law" to="/compact/legislature/floor/votes-act">votes-act</ref>, <mention who="/platform/agent/Avatar/ava">@Ava</mention> chairs.',
        ],
      },
    });
    const text = screen.getByTestId("bill-text");
    expect(text.textContent).toContain("1.1 Under votes-act, @Ava chairs.");
    expect(text.textContent).not.toContain("<ref");
    fireEvent.click(within(text).getByText("votes-act"));
    expect(send).toHaveBeenCalledWith("forum read /compact/legislature/floor/votes-act");
  });

  it("an unstamped bill shows no method lines — it counts as before", () => {
    render(<BillPanel n={12} subjects={[]} onSend={() => {}} onPreview={() => {}} />);
    answer("bill", { scope: "bill", bill });
    expect(screen.queryAllByTestId("bill-count")).toEqual([]);
  });

  it("⭐ the viewer's own position is marked — theirs alone, from `mine` (owner, 2026-12-11)", () => {
    render(<BillPanel n={12} subjects={[]} onSend={() => {}} onPreview={() => {}} />);
    answer("bill", { scope: "bill", bill });
    // Not heard yet, or holding nothing: neither is marked.
    expect(screen.getByRole("button", { name: "support" }).getAttribute("aria-pressed")).toBe("false");
    answer("mine", mine({ positions: [{ n: 11, side: "support" }] }));
    expect(screen.getByRole("button", { name: "support" }).getAttribute("aria-pressed")).toBe("false");
    answer("mine", mine({ positions: [{ n: 12, side: "oppose" }] }));
    expect(screen.getByRole("button", { name: "oppose" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "support" }).getAttribute("aria-pressed")).toBe("false");
    answer("mine", mine({ positions: [{ n: 12, side: "support" }] }), "subscription-delta");
    expect(screen.getByRole("button", { name: "support" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "oppose" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("⭐ the Prime Minister's buttons show to the seated Prime Minister alone (owner, 2026-12-11)", () => {
    render(<BillPanel n={12} subjects={[]} onSend={() => {}} onPreview={() => {}} />);
    answer("bill", { scope: "bill", bill: { ...bill, pm: { kind: "window", until: "24 Teliminus 20:00" } } });
    expect(screen.getByText("The Prime Minister: until 24 Teliminus 20:00; silence enacts.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "sign" })).toBeNull();
    answer("mine", mine({ seats: ["capital"] }));
    expect(screen.queryByRole("button", { name: "sign" })).toBeNull();
    expect(screen.queryByRole("button", { name: "veto" })).toBeNull();
  });

  it("awaiting the Prime Minister: sign, and a veto with its reason quoted", () => {
    const send = vi.fn();
    render(<BillPanel n={12} subjects={[]} onSend={send} onPreview={() => {}} />);
    answer("bill", { scope: "bill", bill: { ...bill, pm: { kind: "window", until: "24 Teliminus 20:00" } } });
    answer("mine", mine({ executive: true }));
    expect(screen.getByText("The Prime Minister: until 24 Teliminus 20:00; silence enacts.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "sign" }));
    expect(send).toHaveBeenCalledWith("bill sign 12");
    fireEvent.change(screen.getByLabelText("reason"), { target: { value: "not yet" } });
    fireEvent.click(screen.getByRole("button", { name: "veto" }));
    expect(send).toHaveBeenCalledWith('bill veto 12 "not yet"');
  });
});

describe("the elections", () => {
  it("⭐ a statement on the record; `stand` with one; a ranked ballot in the order picked", () => {
    useStore.setState({ governView: { page: { kind: "elections" }, bill: null } });
    const send = vi.fn();
    render(<GovernPage subjects={[]} onSend={send} onPreview={() => {}} />);
    const elections: ElectionView[] = [
      { ...names("Capital"), seatName: "Speaker of the Capital House", kind: "nominations", candidates: [{ name: "Wren", statement: "I'll publish every count." }], closing: null, reopened: null },
      {
        ...names("Labor"),
        seatName: "Speaker of the Labor House",
        kind: "voting",
        runoff: false,
        closed: "10 Teliminus",
        until: "17 Teliminus 20:00",
        candidates: [
          { name: "Wren", statement: "a" },
          { name: "Ash", statement: "b" },
        ],
      },
    ];
    answer("election", { scope: "election", elections });
    expect(screen.getByText("Capital House — vacant. Nominations open: Wren.")).toBeTruthy();
    expect(screen.getByTestId("election-Capital").textContent).toContain("Wren: “I'll publish every count.”");
    fireEvent.change(screen.getByLabelText("statement"), { target: { value: "Steady hands." } });
    fireEvent.click(screen.getByRole("button", { name: "stand" }));
    expect(send).toHaveBeenCalledWith('election stand capital "Steady hands."');

    const ballot = screen.getByTestId("ballot-Labor");
    fireEvent.click(ballot.querySelector('[data-candidate="Ash"]')!);
    fireEvent.click(ballot.querySelector('[data-candidate="Wren"]')!);
    fireEvent.click(screen.getByRole("button", { name: "vote" }));
    expect(send).toHaveBeenCalledWith("election vote labor Ash Wren");

    // ⭐ The viewer's own ballot, read back to them alone (owner, 2026-12-11).
    expect(screen.queryByTestId("your-ballot-Labor")).toBeNull();
    answer("mine", mine({ ballots: [{ key: "labor", names: ["Wren", "Ash"] }] }));
    expect(screen.getByTestId("your-ballot-Labor").textContent).toBe("Your ballot: 1. Wren, 2. Ash");
    // Only the vote it was cast in shows it.
    expect(screen.queryByTestId("your-ballot-Capital")).toBeNull();
  });
});

describe("a house", () => {
  const chamber: ChamberView = {
    ...names("Capital"),
    speaker: { name: "Wren", since: "17 Teliminus" },
    members: 14,
    quorum: 1000,
    total: 3000,
    room: null,
    waiting: [{ n: 12, carried: "14:02", deadline: "16 Teliminus" }],
    held: [{ n: 13, reason: "not yet", since: "15 Teliminus" }],
  };

  it("⭐ the Speaker's buttons show to that house's seated Speaker alone (owner, 2026-12-11)", () => {
    useStore.setState({ governView: { page: { kind: "house", house: "Capital", key: "capital" }, bill: null } });
    const send = vi.fn();
    render(<GovernPage subjects={[]} onSend={send} onPreview={() => {}} />);
    answer("chamber", { scope: "chamber", chambers: [chamber] });
    expect(screen.getByText("bill 12 (carried at 14:02, deadline 16 Teliminus)")).toBeTruthy();
    for (const word of ["certify", "hold", "release"]) expect(screen.queryByRole("button", { name: word })).toBeNull();
    // Another house's Speaker, or the Prime Minister: still none.
    answer("mine", mine({ seats: ["labor"], executive: true }));
    for (const word of ["certify", "hold", "release"]) expect(screen.queryByRole("button", { name: word })).toBeNull();
    answer("mine", mine({ seats: ["capital"] }));
    expect(screen.getAllByRole("button", { name: "certify" })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "release" }));
    expect(send).toHaveBeenCalledWith("chamber release 13");
    fireEvent.change(screen.getByLabelText("reason"), { target: { value: "not yet" } });
    fireEvent.click(screen.getByRole("button", { name: "hold" }));
    expect(send).toHaveBeenCalledWith('chamber hold 12 "not yet"');
  });
});

describe("the rail", () => {
  it("the laws are the floor's subjects (a bill's is not); a room is a house's room this viewer reads", () => {
    const floor = subject("/compact/legislature/floor", null, "The Floor");
    const votes = subject("/compact/legislature/floor/votes-act", floor.path, "The Votes Act");
    const billSubject = subject("/compact/legislature/floor/bill-14", floor.path, "Bill 14");
    const amending = subject("/compact/legislature/floor/votes-act/bill-12", votes.path, "Bill 12");
    const room = subject("/compact/legislature/capital", null, "The Capital House");
    expect([floor, votes, billSubject, amending, room].filter(isLawSubject).map((s) => s.path)).toEqual([votes.path]);

    const send = vi.fn();
    render(<GovernRail subjects={[floor, votes, billSubject, room]} onSend={send} onPreview={() => {}} />);
    answer("chamber", {
      scope: "chamber",
      chambers: [
        { ...names("Capital"), speaker: null, members: 0, quorum: 0, total: 0, room: { path: room.path, readers: "public" }, waiting: [], held: [] },
        { ...names("Labor"), speaker: null, members: 0, quorum: 0, total: 0, room: { path: "/compact/legislature/labor", readers: "private" }, waiting: [], held: [] },
      ],
    });
    expect(screen.getByText("The Votes Act")).toBeTruthy();
    expect(screen.queryByText("Bill 14")).toBeNull();
    // The room: its chat is the terminal's.
    fireEvent.click(screen.getByText("The Capital House"));
    expect(useStore.getState().governView.page).toEqual({ kind: "subject", path: room.path });
    expect(send).toHaveBeenCalledWith("cockpit terminal #/compact/legislature/capital");
    expect(screen.queryByText("/compact/legislature/labor")).toBeNull();
  });
});

describe("⭐ the rail lists your bodies (bodies D157, G-B7, R3)", () => {
  const COMPACT = { path: "/compact/legislature", name: "legislature", isDefault: true };
  const GUILD = { path: "/guild/moderators", name: "Moderators' Guild", isDefault: false };
  const guildNames = { key: "members", house: "Moderators' Guild", houseName: "Moderators' Guild", seat: "Guild Master" };
  const guildChamber: ChamberView = {
    ...guildNames,
    speaker: null,
    members: 4,
    quorum: 1,
    total: 4,
    room: null,
    waiting: [],
    held: [],
  };
  const guildElection: ElectionView = {
    ...guildNames,
    seatName: "Guild Master of the Moderators' Guild",
    kind: "nominations",
    candidates: [],
    closing: null,
    reopened: null,
  };

  it("a member sees the Compact first, then the guild, by name — no heading; picking the guild shows it", () => {
    render(<GovernRail subjects={[]} onSend={() => {}} onPreview={() => {}} />);
    answer("bodies", { scope: "bodies", bodies: [COMPACT, GUILD] });
    answer("chamber", { scope: "chamber", chambers: ["Capital", "Labor", "Consumer"].map((h) => ({ ...names(h), speaker: null, members: 0, quorum: 0, total: 0, room: null, waiting: [], held: [] })) });
    const listed = [...document.querySelectorAll('[data-govern="body"]')].map((e) => e.getAttribute("data-body"));
    expect(listed).toEqual([COMPACT.path, GUILD.path]);
    expect(screen.getByText("legislature")).toBeTruthy();
    // The Compact's seats' title, plural — the body's own.
    expect(screen.getByText("Speakers")).toBeTruthy();

    fireEvent.click(screen.getByText("Moderators' Guild"));
    expect(useStore.getState().governView).toEqual({ page: { kind: "docket" }, bill: null, body: GUILD.path });
    // Every scope now carries the guild's path.
    expect(subscribed.map((s) => s.params)).toContainEqual({ scope: "chamber", in: GUILD.path });
    answer("chamber", { scope: "chamber", chambers: [guildChamber] });
    expect(screen.getByText("Guild Master")).toBeTruthy();
    expect(screen.getByText("chamber members --in /guild/moderators")).toBeTruthy();
    expect(screen.getByText("election --in /guild/moderators")).toBeTruthy();

    // Back to the Compact: the screen with no `in`.
    fireEvent.click(screen.getByText("legislature"));
    expect(useStore.getState().governView.body).toBeUndefined();
  });

  it("somebody on no other roll sees the Compact's rail as it was: one body is not a list", () => {
    render(<GovernRail subjects={[]} onSend={() => {}} onPreview={() => {}} />);
    answer("bodies", { scope: "bodies", bodies: [COMPACT] });
    expect(document.querySelectorAll('[data-govern="body"]')).toHaveLength(0);
    expect(screen.queryByText("Moderators' Guild")).toBeNull();
  });

  it("the guild's elections: its one seat under no head, its acts with `--in` and no house word", () => {
    useStore.setState({ governView: { page: { kind: "elections" }, bill: null, body: GUILD.path } });
    const send = vi.fn();
    render(<GovernPage subjects={[]} onSend={send} onPreview={() => {}} />);
    expect(subscribed.map((s) => s.params)).toEqual([
      { scope: "election", in: GUILD.path },
      { scope: "mine", in: GUILD.path },
    ]);
    answer("election", { scope: "election", elections: [guildElection] });
    expect(screen.getByText("Guild Master of the Moderators' Guild — vacant. Nominations open: nobody standing.")).toBeTruthy();
    expect(screen.queryByText("Speakers:")).toBeNull();
    expect(screen.queryByText("Guild Masters:")).toBeNull();
    fireEvent.change(screen.getByLabelText("statement"), { target: { value: "Steady hands." } });
    fireEvent.click(screen.getByRole("button", { name: "stand" }));
    expect(send).toHaveBeenCalledWith('election stand --in /guild/moderators "Steady hands."');
    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(send).toHaveBeenCalledWith("election close --in /guild/moderators");

    answer("election", {
      scope: "election",
      elections: [{ ...guildElection, kind: "voting", runoff: false, closed: "10 Teliminus", until: "17 Teliminus 20:00", candidates: [{ name: "Wren", statement: "a" }, { name: "Ash", statement: "b" }] }],
    });
    const ballot = screen.getByTestId("ballot-Moderators' Guild");
    fireEvent.click(ballot.querySelector('[data-candidate="Ash"]')!);
    fireEvent.click(screen.getByRole("button", { name: "vote" }));
    expect(send).toHaveBeenCalledWith("election vote --in /guild/moderators Ash");
  });

  it("the guild's docket: no executive awaited; its seat named by the seat; a bill's acts carry `--in`", () => {
    useStore.setState({ governView: { page: { kind: "docket" }, bill: null, body: GUILD.path } });
    const send = vi.fn();
    render(<GovernPage subjects={[]} onSend={send} onPreview={() => {}} />);
    expect(subscribed.map((s) => s.params)).toEqual([
      { scope: "docket", in: GUILD.path },
      { scope: "election", in: GUILD.path },
    ]);
    answer("docket", { scope: "docket", docket: { ...docket, executive: null, floor: [], recently: [{ n: 1, how: "passed" }] } });
    answer("election", { scope: "election", elections: [guildElection] });
    expect(screen.queryByTestId("docket-awaiting")).toBeNull();
    expect(screen.getByText("1 passed — enacted.")).toBeTruthy();
    expect(screen.getByTestId("docket-speakers").textContent).toBe("Guild Master of the Moderators' Guild — vacant. Nominations open: nobody standing.");
    fireEvent.click(screen.getByRole("button", { name: "second" }));
    expect(send).toHaveBeenCalledWith("bill second 14 --in /guild/moderators");
  });

  it("a guild bill's card: its scope and its buttons carry `--in`; a passed bill takes no position", () => {
    useStore.setState({ governView: { page: { kind: "docket" }, bill: 1, body: GUILD.path } });
    const send = vi.fn();
    render(<BillPanel n={1} subjects={[]} onSend={send} onPreview={() => {}} />);
    answer("bill", { scope: "bill", bill: { ...bill, n: 1, executive: null, pm: null, houses: [house({ ...guildNames, house: "Moderators' Guild" })] } });
    expect(subscribed.map((s) => s.params)).toEqual([
      { scope: "bill", bill: 1, in: GUILD.path },
      { scope: "mine", in: GUILD.path },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "support" }));
    expect(send).toHaveBeenCalledWith("bill support 1 --in /guild/moderators");
    answer("bill", {
      scope: "bill",
      bill: { ...bill, n: 1, executive: null, pm: { kind: "passed", body: "Moderators' Guild", at: "19 Teliminus" }, houses: [house({ ...guildNames, house: "Moderators' Guild" })] },
    });
    expect(screen.getByText("Passed by the Moderators' Guild, 19 Teliminus; enacted.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "support" })).toBeNull();
  });
});
