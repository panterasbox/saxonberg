/**
 * The age question's arithmetic (front-page D12): with only a year and a
 * month, someone born in this month 13 years ago counts as under 13 until the
 * month ends — 155 / 156 months refused, 157 proceeds — across a year's end
 * too. And an under-13 answer in this browser is final.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { isThirteenOrOlder, monthsSince, rememberAge, rememberedAge } from "../age";

beforeEach(() => window.localStorage.clear());

describe("isThirteenOrOlder", () => {
  const now = new Date(2026, 11, 24); // December 2026

  it("155 and 156 months are under 13; 157 is 13 or older", () => {
    expect(monthsSince(2013, 11, now)).toBe(156);
    expect(isThirteenOrOlder(2014, 0, now)).toBe(false); // 155
    expect(isThirteenOrOlder(2013, 11, now)).toBe(false); // 156 — born this month 13 years ago
    expect(isThirteenOrOlder(2013, 10, now)).toBe(true); // 157 — born last month
  });

  it("across a year's end: January 2027, born January 2014 refused, December 2013 proceeds", () => {
    const jan = new Date(2027, 0, 3);
    expect(isThirteenOrOlder(2014, 0, jan)).toBe(false);
    expect(isThirteenOrOlder(2013, 11, jan)).toBe(true);
  });
});

describe("the browser's memory of the answer", () => {
  it("remembers 13 or older, and under 13 — and an under is never overwritten", () => {
    expect(rememberedAge()).toBeNull();
    rememberAge("ok");
    expect(rememberedAge()).toBe("ok");
    rememberAge("under");
    expect(rememberedAge()).toBe("under");
    rememberAge("ok");
    expect(rememberedAge()).toBe("under");
  });
});
