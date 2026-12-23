/**
 * lint:host-escapes — game code reaches the host only through the Api
 * tier (owner ruling 17, cms W1b; widened at cms /finalize).
 *
 * ⭐ Each shape a reviewer would call a host escape is counted, and the
 * near-misses that reach nothing are not: a member or a key named
 * `process`, `Function` as a type, `new this.constructor()` (a copy of
 * one's own class). A marker on the line or the line above makes a use
 * deliberate.
 */

import "../../src/test-bootstrap";
import { describe, it, expect } from "vitest";
import { escapesIn } from "../check-host-escapes";

const whats = (text: string): string[] => escapesIn("x.ts", text).map((e) => e.what);

describe("lint:host-escapes — the shapes it counts", () => {
  it.each([
    ["process.env.X;", "process"],
    ["const g = globalThis;", "globalThis"],
    ["const f = Function('return 1');", "Function(…)"],
    ["const f = new Function('a', 'return a');", "new Function"],
    ["(0, Function)('return 1');", "Function(…)"],
    ["eval('1');", "eval"],
    ["(0, eval)('1');", "eval"],
    ["const e = eval;", "eval"],
    ["const F = (() => 1).constructor.constructor;", ".constructor.constructor"],
    ["const f = (() => 1).constructor('return process')();", ".constructor(…)"],
    ["const f = (() => 1)['constructor']('return 1');", ".constructor(…)"],
  ])("%s → %s", (text, what) => {
    expect(whats(text)).toContain(what);
  });

  it.each([
    ["x.process; const o = { process: 1 };"],
    ["type T = (f: Function) => void; const g: Function = () => 1;"],
    ["class A { copy() { return new (this.constructor as new () => A)(); } }"],
    ["const s = 'eval process globalThis Function';"],
    ["// process eval Function\nconst y = 1;"],
    ["obj.eval(1); obj.Function(2);"],
  ])("%s → nothing", (text) => {
    expect(whats(text)).toEqual([]);
  });

  it("a marker on the line or the line above makes it deliberate", () => {
    const [same] = escapesIn("x.ts", "const f = Function('1'); // host-escape: a reviewed reason");
    const [above] = escapesIn("x.ts", "// host-escape: a reviewed reason\neval('1');");
    const [bare] = escapesIn("x.ts", "eval('1');");
    expect(same?.marked).toBe(true);
    expect(above?.marked).toBe(true);
    expect(bare?.marked).toBe(false);
  });
});
