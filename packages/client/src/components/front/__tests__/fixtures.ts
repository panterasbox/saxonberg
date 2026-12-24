/**
 * The front page's drawn states as fixture answers (front-page W7): the
 * accepted design's frames — launch (`Home`, `PhoneLaunch`), busy (`HomeBusy`,
 * `PhoneBusy`), full (`HomeFull`) and quiet (`HomeQuiet`) — each as the
 * `/api/front` answer that draws it. The figures are the design's examples of
 * live data; the page reads them from here exactly as it reads the server.
 */

import type { FrontEvent, FrontResponse, PublicReleaseRow } from "@saxonberg/types";

/** Saturday Jan 2 2027, 10 a.m. Pacific. */
export const NEXT_SHOW = Date.UTC(2027, 0, 2, 18, 0);
/** The Saturday after. */
export const FOLLOWING_SHOW = Date.UTC(2027, 0, 9, 18, 0);

const BROADCAST = "The weekly broadcast from the Acting PM";

const SHOW = {
  name: "weekly-broadcast",
  title: BROADCAST,
  live: false,
  feeds: { twitch: "bobalu", youtube: "UCbobalu", kick: "bobalu" },
  nextShowAt: NEXT_SHOW,
};

const UNDATED: FrontEvent = {
  headline: "Elections for the Speakers of all three houses. Every seat is vacant.",
  date: "",
  undated: true,
};

const HIRING: FrontResponse["hiring"] = {
  guilds: [
    {
      name: "the Moderators' Guild",
      members: 0,
      paid: false,
      ad: "/guild/moderators/ads/join",
      employers: [
        { name: "the Constabulary", seat: "constable", filled: 0, of: 5, line: "keeping the peace as a constable", paid: true },
        { name: "the Saxonberg Post", seat: "moderator", filled: 0, of: 2, line: "keeping the Post's channels", paid: true },
        { name: "the Sergeant at Arms", seat: "floor-deputy", filled: 0, of: 3, line: "keeping order on the floor", paid: true },
      ],
    },
  ],
  also: [],
};

const PLAY: FrontResponse["play"] = {
  buyer: "Dave's Bar",
  carriage: 3,
  orders: [
    { words: "Ale, a keg", pay: 33 },
    { words: "Gin, two bottles", pay: 23 },
    { words: "Limes, two bags", pay: 7 },
  ],
  total: 3,
};

const FUND: FrontResponse["fund"] = {
  costs: { month: "2026-12", costsCents: 24_400, supportCents: 0, estimated: true },
  unclaimed: 0,
};

/** The launch state: offline, nobody inside, the bar short, the guild hiring. */
export const LAUNCH: FrontResponse = {
  masthead: { name: "Bobalu Smallberries", seat: "Prime Minister", acting: true },
  show: SHOW,
  inside: 0,
  hiring: HIRING,
  fund: FUND,
  play: PLAY,
  events: [{ headline: BROADCAST, date: "2027-01-02", atMs: NEXT_SHOW }, UNDATED],
};

/** Busy: live, people inside; Coming up names the following Saturday. */
export const BUSY: FrontResponse = {
  ...LAUNCH,
  show: { ...SHOW, live: true, nextShowAt: FOLLOWING_SHOW },
  inside: 4,
  events: [{ headline: BROADCAST, date: "2027-01-09", atMs: FOLLOWING_SHOW }, UNDATED],
};

/** Full: every list longer than the page shows. */
export const FULL: FrontResponse = {
  ...LAUNCH,
  inside: 1,
  play: {
    ...PLAY,
    orders: PLAY!.orders,
    total: 7,
  },
  events: [
    { headline: BROADCAST, date: "2027-01-02", atMs: NEXT_SHOW },
    { headline: "A community night at Dave's Bar", date: "2027-01-03" },
    { headline: "Speaker of the Capital House — the vote closes", date: "2027-01-05", atMs: Date.UTC(2027, 0, 6, 2, 0) },
    { headline: "A reading in the lounge", date: "2027-01-07" },
    { headline: BROADCAST, date: "2027-01-09", atMs: FOLLOWING_SHOW },
    { headline: "Elections for the Speakers of the Labor and Consumer Houses.", date: "", undated: true },
  ],
};

/** Quiet: the bar stocked (no orders), no notices, no ad open. */
export const QUIET: FrontResponse = {
  masthead: LAUNCH.masthead,
  show: SHOW,
  inside: 0,
  fund: FUND,
  events: LAUNCH.events,
};

/** A notice as the press room serves it. */
export function release(overrides: Partial<PublicReleaseRow> = {}): PublicReleaseRow {
  return {
    releaseId: "r1",
    publisher: "/compact/executive/organization/prime-minister",
    publisherLabel: "the Office of the Prime Minister",
    realm: "ooc",
    kind: "changelog",
    headline: "Saxonberg 2026.52 is out",
    body: "The whole story.",
    publishedAt: 1_000,
    publishedAtMs: Date.UTC(2026, 11, 26, 18, 0),
    pinned: false,
    ...overrides,
  };
}

/**
 * A fetch that answers the page's reads: `/api/front` with `front`, the press
 * room with `notices`, anything else never (pending).
 */
export function serve(front: FrontResponse, notices: PublicReleaseRow[] = [release()]): typeof fetch {
  return ((url: RequestInfo | URL) => {
    const u = String(url);
    const json = (body: unknown) => Promise.resolve({ ok: true, json: async () => body } as unknown as Response);
    if (u.includes("/api/front")) return json(front);
    if (u.includes("/api/press/releases")) return json(notices);
    return new Promise<Response>(() => undefined);
  }) as typeof fetch;
}
