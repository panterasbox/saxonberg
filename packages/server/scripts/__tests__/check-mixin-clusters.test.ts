/**
 * `lint:mixin-clusters` seen to FAIL: a class of two ideas that never touch IS found, and so is the
 * one member that obviously does not belong. Asserts the invariant, never today's count.
 */

import { describe, expect, it } from "vitest";
import { parseTs } from "../pack-roots";
import { census, classesIn, clustersOf, judgeShapes, strangersOf } from "../check-mixin-clusters";

const clusters = (src: string) => {
  const [f] = classesIn(parseTs("/x.ts", src));
  return clustersOf(f!.cls);
};

const TWO_IDEAS = `export function OrgMixin<T>(Base: T) {
  return class extends Base {
    roster: string[] = [];
    appoint(p: string) { this.roster.push(p); this.beginShift(p); }
    beginShift(p: string) { return this.roster.includes(p); }
    call = "rota";
    callFor() { return this._lastCalled ?? this.call; }
    _lastCalled: string | null = null;
  };
}`;

describe("the heuristic", () => {
  it("⭐ FINDS two disjoint co-use clusters", () => {
    expect(clusters(TWO_IDEAS)).toHaveLength(2);
  });

  it("the same mixin with one bridging read is one idea", () => {
    const bridged = TWO_IDEAS.replace("return this.roster.includes(p);", "return this.roster.includes(p) && !!this.call;");
    expect(clusters(bridged)).toHaveLength(1);
  });

  it("⭐ a field declared in the constructor ties the groups that read it, and makes none by itself", () => {
    const given = (kg: string) => `export class Pinch {
      constructor(private readonly brings: X, private readonly ${kg}: number) {}
      maker() { return this.brings.maker; }
      steeped() { return this.maker() + this.kg; }
      recordIn() { return this.kg; }
      stirInto() { return this.recordIn(); }
    }`;
    expect(clusters(given("kg"))).toHaveLength(1);
    // Nothing declares what both read: two ideas still.
    expect(clusters(given("grams"))).toHaveLength(2);
    expect(clusters("export class Tag { constructor(public readonly word: string) {} getSaid() { return this.word; } }")).toHaveLength(0);
  });

  it("⚠ a field and its accessors are ONE node — two plain properties are not a split", () => {
    const props = `export function PMixin<T>(Base: T) {
      return class extends Base {
        _a = 1; getA() { return this._a; } setA(v: number) { this._a = v; }
        _b = 2; getB() { return this._b; } setB(v: number) { this._b = v; }
      };
    }`;
    expect(clusters(props)).toHaveLength(0);
  });
});

describe("every class, not only a mixin's (sweep-2 W11)", () => {
  it("names each class by what a reader calls it", () => {
    const sf = parseTs(
      "/x.ts",
      `class Inner {}
       export default class Ledger {}
       export const Held = class { a() {} };
       export function OrgMixin(Base) { return class Built extends Base {}; }`,
    );
    expect(classesIn(sf).map((c) => c.name)).toEqual(["Inner", "Ledger", "Held", "OrgMixin"]);
  });

  it("⭐ a read off an alias or a destructure joins; one thrown away does not", () => {
    const two = (body: string) => `class A {
      a = 1; useA() { return this.a; }
      b = 1; useB() { return this.b; }
      bridge() { ${body} }
    }`;
    expect(clusters(two("const self = this as unknown as A; return self.a + self.b;"))).toHaveLength(1);
    expect(clusters(two("const { a, b } = this; return a + b;"))).toHaveLength(1);
    expect(clusters(two("this.useA(); void this.b; this.b; (this as A).b;"))).toHaveLength(2);
  });
});

describe("⭐ the one that obviously does not (sweep-2 W11)", () => {
  const strangers = (extra: string, shared: string[] = []) => {
    const src = `class Ledger {
      rows = []; add(r) { this.rows.push(r); } total() { return this.rows.length; }
      ${extra}
    }`;
    return strangersOf(classesIn(parseTs("/x.ts", src))[0]!.cls, new Set(shared));
  };
  const tide = `tideAt(shore, now) {
        const day = now / 86400;
        const phase = day % 29.5;
        const height = shore.range * phase;
        const late = height / 2;
        return late;
      }`;

  it("a public method that never touches its object is found", () => {
    expect(strangers(tide)).toEqual(["tideAt"]);
  });

  it("one a sibling calls, a protocol's name, a private one and a constant answer are not", () => {
    expect(strangers(`${tide} worst() { return this.tideAt(1, 2); }`)).toEqual([]);
    expect(strangers(tide, ["tideAt"])).toEqual([]);
    expect(strangers(`private ${tide}`)).toEqual([]);
    expect(strangers("canEvict() { return false; }")).toEqual([]);
  });
});

describe("the baseline", () => {
  const shape = (key: string, n: number) => ({ key, groups: Array.from({ length: n }, (_, i) => [`m${i}`]) });

  it("⭐ each class answers for itself: a fall in one never pays for a rise in another", () => {
    const { over, fallen } = judgeShapes([shape("a#A", 1), shape("b#B", 3)], new Map([["a#A", 2], ["b#B", 2]]));
    expect(over.map((o) => o.shape.key)).toEqual(["b#B"]);
    expect(fallen.map((f) => f.key)).toEqual(["a#A"]);
  });

  it("a class with no line is held to one group", () => {
    expect(judgeShapes([shape("new#N", 2)], new Map()).over).toHaveLength(1);
  });
});

describe("⭐ the live tree", () => {
  it("is still being read: it finds classes of more than one group", () => {
    expect(census().length).toBeGreaterThan(0);
  });
});
