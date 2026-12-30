/**
 * ThermalDose (docs/subsystems/thermal.md § doneness) — the doneness gauge.
 *
 * The three things worth pinning, because each is a place the gauge could
 * be quietly wrong and still look right:
 *
 * 1. **The integral is an integral.** Against a closed form at constant
 *    temperature, and against a brute-force sum along a real Newton
 *    trajectory — a rectangle over the gap would pass the first and fail
 *    the second badly, which is the whole reason the sub-stepping exists.
 * 2. **The bands are ratios against the recipe**, so a sear and a braise
 *    are both `done` at 1.
 * 3. **No far-past guard.** A loaf left in an oven overnight burns. The
 *    thermal model's own guard keeps it stamped hot; this gauge bills it.
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from "vitest";
import { CraftingApi } from "../../../api/crafting";
import { Decay } from "../../Decay";

/** The rate at a steady heat: one second held at it. */
const rateAt = (tempK: number): number => CraftingApi.doseOver(tempK, tempK, 1, 100);
/** What a working at `tempK` for `holdS` asks for. */
const wantedDoseS = (tempK: number, holdS: number): number => holdS * rateAt(tempK);

describe("ThermalDose — the model", () => {
  it("the rate is zero below the floor and a decade per z above the reference", () => {
    expect(rateAt(300)).toBe(0); // below floorK (323)
    expect(rateAt(322)).toBe(0);
    // At the reference the rate is exactly 1 — one second of simmering is
    // one second of dose, which is what "denominated at 373 K" means.
    expect(rateAt(373)).toBeCloseTo(1, 6);
    // One z (33 K) up is ten times faster.
    expect(rateAt(373 + 33)).toBeCloseTo(10, 4);
    expect(rateAt(373 + 66)).toBeCloseTo(100, 2);
    // And one z down is a tenth.
    expect(rateAt(373 - 33)).toBeCloseTo(0.1, 6);
  });

  it("integrating at a CONSTANT temperature matches rate x time exactly", () => {
    // ambient === fromK, so the trajectory is flat and the closed form is
    // trivially rate * elapsed. If the quadrature were wrong this is the
    // first thing it would break.
    const doseS = CraftingApi.doseOver(400, 400, 600, 120);
    expect(doseS).toBeCloseTo(rateAt(400) * 600, 4);
  });

  it("integrating along a WARM-UP matches a brute-force sum, and a rectangle does not", () => {
    const fromK = 293;
    const ambientK = 500;
    const elapsed = 600;
    const tau = 300;

    // Brute force: 20000 rectangles along the true Newton trajectory.
    const n = 20000;
    const h = elapsed / n;
    let truth = 0;
    for (let i = 0; i < n; i += 1) {
      const t = (i + 0.5) * h;
      truth += rateAt(Decay.toward(fromK, ambientK, t, tau)) * h;
    }

    const doseS = CraftingApi.doseOver(fromK, ambientK, elapsed, tau);
    expect(doseS / truth).toBeCloseTo(1, 2);

    // ⭐ The naive alternatives, for the record. Sampling the START
    // temperature reads zero (293 K is below the floor); sampling the END
    // reads far too much (the food was not at 500 K the whole time).
    const rectangleFromStart = rateAt(fromK) * elapsed;
    const rectangleFromEnd =
      rateAt(Decay.toward(fromK, ambientK, elapsed, tau)) * elapsed;
    expect(rectangleFromStart).toBe(0);
    expect(rectangleFromEnd).toBeGreaterThan(truth * 1.5);
  });

  it("a massless marker lands on ambient immediately", () => {
    const doseS = CraftingApi.doseOver(293, 450, 100, 0);
    expect(doseS).toBeCloseTo(rateAt(450) * 100, 4);
  });

  it("scorch time is found by BISECTION, so a short fierce blast is not missed", () => {
    // Cooling from well above the ceiling: crosses down early in the gap.
    const above = CraftingApi.scorchOver(600, 293, 1000, 100, 470);
    expect(above).toBeGreaterThan(0);
    expect(above).toBeLessThan(1000);
    // The crossing is where the trajectory hits 470.
    expect(Decay.toward(600, 293, above, 100)).toBeCloseTo(470, 1);

    // Never above: nothing.
    expect(CraftingApi.scorchOver(300, 350, 1000, 100, 470)).toBe(0);
    // Always above: the whole gap.
    expect(CraftingApi.scorchOver(600, 600, 1000, 100, 470)).toBe(1000);
  });

  it("scorch is symmetric — a warm-up THROUGH the ceiling counts the tail", () => {
    const s = CraftingApi.scorchOver(293, 600, 1000, 100, 470);
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThan(1000);
    // The part above the ceiling is the END of the gap, not the start.
    expect(Decay.toward(293, 600, 1000 - s, 100)).toBeCloseTo(470, 1);
  });
});

