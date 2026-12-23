/**
 * `lint:soak-drives` seen to FAIL on !822's shape — span steps, a drive named
 * and never written — and to pass a written drive, a section that is `None`,
 * and a stated waiver (#284).
 */

import { describe, expect, it } from "vitest";
import { collectLiveFindings, judgeDoc, MISSING_SOAK_DRIVES_CEILING, soakSection } from "../check-soak-drives";

const doc = (soak: string): string => `# X\n\n### Blocking drive\n\n1. a step\n\n### Soak drive\n\n${soak}\n\n## Acceptance criteria\n\n- y\n`;
const files = new Set(["capital-flows.soak.dirty.wire.test.ts", "river-a.soak.dirty.wire.test.ts"]);

describe("the classifier", () => {
  it("FINDS a named drive that was never written (capital-month's shape)", () => {
    const f = judgeDoc("capital-faucet-requirements.md", doc("1. `span · player` — a month. File: `capital-month.soak.dirty.wire.test.ts`."), files);
    expect(f?.why).toMatch(/capital-month\.soak\.dirty\.wire\.test\.ts, which does not exist/);
  });

  it("FINDS span steps with no file named and none by the feature's name", () => {
    expect(judgeDoc("locks-requirements.md", doc("1. `span · player` — a padlock seizes."), files)).not.toBeNull();
  });

  it("passes a written drive, by name or by the feature's name; None; a Waiver; no section", () => {
    expect(judgeDoc("x-requirements.md", doc("`capital-flows.soak.dirty.wire.test.ts`"), files)).toBeNull();
    expect(judgeDoc("river-requirements.md", doc("1. `span` — the river."), files)).toBeNull();
    expect(judgeDoc("x-requirements.md", doc("None — no step needs the clock."), files)).toBeNull();
    expect(judgeDoc("x-requirements.md", doc("1. `span` — a season.\n\nWaiver: the season is staged in the blocking drive."), files)).toBeNull();
    expect(judgeDoc("x-requirements.md", "# X\n\n## Acceptance\n", files)).toBeNull();
  });

  it("reads only its own section", () => {
    expect(soakSection(doc("None."))).toBe("None.");
  });
});

describe("⭐ the live tree", () => {
  it("holds at or below the ceiling", () => {
    expect(collectLiveFindings().length).toBeLessThanOrEqual(MISSING_SOAK_DRIVES_CEILING);
  });
});
