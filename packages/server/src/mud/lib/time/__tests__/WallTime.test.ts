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
    expect(new WallTime('', '10:00', LA).problem()?.reason).toBe('event-time-needs-date');
    expect(new WallTime('', '', LA).problem()?.reason).toBe('event-time-needs-date');
  });

  it('⭐ a time with no zone is refused, never assumed', () => {
    expect(new WallTime('2026-12-05', '10:00').problem()?.reason).toBe('event-time-needs-zone');
    expect(() => new WallTime('2026-12-05', '10:00').startMs()).toThrow(/event-time-needs-zone/);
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
