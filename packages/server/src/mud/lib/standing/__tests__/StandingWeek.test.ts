/**
 * StandingWeek (Standing Act A.1): Saturday 10:00 to Saturday 10:00 Pacific,
 * named by its opening date — across a DST change, by name, and the week
 * before.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { StandingWeek } from '../StandingWeek';

const PACIFIC = JSON.stringify({ day: 'saturday', hour: 10, zone: 'America/Los_Angeles' });

describe('StandingWeek', () => {
  const weekly = new StandingWeek(PACIFIC);

  it('names a week by its opening Saturday, half-open at 10:00 Pacific', () => {
    // Saturday 2026-12-19 10:00 PST is 18:00 UTC.
    expect(weekly.weekOf(Date.UTC(2026, 11, 21, 12))).toEqual({
      name: '2026-12-19',
      startMs: Date.UTC(2026, 11, 19, 18),
      endMs: Date.UTC(2026, 11, 26, 18),
    });
    expect(weekly.weekOf(Date.UTC(2026, 11, 26, 18))?.name).toBe('2026-12-26');
    expect(weekly.weekOf(Date.UTC(2026, 11, 26, 18) - 1)?.name).toBe('2026-12-19');
  });

  it('⭐ a week across the spring DST change is an hour short, and still ends at 10:00 Pacific', () => {
    const week = weekly.weekOf(Date.UTC(2027, 2, 15))!;
    expect(week.name).toBe('2027-03-13');
    expect(week.startMs).toBe(Date.UTC(2027, 2, 13, 18)); // 10:00 PST
    expect(week.endMs).toBe(Date.UTC(2027, 2, 20, 17)); // 10:00 PDT
    expect(week.endMs - week.startMs).toBe(7 * 86_400_000 - 3_600_000);
  });

  it('finds a week by name, and the week before it; a date it does not open on names none', () => {
    const week = weekly.named('2026-12-19')!;
    expect(week.startMs).toBe(Date.UTC(2026, 11, 19, 18));
    expect(weekly.before(week)?.name).toBe('2026-12-12');
    expect(weekly.named('2026-12-20')).toBeNull();
    expect(weekly.named('the week')).toBeNull();
  });

  it('absent law names no week (D4)', () => {
    const none = new StandingWeek(null);
    expect(none.isDefined()).toBe(false);
    expect(none.weekOf(Date.now())).toBeNull();
    expect(none.named('2026-12-19')).toBeNull();
  });
});
