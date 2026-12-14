/**
 * A business's opening hours (one-clock W6; owner, 2026-12-12) — authored
 * in the roster's window shape and read by the roster's own reader
 * (`ShiftSchedule`), so the clock app's place line is the next change:
 * open around the clock, closing, or opening. Game seconds throughout; the
 * clock app turns them real.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import BusinessEntity from '../../../platform/idea/Business';
import { makeStuff } from '../../security/__tests__/test-setup';

const HOUR = 3600;
const DAY = 24 * HOUR;
/** Game seconds at `hour` on day `day` (weekday `day % 7`). */
const at = (day: number, hour: number): number => day * DAY + hour * HOUR;

function house(hours: unknown): BusinessEntity {
  const b = makeStuff(() => new BusinessEntity());
  b.setOpeningHours(hours);
  return b;
}

describe("a business's opening hours", () => {
  it('none authored: nothing to say', () => {
    expect(makeStuff(() => new BusinessEntity()).openingChangeAfter(at(3, 12))).toBeNull();
    expect(house([]).openingChangeAfter(at(3, 12))).toBeNull();
  });

  it('⭐ every day 0–24 is open around the clock — derived, no special value (Dave\'s Bar)', () => {
    const bar = house([{ days: [0, 1, 2, 3, 4, 5, 6], hours: [0, 24] }]);
    for (const t of [at(0, 0), at(3, 14.33), at(6, 23.99), at(40, 5)]) {
      expect(bar.openingChangeAfter(t)).toEqual({ kind: 'always' });
    }
  });

  it('open: closes at the end of the window, in game seconds', () => {
    const hall = house([{ days: [0, 1, 2, 3, 4, 5, 6], hours: [8, 22] }]);
    expect(hall.openingChangeAfter(at(3, 20))).toEqual({ kind: 'closes', inS: 2 * HOUR });
    expect(hall.openingChangeAfter(at(3, 8))).toEqual({ kind: 'closes', inS: 14 * HOUR });
  });

  it('shut: opens at the next window, across the night and across days it keeps closed', () => {
    const hall = house([{ days: [0, 1, 2, 3, 4, 5, 6], hours: [8, 22] }]);
    expect(hall.openingChangeAfter(at(3, 22))).toEqual({ kind: 'opens', inS: 10 * HOUR });
    expect(hall.openingChangeAfter(at(3, 6.5))).toEqual({ kind: 'opens', inS: 1.5 * HOUR });
    const weekdays = house([{ days: [0, 1, 2, 3, 4], hours: [9, 17] }]);
    // Weekday 5 at noon: shut through 5 and 6, open weekday 0 (day 7) at 09:00.
    expect(weekdays.openingChangeAfter(at(5, 12))).toEqual({ kind: 'opens', inS: at(7, 9) - at(5, 12) });
  });

  it('an evening window runs past midnight, as a night turn does on the roster', () => {
    const tavern = house([{ days: [4, 5], hours: [18, 2] }]);
    // Weekday 5 at 01:00 — Friday night's window, still open.
    expect(tavern.openingChangeAfter(at(5, 1))).toEqual({ kind: 'closes', inS: 1 * HOUR });
    // Two windows touching at midnight read as one.
    const late = house([
      { days: [1], hours: [20, 24] },
      { days: [2], hours: [0, 3] },
    ]);
    expect(late.openingChangeAfter(at(1, 23))).toEqual({ kind: 'closes', inS: 4 * HOUR });
  });

  it('a season-bound window counts only in its season', () => {
    const icehouse = house([{ days: [0, 1, 2, 3, 4, 5, 6], hours: [6, 18], season: ['winter'] }]);
    expect(icehouse.openingChangeAfter(at(2, 12), 'winter')).toEqual({ kind: 'closes', inS: 6 * HOUR });
    expect(icehouse.openingChangeAfter(at(2, 12), 'summer')).toBeNull();
    expect(icehouse.openingChangeAfter(at(2, 12))).toBeNull();
  });

  it('a malformed window is refused loudly, never read as a house that never opens', () => {
    expect(() => house([{ days: [7], hours: [8, 22] }])).toThrow(/openingHours\[0\]\.days/);
    expect(() => house([{ days: [], hours: [8, 22] }])).toThrow(/days/);
    expect(() => house([{ days: [1], hours: [8, 25] }])).toThrow(/openingHours\[0\]\.hours/);
    expect(() => house([{ days: [1], hours: [8] }])).toThrow(/hours/);
    // An empty window, and one that starts at the day's end (D17).
    expect(() => house([{ days: [1], hours: [9, 9] }])).toThrow(/openingHours\[0\]\.hours/);
    expect(() => house([{ days: [1], hours: [24, 2] }])).toThrow(/openingHours\[0\]\.hours/);
    expect(() => house([{ days: [1], hours: [-1, 2] }])).toThrow(/openingHours\[0\]\.hours/);
    expect(() => house([{ days: [1], hours: [8, 22], season: ['monsoon'] }])).toThrow(/season/);
  });

  it('reads back what was authored', () => {
    const hall = house([{ days: [0, 6], hours: [8, 22] }]);
    expect(hall.getOpeningHours()).toEqual([{ days: [0, 6], hours: [8, 22] }]);
  });
});
