/**
 * The overlay's alerts (broadcast D9): the feed keeps what the server sent,
 * once per id; the player plays them IN ORDER, ONE AT A TIME, each for its
 * seconds, and the rotation resumes when the queue is empty; while one
 * plays it takes the rotation's place in the lower third.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AlertPlayer, mediaUrl } from '../useAlerts';
import { feedWith, type StreamFeed } from '../useStreamState';
import { showFromFeed } from '../useShow';
import LowerThird from '../../scenes/live/LowerThird';
import { PROFILES } from '../../show/profiles';
import type { StreamAlert, StreamShow } from '../../show/wire';

const alert = (id: string, seconds = 7, over: Partial<StreamAlert> = {}): StreamAlert => ({
  id,
  alert: 'sub',
  brand: 'panteras-box',
  animation: 'hex',
  linked: true,
  words: `The Capital House records that ${id} is entered among the show's subscribers.`,
  sound: 'sound/enrolled.ogg',
  seconds,
  rehearsal: false,
  ...over,
});

const empty = (): StreamFeed => ({ connected: true, state: null, chat: [], crawl: null, alerts: [] });

describe('the alerts on the feed', () => {
  it('keeps each alert the server sent, once, without its envelope', () => {
    const env = { type: 'stream-event' as const, frameId: 4, kind: 'alert' as const, ...alert('a') };
    let f = feedWith(empty(), env, 1);
    f = feedWith(f, { ...env, frameId: 5 }, 2);
    expect(f.alerts).toEqual([alert('a')]);
  });
});

describe('AlertPlayer — in order, never overlapping', () => {
  let shown: Array<string | null>;
  let player: AlertPlayer;

  beforeEach(() => {
    vi.useFakeTimers();
    shown = [];
    player = new AlertPlayer((a) => shown.push(a?.id ?? null));
  });

  afterEach(() => {
    player.stop();
    vi.useRealTimers();
  });

  it('⭐ plays one at a time, each for its seconds, then the rotation resumes', () => {
    player.offer([alert('a', 6), alert('b', 8)]);
    expect(player.playing()?.id).toBe('a');
    vi.advanceTimersByTime(5_999);
    expect(player.playing()?.id).toBe('a'); // never overlapping: b waits
    vi.advanceTimersByTime(1);
    expect(player.playing()?.id).toBe('b');
    vi.advanceTimersByTime(8_000);
    expect(player.playing()).toBeNull();
    expect(shown).toEqual(['a', 'b', null]);
  });

  it('an alert arriving mid-play waits its turn; an id already played never plays again', () => {
    player.offer([alert('a')]);
    player.offer([alert('a'), alert('b')]);
    expect(player.playing()?.id).toBe('a');
    vi.advanceTimersByTime(7_000);
    expect(player.playing()?.id).toBe('b');
    vi.advanceTimersByTime(7_000);
    player.offer([alert('a'), alert('b')]);
    expect(player.playing()).toBeNull();
    expect(shown).toEqual(['a', 'b', null]);
  });
});

describe('the lower third during an alert', () => {
  const profile = PROFILES.saxonberg!;
  const state: StreamShow = {
    phase: 'live', reason: null, startsAt: null, awayUntil: null, endsAt: null, topic: null, agenda: [], current: -1,
    client: null, rotation: { pinned: null, skip: [] }, playersOnline: 3, build: null, panels: [], court: null, polls: [],
  };
  const show = showFromFeed({ ...empty(), state }, profile)!;

  it('shows the alert over a hidden rotation, and the rotation alone without one', () => {
    const during = renderToStaticMarkup(<LowerThird show={show} profile={profile} alert={alert('BlueHeron')} />);
    expect(during).toContain('data-testid="alert-stage"');
    expect(during).toContain('The Capital House records that BlueHeron');
    expect(during).toMatch(/visibility:hidden[^>]*data-testid="rotation"/);
    const after = renderToStaticMarkup(<LowerThird show={show} profile={profile} alert={null} />);
    expect(after).not.toContain('alert-stage');
    expect(after).toMatch(/visibility:visible[^>]*data-testid="rotation"/);
  });

  it('the unlinked mark is drawn in outline; the linked one filled', () => {
    const unlinked = renderToStaticMarkup(<LowerThird show={show} profile={profile} alert={alert('x', 7, { linked: false })} />);
    expect(unlinked).toContain('fill="none"');
    const linked = renderToStaticMarkup(<LowerThird show={show} profile={profile} alert={alert('x')} />);
    expect(linked).not.toContain('fill="none"');
  });
});

describe('the sounds resolve against the media base', () => {
  it('defaults to Rodney\'s own /media/', () => {
    expect(mediaUrl('sound/verdict.ogg')).toBe('/media/sound/verdict.ogg');
  });
});
