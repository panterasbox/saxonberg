/**
 * The front page's sourced blocks (front-page-sources W6): each in its
 * three states — rows · an empty slice → nothing · the slice absent →
 * nothing — plus the host line, the calendar's merge in the visitor's zone,
 * the footer's operator links, and the archive.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { FrontResponse, FrontShow, PublicReleaseRow } from "@saxonberg/types";
import { useStore } from "../../../store";
import { ComingUp, calendarOf } from "../ComingUp";
import { WorldNeeds } from "../WorldNeeds";
import { ShowTile } from "../ShowTile";
import { Archive } from "../Archive";
import { StartScreen } from "../../StartScreen";
import { formatShowTime } from "../../../lib/stream/showTime";

const SHOW: FrontShow = {
  name: "cafe-hour",
  title: "The Cafe Hour",
  live: false,
  feeds: { twitch: "adaplays" },
  nextShowAt: Date.UTC(2026, 11, 5, 18, 0),
};

function setFront(front: FrontResponse | null): void {
  useStore.setState({ front, playerClosed: false, serverFacts: {}, configuredProviders: ["google"] });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("the show tile's host line (D11)", () => {
  it("the host's name, and Acting <seat> on the founder default", () => {
    setFront({ show: { ...SHOW, host: { name: "Ada Lovelace", seat: "Prime Minister", acting: true } } });
    render(<ShowTile />);
    expect(screen.getByTestId("show-host").textContent).toBe("Ada Lovelace");
    expect(screen.getByTestId("show-seat").textContent).toBe("Acting Prime Minister");
  });

  it("after a hand-off: the seat alone; a host holding no seat: the name alone", () => {
    setFront({ show: { ...SHOW, host: { name: "Bo", seat: "Prime Minister" } } });
    const { unmount } = render(<ShowTile />);
    expect(screen.getByTestId("show-seat").textContent).toBe("Prime Minister");
    unmount();
    setFront({ show: { ...SHOW, host: { name: "Bo" } } });
    render(<ShowTile />);
    expect(screen.getByTestId("show-host").textContent).toBe("Bo");
    expect(screen.queryByTestId("show-seat")).toBeNull();
  });

  it("no host → neither line, and never the owner caption in its place", () => {
    setFront({ show: { ...SHOW, ownerName: "founder@e2e.local" } });
    render(<ShowTile />);
    expect(screen.queryByTestId("show-host")).toBeNull();
    expect(screen.queryByTestId("show-seat")).toBeNull();
    expect(screen.getByTestId("show-band").textContent).not.toContain("founder@e2e.local");
  });
});

describe("Coming up (D20)", () => {
  it("merges events and the next show, soonest first, at most four", () => {
    const events = [
      { headline: "Books open", date: "2026-12-01" },
      { headline: "Town meeting", date: "2026-12-04", atMs: Date.UTC(2026, 11, 4, 19, 0) },
      { headline: "Late", date: "2026-12-20", atMs: Date.UTC(2026, 11, 20, 19, 0) },
      { headline: "Later", date: "2026-12-21" },
    ];
    const rows = calendarOf(events, SHOW, "America/Los_Angeles");
    expect(rows.map((r) => r.title)).toEqual(["Books open", "Town meeting", "The Cafe Hour", "Late"]);
  });

  it("⭐ one event, two zones, two labelled times; a date-only event is the same day for everyone", () => {
    const events = [
      { headline: "Town meeting", date: "2026-12-04", atMs: Date.UTC(2026, 11, 5, 3, 0) },
      { headline: "Books open", date: "2026-12-01" },
    ];
    const la = calendarOf(events, null, "America/Los_Angeles");
    const tokyo = calendarOf(events, null, "Asia/Tokyo");
    const meetLa = la.find((r) => r.title === "Town meeting")!;
    const meetTokyo = tokyo.find((r) => r.title === "Town meeting")!;
    expect(meetLa.note).toBe("Fri, Dec 4 · 7 p.m. PST");
    expect(meetTokyo.note).toBe("Sat, Dec 5 · 12 p.m. GMT+9");
    expect(meetLa.day).toBe("4");
    expect(meetTokyo.day).toBe("5");
    const booksLa = la.find((r) => r.title === "Books open")!;
    const booksTokyo = tokyo.find((r) => r.title === "Books open")!;
    expect(booksLa.note).toBe(booksTokyo.note);
    expect(booksLa.day).toBe("1");
  });

  it("a repost-sourced event says where it is from; the show lists its carriers", () => {
    const rows = calendarOf([{ headline: "Fair", date: "2026-12-02", source: "the Terminus Gazette" }], SHOW, "UTC");
    expect(rows[0]!.note).toMatch(/· from the Terminus Gazette$/);
    expect(rows[1]!.note).toBe(`${formatShowTime(SHOW.nextShowAt!, "UTC")} · Twitch`);
  });

  it("three states: rows · nothing to show → no block · no answer → no block", () => {
    setFront({ events: [{ headline: "Town meeting", date: "2026-12-04" }] });
    const { unmount } = render(<ComingUp />);
    expect(screen.getAllByTestId("coming-up-row")).toHaveLength(1);
    unmount();
    setFront({ events: [], show: { ...SHOW, nextShowAt: undefined } });
    const empty = render(<ComingUp />);
    expect(empty.container.innerHTML).toBe("");
    empty.unmount();
    setFront(null);
    expect(render(<ComingUp />).container.innerHTML).toBe("");
  });
});

describe("The world needs (D27)", () => {
  it("one row per kind sent, kind · what · where, nothing else", () => {
    setFront({
      needs: [
        { kind: "hiring", what: "a barkeep", where: "The Hall" },
        { kind: "buying", what: "rope", where: "The Shopfront" },
        { kind: "gig", what: "deliver a crate to the plaza", where: "Testbed" },
      ],
    });
    render(<WorldNeeds />);
    expect(screen.getByTestId("need-hiring").textContent).toBe("Hiringa barkeep · The Hall");
    expect(screen.getByTestId("need-buying").textContent).toBe("Buyingrope · The Shopfront");
    expect(screen.getByTestId("need-gig").textContent).toBe("Gigdeliver a crate to the plaza · Testbed");
  });

  it("an empty slice → no block; an absent one → no block", () => {
    setFront({ needs: [] });
    const { container, unmount } = render(<WorldNeeds />);
    expect(container.innerHTML).toBe("");
    unmount();
    setFront({});
    expect(render(<WorldNeeds />).container.innerHTML).toBe("");
  });
});

function release(overrides: Partial<PublicReleaseRow> = {}): PublicReleaseRow {
  return {
    releaseId: "r1",
    publisher: "/compact/executive",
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
  it("pages /api/press/public with no credentials, newest first, older by `before`", async () => {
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
    expect(String(fetchMock.mock.calls[1]![0])).toContain(`before=${2_000 - 19}`);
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

describe("the page (W6)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it("⭐ sign-in and the guest row paint with the store's front unset and every read pending", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    setFront(null);
    render(<StartScreen />);
    expect(screen.getByTestId("provider-google")).toBeTruthy();
    expect(screen.getByTestId("guest-button")).toBeTruthy();
    expect(screen.queryByTestId("world-needs")).toBeNull();
    expect(screen.queryByTestId("coming-up")).toBeNull();
    expect(screen.queryByTestId("latest")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("the Play chamber carries the needs block; Make and Fund carry none", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    setFront({ needs: [{ kind: "gig", what: "watch the plaza", where: "Testbed" }] });
    render(<StartScreen />);
    const block = screen.getByTestId("world-needs");
    const row = block.closest("li")!;
    expect(row.textContent).toMatch(/^03Play/);
    vi.unstubAllGlobals();
  });

  it("the footer's operator links appear exactly when set", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    setFront({ links: { discord: "https://discord.gg/abc", privacy: "https://example.org/privacy" } });
    render(<StartScreen />);
    expect(screen.getByTestId("footer-discord").getAttribute("href")).toBe("https://discord.gg/abc");
    expect(screen.getByTestId("footer-privacy").getAttribute("href")).toBe("https://example.org/privacy");
    expect(screen.queryByTestId("footer-public-record")).toBeNull();
    cleanup();
    setFront({});
    render(<StartScreen />);
    expect(screen.getByTestId("front-footer").textContent).not.toMatch(/Discord|public record|Privacy/);
    vi.unstubAllGlobals();
  });

  it("?archive shows the archive in place of the bands", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    window.history.replaceState({}, "", "/?archive");
    setFront({ show: SHOW });
    render(<StartScreen />);
    expect(screen.getByTestId("archive")).toBeTruthy();
    expect(screen.queryByTestId("chambers")).toBeNull();
    expect(screen.queryByTestId("provider-google")).toBeNull();
    vi.unstubAllGlobals();
  });
});
