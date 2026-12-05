/**
 * The front page's sourced blocks (front-page-sources W6): each in its
 * three states — rows · an empty slice → nothing · the slice absent →
 * nothing — plus the host line, the calendar's merge in the visitor's zone,
 * the footer's operator links, and the archive.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { FrontHiring, FrontResponse, FrontShow, PublicReleaseRow } from "@saxonberg/types";
import { useStore } from "../../../store";
import { ComingUp, calendarOf } from "../ComingUp";
import { Latest } from "../Latest";
import { ShowTile } from "../ShowTile";
import { Archive } from "../Archive";
import { Hiring, adHref } from "../Hiring";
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

describe("the show tile's host line (D11) — the name only", () => {
  it("the host's name, and never the seat (the seat is the masthead's)", () => {
    setFront({ show: { ...SHOW, host: { name: "Ada Lovelace", seat: "Prime Minister", acting: true } } });
    render(<ShowTile />);
    expect(screen.getByTestId("show-host").textContent).toBe("Ada Lovelace");
    expect(screen.queryByTestId("show-seat")).toBeNull();
    expect(screen.getByTestId("show-band").textContent).not.toContain("Prime Minister");
  });

  it("no host → no line, and never the owner caption in its place", () => {
    setFront({ show: { ...SHOW, ownerName: "founder@e2e.local" } });
    render(<ShowTile />);
    expect(screen.queryByTestId("show-host")).toBeNull();
    expect(screen.getByTestId("show-band").textContent).not.toContain("founder@e2e.local");
  });
});

describe("the masthead — top of the page, in the identity band", () => {
  it("the seat holder's name and Acting <seat> beside the wordmark; nothing in the notices block", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    setFront({ masthead: { name: "Bobalu Smallberries", seat: "Prime Minister", acting: true } });
    render(<StartScreen />);
    expect(screen.getByTestId("masthead-name").textContent).toBe("Bobalu Smallberries");
    expect(screen.getByTestId("masthead-seat").textContent).toBe("Acting Prime Minister");
    // At the top: inside the identity band, before the chambers and the notices.
    const masthead = screen.getByTestId("masthead");
    const wordmark = screen.getByRole("heading", { level: 1, name: /saxonberg/i });
    expect(masthead.parentElement).toBe(wordmark.parentElement?.parentElement);
    expect(screen.queryByTestId("latest")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("the seat holder's avatar image beside the name, from our media host; none chosen → no image", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    setFront({ masthead: { name: "Bobalu Smallberries", seat: "Prime Minister", acting: true, avatar: "avatar/bobalu-smallberries.png" } });
    const { unmount } = render(<StartScreen />);
    const img = screen.getByTestId("masthead-avatar") as HTMLImageElement;
    expect(img.getAttribute("src")).toMatch(/\/avatar\/bobalu-smallberries\.png$/);
    expect(img.getAttribute("src")).toMatch(/^https?:\/\//);
    unmount();
    setFront({ masthead: { name: "Bo", seat: "Prime Minister" } });
    render(<StartScreen />);
    expect(screen.queryByTestId("masthead-avatar")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("after a hand-off the seat alone; no holder → no masthead", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    setFront({ masthead: { name: "Bo", seat: "Prime Minister" } });
    const { unmount } = render(<StartScreen />);
    expect(screen.getByTestId("masthead-seat").textContent).toBe("Prime Minister");
    unmount();
    setFront({});
    render(<StartScreen />);
    expect(screen.queryByTestId("masthead")).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("Coming up (W8 C5)", () => {
  it("the calendars' rows, soonest first, at most four — the show is one of them", () => {
    const events = [
      { headline: "Books open", date: "2026-12-01" },
      { headline: "Town meeting", date: "2026-12-04", atMs: Date.UTC(2026, 11, 4, 19, 0) },
      { headline: "The Cafe Hour", date: "2026-12-05", atMs: SHOW.nextShowAt! },
      { headline: "Late", date: "2026-12-20", atMs: Date.UTC(2026, 11, 20, 19, 0) },
      { headline: "Later", date: "2026-12-21" },
    ];
    const rows = calendarOf(events, "America/Los_Angeles");
    expect(rows.map((r) => r.title)).toEqual(["Books open", "Town meeting", "The Cafe Hour", "Late"]);
  });

  it("⭐ one event, two zones, two labelled times; a date-only event is the same day for everyone", () => {
    const events = [
      { headline: "Town meeting", date: "2026-12-04", atMs: Date.UTC(2026, 11, 5, 3, 0) },
      { headline: "Books open", date: "2026-12-01" },
    ];
    const la = calendarOf(events, "America/Los_Angeles");
    const tokyo = calendarOf(events, "Asia/Tokyo");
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

  it("⭐ the show's row and the tile format one instant identically; a label is plain text", () => {
    const rows = calendarOf([{ headline: "<b>The Cafe Hour</b>", date: "2026-12-05", atMs: SHOW.nextShowAt! }], "UTC");
    expect(rows[0]!.note).toBe(formatShowTime(SHOW.nextShowAt!, "UTC"));
    setFront({ events: [{ headline: "<b>Fair</b>", date: "2026-12-02" }] });
    const { unmount } = render(<ComingUp />);
    expect(screen.getByTestId("coming-up-row").textContent).toContain("<b>Fair</b>");
    unmount();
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
    expect(screen.queryByTestId("coming-up")).toBeNull();
    expect(screen.queryByTestId("latest")).toBeNull();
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

/* ─────────── Make's hiring block (hiring W6 — D16) ─────────── */

