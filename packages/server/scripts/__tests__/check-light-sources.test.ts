/**
 * lint:light-sources clause (i) — a place the sky lights types no color of
 * its own (place-rows D3). The sky's color is the realm's setting, so a
 * typed one is a line the engine ignores; the clause makes that loud.
 */

import "../../src/test-bootstrap";
import { describe, it, expect } from "vitest";
import { skyColorFinding } from "../check-light-sources";

const row = (own: Record<string, unknown>) => ({ file: "x.yaml", own });

describe("clause (i): a sky-lit row states no color", () => {
  it("a declared sky row stating a color fails, naming the setting", () => {
    const f = skyColorFinding({
      row: row({ ambientSource: "sky", ambientColorTemperature: 4500 }),
      skyExposed: false,
      source: "sky",
    });
    expect(f).toMatch(/light\.sky\.colorK/);
    expect(f).toMatch(/^x\.yaml: /);
  });

  it("a derived sky row (open to the sky, no declaration) stating a color fails", () => {
    expect(
      skyColorFinding({ row: row({ ambientColorTemperature: 5800 }), skyExposed: true, source: null }),
    ).not.toBeNull();
  });

  it("a glow keeps its color; so does an interior the sky does not reach", () => {
    expect(
      skyColorFinding({ row: row({ ambientColorTemperature: 5000 }), skyExposed: true, source: "glow" }),
    ).toBeNull();
    expect(
      skyColorFinding({ row: row({ ambientColorTemperature: 3000 }), skyExposed: false, source: null }),
    ).toBeNull();
  });

  it("a sky-lit row that inherits a color but states none is not this row's line", () => {
    expect(skyColorFinding({ row: row({}), skyExposed: true, source: null })).toBeNull();
  });
});
