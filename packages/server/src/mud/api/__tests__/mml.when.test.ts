/**
 * `<when>` — a real instant on the server's authority (front-page D4): its
 * children are the server's words in the fallback zone (what flatten, the
 * record, MCP and a wire drive read), its `at` the instant a client
 * re-renders in its reader's zone. Pinned: the registration, that it is
 * never a presentation tag a player may write (a player may not write one), flatten, and the two forms —
 * across a daylight-saving edge, where a fixed offset would be an hour off.
 */

import { describe, it, expect } from 'vitest';
import { Mml } from '../mml';
import { KNOWN_TAGS, PRESENTATION_TAGS, passthroughAllows, isComponentCandidate, type TagPolicy } from '../mml/tags';

/** Tue 2027-01-12 18:00 America/Los_Angeles (PST, UTC−8). */
const JAN_12_6PM = Date.UTC(2027, 0, 13, 2, 0);
/** Sun 2027-03-14 03:30 America/Los_Angeles — the first half hour after the spring change (PDT, UTC−7). */
const MAR_14_330AM = Date.UTC(2027, 2, 14, 10, 30);

describe('<when> — registration', () => {
  it('is a known tag, not a component candidate, and never a presentation tag a player may write', () => {
    expect(KNOWN_TAGS.has('when')).toBe(true);
    expect(isComponentCandidate('when')).toBe(false);
    expect(PRESENTATION_TAGS.has('when')).toBe(false);
    for (const policy of ['none', 'spoiler', 'rich'] as TagPolicy[]) expect(passthroughAllows(policy, 'when')).toBe(false);
  });
});

describe('Mml.whenWords — the server\'s words, Pacific by default', () => {
  it('civic: the floor\'s form (the requirements\' transcript)', () => {
    expect(Mml.whenWords(JAN_12_6PM, 'civic')).toBe('Tue Jan 12, 6:00 PM');
  });

  it('entry: the calendar\'s form, the zone named', () => {
    expect(Mml.whenWords(JAN_12_6PM, 'entry')).toBe('Tue 2027-01-12 18:00 America/Los_Angeles');
  });

  it('clock — the log\'s form, the time alone', () => {
    expect(Mml.whenWords(JAN_12_6PM, 'clock')).toBe('18:00');
  });

  it('follows daylight saving (no fixed offset)', () => {
    expect(Mml.whenWords(MAR_14_330AM, 'civic')).toBe('Sun Mar 14, 3:30 AM');
    expect(Mml.whenWords(MAR_14_330AM, 'entry')).toBe('Sun 2027-03-14 03:30 America/Los_Angeles');
  });

  it('midnight and noon in the civic form', () => {
    expect(Mml.whenWords(Date.UTC(2027, 0, 12, 8, 0), 'civic')).toBe('Tue Jan 12, 12:00 AM');
    expect(Mml.whenWords(Date.UTC(2027, 0, 12, 20, 5), 'civic')).toBe('Tue Jan 12, 12:05 PM');
  });

  it('another zone, when asked', () => {
    expect(Mml.whenWords(JAN_12_6PM, 'civic', 'America/New_York')).toBe('Tue Jan 12, 9:00 PM');
  });
});

describe('Mml.when — the tag', () => {
  it('carries the instant and the form; its children are the words; flatten reads them', () => {
    const m = Mml.when(JAN_12_6PM, 'civic');
    expect(m.toString()).toBe(`<when at="${JAN_12_6PM}" form="civic">Tue Jan 12, 6:00 PM</when>`);
    expect(Mml.flatten(m.toString())).toBe('Tue Jan 12, 6:00 PM');
    expect(Mml.compose`The vote is open until ${m}.`.toString()).toContain('until <when');
  });

  it('escapes given words', () => {
    expect(Mml.when(JAN_12_6PM, 'entry', 'a < b').toString()).toContain('a &lt; b');
  });

  it('refuses a non-instant', () => {
    expect(() => Mml.when(Number.NaN, 'civic')).toThrow(/not an instant/);
  });
});
