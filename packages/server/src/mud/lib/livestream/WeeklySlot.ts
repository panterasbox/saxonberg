/**
 * WeeklySlot — when a program airs: a day of the week, a time of day and
 * the host's IANA zone (front-page-sources D19). Wall time, never game
 * time: the show happens in the visitor's real week (D16, `WallTime`).
 *
 * ⭐ The next show is DERIVED, never stored: `nextAfter(nowMs, returnsOn)`
 * is the first occurrence at or after now, and not before the *returns
 * on* date (a break) in the slot's own zone. The front page's calendar and
 * the offline tile's words both read that one value, so they cannot
 * disagree.
 *
 * ⚠ The occurrence at exactly `nowMs` is still the next show — the show is
 * starting; one second later it rolls a week.
 *
 * A value object: its stored shape is `{ day, time, zone }` on the program
 * document (`ProgramData.slot`). The constructor takes the day as its
 * number (stored) or its name (`saturday` — the `program schedule` view
 * binds the word as an enum, so naming is the binder's); `problem()` names
 * what is wrong, and the reads throw on a slot it refuses.
 */

import { WallTime } from '../time/WallTime';

/** The stored shape, on the program document. */
export interface WeeklySlotData {
  /** 0 = Sunday … 6 = Saturday. */
  day: number;
  /** `HH:MM`, 24-hour. */
  time: string;
  /** The host's IANA zone. */
  zone: string;
}

/** A refusal this value names — a reason row's code and its facts. */
export interface WeeklySlotProblem {
  reason: 'bad-weekday' | 'bad-time' | 'bad-time-zone' | 'program-slot-incomplete';
  facts: Readonly<Record<string, string>>;
}

/** The days of the week, Sunday first — the `day` arg's enum. */
const DAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

/** How far ahead a next show can be looked for: a break of up to two years. */
const MAX_LOOKAHEAD_DAYS = 2 * 366 + 7;

export class WeeklySlot {
  /** 0–6, or -1 when the typed day names none. */
  private readonly day: number;
  private readonly typedDay: string;
  private readonly time: string;
  private readonly zone: string;

  constructor(day: number | string, time: string, zone: string) {
    this.typedDay = String(day).trim();
    this.day = typeof day === 'number' ? (Number.isInteger(day) && day >= 0 && day <= 6 ? day : -1) : dayOf(day);
    // Normalized through `WallTime` (`9:05` → `09:05`).
    this.time = new WallTime('', time).at;
    this.zone = zone.trim();
  }

  /** Why these words are not a slot, or `null` when they are one. */
  problem(): WeeklySlotProblem | null {
    if (this.typedDay.length === 0 || this.time.length === 0 || this.zone.length === 0) {
      return { reason: 'program-slot-incomplete', facts: {} };
    }
    if (this.day < 0) return { reason: 'bad-weekday', facts: { value: this.typedDay } };
    // A known date stands in, so only the time and the zone are judged.
    const probe = new WallTime('2000-01-01', this.time, this.zone).problem();
    if (probe?.reason === 'bad-time' || probe?.reason === 'bad-time-zone') {
      return { reason: probe.reason, facts: probe.facts };
    }
    return null;
  }

  /** The day of the week, 0 = Sunday. */
  getDay(): number {
    return this.day;
  }

  /** The time of day, `HH:MM`. */
  getTime(): string {
    return this.time;
  }

  /** The host's IANA zone. */
  getZone(): string {
    return this.zone;
  }

  /**
   * ⭐ The next show, epoch ms: the first occurrence at or after `nowMs`
   * that falls on or after `returnsOn` (a `YYYY-MM-DD` date in the slot's
   * zone; empty = no break). Throws on a slot `problem()` refuses.
   */
  nextAfter(nowMs: number, returnsOn = ''): number {
    this.assertValid();
    const today = new WallTime(new WallTime('', '', this.zone).dateAt(nowMs), this.time, this.zone);
    const back = returnsOn.trim();
    for (let k = 0; k <= MAX_LOOKAHEAD_DAYS; k++) {
      const date = today.plusDays(k);
      if (date.weekday() !== this.day) continue;
      if (back.length > 0 && date.on < back) continue;
      const at = date.startMs();
      if (at >= nowMs) return at;
    }
    throw new Error(`WeeklySlot: no show within ${MAX_LOOKAHEAD_DAYS} days of ${returnsOn}`);
  }

  /** The slot in words, in the host's zone: `Saturdays at 10:00 America/Los_Angeles`. */
  inWords(): string {
    this.assertValid();
    const name = DAY_NAMES[this.day]!;
    return `${name[0]!.toUpperCase()}${name.slice(1)}s at ${this.time} ${this.zone}`;
  }

  /** The stored shape. */
  toData(): WeeklySlotData {
    this.assertValid();
    return { day: this.day, time: this.time, zone: this.zone };
  }

  private assertValid(): void {
    const problem = this.problem();
    if (problem) throw new Error(`WeeklySlot: ${problem.reason} — refuse it before reading it`);
  }
}

/** A day by its name in the closed vocabulary (the view binds it as an enum). */
function dayOf(name: string): number {
  return (DAY_NAMES as readonly string[]).indexOf(name.trim());
}
