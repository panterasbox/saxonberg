/**
 * CalendarEntry + Agenda — the one calendar's arithmetic (front-page-sources
 * W8 C2): a one-off and a weekly wall entry, the `on` start, the week's
 * roll at the instant, both DST changes, a date-only entry's D18 end, and
 * an old game entry with no clock.
 */

import { describe, it, expect } from 'vitest';
import { CalendarEntry, type CalendarEntryStored } from '../CalendarEntry';
import { Agenda } from '../Agenda';
import { Refusal } from '../../errors';

const LA = 'America/Los_Angeles';

const wall = (extra: Partial<CalendarEntryStored>): CalendarEntry =>
  new CalendarEntry({ id: 'e1', label: 'The show', source: 'calendar', addedAtS: 0, clock: 'wall', ...extra });

describe('CalendarEntry — the two clocks', () => {
  it('an entry stored before the clock was named is a game entry (no migration)', () => {
    const old = new CalendarEntry({ id: 'x', label: 'Remove stitches', source: 'medicine', addedAtS: 0, whenGameS: 5000 });
    expect(old.getClock()).toBe('game');
    expect(old.getWhenGameS()).toBe(5000);
    expect(old.nextOccurrenceAfter(4000)).toBe(5000);
    expect(old.nextOccurrenceAfter(5001)).toBeNull();
    expect(old.wallInWords()).toBe('');
  });

  it('a wall entry has no game second', () => {
    expect(wall({ on: '2026-12-05' }).getWhenGameS()).toBeNull();
  });
});

describe('CalendarEntry.occurrenceAfter — a one-off', () => {
  const show = Date.UTC(2026, 11, 5, 18, 0); // Sat 2026-12-05 10:00 PST
  const once = wall({ on: '2026-12-05', at: '10:00', zone: LA });

  it('⭐ at the instant it is still the show; a second after, it is gone', () => {
    expect(once.nextOccurrenceAfter(show)).toBe(show);
    expect(once.nextOccurrenceAfter(show + 1000)).toBeNull();
  });

  it('a date-only entry lasts until its date has ended everywhere (D18)', () => {
    const day = wall({ on: '2026-12-05' });
    expect(day.occurrenceAfter(Date.UTC(2026, 11, 6, 11, 59))?.on).toBe('2026-12-05');
    expect(day.occurrenceAfter(Date.UTC(2026, 11, 6, 12, 0))).toBeNull();
  });
});

describe('CalendarEntry.occurrenceAfter — weekly, starting on its `on` date', () => {
  const weekly = wall({ on: '2026-12-05', at: '10:00', zone: LA, every: 'week' });
  const show = Date.UTC(2026, 11, 5, 18, 0);

  it('⭐ before its first date (a break), the next is the first date — the show returns Jan 2', () => {
    const back = wall({ on: '2027-01-02', at: '10:00', zone: LA, every: 'week' });
    expect(back.nextOccurrenceAfter(Date.UTC(2026, 11, 12, 18, 0))).toBe(Date.UTC(2027, 0, 2, 18, 0));
  });

  it('⭐ at the instant it is still that week\'s; a second after, it rolls a week', () => {
    expect(weekly.nextOccurrenceAfter(show)).toBe(show);
    expect(weekly.nextOccurrenceAfter(show + 1000)).toBe(Date.UTC(2026, 11, 12, 18, 0));
  });

  it('the week rolls in the HOST\'s zone, and far ahead it still lands on its weekday', () => {
    const late = wall({ on: '2026-12-05', at: '23:30', zone: LA, every: 'week' });
    expect(late.nextOccurrenceAfter(Date.UTC(2026, 11, 6, 7, 45))).toBe(Date.UTC(2026, 11, 13, 7, 30));
    expect(late.nextOccurrenceAfter(Date.UTC(2026, 11, 6, 7, 0))).toBe(Date.UTC(2026, 11, 6, 7, 30));
    const far = weekly.occurrenceAfter(Date.UTC(2028, 5, 1))!;
    expect(far.weekday()).toBe(6);
  });

  it('⭐ DST both ways: the show stays at 10:00 in Los Angeles', () => {
    // Spring forward 2027-03-14: Sat 03-13 is PST (UTC−8), Sat 03-20 is PDT (UTC−7).
    expect(weekly.nextOccurrenceAfter(Date.UTC(2027, 2, 13, 18, 0, 1))).toBe(Date.UTC(2027, 2, 20, 17, 0));
    // Fall back 2027-11-07: Sat 11-06 is PDT, Sat 11-13 is PST.
    expect(weekly.nextOccurrenceAfter(Date.UTC(2027, 10, 6, 17, 0, 1))).toBe(Date.UTC(2027, 10, 13, 18, 0));
  });

  it('in words, in the host\'s zone', () => {
    expect(weekly.wallInWords()).toBe('Saturdays at 10:00 America/Los_Angeles, from 2026-12-05');
    expect(wall({ on: '2026-12-05', every: 'week' }).wallInWords()).toBe('Saturdays, from 2026-12-05');
    expect(wall({ on: '2026-12-05', at: '10:00', zone: LA }).wallInWords()).toBe('2026-12-05 10:00 America/Los_Angeles');
  });
});

