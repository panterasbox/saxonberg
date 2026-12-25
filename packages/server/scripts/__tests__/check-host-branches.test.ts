/**
 * `lint:host-branches` (G4) seen to FAIL: a mixin asking what its own host
 * is, by predicate, by `instanceof` and by its kind, IS found; a branch on
 * another object is not; `lib/` naming a `platform/` class is found
 * anywhere. Asserts the invariant, never today's count.
 */

import { describe, expect, it } from "vitest";
import { scanFile } from "../check-host-branches";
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
