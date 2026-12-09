/**
 * WallTime — a civil date, optionally a time and its zone (front-page-sources
 * D16–D18): the refusals, the zoned instant across both DST changes, and
 * when a date-only moment has passed.
 */

import { describe, it, expect } from 'vitest';
import { WallTime } from '../WallTime';

const LA = 'America/Los_Angeles';

describe('WallTime — what it refuses', () => {
  it('names each bad part by its row', () => {
    expect(new WallTime('2026-02-30').problem()).toEqual({ reason: 'bad-date', facts: { value: '2026-02-30' } });
    expect(new WallTime('12/05/2026').problem()?.reason).toBe('bad-date');
    expect(new WallTime('2026-12-05', '24:00', LA).problem()).toEqual({ reason: 'bad-time', facts: { value: '24:00' } });
    expect(new WallTime('2026-12-05', '10am', LA).problem()?.reason).toBe('bad-time');
    expect(new WallTime('2026-12-05', '10:00', 'Mars/Olympus').problem()).toEqual({
      reason: 'bad-time-zone',
      facts: { value: 'Mars/Olympus' },
    });
    expect(new WallTime('', '10:00', LA).problem()?.reason).toBe('bad-date');
    expect(new WallTime('', '', LA).problem()?.reason).toBe('bad-date');
  });

  it('⭐ a time with no zone is refused, never assumed', () => {
    expect(new WallTime('2026-12-05', '10:00').problem()?.reason).toBe('time-needs-zone');
    expect(() => new WallTime('2026-12-05', '10:00').startMs()).toThrow(/time-needs-zone/);
  });

  it('a date alone, and a whole moment, are moments; 9:05 is 09:05', () => {
    expect(new WallTime('2026-12-05').problem()).toBeNull();
    const t = new WallTime('2026-12-05', '9:05', LA);
    expect(t.problem()).toBeNull();
    expect(t.at).toBe('09:05');
  });
});

describe('WallTime — the zoned instant', () => {
  it('reads the zone in force on that date', () => {
    expect(new WallTime('2026-12-05', '10:00', LA).startMs()).toBe(Date.UTC(2026, 11, 5, 18, 0));
    expect(new WallTime('2026-07-04', '10:00', LA).startMs()).toBe(Date.UTC(2026, 6, 4, 17, 0));
    expect(new WallTime('2026-12-05', '10:00', 'UTC').startMs()).toBe(Date.UTC(2026, 11, 5, 10, 0));
  });

  it('spring forward: the day either side, and a time in the gap lands after it', () => {
    expect(new WallTime('2026-03-07', '10:00', LA).startMs()).toBe(Date.UTC(2026, 2, 7, 18, 0));
    expect(new WallTime('2026-03-08', '10:00', LA).startMs()).toBe(Date.UTC(2026, 2, 8, 17, 0));
    // 02:30 does not happen on 2026-03-08 in Los Angeles: 03:30 PDT.
    expect(new WallTime('2026-03-08', '02:30', LA).startMs()).toBe(Date.UTC(2026, 2, 8, 10, 30));
  });

  it('fall back: the day either side, and the doubled hour is its first', () => {
    expect(new WallTime('2026-10-31', '10:00', LA).startMs()).toBe(Date.UTC(2026, 9, 31, 17, 0));
    expect(new WallTime('2026-11-01', '10:00', LA).startMs()).toBe(Date.UTC(2026, 10, 1, 18, 0));
    // 01:30 happens twice; the first is PDT (UTC−7).
    expect(new WallTime('2026-11-01', '01:30', LA).startMs()).toBe(Date.UTC(2026, 10, 1, 8, 30));
  });
});

describe('WallTime — when it has passed (D18)', () => {
  it('a timed moment passes once its instant is behind', () => {
    const t = new WallTime('2026-12-05', '10:00', LA);
    expect(t.hasPassedAt(t.startMs())).toBe(false);
    expect(t.hasPassedAt(t.startMs() + 1000)).toBe(true);
  });

  it('⭐ a date-only moment keys at 00:00 UTC and passes when the date has ended everywhere', () => {
    const d = new WallTime('2026-12-05');
    expect(d.startMs()).toBe(Date.UTC(2026, 11, 5));
    // The following midnight at UTC−12: 2026-12-06 12:00 UTC.
    expect(d.endsMs()).toBe(Date.UTC(2026, 11, 6, 12, 0));
    expect(d.hasPassedAt(Date.UTC(2026, 11, 6, 11, 59, 59))).toBe(false);
    expect(d.hasPassedAt(Date.UTC(2026, 11, 6, 12, 0))).toBe(true);
  });

  it('dateAt and weekday read the zone', () => {
    // 2026-12-06 05:00 UTC is still Saturday the 5th in Los Angeles.
    expect(new WallTime('', '', LA).dateAt(Date.UTC(2026, 11, 6, 5, 0))).toBe('2026-12-05');
    expect(new WallTime('2026-12-05').weekday()).toBe(6);
    expect(new WallTime('2026-12-31').plusDays(1).on).toBe('2027-01-01');
  });
});

describe('WallTime#monthAt — the goal month on the show\'s own clock (broadcast D8)', () => {
  it('turns at local midnight on the 1st, not at UTC midnight', () => {
    // 2026-12-01 03:00 UTC is still 30 November, 19:00, in Los Angeles.
    const lateNov = new WallTime('', '', LA).monthAt(Date.UTC(2026, 11, 1, 3, 0));
    expect(lateNov.period).toBe('2026-11');
    expect(lateNov.startMs).toBe(Date.UTC(2026, 10, 1, 7, 0)); // PDT: 1 Nov 00:00 = 07:00 UTC
    expect(lateNov.endMs).toBe(Date.UTC(2026, 11, 1, 8, 0)); // PST: 1 Dec 00:00 = 08:00 UTC
    // The same instant in UTC is already December.
    expect(new WallTime('', '', 'UTC').monthAt(Date.UTC(2026, 11, 1, 3, 0)).period).toBe('2026-12');
    // One ms after local midnight on 1 December is December.
    const dec = new WallTime('', '', LA).monthAt(Date.UTC(2026, 11, 1, 8, 0));
    expect(dec.period).toBe('2026-12');
    expect(dec.startMs).toBe(Date.UTC(2026, 11, 1, 8, 0));
  });

  it('carries across a year end', () => {
    const dec = new WallTime('', '', LA).monthAt(Date.UTC(2026, 11, 31, 12, 0));
    expect(dec).toEqual({
      period: '2026-12',
      startMs: Date.UTC(2026, 11, 1, 8, 0),
      endMs: Date.UTC(2027, 0, 1, 8, 0),
    });
    // New Year's Day 03:00 UTC is still New Year's Eve in LA, but January in Tokyo.
    expect(new WallTime('', '', LA).monthAt(Date.UTC(2027, 0, 1, 3, 0)).period).toBe('2026-12');
    const tokyo = new WallTime('', '', 'Asia/Tokyo').monthAt(Date.UTC(2026, 11, 31, 16, 0));
    expect(tokyo).toEqual({
      period: '2027-01',
      startMs: Date.UTC(2026, 11, 31, 15, 0),
      endMs: Date.UTC(2027, 0, 31, 15, 0),
    });
  });
});
