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
        { name: "the Constabulary", seat: "constable", filled: 0, of: 5, line: "keeps the peace", paid: true },
        { name: "the Saxonberg Post", seat: "moderator", filled: 0, of: 2, line: "keeps the channels", paid: true },
        { name: "the Sergeant at Arms", seat: "floor-deputy", filled: 0, of: 3, line: "keeps order on the floor", paid: true },
      ],
    },
  ],
  also: [],
};

/**
 * Play (D81): goods and gigs from any house. Goods pay the goods alone; the
 * bar's courier run leads the gigs as posted (D83). ⚠ No seat gig is the
 * bar's: every bar seat is held (D82).
 */
const GOODS: NonNullable<FrontResponse["play"]>["goods"] = [
  { words: "Ale, a keg", buyer: "Dave's Bar", pay: 30 },
  { words: "Gin, two bottles", buyer: "Dave's Bar", pay: 20 },
  { words: "Limes, two bags", buyer: "Dave's Bar", pay: 4 },
];
const GIGS: NonNullable<FrontResponse["play"]>["gigs"] = [
  { words: "Courier: whatever Dave's Bar needs stocked, from Market Street", house: "Dave's Bar", pay: "3z" },
  { words: "Shop hand", house: "the testbed chandlery", pay: "3 zorkmids a game-hour" },
  { words: "Rope hand", house: "the Wharfside ropewalk", pay: "2 zorkmids a game-hour" },
];
const PLAY: FrontResponse["play"] = { goods: GOODS, gigs: GIGS, total: 6 };

/** Play with goods only (no house hiring). */
export const GOODS_ONLY: FrontResponse["play"] = { goods: GOODS, gigs: [], total: 3 };
/** Play with gigs only (no house buying). */
export const GIGS_ONLY: FrontResponse["play"] = { goods: [], gigs: GIGS, total: 3 };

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
  play: { ...PLAY!, total: 9 },
  events: [
    { headline: BROADCAST, date: "2027-01-02", atMs: NEXT_SHOW },
    { headline: "A community night at Dave's Bar", date: "2027-01-03" },
    { headline: "Speaker of the Capital House — the vote closes", date: "2027-01-05", atMs: Date.UTC(2027, 0, 6, 2, 0) },
    { headline: "A reading in the lounge", date: "2027-01-07" },
    { headline: BROADCAST, date: "2027-01-09", atMs: FOLLOWING_SHOW },
    { headline: "Elections for the Speakers of the Labor and Consumer Houses.", date: "", undated: true },
  ],
};

/** Quiet: nothing bought or hiring anywhere, no notices, no ad open. */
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
