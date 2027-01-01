/**
 * ⭐ A made body runs on no food (sanitation W10b): a body on a machine's
 * lifecycle (`powered`, as Stew's row states) — the constructed people,
 * Stew among them — neither starve nor thirst nor
 * shiver, however long they work in however cold a room, while their
 * recovery still runs. A person over the same hours eats into both.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Creature } from "../../creature/Creature";
import type Species from "../../species/Species";
import Person from "../../../platform/idea/species/Person";
import ConstructedPerson from "../../../platform/idea/species/ConstructedPerson";
import BodyPlan from "../../../platform/idea/species/BodyPlan";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuffAtPath, makeStuff } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { standShippedConditions } from "../../vitals/__tests__/conditions";

let clockS = 0;
const COLD_K = 273;
/** Air a resting body neither shivers nor sweats in (#317). */
const NEUTRAL_AIR_K = 302;
const HOUR = 3600;

const pct = (c: Creature, key: string): number => c.getReserve(key)?.current.rawValue() ?? 0;

function kind(make: () => Species, leaf: string): Species {
  const bp = makeStuffAtPath(() => new BodyPlan(), `/nature/idea/species/BodyPlan/_construct/${leaf}`) as unknown as BodyPlan;
  return makeStuffAtPath(() => {
    const s = make();
    s.setBodyPlan(bp);
    return s;
  }, `/nature/idea/species/_construct/${leaf}`) as unknown as Species;
}

function body(species: Species, airK = COLD_K, state = "alive"): Creature {
  return makeStuff(() => {
    const c = new Creature();
    c.setMass(Quantity.of(95, "kg"));
    c.setSpecies(species);
    c.setLifecycleState(state);
    c.setEffectiveAmbientK(airK);
    return c;
  });
}

/** Game hours in hourly reads, both bodies on the one clock. */
function live(cs: Creature[], hours: number): void {
  for (const c of cs) {
    c.reconcileThermalRegulation();
    c.getReserve("endurance");
  }
  for (let h = 0; h < hours; h++) {
    clockS += HOUR;
    for (const c of cs) c.getReserve("endurance");
  }
}

describe("a made person runs on no food (sanitation W10b)", () => {
  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
  });

  it("six cold hours: the construct's food and water stand, it never shivers, and its breath still comes back", () => {
    const made = body(kind(() => new ConstructedPerson(), "made"), COLD_K, "powered");
    const born = body(kind(() => new Person(), "born"), NEUTRAL_AIR_K);
    for (const c of [made, born]) c.adjustReserve("endurance", Quantity.of(-40, "%"));
    const before = { sat: pct(made, "satiation"), hyd: pct(made, "hydration") };

    live([made, born], 6);

    expect(pct(made, "satiation")).toBe(before.sat);
    expect(pct(made, "hydration")).toBe(before.hyd);
    expect(made.isShivering()).toBe(false);
    expect(made.heatBudget().shiverW).toBe(0);
    expect(pct(made, "endurance")).toBeGreaterThan(60);
    expect(made.isLivingBody()).toBe(true);
    expect(made.isMadeBody()).toBe(true);
    // ⭐ The control: a person over the same hours, even in air that costs
    // it nothing, is hungrier and thirstier — the gate is the kind's, not
    // the clock's.
    expect(pct(born, "satiation")).toBeLessThan(before.sat - 5);
    expect(pct(born, "hydration")).toBeLessThan(before.hyd - 5);
  });
});
