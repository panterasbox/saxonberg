/**
 * Crawl — chosen and aged (broadcast D6): the order, the window, event
 * lines once, standing lines back after the window, own and preset lines
 * lead, the door closes, follows collapse, and a pass carries less.
 */

import { describe, it, expect } from 'vitest';
import type { StreamCrawlLine } from '@saxonberg/types';
import { Crawl, type CrawlCandidate } from '../Crawl';

const T0 = 5_000_000;
const MIN = 60_000;
const DOOR = 'panterasbox.com — sign in and you arrive in the lounge';
const PEOPLE: CrawlCandidate = { key: 'people', source: 'people', text: '7 people in Saxonberg right now' };
const WORK: CrawlCandidate = { key: 'work:1', source: 'work', text: "Market run for Dave's Bar" };
const COURT: CrawlCandidate = { key: 'court:4', source: 'court', text: 'Court day: case 4 is open' };

const wordFollows = (names: string[]) =>
  names.length === 1 ? `${names[0]} is following` : `${names[0]} and ${names.length - 1} others are following`;

function pass(c: Crawl, at: number, own: StreamCrawlLine[] = [], standing = [COURT, WORK, PEOPLE]) {
  return c.pass(at, { own, standing, door: DOOR, wordFollows });
}

const sources = (lines: StreamCrawlLine[]) => lines.map((l) => l.source);

describe('Crawl', () => {
  it('passes in conversion order, own and preset lines leading, the door closing', () => {
    const c = new Crawl(10 * MIN);
    c.offer({ key: 'verdict:4', source: 'verdict', text: 'COURT · case 4' }, T0);
    c.offer({ key: 'arrival:p1', source: 'arrivals', text: 'Welcome, BlueHeron' }, T0);
    const own: StreamCrawlLine[] = [
      { source: 'preset', text: 'Back in a few' },
      { source: 'own', text: 'Free pizza in the lounge until 9' },
    ];
    expect(sources(pass(c, T0, own))).toEqual(['own', 'preset', 'arrivals', 'people', 'work', 'court', 'verdict', 'door']);
  });

  it('shows an event line once, and a standing line not again inside the window', () => {
    const c = new Crawl(10 * MIN);
    c.offer({ key: 'arrival:p1', source: 'arrivals', text: 'Welcome, BlueHeron' }, T0);
    pass(c, T0);
    const own: StreamCrawlLine[] = [{ source: 'own', text: 'Free pizza' }];
    // Nothing fresh: it carries less — the own line and the door, never a repeat.
    expect(pass(c, T0 + MIN, own)).toEqual([own[0], { source: 'door', text: DOOR }]);
    expect(pass(c, T0 + 9 * MIN + 59_999)).toEqual([{ source: 'door', text: DOOR }]);
  });

  it('returns a standing line after the window while it is still true; an event line never', () => {
    const c = new Crawl(10 * MIN);
    c.offer({ key: 'arrival:p1', source: 'arrivals', text: 'Welcome, BlueHeron' }, T0);
    pass(c, T0);
    expect(sources(pass(c, T0 + 10 * MIN, [], [PEOPLE]))).toEqual(['people', 'door']);
    // The work line is no longer true, so it does not come back.
    expect(sources(pass(c, T0 + 21 * MIN, [], [PEOPLE]))).toEqual(['people', 'door']);
  });

  it('never repeats a line inside the window across 11 minutes of passes', () => {
    const c = new Crawl(10 * MIN);
    c.offer({ key: 'arrival:p1', source: 'arrivals', text: 'Welcome, BlueHeron' }, T0);
    const seen = new Map<string, number>();
    for (let t = 0; t <= 11 * MIN; t += 20_000) {
      for (const l of pass(c, T0 + t)) {
        if (l.source === 'door') continue;
        const last = seen.get(l.text);
        if (last !== undefined) expect(t - last).toBeGreaterThanOrEqual(10 * MIN);
        seen.set(l.text, t);
      }
    }
  });

  it('drops an event line left unshown for a window', () => {
    const c = new Crawl(10 * MIN);
    c.offer({ key: 'verdict:4', source: 'verdict', text: 'COURT · case 4' }, T0);
    expect(c.waiting(T0 + MIN)).toHaveLength(1);
    expect(c.waiting(T0 + 10 * MIN)).toHaveLength(0);
    expect(sources(pass(c, T0 + 10 * MIN, [], []))).toEqual(['door']);
  });

  it('collapses the follows waiting at a pass into one line', () => {
    const c = new Crawl(10 * MIN);
    for (const name of ['BlueHeron', 'Iffy', 'Bea', 'Bea']) c.offerFollow({ key: name, name }, T0);
    const lines = pass(c, T0 + 1000, [], []);
    expect(lines).toEqual([
      { source: 'follows', text: 'BlueHeron and 2 others are following' },
      { source: 'door', text: DOOR },
    ]);
    expect(c.waitingFollows(T0 + 2000)).toEqual([]);
  });

  it('does not offer one event key twice', () => {
    const c = new Crawl(10 * MIN);
    c.offer({ key: 'arrival:p1', source: 'arrivals', text: 'Welcome, BlueHeron' }, T0);
    c.offer({ key: 'arrival:p1', source: 'arrivals', text: 'Welcome, BlueHeron' }, T0 + 1);
    expect(c.waiting(T0 + 2)).toHaveLength(1);
    pass(c, T0 + 3);
    c.offer({ key: 'arrival:p1', source: 'arrivals', text: 'Welcome, BlueHeron' }, T0 + 4);
    expect(c.waiting(T0 + 5)).toHaveLength(0);
  });
});
