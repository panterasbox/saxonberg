/**
 * WallTime — a civil date, optionally a time of day, and the IANA zone that
 * time is told in: a moment on the **visitor's** clock, not the game's
 * (front-page-sources D16).
 *
 * ⭐ Everything else under `lib/time/` is game time — the world clock runs
 * scaled, pauses and jumps, so it cannot be mapped to anyone's wall clock.
 * The show and the Compact's dated events happen in the real week, which is
 * interface tier (`stream.yaml`'s header: *the stream is outside the
 * fiction*). Nothing in the fiction reads a `WallTime`.
 *
 * Two shapes:
 *   - **timed** — `on` + `at` + `zone`: one instant, resolved in that zone
 *     (a time in a spring-forward gap lands after the gap; a time that
 *     happens twice in the fall-back hour is the first of them);
 *   - **date-only** — `on` alone: a civil date, the same date for every
 *     reader. Its key instant is 00:00 UTC of the date, and it has passed
 *     only once the date has ended **everywhere** — the following midnight
 *     at UTC−12 (D18) — so no reader loses today's event because the
 *     server is ahead of them.
 *
 * ⚠ A time with no zone is refused, never assumed (`problem()`). The
 * constructor never throws; the instant reads throw on a value whose
 * `problem()` is not null — asking one is a programming error, because the
 * act that took the words refused them first.
 *
 * A value object: immutable, never stored as itself (its three strings are
 * fields on the calendar entry that carries them — `CalendarEntry`, W8).
 */

/** A refusal this value names — the code of its reason row and its facts. */
export interface WallTimeProblem {
  reason: 'bad-date' | 'bad-time' | 'bad-time-zone' | 'time-needs-zone';
  facts: Readonly<Record<string, string>>;
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** From 00:00 UTC of a date to the moment it has ended everywhere (UTC−12). */
const DATE_ENDS_EVERYWHERE_MS = DAY_MS + 12 * HOUR_MS;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{1,2}):(\d{2})$/;

export class WallTime {
  /** The civil date, `YYYY-MM-DD`, or empty. */
  public readonly on: string;
  /** The time of day, `HH:MM` (24-hour), or empty for a date-only moment. */
  public readonly at: string;
  /** The IANA zone the time is told in, or empty. */
  public readonly zone: string;

  constructor(on: string, at = '', zone = '') {
    this.on = on.trim();
    const time = at.trim();
    const parsed = TIME_RE.exec(time);
    // `9:05` and `09:05` are one time; the stored form is two-digit.
    this.at = parsed ? `${parsed[1]!.padStart(2, '0')}:${parsed[2]}` : time;
    this.zone = zone.trim();
  }

  /** Why these words are not a moment, or `null` when they are one. */
  problem(): WallTimeProblem | null {
    if (this.on.length === 0) return { reason: 'bad-date', facts: { value: '' } };
    if (!this.dateParts()) return { reason: 'bad-date', facts: { value: this.on } };
    if (this.at.length > 0 && !this.timeParts()) {
      return { reason: 'bad-time', facts: { value: this.at } };
    }
    if (this.at.length > 0 && this.zone.length === 0) {
      return { reason: 'time-needs-zone', facts: {} };
    }
    if (this.zone.length > 0 && !this.zoneIsKnown()) {
      return { reason: 'bad-time-zone', facts: { value: this.zone } };
    }
    return null;
  }

  /** Has a time of day (and so one instant), rather than a whole date. */
  isTimed(): boolean {
    return this.at.length > 0;
  }

  /**
   * The key instant, epoch ms: the zoned instant of a timed moment, 00:00
   * UTC of the date for a date-only one. Throws on a moment `problem()`
   * refuses.
   */
  startMs(): number {
    this.assertValid();
    const [y, m, d] = this.dateParts()!;
    if (!this.isTimed()) return Date.UTC(y, m - 1, d);
    const [hh, mm] = this.timeParts()!;
    return zonedInstant(y, m, d, hh, mm, this.zone);
  }

  /**
   * When this moment is over, epoch ms (D18): a timed moment at its
   * instant, a date-only one when the date has ended everywhere.
   */
  endsMs(): number {
    const start = this.startMs();
    return this.isTimed() ? start : start + DATE_ENDS_EVERYWHERE_MS;
  }

  /** Has this moment passed at `nowMs`? A timed one once its instant is behind. */
  hasPassedAt(nowMs: number): boolean {
    return this.isTimed() ? this.startMs() < nowMs : this.endsMs() <= nowMs;
  }

  /** The civil date `nowMs` falls on in this moment's zone (UTC when it has none). */
  dateAt(nowMs: number): string {
    const p = wallParts(nowMs, this.zone || 'UTC');
    return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  }

