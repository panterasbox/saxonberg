/**
 * showTime — a wall-clock moment in the VISITOR's words (front-page-sources
 * D20): *the server decides, the client formats.*
 *
 * The server sends an instant (`ProgramListing.nextShowAt`, an event's
 * `atMs`) or a civil date (a date-only event); this formats it in the
 * browser's own time zone, labelled (*Sat, Jan 2 · 10 a.m. PST*). The show
 * tile and the calendar call the SAME function on the same value, so they
 * can never disagree. `timeZone` is for tests; the page passes none.
 */

/** An instant as `Sat, Jan 2 · 10 a.m. PST` in the reader's zone. */
export function formatShowTime(ms: number, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    ...(timeZone ? { timeZone } : {}),
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? "";
  const minute = part("minute");
  const clock = minute === "00" ? part("hour") : `${part("hour")}:${minute}`;
  const period = part("dayPeriod").toLowerCase() === "pm" ? "p.m." : "a.m.";
  return `${part("weekday")}, ${part("month")} ${part("day")} · ${clock} ${period} ${part("timeZoneName")}`;
}

/** A civil date (`YYYY-MM-DD`) as `Sat, Jan 2` — the same date for every reader, unshifted. */
export function formatCivilDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)));
}

/**
 * ⭐ When a notice was published, as `Nov 28` in the reader's zone — with
 * the year only when it is not this year's (`Nov 28, 2025`)
 * (front-page-sources D14b). The front page and its archive are outside
 * the fiction, so a release's date there is its wall-clock instant, never
 * the game calendar. `nowMs` is for tests.
 */
export function formatNoticeDate(ms: number, timeZone?: string, nowMs: number = Date.now()): string {
  const zone = timeZone ? { timeZone } : {};
  const year = (at: number): string =>
    new Intl.DateTimeFormat("en-US", { ...zone, year: "numeric" }).format(new Date(at));
  return new Intl.DateTimeFormat("en-US", {
    ...zone,
    month: "short",
    day: "numeric",
    ...(year(ms) === year(nowMs) ? {} : { year: "numeric" }),
  }).format(new Date(ms));
}
