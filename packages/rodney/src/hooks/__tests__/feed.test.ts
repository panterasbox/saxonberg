/**
 * The broadcast feed, as Rodney folds it: the crawl is the server's pass,
 * played as sent (broadcast D6 — chosen and aged on the server, the court's
 * verdict and a welcome among its lines); a kind the overlay does not know
 * changes nothing; Court Day, the polls and this broadcast's tally ride the
 * show.
 */

import { describe, it, expect } from 'vitest';
import { feedWith, type StreamFeed } from '../useStreamState';
import { showFromFeed } from '../useShow';
import { PROFILES } from '../../show/profiles';
import { WHEN } from '../../scenes/live/panels';
import type { StreamShow } from '../../show/wire';

const STATE: StreamShow = {
  phase: 'live',
  reason: null,
  startsAt: null,
  awayUntil: null,
  endsAt: null,
  topic: null,
  agenda: [],
  current: -1,
  client: null,
  rotation: { pinned: null, skip: [] },
  playersOnline: 3,
  build: null,
  panels: [],
  court: null,
  polls: [],
};

const empty = (): StreamFeed => ({ connected: true, state: null, chat: [], crawl: null, alerts: [] });

const LINE = 'COURT · case 7 · Bea · mute in help varied to 7 days';

describe('the feed, folded', () => {
  it('⭐ the crawl is the server\'s pass, as sent — the verdict and the welcome among its lines', () => {
    let f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: STATE }, 1);
    const lines = [
      { source: 'arrivals' as const, text: 'Welcome, Odo — straight from the stream!' },
      { source: 'verdict' as const, text: LINE },
      { source: 'door' as const, text: 'panterasbox.com — sign in and you arrive in the lounge' },
    ];
    f = feedWith(f, { type: 'stream-event', frameId: 2, kind: 'crawl', lines }, 7);
    expect(f.crawl).toEqual({ pass: 7, lines });
    const show = showFromFeed(f, PROFILES.saxonberg!)!;
    expect(show.crawl).toEqual(lines.map((l) => l.text));
    expect(show.crawlPass).toBe(7);
  });

  it('a second pass replaces the first, even with the same lines (a new pass number)', () => {
    const door = [{ source: 'door' as const, text: 'panterasbox.com — sign in and you arrive in the lounge' }];
    let f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: STATE }, 1);
    f = feedWith(f, { type: 'stream-event', frameId: 2, kind: 'crawl', lines: door }, 2);
    f = feedWith(f, { type: 'stream-event', frameId: 3, kind: 'crawl', lines: door }, 3);
    expect(showFromFeed(f, PROFILES.saxonberg!)?.crawlPass).toBe(3);
  });

  it('⭐ the build carries its version for the Saxonberg card (live-ops W4)', () => {
    const build = { sha: '4c758d6aa11', at: '2026-12-19T18:02:00-08:00', version: '2026.51 · alpha' };
    const f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: { ...STATE, build } }, 1);
    expect(showFromFeed(f, PROFILES.saxonberg!)?.build).toEqual({ at: Date.parse(build.at), version: '2026.51 · alpha' });
  });

  it('no pass yet, no crawl — the overlay never invents a line', () => {
    const f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: STATE }, 1);
    expect(showFromFeed(f, PROFILES.saxonberg!)?.crawl).toEqual([]);
  });

  it('the community card counts this broadcast\'s tally', () => {
    const f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: { ...STATE, tally: { players: 2, follows: 3, subs: 1 } } }, 1);
    expect(showFromFeed(f, PROFILES.saxonberg!)?.community).toMatchObject({ newPlayers: 2, newFollowers: 3, subsAndGifts: 1 });
  });

  it('a stream-event of a kind the overlay does not know changes nothing', () => {
    const f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: STATE }, 1);
    const unknown = { type: 'stream-event', frameId: 2, kind: 'eclipse', line: 'x' } as never;
    expect(feedWith(f, unknown, 2)).toBe(f);
  });

  it('⭐ Court Day and the polls ride the show, and their panels sit out when empty', () => {
    const quiet = showFromFeed(feedWith(empty(), { type: 'stream-state', frameId: 1, state: STATE }, 1), PROFILES.saxonberg!)!;
    expect(WHEN.court(quiet)).toBe(false);
    expect(WHEN.poll(quiet)).toBe(false);
    const court = { cases: [{ case: 7, who: 'Bea', rule: 'rule 1', statement: 'I was quoting the bill back at him.', advice: null }] };
    const polls = [{ poll: 4, question: 'What should we build next week?', jury: false, tally: 'harbor 4 · mill 2 · bridge 1' }];
    const busy = showFromFeed(
      feedWith(empty(), { type: 'stream-state', frameId: 1, state: { ...STATE, court, polls } }, 1),
      PROFILES.saxonberg!,
    )!;
    expect(busy.court).toEqual(court);
    expect(busy.polls).toEqual(polls);
    expect(WHEN.court(busy)).toBe(true);
    expect(WHEN.poll(busy)).toBe(true);
  });
});
