/**
 * `lint:hook-chains` (G7) seen to FAIL: an override of a declared witness
 * that does not call `super`, and one that probes `Base.prototype` instead,
 * ARE found; a chained override, a veto hook and the root terminal are not;
 * a by-name `typeof` hook caller is found and a reflective getter read is
 * not. Asserts the invariant, never today's count.
 */

import { describe, expect, it } from "vitest";
import { WITNESSES, rosterMisses, scanFile, witnessesIn } from "../check-hook-chains";
import { judge, parseBaseline } from "../check-logic-state";

const ROOT = `
export class Stuff {
  /**
   * @hook Witness. Override and chain \`super.onGone()\`.
   */
  public onGone(): void {}
  /**
   * @hook A veto. Override and answer \`super.canGo()\` otherwise.
   */
  public canGo(): { ok: boolean } { return { ok: true }; }
}
`;

const LAYERS = `
export class Chained extends Stuff {
  onGone(): void { super.onGone(); }
}
export class Broken extends Stuff {
  onGone(): void { this.x = 1; }
  canGo() { return { ok: false }; }
}
export function ProbeMixin<T>(Base: T) {
  return class ProbeMixin extends Base {
    onGone(): void {
      const inner = (Base.prototype as { onGone?: () => void }).onGone;
      if (typeof inner === 'function') inner.call(this);
    }
  };
}
function callHook(obj: object, hookName: string, args: unknown[]) {
  const fn = (obj as Record<string, unknown>)[hookName];
  if (typeof fn !== 'function') return undefined;
  return (fn as (...a: unknown[]) => unknown).apply(obj, args);
}
function readField(obj: object, field: string) {
  const getter = (obj as Record<string, unknown>)['get' + field];
  if (typeof getter === 'function') return (getter as () => unknown).call(obj);
  return (obj as Record<string, unknown>)[field];
}
`;

describe("check-hook-chains — the classifier", () => {
  const witnesses = witnessesIn("lib/stuff/Stuff.ts", ROOT);

  it("reads the witness hooks from their declarations, and not a veto", () => {
    expect([...witnesses]).toEqual(["onGone"]);
  });

  it("does not count the root's terminal", () => {
    expect(scanFile("lib/stuff/Stuff.ts", ROOT, witnesses)).toEqual([]);
  });

  const sites = scanFile("lib/x/Layers.ts", LAYERS, witnesses);

  it("finds an override that never chains, and a Base.prototype probe, but not a chained one", () => {
    const hooks = sites.filter((s) => s.file.startsWith("onGone:"));
    expect(hooks).toHaveLength(2);
    expect(sites.some((s) => s.line === LAYERS.split("\n").findIndex((l) => l.includes("Chained")) + 2)).toBe(false);
  });

  it("finds a by-name typeof hook caller, and not a reflective getter read", () => {
    const callers = sites.filter((s) => s.file.startsWith("caller:"));
    expect(callers).toHaveLength(1);
    expect(callers[0]!.what).toMatch(/^callHook /);
  });
});

describe("check-hook-chains — the ways past it (sweep-2 W11)", () => {
  const W = new Set(["onDestruct"]);
  const found = (src: string): number => scanFile("lib/x/A.ts", src, W).length;

  it.each([
    ["a super call behind a condition", "class A extends B { onDestruct() { if (this.a) super.onDestruct(); } }"],
    ["a return above the super call", "class A extends B { onDestruct() { if (this.a) return; super.onDestruct(); } }"],
    ["a super call after an &&", "class A extends B { onDestruct() { this.a && super.onDestruct(); } }"],
    ["a super call only when something fails", "class A extends B { onDestruct() { try { x(); } catch { super.onDestruct(); } } }"],
    ["a super call put off", "class A extends B { onDestruct() { later(() => super.onDestruct()); } }"],
    ["a throw above the super call", "class A extends B { onDestruct() { if (this.a) throw new Error('x'); super.onDestruct(); } }"],
    ["a super call in a comment", "class A extends B { onDestruct() { // super.onDestruct();\n x(); } }"],
    ["the hook as a field", "class A extends B { onDestruct = () => { x(); }; }"],
    ["a caller probing inline", "function call(o, h) { if (typeof o[h] === 'function') o[h](); }"],
    ["a caller probing with ?.", "function call(o, h) { o[h]?.(); }"],
  ])("%s is found", (_n, src) => {
    expect(found(src)).toBe(1);
  });

  it("a return after the chain is the override's own business", () => {
    expect(found("class A extends B { onDestruct() { super.onDestruct(); if (this.a) return; x(); } }")).toBe(0);
  });

  it("one chain mended does not pay for another broken (audit 3 #12)", () => {
    const broken = (cls: string) => scanFile("lib/x/A.ts", `class ${cls} extends B { onDestruct() { x(); } }`, W);
    const baseline = parseBaseline("onDestruct:lib/x/A.ts#Old 1\n");
    const { over, fallen } = judge(broken("New"), baseline);
    expect(over.map((o) => o.file)).toEqual(["onDestruct:lib/x/A.ts#New"]);
    expect(fallen.map((o) => o.file)).toEqual(["onDestruct:lib/x/A.ts#Old"]);
    expect(judge(broken("Old"), baseline)).toEqual({ over: [], fallen: [] });
  });

  it("a hook whose doc was reworded is reported, and so is a new one", () => {
    const reworded = ROOT.replace("Override and chain `super.onGone()`.", "Every layer hears it.");
    expect([...witnessesIn("lib/Stuff.ts", ROOT)]).toEqual(["onGone"]);
    expect([...witnessesIn("lib/Stuff.ts", reworded)]).toEqual([]);
    expect(rosterMisses(new Set(), ["onGone"])).toEqual({ gone: ["onGone"], unlisted: [] });
    expect(rosterMisses(new Set(["onGone", "onNew"]), ["onGone"])).toEqual({ gone: [], unlisted: ["onNew"] });
    expect(WITNESSES).toContain("onDestruct");
  });
});
