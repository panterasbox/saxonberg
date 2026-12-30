/**
 * showTime — one instant in the visitor's own zone, labelled
 * (front-page-sources D20); a civil date unshifted.
 */

import { describe, it, expect } from "vitest";
import { formatShowTime, formatCivilDate, formatNoticeDate, formatWhen } from "../showTime";

describe("formatShowTime", () => {
  const show = Date.UTC(2026, 11, 5, 18, 0); // Sat 10:00 PST

  it("reads the instant in the given zone, labelled", () => {
    expect(formatShowTime(show, "America/Los_Angeles")).toBe("Sat, Dec 5, 10 a.m. PST");
    expect(formatShowTime(show, "America/New_York")).toBe("Sat, Dec 5, 1 p.m. EST");
    expect(formatShowTime(show + 30 * 60_000, "UTC")).toBe("Sat, Dec 5, 6:30 p.m. UTC");
  });
});

describe("formatCivilDate", () => {
  it("prints the date itself, whatever the reader's zone", () => {
    expect(formatCivilDate("2026-12-05")).toBe("Sat, Dec 5");
  });
});

describe("formatNoticeDate (D14b)", () => {
  const now = Date.UTC(2026, 10, 28, 12, 0);

  it("a publish instant in the reader's own zone, plain words", () => {
    const at = Date.UTC(2026, 10, 29, 3, 0); // the 29th in UTC, still the 28th in Los Angeles
    expect(formatNoticeDate(at, "UTC", now)).toBe("Nov 29");
    expect(formatNoticeDate(at, "America/Los_Angeles", now)).toBe("Nov 28");
  });

  it("names the year only when it is not this one", () => {
    expect(formatNoticeDate(Date.UTC(2025, 2, 4, 12), "UTC", now)).toBe("Mar 4, 2025");
  });
});

describe("formatWhen — a <when>'s instant in the reader's zone (front-page D4)", () => {
  const close = Date.UTC(2027, 0, 13, 2, 0); // Tue 2027-01-12 18:00 PST

  it("civic: the floor's form, the same words the server writes for Pacific", () => {
    expect(formatWhen(close, "civic", "America/Los_Angeles")).toBe("Tue Jan 12, 6:00 PM");
    expect(formatWhen(close, "civic", "America/New_York")).toBe("Tue Jan 12, 9:00 PM");
    expect(formatWhen(close, "civic", "Europe/Berlin")).toBe("Wed Jan 13, 3:00 AM");
  });

  it("entry: the calendar's form, the reader's zone named", () => {
    expect(formatWhen(close, "entry", "America/Los_Angeles")).toBe("Tue 2027-01-12 18:00 America/Los_Angeles");
    expect(formatWhen(close, "entry", "UTC")).toBe("Wed 2027-01-13 02:00 UTC");
  });

  it("clock: the log's form, the time alone", () => {
    expect(formatWhen(close, "clock", "America/Los_Angeles")).toBe("18:00");
    expect(formatWhen(close, "clock", "UTC")).toBe("02:00");
  });
});
