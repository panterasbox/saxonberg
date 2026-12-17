/**
 * StandingWeek — the Standing Act's week (Schedule A.1, standing plan N5): a
 * real-time week opening at a zoned weekday and hour, named by the civil
 * date it opens (`2026-12-19`). Schedule C's weekly caps are counted within
 * one; the week's close (draw, vested pledges) runs at its end.
 *
 * Over `WallTime` (the visitor's clock, never the game's): the week is the
 * show's real Saturday, so a scaled or paused world clock cannot move it.
 *
 * A named value object: built from the law's projected `standing.week.opens`
 * (`{ day, hour, zone }`); immutable, never stored as itself (a line keeps
 * only the week's name). No statics (`lint:lib-statics`).
 */

import { WallTime } from '../time/WallTime';

/** The days a week may open on, Sunday first (`Date.getUTCDay()`'s order). */
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

/** One week: its name (the opening date) and its half-open span `[startMs, endMs)`. */
export interface StandingWeekSpan {
  name: string;
  startMs: number;
  endMs: number;
}

export class StandingWeek {
  private readonly _opening: { day: number; hour: number; zone: string } | null;

  /**
   * From the law's projected `standing.week.opens` — the JSON of `{ day,
   * hour, zone }` — or null. A value that is not a week names none.
   */
  constructor(opens: string | null) {
    this._opening = openingOf(opens);
  }

  /** Does the law name a week? Absent law — nothing counts within one (D4). */
  isDefined(): boolean {
    return this._opening !== null;
  }

  /**
   * The week `nowMs` falls in — the latest opening at or before it, to the
   * next — or null when the law names no week.
   */
  weekOf(nowMs: number): StandingWeekSpan | null {
    const o = this._opening;
    if (o === null) return null;
    const today = new WallTime('1970-01-01', '', o.zone).dateAt(nowMs);
    const date = new WallTime(today, '', o.zone);
    const back = (date.weekday() - o.day + 7) % 7;
    const at = `${String(o.hour).padStart(2, '0')}:00`;
    let opening = date.plusDays(-back).atTime(at);
    if (opening.startMs() > nowMs) opening = opening.plusDays(-7).atTime(at);
    return { name: opening.on, startMs: opening.startMs(), endMs: opening.plusDays(7).atTime(at).startMs() };
  }

  /**
   * The week named `name` (its opening date, `2026-12-19`), or null — no
   * law, a name that is not a date, or a date the week does not open on.
   */
  named(name: string): StandingWeekSpan | null {
    const o = this._opening;
    if (o === null || !/^\d{4}-\d{2}-\d{2}$/.test(name)) return null;
    const opening = new WallTime(name, `${String(o.hour).padStart(2, '0')}:00`, o.zone);
    if (opening.problem() !== null) return null;
    const week = this.weekOf(opening.startMs());
    return week?.name === name ? week : null;
  }

  /**
   * The week a calendar date falls in (`2026-12-22` → the week of
   * 2026-12-19), read at noon in the law's zone — or null: no law, or not a
   * date. The award log's `--week` (standing plan W9).
   */
  containing(date: string): StandingWeekSpan | null {
    const o = this._opening;
    if (o === null || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const noon = new WallTime(date, '12:00', o.zone);
    if (noon.problem() !== null) return null;
    return this.weekOf(noon.startMs());
  }

  /** The week before `week` (the week that ended as it opened), or null. */
  before(week: StandingWeekSpan): StandingWeekSpan | null {
    return this.weekOf(week.startMs - 1);
  }
}

/** The opening a projected value names, or null. */
function openingOf(raw: string | null): { day: number; hour: number; zone: string } | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    // @quiet a value that is not JSON names no week; the law's parse names it at projection
    return null;
  }
  if (v === null || typeof v !== 'object') return null;
  const { day, hour, zone } = v as { day?: unknown; hour?: unknown; zone?: unknown };
  const d = typeof day === 'string' ? DAYS.indexOf(day.toLowerCase() as (typeof DAYS)[number]) : -1;
  if (d < 0 || typeof hour !== 'number' || !Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  if (typeof zone !== 'string' || new WallTime('2000-01-01', '00:00', zone).problem() !== null) return null;
  return { day: d, hour, zone };
}
