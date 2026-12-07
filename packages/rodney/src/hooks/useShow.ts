import { useEffect, useState } from 'react';
import type { ShowProfile } from '../show/profiles';
import type { StreamFeed } from './useStreamState';
import type { StreamCourtDay, StreamPanelRow, StreamPoll, StreamRotation } from '../show/wire';
import type { Platform } from '../scenes/shared/ServiceGlyph';

/**
 * What the show knows besides the chat: the topic and agenda, who is in the
 * world, the build, the client's facts, the crawl, and the panel rows.
 *
 * ⭐ From the broadcast feed when it is connected (broadcast-ready D14 —
 * the allowlisted `StreamShow`); the mock under `?mock` otherwise. The
 * world-now, money, community tallies and the wiki article are not on the
 * feed yet (their builds: giving, budget, wiki-content) — each stays null
 * and its panel's `when` hides it.
 */
export interface AgendaItem {
  title: string;
  done: boolean;
}

export interface WorldNow {
  /** "Terminus" — where the clock and weather are read. */
  place: string;
  /** "a quarter past four in the afternoon" */
  time: string;
  /** "early autumn" */
  season: string;
  /** "overcast, a light westerly" */
  weather: string;
  /** The latest in-world headline, if any. */
  headline: string | null;
}

/** The build the world is running. */
export interface Build {
  /** When it was built (deployed commit's date), epoch ms. */
  at: number;
}

/**
 * The month's money, from the giving ledger and the books. ⚠ Neither exists
 * yet (giving-slate, budget-slate).
 */
export interface Money {
  /** The month this covers, e.g. "October"; everything resets on the 1st. */
  month: string;
  /** Income at net — what reached the project after each platform's cut. */
  income: number;
  /** The month's costs, by what drives them. */
  costs: { label: string; amount: number }[];
  /** The latest gifts, newest first, at net. */
  recent: { who: string; amount: number; via: Platform }[];
  /** Days left in the month. */
  daysLeft: number;
}

/** One person arriving, as the community card tells it. */
export interface Arrival {
  /** The character for a new player; the platform handle otherwise. */
  who: string;
  kind: 'player' | 'follow' | 'sub' | 'gift' | 'member' | 'patron';
  /** Where it happened; absent for a new Saxonberg player. */
  via?: Platform;
  /** For a gift: how many subs. */
  count?: number;
}

/**
 * People joining, this stream. ⚠ The feed carries none of it yet: new
 * players need character creation's commit on the feed; follows, subs, gifts,
 * members and patrons need the giving build's event intake.
 */
/**
 * Tonight's goal — a count to reach this stream, and what happens when it is
 * reached: a segment at the end of the show. Followers until Twitch
 * Affiliate (subs need it), subs after; five subs a stream is about Twitch's
 * $50 payout a month.
 */
export interface StreamGoal {
  metric: 'subs' | 'followers';
  target: number;
  /**
   * The segment the show ends with when the goal is hit, e.g. "a lore
   * reading" — or null, and then no reward is mentioned at all.
   */
  reward: string | null;
}

export interface Community {
  /** Tonight's tallies. */
  newPlayers: number;
  newFollowers: number;
  subsAndGifts: number;
  goal: StreamGoal | null;
  /** The latest arrivals, newest first. */
  recent: Arrival[];
}

/**
 * The wiki's article of the day — picked by the date, so the stream, the
 * in-game wiki and Discord agree; level-0 pages only. ⚠ Needs the wiki's
 * public route (wiki-foundation), which also settles the URL shape.
 */
export interface WikiArticle {
  title: string;
  /** What the page is about, when it is a typed subject. */
  kind: 'mixin' | 'command' | 'template' | null;
  /** The page's own lead paragraph — `**bold**` and `` `code` `` only. */
  lead: string;
  url: string;
}

/**
 * What the streamer's own client is doing — facts its client reports on the
 * feed (broadcast-ready requirements: the foreground, the mode; the verb is a
 * proposed addition — the verb only, never its arguments). The screen guide
 * points at whatever is live.
 */
export interface ClientFacts {
  /**
   * Saxonberg in front, another tab in that window, or another app — null
   * before the client has said (never guessed).
   */
  foreground: 'saxonberg' | 'other-tab' | 'other-app' | null;
  /** The client's mode: explore, chat, watch, build, govern — or null. */
  mode: string | null;
  /** The verb of the streamer's last command, e.g. "look". */
  lastVerb: string | null;
}

