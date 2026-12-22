/** `lint:mixin-order` seen to FAIL: a departing stack, an undeclared pair and a cycle are each FOUND (cms D18). */

import { describe, expect, it } from "vitest";
import {
  MIXIN_ORDER_CEILING,
  check,
  constraintsOf,
  liveCorpus,
  resolutionDiff,
  resolutionMap,
  rewriteStack,
  scan,
} from "../check-mixin-order";

const factory = (name: string, body = "", bound = "") =>
  `export function ${name}<TBase extends MixinConstructor${bound}>(Base: TBase) {
  return class extends Base {
    static _mixinName = "${name}";
    ${body}
  };
}
`;

const corpus = (...files: Array<[string, string]>) => scan(files.map(([file, text]) => ({ file, owner: "kernel", text })));

describe("the order (D18)", () => {
  it("⭐ FINDS a stack that departs from the tiebreak (by layer, then name)", () => {
    const c = corpus(["/a.ts", factory("AMixin") + factory("BMixin") + "const X = AMixin(BMixin(Stuff));\n"]);
    const r = check(c);
    expect(r.errors).toEqual([]);
    expect(r.findings.map((f) => f.message)).toEqual([
      "AMixin composes outside BMixin here; the canonical order is B outside A (by layer, then name). " +
        "Reorder, or mark the divergence with its reason.",
    ]);
  });

  it("the same set in the canonical order is not a finding", () => {
    const c = corpus(["/a.ts", factory("AMixin") + factory("BMixin") + "const X = BMixin(AMixin(Stuff));\n"]);
    expect(check(c).findings).toEqual([]);
  });

  it("⭐ words a declared pair as the requirements word it", () => {
    const c = corpus([
      "/a.ts",
      factory("ThermalMixin", "rebaseClocks() {}") +
        "// mixin-order: outside ThermalMixin -- rebaseClocks: the wash clocks rebase over the thermal log\n" +
        factory("SoilableMixin", "rebaseClocks() { super.rebaseClocks(); }") +
        "const X = ThermalMixin(SoilableMixin(Stuff));\n",
    ]);
    const r = check(c);
    expect(r.errors).toEqual([]);
    expect(r.findings.map((f) => f.message)).toEqual([
      "ThermalMixin composes outside SoilableMixin here; the canonical order is Soilable outside Thermal " +
        "(rebaseClocks). Reorder, or mark the divergence with its reason.",
    ]);
  });

  it("a declared pair overrides the tiebreak", () => {
    const c = corpus([
      "/a.ts",
      factory("ThermalMixin", "rebaseClocks() {}") +
        "// mixin-order: outside ThermalMixin -- rebaseClocks: the wash clocks rebase over the thermal log\n" +
        factory("SoilableMixin", "rebaseClocks() {}") +
        "const X = SoilableMixin(ThermalMixin(Stuff));\n",
    ]);
    expect(check(c).findings).toEqual([]);
  });

  it("⭐ FINDS an undeclared semantic pair, naming both factories and the member", () => {
    const c = corpus(["/a.ts", factory("AMixin", "foo() {}") + factory("BMixin", "foo() {}") + "const X = BMixin(AMixin(Stuff));\n"]);
    const r = check(c);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatch(/BMixin \(\/a\.ts:\d+\) and AMixin \(\/a\.ts:\d+\) both define foo/);
  });

  it("a static every layer declares for itself is not a pair; a walked one is", () => {
    const merged = corpus([
      "/a.ts",
      factory("AMixin", "static commandContributions = {};") +
        factory("BMixin", "static commandContributions = {};") +
        "const X = BMixin(AMixin(Stuff));\n",
    ]);
    expect(check(merged).errors).toEqual([]);
    const walked = corpus([
      "/a.ts",
      factory("AMixin", "static cleanupOnDestruct() {}") +
        factory("BMixin", "static cleanupOnDestruct() {}") +
        "const X = BMixin(AMixin(Stuff));\n",
    ]);
    expect(check(walked).errors[0]).toMatch(/both define static cleanupOnDestruct/);
  });

  it("⭐ FINDS a cycle among the declarations", () => {
    const c = corpus([
      "/a.ts",
      "// mixin-order: outside BMixin -- foo: one way\n" +
        factory("AMixin", "foo() {}") +
        "// mixin-order: outside AMixin -- foo: the other\n" +
        factory("BMixin", "foo() {}") +
        "const X = BMixin(AMixin(Stuff));\n",
    ]);
    expect(check(c).errors.some((e) => /form a cycle: AMixin > BMixin/.test(e))).toBe(true);
  });

  it("a generic bound puts the bounded mixin outside what it names", () => {
    // Z would sort outside A by name; A's bound names Z, so A is outside.
    const c = corpus([
      "/a.ts",
      factory("ZMixin") + factory("AMixin", "", "<Stuff & Z>") + "const X = ZMixin(AMixin(Stuff));\n",
    ]);
    expect(check(c).findings.map((f) => f.message)).toEqual([
      "ZMixin composes outside AMixin here; the canonical order is A outside Z (generic bound). " +
        "Reorder, or mark the divergence with its reason.",
    ]);
  });

  it("a bound read through a local type alias and an implemented interface (the ColdStore case)", () => {
    const c = corpus([
      "/a.ts",
      `export function GridMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class extends Base implements Powered { static _mixinName = "GridMixin"; };
}
type ClimateBase = Stuff & Powered;
export function AClimateMixin<TBase extends MixinConstructor<ClimateBase>>(Base: TBase) {
  return class extends Base { static _mixinName = "AClimateMixin"; };
}
const X = GridMixin(AClimateMixin(Stuff));
`,
    ]);
    expect(check(c).findings.map((f) => f.message)).toEqual([
      "GridMixin composes outside AClimateMixin here; the canonical order is AClimate outside Grid (generic bound). " +
        "Reorder, or mark the divergence with its reason.",
    ]);
  });

  it("⭐ checks a declared pair across the class chain (a subclass cannot reorder its base)", () => {
    const c = corpus([
      "/a.ts",
      factory("SlottedMixin", "static captureSlice() {}") +
        "// mixin-order: outside SlottedMixin -- captureSlice: contents leave first\n" +
        factory("ContainerMixin", "static captureSlice() {}") +
        factory("WMixin") +
        "const Base = WMixin(ContainerMixin(Stuff));\n" +
        "class Terminal extends SlottedMixin(Base) {}\n",
    ]);
    const r = check(c);
    expect(r.findings.map((f) => `${f.stack.label}: ${f.message}`)).toEqual([
      "Terminal: SlottedMixin composes outside ContainerMixin here; the canonical order is Container outside " +
        "Slotted (captureSlice). Reorder, or mark the divergence with its reason.",
    ]);
  });

  it("a divergence marker takes the stack out of the count and lists its reason; a needless one is stale", () => {
    const src = factory("AMixin") + factory("BMixin");
    const marked = corpus(["/a.ts", src + "// mixin-order: diverges -- the reason it must\nconst X = AMixin(BMixin(Stuff));\n"]);
    const r = check(marked);
    expect(r.findings).toEqual([]);
    expect(r.diverging.map((d) => d.reason)).toEqual(["the reason it must"]);
    const stale = corpus(["/a.ts", src + "// mixin-order: diverges -- no longer true\nconst X = BMixin(AMixin(Stuff));\n"]);
    expect(check(stale).staleMarkers.map((s) => s.label)).toEqual(["X"]);
  });
});