describe('Agenda — adding, removing, the coming occurrences', () => {
  const words = (date: string, rest: string, extra: Record<string, unknown> = {}) => ({
    date,
    words: rest,
    source: 'calendar',
    ...extra,
  });

  it('splits a leading time off the label, normalizes it, stamps the wall clock', () => {
    const { entry } = new Agenda([]).adding(words('2026-12-05', '9:05 The show', { zone: LA, every: 'week' }), 42);
    expect(entry.toData()).toMatchObject({
      label: 'The show',
      clock: 'wall',
      on: '2026-12-05',
      at: '09:05',
      zone: LA,
      every: 'week',
      addedAtS: 42,
    });
    expect(entry.getId()).toMatch(/^[1-9A-HJ-NP-Za-km-z]{8}$/);
  });

  it('refuses by its rows, thrown', () => {
    const reason = (w: ReturnType<typeof words>): string => {
      try {
        new Agenda([]).adding(w, 0);
        return 'none';
      } catch (err) {
        return (err as Refusal).reason;
      }
    };
    expect(reason(words('', 'x'))).toBe('calendar-needs-date');
    expect(reason(words('2026-02-30', 'x'))).toBe('bad-date');
    expect(reason(words('2026-12-05', '10:00 x'))).toBe('time-needs-zone');
    expect(reason(words('2026-12-05', '10:00', { zone: LA }))).toBe('calendar-needs-label');
    expect(reason(words('2026-12-05', '24:00 x', { zone: LA }))).toBe('bad-time');
  });

  it('removes by id, refusing one it does not have', () => {
    const { agenda, entry } = new Agenda([]).adding(words('2026-12-05', 'x'), 0);
    expect(agenda.without(entry.getId()).getEntries()).toEqual([]);
    expect(() => agenda.without('nope')).toThrow(Refusal);
  });

  it('⭐ upcoming: one occurrence per entry, soonest first, game entries left out', () => {
    const agenda = new Agenda([
      { id: 'g', label: 'Stitches', source: 'medicine', addedAtS: 0, whenGameS: 10 },
      { id: 'a', label: 'Later', source: 'c', addedAtS: 0, clock: 'wall', on: '2026-12-20' },
      { id: 'b', label: 'Weekly', source: 'c', addedAtS: 0, clock: 'wall', on: '2026-11-07', at: '10:00', zone: LA, every: 'week' },
      { id: 'c', label: 'Past', source: 'c', addedAtS: 0, clock: 'wall', on: '2026-11-01' },
    ]);
    const now = Date.UTC(2026, 11, 3);
    expect(agenda.upcoming(now).map((o) => o.label)).toEqual(['Weekly', 'Later']);
    expect(agenda.upcoming(now)[0]).toEqual({
      id: 'b',
      label: 'Weekly',
      on: '2026-12-05',
      atMs: Date.UTC(2026, 11, 5, 18, 0),
      startMs: Date.UTC(2026, 11, 5, 18, 0),
    });
    expect(agenda.nextOccurrenceAfter(now)).toBe(Date.UTC(2026, 11, 5, 18, 0));
    expect(new Agenda([]).nextOccurrenceAfter(now)).toBeNull();
  });

  it('⭐ a calendar is bounded: a label, and how many entries', () => {
    expect(() => new Agenda([]).adding(words('2026-12-05', 'x'.repeat(501)), 0)).toThrow('kept-too-long');
    const full = new Agenda(Array.from({ length: 500 }, (_, i) => ({ id: `e${i}`, label: 'x', source: 'm', addedAtS: 0, whenGameS: i })));
    expect(() => full.adding(words('2026-12-05', 'one more'), 0)).toThrow('kept-full');
    expect(full.without('e0').adding(words('2026-12-05', 'one more'), 0).agenda.getEntries()).toHaveLength(500);
  });

  it('applying one change: add or remove, the same rule for every holder', () => {
    const added = new Agenda([]).applying({ kind: 'add', words: words('2026-12-05', 'x') }, 0);
    expect(added.getEntries()).toHaveLength(1);
    const id = added.getEntries()[0]!.getId();
    expect(added.applying({ kind: 'remove', id }, 0).getEntries()).toEqual([]);
    expect(() => added.applying({ kind: 'remove', id: 'nope' }, 0)).toThrow(Refusal);
  });

  it('reading order: game entries overdue first, then wall entries by next occurrence, the past last', () => {
    const agenda = new Agenda([
      { id: 'g2', label: 'Later stitches', source: 'm', addedAtS: 0, whenGameS: 900 },
      { id: 'w-past', label: 'Past', source: 'c', addedAtS: 0, clock: 'wall', on: '2026-11-01' },
      { id: 'g1', label: 'Overdue', source: 'm', addedAtS: 0, whenGameS: 10 },
      { id: 'w2', label: 'Later', source: 'c', addedAtS: 0, clock: 'wall', on: '2026-12-20' },
      { id: 'w1', label: 'Sooner', source: 'c', addedAtS: 0, clock: 'wall', on: '2026-12-10' },
    ]);
    const order = agenda.inReadingOrder(Date.UTC(2026, 11, 3), 100).map((e) => e.getId());
    expect(order).toEqual(['g1', 'g2', 'w1', 'w2', 'w-past']);
  });
});
