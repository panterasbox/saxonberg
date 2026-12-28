/**
 * `lint:host-branches` (G4) seen to FAIL: a mixin asking what its own host
 * is, by predicate, by `instanceof` and by its kind, IS found; a branch on
 * another object is not; `lib/` naming a `platform/` class is found
 * anywhere. Asserts the invariant, never today's count.
 */

import { mkdirSync, mkdtempSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { HostGraph, isNarrowing, scanFile } from "../check-host-branches";
import { scan } from "../check-mixin-order";
import { judge } from "../check-logic-state";

const MIXIN = `
import { MixinApi } from '../../api/mixin';
import Toilet from '../../platform/thing/Toilet';
import type Ship from '../../platform/thing/Ship';
export function BurnerMixin<T>(Base: T) {
  return class BurnerMixin extends Base {
    fire(target: unknown) {
      if (MixinApi.isMould(this)) return 1;
      const self = this as unknown as object;
      if (MixinApi.hasThermal(self)) return 2;
      if (this.fuelSource().kind === 'worked') return 3;
      if ('raw' !== this.kind) return 4;
      if (this instanceof Object) return 5;
      if (MixinApi.isMould(target)) return 6;
      return target instanceof Toilet ? 7 : 8;
    }
  };
}
`;

const PLAIN = `
import { MixinApi } from '../../api/mixin';
import Booth from '../../platform/thing/Booth';
export class Helper {
  go(x: unknown) { return MixinApi.isMould(this) || x instanceof Booth; }
}
`;

describe("check-host-branches — the classifier", () => {
  const sites = scanFile("lib/fire/Burner.ts", MIXIN);
  const whats = sites.map((s) => s.what);

  it("finds a mixin's predicate on this, on an alias of this, its kind, and instanceof on this", () => {
    expect(whats.some((w) => w.startsWith("MixinApi.isMould(this)"))).toBe(true);
    expect(whats.some((w) => w.startsWith("MixinApi.hasThermal(this)"))).toBe(true);
    expect(whats.some((w) => w.includes("this.fuelSource().kind === 'worked'"))).toBe(true);
    expect(whats.some((w) => w.includes("this.kind"))).toBe(true);
    expect(whats.some((w) => w.startsWith("this instanceof Object"))).toBe(true);
  });

  it("finds instanceof a class imported from platform/, and not a type-only import", () => {
    expect(whats.some((w) => w.startsWith("instanceof Toilet"))).toBe(true);
    expect(whats.some((w) => w.includes("Ship"))).toBe(false);
  });

  it("leaves a branch on another object to P11", () => {
    expect(sites.filter((s) => s.what.includes("isMould"))).toHaveLength(1);
  });

  it("outside a mixin: only the platform/ instanceof counts", () => {
    const plain = scanFile("lib/x/Helper.ts", PLAIN).map((s) => s.what);
    expect(plain).toHaveLength(1);
    expect(plain[0]).toMatch(/^instanceof Booth/);
  });

  it("a file over its line fails, under it asks for the line to fall", () => {
    const { over, fallen } = judge(sites, new Map([["lib/fire/Burner.ts", 1]]));
    expect(over).toHaveLength(1);
    expect(judge(sites, new Map([["lib/fire/Burner.ts", 99]])).fallen).toHaveLength(1);
    expect(fallen).toHaveLength(0);
  });
});

describe("check-host-branches — a branch, not a narrowing (W11)", () => {
  // Every host of Acting is Vital; only the mould among them is a Mould.
  // On disk, because an import is resolved by the file it names.
  const mud = mkdtempSync(join(tmpdir(), "host-branches-"));
  mkdirSync(join(mud, "lib"));
  const file = (name: string, text: string) => {
    const path = join(mud, "lib", `${name}.ts`);
    writeFileSync(path, text);
    return { file: path, owner: "kernel", text };
  };
  const factory = (n: string) => `export function ${n}(Base) { return class ${n} extends Base {}; }`;
  const corpus = (extra: string) =>
    scan(
      [
        file("mixins", ["VitalsMixin", "MouldMixin", "ActingMixin"].map(factory).join("\n")),
        file("Body", `import { VitalsMixin } from './mixins';\nexport class Body extends VitalsMixin(Object) {}`),
        // No mixin named here: the plain link between must still be read.
        file("Mid", `import { Body } from './Body';\nexport class Mid extends Body {}`),
        file("Person", `import { ActingMixin } from './mixins';\nimport { Mid } from './Mid';\nexport class Person extends ActingMixin(Mid) {}`),
        file("Golem", `import { ActingMixin, MouldMixin } from './mixins';\nimport { Mid } from './Mid';\nexport class Golem extends ActingMixin(MouldMixin(Mid)) {}`),
        file("Extra", extra),
      ],
      mud,
      { everyClass: true },
    );
  const predicates = HostGraph.predicatesIn(
    `public static isVitals(obj: Stuff): obj is Stuff & Vitals {
       return this.hasMixin(obj, Mixins.Vitals);
     }
     public static isMould(obj: Stuff): obj is Stuff & Mould { return this.hasMixin(obj, Mixins.Mould); }
     public static isOddMould(obj: Stuff): boolean { return this.hasMixin(obj, Mixins.Mould) && obj.odd; }`,
    `  Vitals: 'VitalsMixin',\n  Mould: 'MouldMixin',`,
  );
  const site = (predicate: string) => ({ file: "f", line: 1, what: "", asks: { factory: "ActingMixin", predicates: [predicate] } });

  it("a capability every host carries is a narrowing; one that separates the hosts is a branch", () => {
    const graph = new HostGraph(corpus(""), predicates);
    expect(isNarrowing(site("isVitals"), graph)).toBe(true);
    expect(isNarrowing(site("isMould"), graph)).toBe(false);
  });

  it("⭐ the day a host composes the mixin without the capability, the site counts", () => {
    const graph = new HostGraph(
      corpus(`import { ActingMixin } from './mixins';\nexport class Statue extends ActingMixin(Object) {}`),
      predicates,
    );
    expect(isNarrowing(site("isVitals"), graph)).toBe(false);
  });

  it("what it cannot resolve it counts: an unknown predicate, one with a second condition, a mixin nobody composes", () => {
    const graph = new HostGraph(corpus(""), predicates);
    expect(isNarrowing(site("isOddMould"), graph)).toBe(false);
    expect(isNarrowing(site("isNobody"), graph)).toBe(false);
    expect(isNarrowing({ ...site("isVitals"), asks: { factory: "LonelyMixin", predicates: ["isVitals"] } }, graph)).toBe(false);
  });
});

describe("check-host-branches — the cheats", () => {
  const inMixin = (body: string): string[] =>
    scanFile("lib/x.ts", `export function XMixin(Base) { return class extends Base { go(a) { ${body} } }; }`).map((s) => s.what);

  it.each([
    ["a destructured predicate", "const { isMould } = MixinApi; return isMould(this);"],
    ["a renamed one", "const { isMould: m } = MixinApi; return m(this);"],
    ["a predicate in a const", "const m = MixinApi.isMould; return m(this);"],
    ["an alias of an alias", "const a1 = this as unknown as X; const b1 = a1; return MixinApi.isMould(b1);"],
    ["the constructor", "return MixinApi.hasMixin(this.constructor, Mixins.Mould);"],
    ["the constructor's name", "return this.constructor.name === 'Mould';"],
    ["a switch on the kind", "switch (this.getKind()) { case 'worked': return 1; }"],
  ])("%s is found", (_name, body) => {
    expect(inMixin(body)).toHaveLength(1);
  });

  // ⭐ The same question by another name (sweep-2 review).
  it.each([
    ["a branch method", "return this.isAgent();"],
    ["a branch method on an alias", "const self = this as unknown as Stuff; return self.isPlace();"],
    ["whether it is a player's body", "const self = this; return PlayerApi.isAvatarStuff(self);"],
  ])("%s is found", (_name, body) => {
    expect(inMixin(body)).toHaveLength(1);
  });

  it("the same asked of somebody else is not", () => {
    expect(inMixin("return a.isAgent() || PlayerApi.isAvatarStuff(a) || this.isOpen();")).toHaveLength(0);
  });

  const withHelper = (helper: string, call: string) =>
    scanFile("lib/x.ts", `${helper}\nexport function XMixin(Base) { return class extends Base { go(a) { ${call} } }; }`);

  it("⭐ a helper beside the mixin that asks it for the mixin is found where it is called, once a call", () => {
    const helper = "function roomy(host) { const h = host as Stuff; return MixinApi.isContainer(h) ? 1 : h.isPlace() ? 2 : 3; }";
    const sites = withHelper(helper, "roomy(a); return roomy(this) + roomy(this);");
    expect(sites.map((s) => s.what.split(" — ")[0])).toEqual(["roomy(this)", "roomy(this)"]);
  });

  it("a helper that asks nothing of the host, or asks it of its other argument, is not", () => {
    expect(withHelper("const label = (host) => host.getName();", "return label(this);")).toHaveLength(0);
    expect(withHelper("function into(host, box) { return MixinApi.isContainer(box); }", "return into(this, a);")).toHaveLength(0);
    expect(withHelper("function into(host, box) { return MixinApi.isContainer(box); }", "return into(a, this);")).toHaveLength(1);
  });

  it("a helper that asks only what every host answers is a narrowing; one that asks a branch too is not", () => {
    const [only] = withHelper("function bodyOf(host) { return MixinApi.isVitals(host) ? host : null; }", "return bodyOf(this);");
    expect(only!.asks).toEqual({ factory: "XMixin", predicates: ["isVitals"] });
    const [both] = withHelper("function bodyOf(host) { return MixinApi.isVitals(host) && host.isAgent(); }", "return bodyOf(this);");
    expect(both!.asks).toBeUndefined();
  });

  it("a cursor that walks outward from this is not this", () => {
    expect(inMixin("let c = this; while (MixinApi.isContainable(c)) c = c.getContainer();")).toHaveLength(0);
  });
});
