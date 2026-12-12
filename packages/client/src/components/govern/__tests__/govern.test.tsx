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
 * - the rail: the laws are the subjects under the floor (a bill's is not),
 *   the rooms the houses' rooms this viewer may read.
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import type { BillView, ElectionView, FloorDocket, FloorSnapshot, ForumSubjectRecord, HouseFigures } from "@saxonberg/types";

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
import { cmd, docketHouseLine, billHouseLine, recentLine, reopenedLine } from "../floorWords";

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

const house = (h: Partial<HouseFigures> & Pick<HouseFigures, "house">): HouseFigures => ({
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
  against: "The Standing Act",
  diff: [
    { op: " ", text: "The Standing Act" },
    { op: "-", text: "1.1 Nothing is consumer standing." },
    { op: "+", text: "1.1 A tip is consumer standing." },
  ],
  houses: [capital, house({ house: "Labor" }), house({ house: "Consumer" })],
  pm: null,
  supporting: [{ name: "Ash", weights: [{ house: "Capital", weight: 900 }, { house: "Consumer", weight: 1 }] }],
  opposing: [{ name: "Cal", weights: [{ house: "Capital", weight: 660 }] }],
  discussion: "bill-12",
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

beforeEach(() => {
  handlers.clear();
  subscribed.length = 0;
  useStore.setState({ governView: { page: { kind: "docket" }, bill: null } });
});

describe("the words", () => {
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
    expect(recentLine({ n: 11, how: "lapsed-unseconded", days: 14 })).toBe("11 lapsed (no second in 14 days).");
  });

  it("commands quote what they must", () => {
    expect(cmd.veto(12, 'not "yet"')).toBe('bill veto 12 "not \\"yet\\""');
    expect(cmd.stand("Capital", "Steady hands.")).toBe('election stand capital "Steady hands."');
    expect(cmd.vote("Labor", ["Wren", "Ash Tree"])).toBe('election vote labor Wren "Ash Tree"');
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
    expect(subscribed.map((s) => s.params)).toEqual([{ scope: "bill", bill: 12 }]);
    answer("bill", { scope: "bill", bill });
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

  it("awaiting the Prime Minister: sign, and a veto with its reason quoted", () => {
    const send = vi.fn();
    render(<BillPanel n={12} subjects={[]} onSend={send} onPreview={() => {}} />);
    answer("bill", { scope: "bill", bill: { ...bill, pm: { kind: "window", until: "24 Teliminus 20:00" } } });
    expect(screen.getByText("The Prime Minister: until 24 Teliminus 20:00; silence enacts.")).toBeTruthy();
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
      { house: "Capital", kind: "nominations", candidates: [{ name: "Wren", statement: "I'll publish every count." }], closing: null, reopened: null },
      {
        house: "Labor",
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
        { house: "Capital", speaker: null, members: 0, quorum: 0, total: 0, room: { path: room.path, readers: "public" }, waiting: [], held: [] },
        { house: "Labor", speaker: null, members: 0, quorum: 0, total: 0, room: { path: "/compact/legislature/labor", readers: "private" }, waiting: [], held: [] },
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