export interface Show {
  /** The current segment — the topic line. */
  topic: string | null;
  agenda: AgendaItem[];
  /** Index of the current agenda item, or -1. */
  current: number;
  world: WorldNow | null;
  /** How many players are in the world now. */
  playersOnline: number | null;
  /** In-world news and world firsts for the crawl, oldest first. */
  crawl: string[];
  /**
   * ⚠ Not exposed by the server at all yet — the deploy has to stamp its
   * commit and date and the feed carry them.
   */
  build: Build | null;
  money: Money | null;
  community: Community | null;
  wikiOfDay: WikiArticle | null;
  client: ClientFacts | null;
  /**
   * The lower third's rows from the game (`lower-third-panel` documents),
   * or null — then the overlay's built-in table stands (the mock, offline).
   */
  panels: StreamPanelRow[] | null;
  /** The controls card's steering: a pinned panel, panels skipped. */
  rotation: StreamRotation;
  /** Court Day — the contested cases; null when none is (the panel sits out). */
  court: StreamCourtDay | null;
  /** The open polls this overlay shows — empty when none (the panel sits out). */
  polls: StreamPoll[];
}

const EMPTY: Show = {
  topic: null,
  agenda: [],
  current: -1,
  world: null,
  playersOnline: null,
  crawl: [],
  build: null,
  money: null,
  community: null,
  wikiOfDay: null,
  client: null,
  panels: null,
  rotation: { pinned: null, skip: [] },
  court: null,
  polls: [],
};

/** The money is the channel's, so every profile's mock carries it. */
const MOCK_MONEY: Money = {
    month: 'October',
    income: 142.35,
    costs: [
      { label: 'Running the world', amount: 11 },
      { label: 'Building it', amount: 200 },
    ],
    recent: [
      { who: 'ironmonger', amount: 3.5, via: 'youtube' },
      { who: 'Mara K.', amount: 8.5, via: 'patreon' },
      { who: 'pelt_and_tallow', amount: 2.5, via: 'twitch' },
    ],
    daysLeft: 11,
  };

/** Community is the channel's too. */
const MOCK_COMMUNITY: Community = {
  newPlayers: 4,
  newFollowers: 9,
  subsAndGifts: 3,
  goal: { metric: 'subs', target: 5, reward: null },
  recent: [
    { who: 'Iffy', kind: 'player' },
    { who: 'ironmonger', kind: 'gift', via: 'twitch', count: 2 },
    { who: 'Mara K.', kind: 'patron', via: 'patreon' },
  ],
};

const MOCK_SAXONBERG: Show = {
  topic: 'Building the river',
  agenda: [
    { title: 'What merged this week', done: true },
    { title: 'Building the river', done: false },
    { title: 'A walk through Rejection', done: false },
    { title: 'Your questions', done: false },
  ],
  current: 1,
  world: {
    place: 'Terminus',
    time: 'a quarter past four in the afternoon',
    season: 'early autumn',
    weather: 'overcast, a light westerly',
    headline: 'The Wharfside reeler is hiring hands for the silk season',
  },
  playersOnline: 12,
  crawl: [
    'In the world — the Kestrel ferry runs again after the spring flood',
    'World first — the first ingot smelted in Rejection, by Odo',
    'In the world — the clinic at Duncan Hall is open through the night',
    'World first — the first silk reeled at the Hearts Delight silk house',
    'COURT · case 6 · Odo · ban from the plaza lifted',
  ],
  build: { at: Date.now() - 1.3 * 86_400_000 },
  money: MOCK_MONEY,
  community: MOCK_COMMUNITY,
  // A real page from wiki-starter; the URL shape is a placeholder.
  wikiOfDay: {
    title: 'Perceptible',
    kind: 'mixin',
    lead:
      'The capability of **being addressable by a word** — keywords, and the one a thing answers to first. It is what makes `look lantern` find the lantern and `go north` find the way.',
    url: 'https://mud.panterasbox.com/wiki/main/perceptible',
  },
  // `?fg=other-tab`, `?mode=build`, `?verb=smelt` vary it for preview.
  client: {
    foreground: (new URLSearchParams(window.location.search).get('fg') ??
      'saxonberg') as ClientFacts['foreground'],
    mode: (new URLSearchParams(window.location.search).get('mode') ??
      'explore') as ClientFacts['mode'],
    lastVerb: new URLSearchParams(window.location.search).get('verb') ?? 'look',
  },
  panels: null,
  rotation: { pinned: null, skip: [] },
  // The court requirements' screen: two contested cases, the founder's poll and the jury's.
  court: {
    cases: [
      { case: 7, who: 'Bea', rule: 'rule 1', statement: 'I was quoting the bill back at him, read the line before it.', advice: null },
      { case: 8, who: 'Iffy', rule: 'rule 2', statement: 'the ban was for the wrong person — that was my brother', advice: null },
    ],
  },
  polls: [
    { poll: 3, question: 'Case 7 — uphold, lift, or vary?', jury: true, tally: null },
    { poll: 4, question: 'What should we build next week?', jury: false, tally: 'harbor 4 · mill 2 · bridge 1' },
  ],
};