describe("ThermalDose — doneness as a ratio", () => {
  const recipeAt = (requiresHeatK: number, holdS: number) =>
    ({
      getRequiresHeatK: () => requiresHeatK,
      getHoldS: () => holdS,
      getMaxHeatK: () => 0,
    }) as never;

  it("a working's own asking is exactly 1 — a sear and a braise both read done", () => {
    const sear = recipeAt(500, 10);
    const braise = recipeAt(373, 1800);
    for (const [recipe, wanted] of [
      [sear, wantedDoseS(500, 10)],
      [braise, wantedDoseS(373, 1800)],
    ] as const) {
      expect(CraftingApi.donenessBandFor(wanted * 1.001, recipe)).toBe("done");
      expect(CraftingApi.donenessBandFor(wanted * 0.99, recipe)).toBe("underdone");
    }
  });

  it("the bands ladder on the ratio", () => {
    const simmer = recipeAt(373, 1800);
    const band = (ratio: number): string => CraftingApi.donenessBandFor(ratio * wantedDoseS(373, 1800), simmer);
    expect(band(0)).toBe("raw");
    expect(band(0.49)).toBe("raw");
    expect(band(0.5)).toBe("underdone");
    expect(band(0.99)).toBe("underdone");
    expect(band(1)).toBe("done");
    expect(band(1.49)).toBe("done");
    expect(band(1.5)).toBe("overdone");
    expect(band(2.99)).toBe("overdone");
    expect(band(3)).toBe("burnt");
    expect(band(50)).toBe("burnt");
  });

  it("⭐ what nobody has a recipe for is overdone by time alone, and never burnt by it", () => {
    // One minute at the reference heat is a ratio of 1. Three used to read *burnt through* on a raw cut.
    const band = (minutes: number): string => CraftingApi.donenessBandFor(minutes * 60, null);
    expect([0.4, 0.5, 1, 1.5, 3, 500].map(band)).toEqual(["raw", "underdone", "done", "overdone", "overdone", "overdone"]);
  });

  it("⭐ the hold is NEVER zero — an unauthored hold reads the dial", () => {
    // This is the D3 change in one assertion. A recipe that names no hold
    // used to send the microbial kill to a flat sterile; it now asks for a
    // real amount of dose, which is what "the author did not say" should
    // have meant all along.
    expect(CraftingApi.defaultHoldS()).toBeGreaterThan(0);
    const unauthored = recipeAt(400, 0);
    const wanted = wantedDoseS(400, CraftingApi.defaultHoldS());
    expect(CraftingApi.donenessBandFor(wanted * 1.001, unauthored)).toBe("done");
    expect(CraftingApi.donenessBandFor(wanted * 0.99, unauthored)).toBe("underdone");
  });

  it("a working that asks for no heat wants no dose", () => {
    // A shaken cocktail is not underdone; it is a cocktail.
    // Nothing it has taken is a share of nothing: it reads as untouched.
    expect(CraftingApi.donenessBandFor(5_000, recipeAt(0, 600))).toBe("raw");
    expect(CraftingApi.donenessBandFor(5_000, recipeAt(300, 600))).toBe("raw"); // below the floor
  });

  it("with no recipe to be judged against, doneness reads off the reference", () => {
    expect(CraftingApi.donenessBandFor(0, null)).toBe("raw");
    expect(CraftingApi.donenessBandFor(60, null)).toBe("done");
  });

  it("a recipe's ceiling governs; a recipe stating none gets the char point", () => {
    const charK = CraftingApi.scorchCeilingFor(null);
    expect(charK).toBe(470);
    expect(CraftingApi.scorchCeilingFor(recipeAt(400, 60))).toBe(charK);
    const ceilinged = {
      getRequiresHeatK: () => 480,
      getHoldS: () => 1800,
      getMaxHeatK: () => 560,
    } as never;
    expect(CraftingApi.scorchCeilingFor(ceilinged)).toBe(560);
  });
});

describe("ThermalDose — over a long gap", () => {
  it("⭐ there is NO far-past guard — a loaf left in an oven overnight burns", () => {
    // Twelve game-hours at 500 K. `ThermalMixin`'s own far-past guard keeps
    // the loaf stamped HOT across the gap; this gauge bills every second of
    // it, which is the difference between a doneness gauge and a wetness
    // one.
    const night = 12 * 3600;
    const doseS = CraftingApi.doseOver(500, 500, night, 120);
    expect(doseS).toBeGreaterThan(0);
    // 500 K is above the 470 K char point, so all of it scorched too.
    const scorchS = CraftingApi.scorchOver(500, 500, night, 120, 470);
    expect(scorchS).toBeCloseTo(night, 0);
    expect(CraftingApi.isScorched(scorchS)).toBe(true);
    // And it is far past burnt against any sane working.
    const roast = {
      getRequiresHeatK: () => 450,
      getHoldS: () => 1800,
      getMaxHeatK: () => 0,
    } as never;
    expect(CraftingApi.donenessBandFor(doseS, roast)).toBe("burnt");
  });

  it("a cold thing accrues nothing however long it sits", () => {
    const month = 30 * 24 * 3600;
    expect(CraftingApi.doseOver(293, 293, month, 120)).toBe(0);
    expect(CraftingApi.scorchOver(293, 293, month, 120, 470)).toBe(0);
  });

  it("a thing cooling down is billed for the way down, not for where it ends", () => {
    expect(CraftingApi.doseOver(500, 293, 600, 200)).toBeGreaterThan(0);
    expect(rateAt(293)).toBe(0);
  });
});
