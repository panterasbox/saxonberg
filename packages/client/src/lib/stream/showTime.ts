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