/** The ticker's welcome for a first arrival. */
export function welcomeLine(name: string, fromStream: boolean): string {
  return fromStream ? `Welcome, ${name} — straight from the stream!` : `Welcome, ${name}!`;
}

/**
 * The feed's show on Rodney's `Show` shape: the allowlist only — nothing
 * here can show what the feed did not send.
 */
export function showFromFeed(feed: StreamFeed, profile: ShowProfile): Show | null {
  const s = feed.state;
  if (!s) return null;
  const at = s.build ? Date.parse(s.build.at) : NaN;
  const arrivals = feed.arrivals;
  return {
    ...EMPTY,
    topic: s.topic,
    agenda: s.agenda.map((a) => ({ title: a.title, done: a.done })),
    current: s.current,
    playersOnline: s.playersOnline,
    build: Number.isFinite(at) ? { at } : null,
    client: s.client
      ? {
          foreground: s.client.foreground,
          mode: s.client.mode,
          lastVerb: s.client.lastVerb,
        }
      : null,
    // ⭐ The crawl in the order things happened: arrivals, the court's
    // verdicts and offices changing hands share the ticker's ids.
    crawl: profile.crawl
      ? [
          ...arrivals.map((a) => ({ id: a.id, line: welcomeLine(a.name, a.fromStream) })),
          ...feed.verdicts.map((v) => ({ id: v.id, line: v.line })),
          ...feed.offices.map((o) => ({ id: o.id, line: o.line })),
        ]
          .sort((a, b) => a.id - b.id)
          .map((t) => t.line)
      : [],
    // New Saxonberg players are people the community card can name; the
    // platform tallies wait on the giving build's intake.
    community:
      arrivals.length > 0
        ? {
            newPlayers: arrivals.length,
            newFollowers: 0,
            subsAndGifts: 0,
            goal: null,
            recent: [...arrivals].reverse().map((a) => ({ who: a.name, kind: 'player' as const })),
          }
        : null,
    panels: s.panels,
    rotation: s.rotation,
    court: s.court ?? null,
    polls: s.polls ?? [],
  };
}

/**
 * The show: the feed's when it has said anything (kept across a drop —
 * the last word stands), else the mock under `?mock`, else empty.
 */
export default function useShow(profile: ShowProfile, feed?: StreamFeed): Show {
  const fromFeed = feed ? showFromFeed(feed, profile) : null;
  const mocked = useMockShow(profile);
  return fromFeed ?? mocked;
}

function useMockShow(profile: ShowProfile): Show {
  const [show] = useState<Show>(() => {
    if (!new URLSearchParams(window.location.search).has('mock')) return EMPTY;
    return profile.key === 'saxonberg' ? MOCK_SAXONBERG : EMPTY;
  });
  // The mock's player count drifts so the join panel visibly updates.
  const [players, setPlayers] = useState(show.playersOnline);
  useEffect(() => {
    if (show.playersOnline === null) return;
    const id = setInterval(
      () => setPlayers((n) => Math.max(1, (n ?? 0) + (Math.random() < 0.5 ? -1 : 1))),
      15000
    );
    return () => clearInterval(id);
  }, [show.playersOnline]);
  return { ...show, playersOnline: players, crawl: profile.crawl ? show.crawl : [] };
}
