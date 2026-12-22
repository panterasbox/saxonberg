/**
 * `lint:mixin-shadows` seen to FAIL on the #311 shape — two mixins on one host
 * declaring the same method, neither knowing of the other
 * (`CitizenMixin.releaseHeld` over `CarryingMixin.releaseHeld`) — and to pass
 * a deliberate chain (`super.<name>`, the `Base.prototype.<name>.call` idiom)
 * and a framework hook.
 */

import '../../src/test-bootstrap';
import { describe, expect, it } from "vitest";
import {
  chainsTo,
  collectLiveFindings,
  distinctShadows,
  hookNames,
  MIXIN_SHADOWS_CEILING,
  shadowsOf,
} from "../check-mixin-shadows";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a mixin's constructor takes any[] (TS2545)
type Ctor = new (...a: any[]) => object;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as above
type WeighCtor = new (...a: any[]) => { weigh(): number };

function CarryingMixin<T extends Ctor>(Base: T) {
  return class Carrying extends Base {
    static _mixinName = "CarryingMixin";
    releaseHeld(): string { return "carrying"; }
    onMoved(): void {}
    weigh(): number { return 1; }
  };
}
function CitizenMixin<T extends WeighCtor>(Base: T) {
  return class Citizen extends Base {
    static _mixinName = "CitizenMixin";
    releaseHeld(): string { return "moderation"; }
    onMoved(): void {
      const sup = (Base.prototype as { onMoved?: () => void }).onMoved;
      if (typeof sup === "function") sup.call(this);
    }
    weigh(): number { return super.weigh() + 1; }
  };
}
function LifecycleMixin<T extends Ctor>(Base: T) {
  return class Lifecycle extends Base {
    static _mixinName = "LifecycleMixin";
    onDestruct(): void {}
  };
}
function OtherLifecycleMixin<T extends Ctor>(Base: T) {
  return class OtherLifecycle extends Base {
    static _mixinName = "OtherLifecycleMixin";
    onDestruct(): void {}
  };
}

class Root {
  weigh(): number { return 0; }
}

describe("the classifier", () => {
  it("FINDS the #311 shadow — and only it: the prototype chain and the super chain are deliberate", () => {
    const Avatar = CitizenMixin(CarryingMixin(Root));
    expect(shadowsOf(Avatar, new Set(), "Avatar").map((s) => `${s.upper}.${s.method}>${s.lower}`)).toEqual([
      "CitizenMixin.releaseHeld>CarryingMixin",
    ]);
  });

  it("a framework @hook declared twice is not a shadow", () => {
    const Host = OtherLifecycleMixin(LifecycleMixin(Root));
    expect(shadowsOf(Host, new Set(["onDestruct"]))).toEqual([]);
    expect(shadowsOf(Host, new Set())).toHaveLength(1);
  });

  it("reads @hook off a declaration's TSDoc, through decorators and modifiers", () => {
    const src = `/** The witness. @hook */\n  @Final public onDestruct(): void {}\n/** plain */ public look(): void {}`;
    expect([...hookNames([src])]).toEqual(["onDestruct"]);
  });

  it("chainsTo: super, optional super, the prototype idiom; a different name is not a chain", () => {
    expect(chainsTo(new Function("return this.x") as () => unknown, "x")).toBe(false);
    expect(chainsTo(new Function("return Base.prototype.onMoved.call(this)") as () => unknown, "onMoved")).toBe(true);
    expect(chainsTo(new Function("return Base.prototype.onMovedLater.call(this)") as () => unknown, "onMoved")).toBe(false);
  });

  it("one fact per (upper, lower, method), whichever hosts compose it", () => {
    const s = { upper: "A", lower: "B", method: "m", host: "h1" };
    expect(distinctShadows([s, { ...s, host: "h2" }])).toHaveLength(1);
  });
});

describe("⭐ the live tree", () => {
  it("holds at or below the ceiling, which is above zero", async () => {
    const { shadows } = await collectLiveFindings();
    expect(shadows.length).toBeLessThanOrEqual(MIXIN_SHADOWS_CEILING);
    expect(MIXIN_SHADOWS_CEILING).toBeGreaterThan(0);
  }, 300_000);
});