const HIRING: FrontHiring = {
  guilds: [
    {
      name: "the Moderators' Guild",
      description: "a private guild",
      members: 3,
      paid: false,
      ad: "/test/ads/moderators-guild",
      employers: [
        { name: "the Constabulary", seat: "constable", filled: 1, of: 5, line: "keeping the peace as a constable", paid: false },
        { name: "Bobalu Smallberries Productions", seat: "show moderator", filled: 0, of: 3, paid: true },
      ],
    },
  ],
  also: [
    { title: "Shop hands", where: "the Wharfside chandlery", path: "/test/ads/shop-hands" },
    { title: "Readers", path: "/stuff/ads/readers" },
  ],
};

describe("Make's hiring block (hiring D16)", () => {
  it("⭐ the guild box, its employers and ALSO HIRING, from the slice", () => {
    setFront({ hiring: HIRING });
    render(<Hiring />);
    expect(screen.getByTestId("hiring-guild-name").textContent).toBe("the Moderators' Guild");
    expect(screen.getByTestId("hiring-guild-meta").textContent).toBe(
      "a private guild · 3 members · membership is unpaid",
    );
    const employers = screen.getAllByTestId("hiring-employer").map((e) => e.textContent);
    expect(employers).toEqual([
      "hired byThe Constabularyconstable · 1 of 5 seats filledkeeping the peace as a constableunpaid",
      "hired byBobalu Smallberries Productionsshow moderator · 0 of 3 seats filledpaid by the hour",
    ]);
    // No label authored → no line under that employer.
    expect(screen.getAllByTestId("hiring-employer-line")).toHaveLength(1);
    expect(screen.getAllByTestId("hiring-also-ad").map((a) => a.textContent)).toEqual([
      "Shop hands · the Wharfside chandlery",
      "Readers · out of the fiction",
    ]);
  });

  it("⭐ each apply goes to the ad by its path and lands on sign-in — never a provider", () => {
    setFront({ hiring: HIRING });
    render(<Hiring />);
    expect(screen.getByTestId("hiring-apply").getAttribute("href")).toBe(
      "?ad=%2Ftest%2Fads%2Fmoderators-guild#fp-signin",
    );
    expect(screen.getAllByTestId("hiring-also-ad")[0]!.getAttribute("href")).toBe(adHref("/test/ads/shop-hands"));
    // No native hover text anywhere in the block.
    expect(screen.getByTestId("hiring").querySelector("[title]")).toBeNull();
  });

  it("real or absent: no slice → nothing; no guild → no box; no other ad → no line", () => {
    setFront({});
    expect(render(<Hiring />).container.innerHTML).toBe("");
    cleanup();
    setFront({ hiring: { guilds: [], also: HIRING.also } });
    render(<Hiring />);
    expect(screen.queryByTestId("hiring-guild")).toBeNull();
    expect(screen.getByTestId("hiring-also")).toBeTruthy();
    cleanup();
    setFront({ hiring: { guilds: HIRING.guilds, also: [] } });
    render(<Hiring />);
    expect(screen.queryByTestId("hiring-also")).toBeNull();
  });

  it("stacks in order — the guild box, then its employers, then ALSO HIRING", () => {
    setFront({ hiring: HIRING });
    render(<Hiring />);
    const order = Array.from(
      screen.getByTestId("hiring").querySelectorAll("[data-testid^='hiring-']"),
    ).map((el) => el.getAttribute("data-testid"));
    const first = (id: string): number => order.indexOf(id);
    expect(first("hiring-guild")).toBeLessThan(first("hiring-employer"));
    expect(first("hiring-employer")).toBeLessThan(first("hiring-also"));
  });

  it("sits in Make's chamber on the front page, and only there", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    setFront({ hiring: HIRING });
    render(<StartScreen />);
    const block = screen.getByTestId("hiring");
    expect(block.closest("li")!.textContent).toContain("Make");
    expect(screen.getAllByTestId("hiring")).toHaveLength(1);
  });
});
