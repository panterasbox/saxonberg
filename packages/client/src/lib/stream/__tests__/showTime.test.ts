/**
 * showTime — one instant in the visitor's own zone, labelled
 * (front-page-sources D20); a civil date unshifted.
 */

import { describe, it, expect } from "vitest";
import { formatShowTime, formatCivilDate, formatNoticeDate } from "../showTime";

describe("formatShowTime", () => {
  const show = Date.UTC(2026, 11, 5, 18, 0); // Sat 10:00 PST

  it("reads the instant in the given zone, labelled", () => {
    expect(formatShowTime(show, "America/Los_Angeles")).toBe("Sat, Dec 5 · 10 a.m. PST");
    expect(formatShowTime(show, "America/New_York")).toBe("Sat, Dec 5 · 1 p.m. EST");
    expect(formatShowTime(show + 30 * 60_000, "UTC")).toBe("Sat, Dec 5 · 6:30 p.m. UTC");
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
