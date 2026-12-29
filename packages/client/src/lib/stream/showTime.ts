/**
 * showTime — a wall-clock moment in the VISITOR's words (front-page-sources
 * D20): *the server decides, the client formats.*
 *
 * The server sends an instant (`ProgramListing.nextShowAt`, an event's
 * `atMs`) or a civil date (a date-only event); this formats it in the
 * browser's own time zone, labelled (*Sat, Jan 2, 10 a.m. PST*). The sign-in
 * panel's next broadcast and Coming up call the SAME function on the same
 * value, so they can never disagree. `timeZone` is for tests; the page passes none.
 */

import type { WhenForm } from "@saxonberg/types";

/**
 * An instant split as the front page prints it, in the reader's zone: the
 * `day` (`Sat, Jan 2` — Coming up's date column) and the `clock`
 * (`10 a.m. PST` — after the event's words).
 */
export function showTimeParts(ms: number, timeZone?: string): { day: string; clock: string } {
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
  const hour = minute === "00" ? part("hour") : `${part("hour")}:${minute}`;
  const period = part("dayPeriod").toLowerCase() === "pm" ? "p.m." : "a.m.";
  return {
    day: `${part("weekday")}, ${part("month")} ${part("day")}`,
    clock: `${hour} ${period} ${part("timeZoneName")}`,
  };
}

/** An instant as `Sat, Jan 2, 10 a.m. PST` in the reader's zone (the sign-in panel's next broadcast). */
export function formatShowTime(ms: number, timeZone?: string): string {
  const { day, clock } = showTimeParts(ms, timeZone);
  return `${day}, ${clock}`;
}

/**
 * ⭐ A real instant in an MML `<when>`'s form (front-page D4), in the reader's
 * own zone: `civic` — `Tue Jan 12, 6:00 PM` (the floor's deadlines);
 * `entry` — `Tue 2027-01-12 18:00 America/Los_Angeles` (a calendar line);
 * `clock` — `18:00` (a line of the log).
 * The server's twin is `Mml.whenWords`; the two must agree word for word
 * when given the same zone. `timeZone` is for tests; the page passes none.
 */
export function formatWhen(ms: number, form: WhenForm, timeZone?: string): string {
  const zone = timeZone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "short",
    year: "numeric",
    month: form === "civic" ? "short" : "2-digit",
    day: form === "civic" ? "numeric" : "2-digit",
    hour: form === "civic" ? "numeric" : "2-digit",
    minute: "2-digit",
    ...(form === "civic" ? { hour12: true } : { hourCycle: "h23" as const }),
  }).formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? "";
  if (form === "clock") return `${part("hour")}:${part("minute")}`;
  if (form === "civic") {
    return `${part("weekday")} ${part("month")} ${part("day")}, ${part("hour")}:${part("minute")} ${part("dayPeriod").toUpperCase()}`;
  }
  return `${part("weekday")} ${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")} ${zone}`;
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
