/**
 * ⭐ idea-rows F1 — a dram chills at its own strength's rate. A forty-per-cent
 * spirit holds the heat of what it is (Cp 3,605 J/kg·K by mass-weighted
 * mixing of ethanol and water), not pure ethanol's 2,400, so a room-warm dram
 * set in ice cools more slowly. This is the game's own Newton cooling
 * (`ThermalMixin`, τ = R·C), driven through the world-clock seam as
 * `Thermal.test.ts` does; the drive's step 5 asserts the number pinned here.
 *
 * Model: the dram alone (60 ml at 948 kg/m³ = 0.05688 kg), its wall a glass
 * (k 1.0 W/m·K, the same in both runs so the heat capacity is the only
 * difference), from 293 K into a 273 K ambient (a glass standing in ice).
 * Its τ is about 61 s (pure ethanol's 2,400 gives 40 s), so the read is taken
 * one minute in: 280.4 K honest, 277.5 K on the placeholder. The drive stages
 * this model; a glass with a body of its own has a longer τ and its own number.
 */
import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Good from "../../stuff/Good";
import Material from "../../material/Material";
import { ThermalMixin } from "../Thermal";
import { Quantity } from "../../quantity";
import { WorldClockApi } from "../../../api/worldclock";
import "../../../platform/idea/registry/WorldClockRegistry";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";

class Dram extends ThermalMixin(Good) {
  static _mixinName = "SpiritDram";
}

let clockS = 0;
let n = 0;

/** A dram of a spirit at `specificHeat`, walled by glass, warm in an icy ambient. */
function dram(specificHeat: number): Dram {
  n += 1;
  const mat = makeStuffAtPath(() => {
    const m = new Material();
    m.setName(`spirit-${n}`);
    m.setSpecificHeat(Quantity.of(specificHeat, "J/(kg·K)"));
    m.setThermalConductivity(Quantity.of(1.0, "W/(m·K)"));
    return m;
  }, `/nature/idea/material/_test/spirit-dram-${n}`) as unknown as Material;
  return makeStuff(() => {
    const t = new Dram();
    t.setMass(Quantity.of(0.05688, "kg"));
    t.setMaterial(mat);
    t.setStampedTemperatureK(293);
    t.setLastAmbientK(273);
    return t;
  });
}

function after(t: Dram, gameSec: number): number {
  t.getTemperature();
  let left = gameSec;
  while (left > 0) {
    const s = Math.min(10, left);
    clockS += s;
    t.getTemperature();
    left -= s;
  }
  return t.getTemperature().rawValue();
}

/** The drive's number: K one minute in, honest Cp (`τ` ≈ 61 s). */
export const DRIVE5_SECONDS = 60;
export const DRIVE5_K = 280.4;
const TOL = 0.3;

describe("idea-rows F1 — a dram chills at its strength's own rate", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it("⭐ a 40% dram in ice reads the pinned temperature, and pure ethanol's placeholder would read colder", () => {
    const honest = after(dram(3605), DRIVE5_SECONDS);
    const placeholder = after(dram(2400), DRIVE5_SECONDS);
    console.info(`F1 drive 5: honest ${honest.toFixed(2)} K, placeholder ${placeholder.toFixed(2)} K`);
    expect(honest).toBeCloseTo(DRIVE5_K, 0);
    expect(Math.abs(honest - DRIVE5_K)).toBeLessThan(TOL);
    // B2: the figure is visible — the placeholder misses by more than the tolerance.
    expect(honest - placeholder).toBeGreaterThan(TOL);
  });
});
