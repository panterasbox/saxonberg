/**
 * The broadcast feed, as Rodney folds it (the court build, D11): a court
 * verdict reaches the ticker's crawl as the server worded it, in the order
 * it happened beside the arrivals; a kind the overlay does not know changes
 * nothing; Court Day and the polls ride the show.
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

const empty = (): StreamFeed => ({ connected: true, state: null, chat: [], arrivals: [], verdicts: [], offices: [] });

const LINE = 'COURT · case 7 · Bea · mute in help varied to 7 days';

describe('the feed, folded', () => {
  it('⭐ a verdict goes on the crawl as the server worded it', () => {
    let f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: STATE }, 1);
    f = feedWith(f, { type: 'stream-event', frameId: 2, kind: 'verdict', line: LINE }, 2);
    expect(f.verdicts).toEqual([{ id: 2, line: LINE }]);
    expect(showFromFeed(f, PROFILES.saxonberg!)?.crawl).toEqual([LINE]);
  });

  it('the crawl runs in the order things happened — arrivals and verdicts share it', () => {
    let f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: STATE }, 1);
    f = feedWith(f, { type: 'stream-event', frameId: 2, kind: 'new-player', name: 'Iffy', fromStream: false }, 2);
    f = feedWith(f, { type: 'stream-event', frameId: 3, kind: 'verdict', line: LINE }, 3);
    f = feedWith(f, { type: 'stream-event', frameId: 4, kind: 'new-player', name: 'Odo', fromStream: true }, 4);
    expect(showFromFeed(f, PROFILES.saxonberg!)?.crawl).toEqual([
      'Welcome, Iffy!',
      LINE,
      'Welcome, Odo — straight from the stream!',
    ]);
  });

  it('⭐ an office changing hands goes on the crawl as the server worded it, in order (archive D37)', () => {
    const OFFICE = 'The Prime Minister appointed Wren as Archivist.';
    let f = feedWith(empty(), { type: 'stream-state', frameId: 1, state: STATE }, 1);
    f = feedWith(f, { type: 'stream-event', frameId: 2, kind: 'verdict', line: LINE }, 2);
    f = feedWith(f, { type: 'stream-event', frameId: 3, kind: 'office', line: OFFICE }, 3);
    expect(f.offices).toEqual([{ id: 3, line: OFFICE }]);
    expect(showFromFeed(f, PROFILES.saxonberg!)?.crawl).toEqual([LINE, OFFICE]);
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
