/**
 * WeeklySlot — a program's weekly slot and the derived next show
 * (front-page-sources D19): at the slot instant, a second after, across
 * both DST changes, the week's rollover in the host's zone, and a break.
 */

import { describe, it, expect } from 'vitest';
import { WeeklySlot } from '../WeeklySlot';

const LA = 'America/Los_Angeles';

describe('WeeklySlot — what it refuses', () => {
  it('names each bad part by its row', () => {
    expect(new WeeklySlot('', '10:00', LA).problem()?.reason).toBe('program-slot-incomplete');
    expect(new WeeklySlot('saturday', '', LA).problem()?.reason).toBe('program-slot-incomplete');
    expect(new WeeklySlot('saturday', '10:00', '').problem()?.reason).toBe('program-slot-incomplete');
    expect(new WeeklySlot('caturday', '10:00', LA).problem()).toEqual({
      reason: 'bad-weekday',
      facts: { value: 'caturday' },
    });
    expect(new WeeklySlot(7, '10:00', LA).problem()?.reason).toBe('bad-weekday');
    expect(new WeeklySlot('saturday', '10:61', LA).problem()?.reason).toBe('bad-time');
    expect(new WeeklySlot('saturday', '10:00', 'Nowhere/Here').problem()?.reason).toBe('bad-time-zone');
    expect(() => new WeeklySlot('caturday', '10:00', LA).nextAfter(0)).toThrow(/bad-weekday/);
  });

  it('a name and its number are one slot; the words are the host\'s', () => {
    expect(new WeeklySlot('saturday', '10:00', LA).toData()).toEqual({ day: 6, time: '10:00', zone: LA });
    expect(new WeeklySlot(6, '10:00', LA).inWords()).toBe('Saturdays at 10:00 America/Los_Angeles');
  });
});

describe('WeeklySlot.nextAfter — the arithmetic the soak step will see', () => {
  const sat10 = new WeeklySlot('saturday', '10:00', LA);
  const show = Date.UTC(2026, 11, 5, 18, 0); // Sat 2026-12-05 10:00 PST

  it('from mid-week, the coming Saturday', () => {
    expect(sat10.nextAfter(Date.UTC(2026, 11, 3, 12, 0))).toBe(show);
  });

  it('⭐ at the slot instant it is still that show; a second after, it rolls a week', () => {
    expect(sat10.nextAfter(show)).toBe(show);
    expect(sat10.nextAfter(show + 1000)).toBe(Date.UTC(2026, 11, 12, 18, 0));
  });

  it('the week rolls over in the HOST\'s zone, not UTC', () => {
    const late = new WeeklySlot('saturday', '23:30', LA);
    // Sat 23:45 in Los Angeles is already Sunday in UTC; the show just gone.
    expect(late.nextAfter(Date.UTC(2026, 11, 6, 7, 45))).toBe(Date.UTC(2026, 11, 13, 7, 30));
    // Sat 23:00 in Los Angeles: tonight's show, 30 minutes away.
    expect(late.nextAfter(Date.UTC(2026, 11, 6, 7, 0))).toBe(Date.UTC(2026, 11, 6, 7, 30));
  });

  it('across spring forward and fall back the hour stays the host\'s', () => {
    const sun10 = new WeeklySlot('sunday', '10:00', LA);
    expect(sun10.nextAfter(Date.UTC(2026, 2, 7, 12, 0))).toBe(Date.UTC(2026, 2, 8, 17, 0));
    expect(sun10.nextAfter(Date.UTC(2026, 9, 31, 12, 0))).toBe(Date.UTC(2026, 10, 1, 18, 0));
  });

  it('a break: no show before returnsOn, and the slot carries on from it', () => {
    const now = Date.UTC(2026, 11, 3, 12, 0);
    expect(sat10.nextAfter(now, '2026-12-19')).toBe(Date.UTC(2026, 11, 19, 18, 0));
    expect(sat10.nextAfter(now, '2026-12-14')).toBe(Date.UTC(2026, 11, 19, 18, 0));
    // A break already over changes nothing.
    expect(sat10.nextAfter(now, '2026-11-01')).toBe(show);
  });
});
