/**
 * ⭐⭐ On the SHIPPED rows. Hunger and thirst both say `progression.law: stage`, and the
 * body's own progress wrote its milliseconds into the seconds the lethal clock was
 * counting: three weeks without food came to half an hour. `Metabolic.cascade.test.ts`
 * stands blank rows, which have no law, so it never saw it.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Creature } from "../../creature/Creature";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { installCorpseMintStub } from "../../mortality/__tests__/corpse-mint-test-helpers";
import { TemplatePaths } from "../../paths";
import { standShippedConditions } from "../../vitals/__tests__/conditions";

const STARVATION = TemplatePaths.metabolismStarvation;
const Q = (n: number) => Quantity.of(n, "%");
let clockS = 0;

/** A body in cool air: in the default 310 K one that cannot drink dies of the heat first (#317). */
function coolBody(): Creature {
  const c = makeStuff(() => new Creature());
  c.setEffectiveAmbientK(300);
  return c;
}

describe("the hunger and thirst clocks, on the shipped rows", () => {
  const DAY = 24 * 3600;
  beforeEach(async () => {
    installV1QuantityMarshallers();
    await standShippedConditions();
    installCorpseMintStub();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  /** `seconds` with nothing in the one, and the other kept full; both clocks of the body read as they go. */
  function without(what: "satiation" | "hydration", seconds: number, c = coolBody()): Creature {
    const other = what === "satiation" ? "hydration" : "satiation";
    c.adjustReserve(what, Q(-100));
    c.getReserve("endurance");
    for (let left = seconds; left > 0; left -= 3000) {
      c.adjustReserve(other, Q(100));
      clockS += Math.min(3000, left);
      c.getReserve("endurance");
      c.getConditions();
    }
    return c;
  }
  const stageOf = (c: Creature, path: string): number =>
    c.getConditions().flatMap((x) => (x.kind === "affliction" && x.templatePath === path ? [x.stage] : []))[0] ?? -1;

  it("two game days without food is hungry and alive; just past twenty-one is dying of it", () => {
    const c = without("satiation", 2 * DAY);
    expect(c.isDying()).toBe(false);
    // …and it still gets worse by the row's own hour.
    expect(stageOf(c, STARVATION)).toBeGreaterThanOrEqual(40);
    without("satiation", 18.5 * DAY, c);
    expect(c.isDying()).toBe(false);
    without("satiation", 0.55 * DAY, c);
    expect([c.isDying(), c.getDyingCause()]).toEqual([true, "starvation"]);
  });

  it("two game hours without water is thirsty and alive; just past sixty-one is dying of it", () => {
    const c = without("hydration", 2 * 3600);
    expect(c.isDying()).toBe(false);
    expect(stageOf(c, TemplatePaths.metabolismDehydration)).toBeGreaterThanOrEqual(2);
    without("hydration", 57 * 3600, c);
    expect(c.isDying()).toBe(false);
    without("hydration", 2.8 * 3600, c);
    expect([c.isDying(), c.getDyingCause()]).toEqual([true, "dehydration"]);
  });

  it("⭐ a body saved by the old clock is not dying of what it never went without", () => {
    const c = coolBody();
    c.afflict({ kind: "affliction", templatePath: STARVATION, stage: 7, elapsed: 21 * DAY * 1000 });
    without("satiation", 6000, c);
    expect(c.isDying()).toBe(false);
  });
});
