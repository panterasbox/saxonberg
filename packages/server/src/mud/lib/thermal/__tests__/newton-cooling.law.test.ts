/**
 * Newton's law of cooling 1.1 — a body's temperature moves toward the
 * temperature of what surrounds it, faster the further apart they are:
 * T(t) = Tₐ + (T₀ − Tₐ)·e^(−t/τ) (standing W8, a clause test). What the
 * world does: a hot pint left on the bar reads, after a while, exactly the
 * closed form — warmer than the room, cooler than it was, and a cold one
 * rises the same way. Bound on `ThermalMixin.getTemperature`, the
 * closed-form step read lazily.
 */

import "../../../../test-bootstrap";
import { describe, expect, beforeEach, afterEach } from "vitest";
import Good from "../../stuff/Good";
import Material from "../../material/Material";
import { ThermalMixin } from "../Thermal";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import { makeStuff, makeStuffAtPath } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { Idea } from "../../stuff/Idea";
import { lawTest } from "../../governance/__tests__/law-test";
import { LawClause } from "../../governance/LawBinding";

class Pint extends ThermalMixin(Good) {
  static _mixinName = "LawPint";
}

let clockS = 0;

function pint(stampedK: number, ambientK: number): Pint {
  const water = makeStuffAtPath(() => {
    const m = new Material();
    m.setName("law-test-water");
    m.setSpecificHeat(Quantity.of(4186, "J/(kg·K)"));
    m.setThermalConductivity(Quantity.of(0.6, "W/(m·K)"));
    return m;
  }, `/nature/idea/material/_test/law-water-${stampedK}`) as unknown as Material;
  return makeStuff(() => {
    const t = new Pint();
    t.setMass(Quantity.of(0.5, "kg"));
    t.setMaterial(water);
    t.setStampedTemperatureK(stampedK);
    t.setLastAmbientK(ambientK);
    return t;
  });
}

describe("Newton's law of cooling 1.1", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  lawTest(LawClause.NewtonCooling, "a body moves toward its surroundings' temperature by the closed form", async (play) => {
    const drinker = makeStuff(() => new Idea());
    const hot = pint(350, 295);
    const cold = pint(280, 295);
    const look = (t: Pint): Promise<number> => play.as(drinker, () => t.getTemperature().rawValue());
    expect(await look(hot)).toBeCloseTo(350, 6); // seeds the stamp
    expect(await look(cold)).toBeCloseTo(280, 6);
    const tau = hot.getTau().rawValue();
    expect(tau).toBeGreaterThan(0);

    const dt = 600;
    clockS += dt;
    const k = Math.exp(-dt / tau);
    // Further apart, faster: the hot pint (55 K off) moves further than the cold one (15 K off) in the same time.
    const hotNow = await look(hot);
    const coldNow = await look(cold);
    expect(hotNow).toBeCloseTo(295 + (350 - 295) * k, 4);
    expect(coldNow).toBeCloseTo(295 + (280 - 295) * k, 4);
    expect(350 - hotNow).toBeGreaterThan(coldNow - 280);
  });
});
