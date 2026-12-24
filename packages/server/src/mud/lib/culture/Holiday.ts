/**
 * Holiday — a day on the game calendar a culture keeps (First Cut, 1
 * Ingot): an entry on its culture's row, read by `Culture`.
 *
 * ⭐ Everyone sees every culture's holidays (culture-slate ruling 15):
 * knowing one confers and measures nothing. The label names the people
 * (*First Cut (Ninefold Hold)*), so a calendar line never needs to know
 * whose it is.
 *
 * ⭐ The arithmetic counts GAME days (G13): the holiday falls on its
 * month-day every game year, so *in 17 days* is seventeen turns of the
 * game's day, whatever the real clock says. It reads any `Calendar`; the
 * world's is `DefaultCalendar`, which the constructor checks the month and
 * the day against — a holiday on a month the calendar lacks is refused at
 * install, not discovered on the day.
 */

import { Quantity } from '../quantity';
import type { Calendar } from '../time/Calendar';
import { DefaultCalendar } from '../time/DefaultCalendar';

/** When a holiday next falls: the start of that game day, and how many game days off. */
export interface HolidayFalls {
  /** Game seconds at the start of the day it falls on. */
  atS: number;
  /** Game days from today (1 = tomorrow; never 0 — today is {@link Holiday.isOn}). */
  inDays: number;
}

export class Holiday {
  public readonly name: string;
  /** The month's name on the game calendar (`Ingot`). */
  public readonly month: string;
  /** The day of that month, from 1. */
  public readonly day: number;
  /** The culture claim it expresses (`ethos.traditional`). */
  public readonly expresses: string | null;
  /** The culture that keeps it: its path and its name. */
  public readonly culturePath: string;
  public readonly cultureName: string;

  constructor(data: unknown, culturePath: string, cultureName: string) {
    const bad = (why: string): never => {
      throw new Error(`culture '${culturePath}': holiday ${why}`);
    };
    if (!data || typeof data !== 'object' || Array.isArray(data)) bad('must be { name, month, day }');
    const d = data as Record<string, unknown>;
    if (typeof d.name !== 'string' || d.name.trim() === '') bad("needs a 'name'");
    this.name = String(d.name).trim();
    if (typeof d.month !== 'string' || d.month.trim() === '') bad(`'${this.name}' needs a 'month'`);
    this.month = String(d.month).trim();
    if (typeof d.day !== 'number' || !Number.isInteger(d.day) || d.day < 1) bad(`'${this.name}' needs a 'day' from 1`);
    this.day = d.day as number;
    const cal = DefaultCalendar.singleton();
    // The month is the calendar's own word, as it prints it (`Ingot`).
    const m = cal.monthNames.indexOf(this.month);
    if (m < 0) bad(`'${this.name}' names a month the calendar lacks ('${this.month}'; ${cal.monthNames.join(', ')})`);
    if (this.day > (cal.daysPerMonth[m] ?? 0)) bad(`'${this.name}' falls on day ${this.day}, past the end of ${this.month}`);
    if (d.expresses !== undefined && (typeof d.expresses !== 'string' || d.expresses === '')) {
      bad(`'${this.name}' expresses must name a claim`);
    }
    this.expresses = typeof d.expresses === 'string' ? d.expresses : null;
    this.culturePath = culturePath;
    this.cultureName = cultureName;
  }

  /**
   * Where it falls in `calendar`'s year, counted from 0 — the index the
   * catalogue keys its holidays by. `null` when that calendar has no such
   * month or day.
   */
  public dayOfYear(calendar: Calendar): number | null {
    const m = calendar.monthNames.indexOf(this.month);
    if (m < 0 || this.day > (calendar.daysPerMonth[m] ?? 0)) return null;
    let doy = this.day - 1;
    for (let i = 0; i < m; i++) doy += calendar.daysPerMonth[i] ?? 0;
    return doy;
  }

  /** Is the game day at `nowS` this holiday? */
  public isOn(nowS: number, calendar: Calendar): boolean {
    const d = calendar.decompose(Quantity.of(nowS, 's'));
    return d.month - 1 === calendar.monthNames.indexOf(this.month) && d.day === this.day;
  }

  /**
   * ⭐ When it next falls AFTER the game day at `nowS` — tomorrow at the
   * earliest, a year on when today is the day (G13: game days; a year wraps
   * into the next). `null` when `calendar` has no such month or day.
   */
  public nextAfter(nowS: number, calendar: Calendar): HolidayFalls | null {
    const doy = this.dayOfYear(calendar);
    if (doy === null) return null;
    const year = calendar.daysPerMonth.reduce((a, b) => a + b, 0);
    const d = calendar.decompose(Quantity.of(nowS, 's'));
    const today = calendar.compose({ ...d, hour: 0, minute: 0, second: 0 }).rawValue();
    const todayDoy = (d.day - 1) + calendar.daysPerMonth.slice(0, d.month - 1).reduce((a, b) => a + b, 0);
    const inDays = ((doy - todayDoy + year - 1) % year) + 1;
    return { atS: today + inDays * calendar.hoursPerDay * 3600, inDays };
  }

  /** How the calendar names it: *First Cut (Ninefold Hold)*. */
  public label(): string {
    return `${this.name} (${this.cultureName})`;
  }
}
