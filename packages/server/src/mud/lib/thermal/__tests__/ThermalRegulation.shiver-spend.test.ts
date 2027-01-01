/**
 * #317 (sanitation D30) — a cold, shivering body burns MORE food than a
 * warm one. Shivering is priced in satiation (a basal minute of satiation
 * buys a resting minute's watts) and a read of the body's food brings the
 * heat budget current first, so the spend is there whenever anyone looks;
 * an endotherm's basal burn is slowed by Q10 only below its hypothermic
 * line, never for merely being cold.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Creature } from "../../creature/Creature";
import Species from "../../species/Species";
import Fauna from "../../species/Fauna";
import BodyPlan from "../../../platform/idea/species/BodyPlan";
import { METABOLIC_DEFAULTS } from "../../metabolism/Metabolic";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff, makeStuffAtPath } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { standShippedConditions } from "../../vitals/__tests__/conditions";

let clockS = 0;
const EIGHT_H = 8 * 3600;

/** Exposes the basal multiplier the slices read. */
class Probe extends Creature {
  public multiplier(): number {
    return this.thermalMultiplier();
  }
}

const sat = (c: Creature): number => c.getReserve("satiation")?.current.rawValue() ?? 0;

function body(ambientK: number): Probe {
  return makeStuff(() => {
    const c = new Probe();
    c.setMass(Quantity.of(70, "kg"));
    c.setEffectiveAmbientK(ambientK);
    return c;
  });
}

function ectothermSpecies(): Species {
  const bp = makeStuffAtPath(() => new BodyPlan(), "/nature/idea/species/BodyPlan/_shiver/ecto") as unknown as BodyPlan;
  return makeStuffAtPath(() => {
    const s = new Fauna();
    s.setBodyPlan(bp);
    s.setThermalStrategy("ectotherm");
    return s;
  }, "/nature/idea/species/_shiver/ecto") as unknown as Species;
}

describe("a shivering body burns more food than a warm one (#317)", () => {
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

  /** Seed both clocks, then jump eight game hours and read the food alone. */
  function jumpAndRead(c: Creature): number {
    c.reconcileThermalRegulation();
    c.getReserve("endurance");
    const before = sat(c);
    clockS += EIGHT_H;
    return before - sat(c);
  }

  it("269.5 K for eight hours: satiation falls by at least the shiver's stated price, and more than a warm body's", () => {
    const warm = body(301);
    const cold = body(269.5);
    const budget = cold.heatBudget();
    expect(budget.shiverW).toBeGreaterThan(0);
    // The stated price: a basal minute of satiation per resting minute's watts.
    const pricePerJ = METABOLIC_DEFAULTS.BASAL_SATIATION_PER_MIN / (budget.metabolicW * 60);
    const shiverPrice = budget.shiverW * EIGHT_H * pricePerJ;
    const warmSpent = jumpAndRead(warm);
    const coldSpent = jumpAndRead(cold);
    expect(coldSpent).toBeGreaterThanOrEqual(shiverPrice);
    expect(coldSpent).toBeGreaterThan(warmSpent);
  });

  it("a half-fed body in the cold spends what it has; a warm one, basal", () => {
    const warm = body(301);
    const cold = body(280.5);
    for (const c of [warm, cold]) c.adjustReserve("satiation", Quantity.of(-50, "%"));
    const warmSpent = jumpAndRead(warm);
    const coldSpent = jumpAndRead(cold);
    expect(warmSpent).toBeCloseTo(METABOLIC_DEFAULTS.BASAL_SATIATION_PER_MIN * 480, 0);
    expect(coldSpent).toBeCloseTo(50, 0);
  });

  it("Q10 slows an endotherm only below its hypothermic line, and an ectotherm wherever its core sits", () => {
    const mammal = body(310);
    mammal.setVitalSign("coreTemperature", Quantity.of(306, "K"));
    expect(mammal.multiplier()).toBe(1);
    mammal.setVitalSign("coreTemperature", Quantity.of(296, "K"));
    const line = mammal.getVitalBand("coreTemperature").survivableMin;
    expect(mammal.multiplier()).toBeCloseTo(Math.pow(METABOLIC_DEFAULTS.Q10_COEFFICIENT, (296 - line) / 10), 6);
    expect(mammal.multiplier()).toBeLessThan(1);

    const lizard = makeStuff(() => {
      const c = new Probe();
      c.setSpecies(ectothermSpecies());
      return c;
    });
    lizard.setVitalSign("coreTemperature", Quantity.of(300, "K"));
    expect(lizard.multiplier()).toBeCloseTo(1 / METABOLIC_DEFAULTS.Q10_COEFFICIENT, 6);
  });
});