  /**
   * The calendar month `nowMs` falls in on a wall clock in this moment's
   * zone (UTC when it has none): its period (`YYYY-MM`) and its half-open
   * span `[startMs, endMs)` — from 00:00 on the 1st in that zone to 00:00
   * on the next month's 1st (broadcast D8: the goal's month is the show's
   * own). Throws on a zone `Intl` does not know.
   */
  monthAt(nowMs: number): { period: string; startMs: number; endMs: number } {
    const zone = this.zone || 'UTC';
    const p = wallParts(nowMs, zone);
    const [ny, nm] = p.month === 12 ? [p.year + 1, 1] : [p.year, p.month + 1];
    return {
      period: `${p.year}-${pad(p.month)}`,
      startMs: zonedInstant(p.year, p.month, 1, 0, 0, zone),
      endMs: zonedInstant(ny, nm, 1, 0, 0, zone),
    };
  }

  /** The date as it is said: *Saturday the 2nd of January*. Throws on a bad date. */
  dayInWords(): string {
    const parts = this.dateParts();
    if (!parts) throw new Error(`WallTime: '${this.on}' is not a date`);
    const [y, m, d] = parts;
    const say = (o: Intl.DateTimeFormatOptions): string =>
      new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
    const nth = { zero: 'th', one: 'st', two: 'nd', few: 'rd', many: 'th', other: 'th' }[
      new Intl.PluralRules('en-US', { type: 'ordinal' }).select(d)
    ];
    return `${say({ weekday: 'long' })} the ${d}${nth} of ${say({ month: 'long' })}`;
  }

  /** The day of the week of the date, 0 = Sunday. Throws on a bad date. */
  weekday(): number {
    const parts = this.dateParts();
    if (!parts) throw new Error(`WallTime: '${this.on}' is not a date`);
    const [y, m, d] = parts;
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  }

  /** The date `days` later (or earlier), as a date-only moment in the same zone. */
  plusDays(days: number): WallTime {
    const parts = this.dateParts();
    if (!parts) throw new Error(`WallTime: '${this.on}' is not a date`);
    const [y, m, d] = parts;
    const next = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
    const on = `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
    return new WallTime(on, this.at, this.zone);
  }

  /** The same date at `at` (in the same zone). */
  atTime(at: string): WallTime {
    return new WallTime(this.on, at, this.zone);
  }

  private assertValid(): void {
    const problem = this.problem();
    if (problem) {
      throw new Error(
        `WallTime: ${problem.reason} (${this.on} ${this.at} ${this.zone}) — refuse it before asking its instant`,
      );
    }
  }

  private dateParts(): [number, number, number] | null {
    const match = DATE_RE.exec(this.on);
    if (!match) return null;
    const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const probe = new Date(Date.UTC(y, m - 1, d));
    // A real date round-trips (2026-02-30 does not).
    if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
      return null;
    }
    return [y, m, d];
  }

  private timeParts(): [number, number] | null {
    const match = TIME_RE.exec(this.at);
    if (!match) return null;
    const [hh, mm] = [Number(match[1]), Number(match[2])];
    return hh <= 23 && mm <= 59 ? [hh, mm] : null;
  }

  private zoneIsKnown(): boolean {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: this.zone });
      return true;
    } catch {
      // `Intl` throws RangeError for a zone its ICU does not know: the
      // answer to the question, not a failure to report.
      return false;
    }
  }
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

interface WallParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/** What a wall clock in `zone` reads at the instant `ms`. */
function wallParts(ms: number, zone: string): WallParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(new Date(ms));
  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)?.value ?? NaN);
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
  };
}

/** The zone's offset from UTC at the instant `ms`, in ms (wall − UTC). */
function offsetAt(ms: number, zone: string): number {
  const p = wallParts(ms, zone);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return wall - Math.floor(ms / 60_000) * 60_000;
}

/**
 * The instant a wall clock in `zone` reads `y-m-d hh:mm`. Two candidate
 * offsets — the zone's a day before and a day after — cover any one
 * transition: both valid is the fall-back hour (the earlier wins), neither
 * is the spring-forward gap (the pre-transition offset, which lands after
 * the gap).
 */
function zonedInstant(y: number, m: number, d: number, hh: number, mm: number, zone: string): number {
  const asUtc = Date.UTC(y, m - 1, d, hh, mm);
  const reads = (ms: number): boolean => {
    const p = wallParts(ms, zone);
    return p.year === y && p.month === m && p.day === d && p.hour === hh && p.minute === mm;
  };
  const before = asUtc - offsetAt(asUtc - DAY_MS, zone);
  const after = asUtc - offsetAt(asUtc + DAY_MS, zone);
  const valid = [before, after].filter(reads);
  if (valid.length > 0) return Math.min(...valid);
  return before;
}