describe("the rewrite and the resolution diff (D19)", () => {
  it("⭐ a reorder carries each layer's comment with it", () => {
    const text =
      factory("AMixin") +
      factory("BMixin") +
      "const X = AMixin(\n  // why B is here\n  BMixin(Stuff),\n);\n";
    const c = corpus(["/a.ts", text]);
    const s = c.stacks.find((x) => x.label === "X")!;
    const out = rewriteStack(s, ["BMixin", "AMixin"]);
    expect(out).toContain("// why B is here");
    // B's comment travels with B; each call keeps its own trailing text.
    expect(out.replace(/\s+/g, " ").trim()).toBe("// why B is here BMixin( AMixin(Stuff), )");
  });

  it("⭐ a reorder that changes which layer wins an undeclared member is refused; a declared pair's is allowed", () => {
    const before = corpus(["/a.ts", factory("AMixin", "foo() {}") + factory("BMixin", "foo() {}") + "const X = BMixin(AMixin(Stuff));\n"]);
    const after = corpus(["/a.ts", factory("AMixin", "foo() {}") + factory("BMixin", "foo() {}") + "const X = AMixin(BMixin(Stuff));\n"]);
    const undeclared = resolutionDiff(resolutionMap(before, "/"), resolutionMap(after, "/"), constraintsOf(after));
    expect(undeclared.undeclared).toEqual(["a.ts#X: foo was BMixin, now AMixin"]);
    const marker = "// mixin-order: outside BMixin -- foo: the outer answers\n";
    const declared = corpus(["/a.ts", marker + factory("AMixin", "foo() {}") + factory("BMixin", "foo() {}") + "const X = AMixin(BMixin(Stuff));\n"]);
    const ok = resolutionDiff(resolutionMap(before, "/"), resolutionMap(declared, "/"), constraintsOf(declared));
    expect(ok.undeclared).toEqual([]);
    expect(ok.allowed).toHaveLength(1);
  });

  it("a reorder of members nobody shares changes nothing", () => {
    const before = corpus(["/a.ts", factory("AMixin", "a() {}") + factory("BMixin", "b() {}") + "const X = AMixin(BMixin(Stuff));\n"]);
    const after = corpus(["/a.ts", factory("AMixin", "a() {}") + factory("BMixin", "b() {}") + "const X = BMixin(AMixin(Stuff));\n"]);
    expect(resolutionDiff(resolutionMap(before, "/"), resolutionMap(after, "/"), constraintsOf(after))).toEqual({
      allowed: [],
      undeclared: [],
    });
  });
});

describe("⭐ the live tree", () => {
  it("no undeclared pair, no cycle, no stale marker; at or below the ceiling", () => {
    const r = check(liveCorpus());
    expect(r.errors).toEqual([]);
    expect(r.staleMarkers.map((s) => s.label)).toEqual([]);
    expect(r.findings.length).toBeLessThanOrEqual(MIXIN_ORDER_CEILING);
  });

  it("the census reads the tree (a scan that matched nothing would pass)", () => {
    const c = liveCorpus();
    expect(c.factories.size).toBeGreaterThan(300);
    expect(c.stacks.filter((s) => s.layers.length >= 2).length).toBeGreaterThan(250);
    // The six declared directions (D18's table) are read from their markers.
    const cons = constraintsOf(c);
    for (const k of [
      "ContainerMixin>SlottedMixin",
      "DurableMixin>ContainerMixin",
      "PlacingMixin>ContainerMixin",
      "AssembledMixin>PlacingMixin",
      "MoistureMixin>StackableMixin",
      "SoilableMixin>ThermalMixin",
    ]) {
      expect(cons.get(k)?.semantic, k).toBe(true);
    }
  });
});
