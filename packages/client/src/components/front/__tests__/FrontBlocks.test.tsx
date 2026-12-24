/**
 * The front page's blocks, one by one (front-page W7): Coming up's rows in the
 * visitor's zone, Fund's running-costs row, the line under *Sign in*, and the
 * archive the notices lead to.
 */

import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PublicReleaseRow } from "@saxonberg/types";
import { ComingUp, eventRow, LIMIT } from "../ComingUp";
import { costsRow } from "../Houses";
import { insideLine } from "../SignInPanel";
import { Archive } from "../Archive";
import { BUSY, LAUNCH, NEXT_SHOW } from "./fixtures";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("Coming up (D26)", () => {
  it("⭐ a timed row: its day in the date column, its clock after the words — in the reader's zone", () => {
    const row = { headline: "The weekly broadcast from the Acting PM", date: "2027-01-02", atMs: NEXT_SHOW };
    expect(eventRow(row, "America/Los_Angeles")).toEqual({
      when: "Sat, Jan 2",
      text: "The weekly broadcast from the Acting PM, 10 a.m. PST",
    });
    expect(eventRow(row, "America/New_York")).toEqual({
      when: "Sat, Jan 2",
      text: "The weekly broadcast from the Acting PM, 1 p.m. EST",
    });
  });

  it("a date-only row is the same day for every reader; the undated row is To be set", () => {
    expect(eventRow({ headline: "A night at the bar", date: "2027-01-03" }, "Pacific/Auckland")).toEqual({
      when: "Sun, Jan 3",
      text: "A night at the bar",
    });
    expect(eventRow({ headline: "Elections for the Speakers of all three houses. Every seat is vacant.", date: "", undated: true })).toEqual({
      when: "To be set",
      text: "Elections for the Speakers of all three houses. Every seat is vacant.",
    });
  });

  it("five rows at most, in the server's order; a sixth only proves The full calendar; none → no block", () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ headline: `Event ${i}`, date: `2027-01-0${i + 1}` }));
    render(<ComingUp events={six} />);
    expect(screen.getAllByTestId("coming-up-row")).toHaveLength(LIMIT);
    expect(screen.getAllByTestId("coming-up-row")[0]!.textContent).toContain("Event 0");
    expect(screen.getByTestId("full-calendar").textContent).toBe("The full calendar");
    cleanup();
    render(<ComingUp events={six.slice(0, 5)} />);
    expect(screen.queryByTestId("full-calendar")).toBeNull();
    cleanup();
    const { container } = render(<ComingUp events={[]} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("Fund's running costs (G11)", () => {
  it("estimated until booked; whole dollars, the about kept; the bar is support's share, capped", () => {
    expect(costsRow({ month: "2026-12", costsCents: 24_400, supportCents: 0, estimated: true })).toEqual({
      what: "December's running costs",
      by: "estimated",
      value: "$0 of about $244",
      label: "$0 raised of about $244",
      share: 0,
    });
    const booked = costsRow({ month: "2027-01", costsCents: 25_049, supportCents: 30_000, estimated: false });
    expect(booked.what).toBe("January's running costs");
    expect(booked.by).toBe("");
    expect(booked.value).toBe("$300 of about $250");
    expect(booked.share).toBe(1);
  });
});

describe("the line under Sign in (D21)", () => {
  it("from one person; at zero the next broadcast, never a zero; unread → nothing", () => {
    expect(insideLine({ inside: 1 })).toEqual({ live: true, text: "1 person inside right now" });
    expect(insideLine(BUSY)).toEqual({ live: true, text: "4 people inside right now" });
    expect(insideLine(LAUNCH, "America/Los_Angeles")).toEqual({
      live: false,
      text: "Next broadcast Sat, Jan 2, 10 a.m. PST",
    });
    expect(insideLine({ inside: 0 })).toBeNull();
    expect(insideLine({})).toBeNull();
    expect(insideLine(null)).toBeNull();
  });
});

function release(overrides: Partial<PublicReleaseRow> = {}): PublicReleaseRow {
  return {
    releaseId: "r1",
    publisher: "/compact/executive/organization/prime-minister",
    publisherLabel: "the Office of the Prime Minister",
    realm: "ooc",
    kind: "notice",
    headline: "Something happened",
    body: "The whole story.",
    publishedAt: 1_000,
    publishedAtMs: Date.UTC(2026, 10, 28, 12, 0),
    pinned: false,
    ...overrides,
  };
}

describe("the archive (D15, D31)", () => {
  it("pages /api/press/public with no credentials, newest first, older by the `before`/`beforeId` cursor", async () => {
    const page1 = Array.from({ length: 20 }, (_, i) => release({ releaseId: `a${i}`, publishedAt: 2_000 - i }));
    const page2 = [release({ releaseId: "b0", headline: "The oldest", publishedAt: 10 })];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => page1 })
      .mockResolvedValueOnce({ ok: true, json: async () => page2 });
    vi.stubGlobal("fetch", fetchMock);
    render(<Archive />);
    await waitFor(() => expect(screen.getAllByTestId("archive-notice")).toHaveLength(20));
    // ⭐ D14b: the archive dates a notice by its wall-clock instant too.
    expect(screen.getAllByTestId("archive-notice")[0]!.textContent).toContain("Nov 28");
    expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/api\/press\/public\?limit=20$/);
    expect((fetchMock.mock.calls[0]![1] as RequestInit).credentials).toBe("omit");
    fireEvent.click(screen.getByTestId("archive-older"));
    await screen.findByText("The oldest");
    // ⭐ The cursor is the last row: its second AND its id (rows sharing a
    // second are ordered by id, so none is skipped).
    expect(String(fetchMock.mock.calls[1]![0])).toContain(`before=${2_000 - 19}`);
    expect(String(fetchMock.mock.calls[1]![0])).toContain("beforeId=a19");
    // A short page is the end: no more paging offered.
    expect(screen.queryByTestId("archive-older")).toBeNull();
    expect(screen.getByTestId("archive-back").getAttribute("href")).toBe("/");
    vi.unstubAllGlobals();
  });

  it("a failure or nothing published: the heading and the way back, no line saying so", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    render(<Archive />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryAllByTestId("archive-notice")).toHaveLength(0);
    expect(screen.getByTestId("archive").textContent).toBe(
      "← The front pageEvery notice from the Office of the Prime Minister",
    );
    vi.unstubAllGlobals();
  });
});

