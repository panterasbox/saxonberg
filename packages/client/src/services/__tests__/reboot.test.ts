/**
 * The build and the reboot, as the client words them (live-ops W4).
 */

import { describe, expect, it } from "vitest";
import type { BuildState } from "@saxonberg/types";
import {
  TAKING_LONGER_LINE,
  backLine,
  countdownLabel,
  isTakingLonger,
  newerClient,
  rebootLine,
  versionTip,
} from "../reboot";

const MIN = 60_000;
const BUILD = { sha: "4c758d6aa11", at: "2026-12-19T18:02:00-08:00", version: "2026.51 · alpha", name: "" };

function state(over: Partial<BuildState> = {}): BuildState {
  return { build: BUILD, reboot: null, rebooting: null, ...over };
}

describe("the reboot line (D16)", () => {
  const since = 1_000_000;

  it("gives the estimate left, rounded up, never below a minute", () => {
    const s = state({ rebooting: { since, estimateMs: 4 * MIN } });
    expect(rebootLine(s, since)).toBe("Rebooting — back in about 4 minutes");
    expect(rebootLine(s, since + 3.5 * MIN)).toBe("Rebooting — back in about 1 minute");
    // Past the estimate but inside twice it: still about a minute, never 0.
    expect(rebootLine(s, since + 6 * MIN)).toBe("Rebooting — back in about 1 minute");
  });

  it("⭐ past twice the estimate it is taking longer than usual, with no estimate", () => {
    const s = state({ rebooting: { since, estimateMs: 4 * MIN } });
    expect(isTakingLonger(s, since + 8 * MIN)).toBe(false);
    expect(isTakingLonger(s, since + 8 * MIN + 1)).toBe(true);
    expect(rebootLine(s, since + 9 * MIN)).toBe(TAKING_LONGER_LINE);
    expect(TAKING_LONGER_LINE).toBe("Saxonberg is taking longer than usual to come back.");
  });

  it("with no measured reboot it states no estimate — and is never 'taking longer'", () => {
    const s = state({ rebooting: { since, estimateMs: null } });
    expect(rebootLine(s, since + 60 * MIN)).toBe("Rebooting");
    expect(isTakingLonger(s, since + 60 * MIN)).toBe(false);
  });
});

describe("the countdown spot", () => {
  it("reads 'Reboot in N min', rounded up", () => {
    const at = 10 * MIN;
    const s = state({ reboot: { at, reason: "the floor opens" } });
    expect(countdownLabel(s, 0)).toBe("Reboot in 10 min");
    expect(countdownLabel(s, 5.5 * MIN)).toBe("Reboot in 5 min");
    expect(countdownLabel(s, at - 1000)).toBe("Reboot in 1 min");
  });

  it("is absent with no reboot, and once the world is rebooting", () => {
    expect(countdownLabel(state(), 0)).toBeNull();
    expect(countdownLabel(null, 0)).toBeNull();
    expect(
      countdownLabel(state({ reboot: { at: 0, reason: "" }, rebooting: { since: 0, estimateMs: null } }), 0),
    ).toBeNull();
  });
});

describe("the version's words", () => {
  it("the tooltip names the build and its day in Pacific time", () => {
    expect(versionTip(BUILD)).toBe("Saxonberg 2026.51 · alpha — build 4c758d6, 19 Dec.");
  });

  it("⭐ the version line is the game's name when the deployment names one", () => {
    expect(versionTip({ ...BUILD, name: "Pantera's Box" })).toBe("Pantera's Box 2026.51 · alpha — build 4c758d6, 19 Dec.");
  });

  it("the world-is-back line carries the version when there is one", () => {
    expect(backLine(state())).toBe("The world is back. Saxonberg 2026.51 · alpha.");
    expect(backLine(state({ build: null }))).toBe("The world is back.");
  });
});

describe("a newer client", () => {
  it("is the served build only when it differs from the bundle's own", () => {
    expect(newerClient(state({ client: "bbb" }), "aaa")).toBe("bbb");
    expect(newerClient(state({ client: "aaa" }), "aaa")).toBeNull();
  });

  it("⚠ is never claimed when either side cannot name its build", () => {
    expect(newerClient(state({ client: "bbb" }), undefined)).toBeNull();
    expect(newerClient(state(), "aaa")).toBeNull();
    expect(newerClient(null, "aaa")).toBeNull();
  });
});
