/**
 * Holiday — the game calendar arithmetic (culture-language D6, G13): game
 * days, the day itself, the year's wrap, the last day of a month, tomorrow.
 */
import { describe, it, expect } from 'vitest';
import { Holiday } from '../Holiday';
import { DefaultCalendar } from '../../time/DefaultCalendar';

const cal = DefaultCalendar.singleton();
const DAY = 86_400;

/** Game seconds at `hh:mm` on `day month` of `year`. */
function at(day: number, month: string, year = 3, hh = 9, mm = 12): number {
  return cal.parseDate(`${day} ${month} ${year} ${hh}:${String(mm).padStart(2, '0')}`).rawValue();
}

const firstCut = new Holiday(
  { name: 'First Cut', month: 'Ingot', day: 1, expresses: 'ethos.traditional' },
  '/culture/ninefold-hold/cultures/ninefold-hold',
  'Ninefold Hold',
);

describe('Holiday', () => {
  it('names itself with its people', () => {
    expect(firstCut.label()).toBe('First Cut (Ninefold Hold)');
  });

  it('is 17 game days off from 09:12 on the 14th of Brendarn (the transcript)', () => {
    const now = at(14, 'Brendarn');
    expect(firstCut.isOn(now, cal)).toBe(false);
    const falls = firstCut.nextAfter(now, cal)!;
    expect(falls.inDays).toBe(17);
    expect(falls.atS).toBe(at(1, 'Ingot', 3, 0, 0));
  });

  it('is on the day itself, all day, and next falls a year on', () => {
    expect(firstCut.isOn(at(1, 'Ingot', 3, 0, 0), cal)).toBe(true);
    expect(firstCut.isOn(at(1, 'Ingot', 3, 23, 59), cal)).toBe(true);
    expect(firstCut.isOn(at(2, 'Ingot', 3, 0, 0), cal)).toBe(false);
    expect(firstCut.nextAfter(at(1, 'Ingot'), cal)!.inDays).toBe(360);
  });

  it('is 1 day off the day before', () => {
    expect(firstCut.nextAfter(at(30, 'Brendarn', 3, 23, 59), cal)!.inDays).toBe(1);
  });

  it('wraps the year: from the 2nd of Ingot it falls next year', () => {
    const falls = firstCut.nextAfter(at(2, 'Ingot', 3), cal)!;
    expect(falls.inDays).toBe(359);
    expect(falls.atS).toBe(at(1, 'Ingot', 4, 0, 0));
    const newYear = new Holiday({ name: 'Turning', month: 'Arienle', day: 1 }, '/culture/x/cultures/x', 'X');
    expect(newYear.nextAfter(at(30, 'Blayhrr', 3), cal)!.inDays).toBe(1);
    expect(newYear.nextAfter(at(30, 'Blayhrr', 3), cal)!.atS).toBe(at(1, 'Arienle', 4, 0, 0));
  });

  it('falls on the 30th, the last day of a month', () => {
    const last = new Holiday({ name: 'Last Light', month: 'Rozgayn', day: 30 }, '/culture/x/cultures/x', 'X');
    expect(last.isOn(at(30, 'Rozgayn', 3, 12, 0), cal)).toBe(true);
    expect(last.nextAfter(at(29, 'Rozgayn'), cal)!.inDays).toBe(1);
    expect(last.nextAfter(at(1, 'Rozgayn'), cal)!.inDays).toBe(29);
    expect(last.dayOfYear(cal)).toBe(10 * 30 + 29);
  });

  it('refuses a month the calendar lacks, and a day past the month', () => {
    expect(() => new Holiday({ name: 'Y', month: 'Smarch', day: 1 }, '/c', 'C')).toThrow(/month the calendar lacks/);
    expect(() => new Holiday({ name: 'Y', month: 'Ingot', day: 31 }, '/c', 'C')).toThrow(/past the end of Ingot/);
  });
});
