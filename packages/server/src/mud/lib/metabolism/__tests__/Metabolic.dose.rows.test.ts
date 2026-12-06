/**
 * ⭐ idea-rows F1 — the alcohol dose is GRAMS of ethanol in one serving
 * (`Metabolic` reads `toxicity[alcohol].amount` per serving; `getBAC` is
 * Widmark on grams), so it is derivable: serving volume × ABV × 789 g/L, the
 * volume being `servingKg / density`. Every shipped spirit and liqueur is
 * checked against its strength, so whisky can never again carry its percent
 * as grams (it carried 40 beside gin's 19).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { join } from "path";
import YAML from "yaml";

const DIR = fileURLToPath(
  new URL(
    "../../../../../../content/trade-distilling/content/trade/distilling/idea/material",
    import.meta.url,
  ),
);

/** Each spirit's strength (ABV, a volume fraction): the plan's F1 table. */
const ABV: Readonly<Record<string, number>> = {
  gin: 0.4, vodka: 0.4, "rum-light": 0.4, "rum-dark": 0.4, tequila: 0.4,
  whiskey: 0.4, "blended-whisky": 0.4, "grain-whisky": 0.4, brandy: 0.4,
  grappa: 0.42, "new-make": 0.635, "grain-new-make": 0.635,
  "neutral-spirit": 0.95, bitters: 0.44, "bitter-liqueur": 0.25,
  aperitivo: 0.11, "orange-liqueur": 0.4,
};

interface Row {
  data: { density: number; servingKg: number; toxicity: { type: string; amount: number }[] };
}
/** A spirit row as the game reads it: under its own lines, the kind it extends (`kind/spirit`, the 40% row — W4). */
function row(n: string): Row {
  const own = YAML.parse(readFileSync(join(DIR, `${n}.yaml`), "utf8")) as Row & { extends?: string };
  const prefix = "/trade/distilling/idea/material/";
  if (!own.extends?.startsWith(prefix)) return own;
  return { data: { ...row(own.extends.slice(prefix.length)).data, ...own.data } };
}
const grams = (r: Row): number => r.data.toxicity.find((t) => t.type === "alcohol")!.amount;

describe("idea-rows F1 — a serving's ethanol is its strength's", () => {
  it("⭐ a serving of whiskey and of gin leave the same grams", () => {
    expect(grams(row("whiskey"))).toBe(grams(row("gin")));
    expect(grams(row("whiskey"))).toBe(19);
  });

  it.each(Object.entries(ABV))("%s doses serving volume × ABV × 789 g/L", (name, abv) => {
    const r = row(name);
    const litres = (r.data.servingKg / r.data.density) * 1000;
    const expected = litres * abv * 789;
    // Authored to two significant figures (0.7 g for a dash of bitters).
    expect(Math.abs(grams(r) - expected)).toBeLessThanOrEqual(Math.max(0.5, expected * 0.03));
  });

  it("neutral spirit is a 30 ml dram of 22 g (G4)", () => {
    const r = row("neutral-spirit");
    expect((r.data.servingKg / r.data.density) * 1e6).toBeCloseTo(30, 1);
    expect(grams(r)).toBe(22);
  });
});
