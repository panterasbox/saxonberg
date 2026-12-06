/**
 * The goal panel (broadcast D8): a game row with `when: goal` is paired by
 * its `when`, never its key; it takes no turn until the feed has read its
 * metric, and then reads "New characters from the stream — December: 12 of
 * 25" with a bar. The community panel counts this broadcast's tally and sits
 * out while it counts nobody.
 */

import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { rowsFor, WHEN } from '../panels';
import { showFromFeed } from '../../../hooks/useShow';
import { feedWith, type StreamFeed } from '../../../hooks/useStreamState';
import { PROFILES } from '../../../show/profiles';
import type { StreamPanelRow, StreamShow } from '../../../show/wire';

const CONVERSION: StreamPanelRow = {
  key: 'conversion',
  weight: 2,
  seconds: 18,
  when: 'goal',
  title: 'New characters from the stream',
  metric: 'stream-arrivals-month',
  target: 25,
};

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
  panels: [CONVERSION],
  court: null,
  polls: [],
};

const empty = (): StreamFeed => ({ connected: true, state: null, chat: [], crawl: null, alerts: [] });
const showOf = (state: StreamShow) =>
  showFromFeed(feedWith(empty(), { type: 'stream-state', frameId: 1, state }, 1), PROFILES.saxonberg!)!;

describe('the goal panel', () => {
  it('takes no turn until its metric is read', () => {
    const show = showOf(STATE);
    const [row] = rowsFor(show, PROFILES.saxonberg!);
    expect(row?.key).toBe('conversion');
    expect(row?.when(show)).toBe(false);
  });

  it('⭐ reads the value, the month and the target, with a bar', () => {
    const show = showOf({ ...STATE, metrics: { 'stream-arrivals-month': { value: 12, period: '2026-12' } } });
    const [row] = rowsFor(show, PROFILES.saxonberg!);
    expect(row?.when(show)).toBe(true);
    const html = renderToStaticMarkup(<>{row!.render(show)}</>);
    expect(html).toContain('New characters from the stream — December: 12 of 25');
    expect(html).toMatch(/data-goal-bar="[^"]*"[^>]*width:48%/);
  });

  it('is paired by its when, not its key — a second goal under any key renders the same way', () => {
    const other: StreamPanelRow = { ...CONVERSION, key: 'anything', title: 'Arrivals', target: 10 };
    const show = showOf({ ...STATE, panels: [other], metrics: { 'stream-arrivals-month': { value: 30, period: '2027-01' } } });
    const html = renderToStaticMarkup(<>{rowsFor(show, PROFILES.saxonberg!)[0]!.render(show)}</>);
    expect(html).toContain('Arrivals — January: 30 of 10');
    expect(html).toMatch(/width:100%/);
  });
});

describe('the community panel', () => {
  it("counts this broadcast's tally, and sits out while it counts nobody", () => {
    const nobody = showOf({ ...STATE, panels: [], tally: { players: 0, follows: 0, subs: 0 } });
    expect(WHEN.community(nobody)).toBe(false);
    const three = showOf({ ...STATE, panels: [], tally: { players: 0, follows: 3, subs: 0 } });
    expect(WHEN.community(three)).toBe(true);
    expect(three.community).toEqual({ newPlayers: 0, newFollowers: 3, subsAndGifts: 0, recent: [] });
  });
});
