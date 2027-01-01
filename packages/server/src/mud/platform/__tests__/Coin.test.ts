/**
 * Coin — the physical cash object. Covers the AC#1 guarantees and D5:
 *   - it is a cash Stackable with mass (count / split / merge work);
 *   - one coin at the ledger's unit: a stack is worth its pieces × one
 *     hundredth and weighs 0.02 g a piece (PG1) — ⊙500 weighs 1 kg;
 *   - it presents by value — `a purse of coin (⊙18.00)`;
 *   - a large stack measurably reduces carry capacity through the shipped
 *     `LoadBearing` gauge (the cap on cash is the honest physics).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import Coin from "../thing/Coin";
import { StackableApi } from "../../api/stackable";
import { StuffApi } from "../../api/stuff";
import { ContainmentApi } from "../../api/containment";
import { MixinApi } from "../../api/mixin";
import { Mixins } from "../../lib/mixin";
import { ExecutionContextApi } from "../../api/execution-context";
import { Idea } from "../../lib/stuff/Idea";
import { ContainerMixin } from "../../lib/spatial/Container";
import { ContainableMixin } from "../../lib/spatial/Containable";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { bearerCreature } from "../../lib/encumbrance/__tests__/encumbrance-fixtures";

const COIN_PATH = "/platform/thing/issued/Coin";

/** One piece's mass (kg): 0.02 g (PG1). */
const PIECE_KG = 0.00002;

class TestContainer extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = "TestContainer";
}

/**
 * A registered Coin stack of `qty` pieces (hundredths). Mass and value are
 * derived from the currency's coin list — that is the point of the model.
 */
function makeCoins(qty: number, currency = "zorkmid"): Coin {
  const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: currency });
    return coin;
  }, COIN_PATH);
  // Raw fixture state: `setQuantity` on a Coin is gated (only the stack
  // mechanics and the cash faucet may resize a money stack), so a test
  // building a starting stack writes the field, it does not mint.
  c._stampForTesting({ quantity: qty });
  return c;
}

async function asApiCaller<T>(fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.run(null, StuffApi, "test-harness", undefined, fn);
}

describe("Coin — composition", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("is Cash, Stackable, Tangible, and Containable", () => {
    const c = makeCoins(1);
    expect(MixinApi.isCash(c)).toBe(true);
    expect(MixinApi.isStackable(c)).toBe(true);
    expect(MixinApi.hasMixin(c, Mixins.Stackable)).toBe(true);
    expect(MixinApi.isTangible(c)).toBe(true);
    expect(MixinApi.isContainable(c)).toBe(true);
    // A stack is never a container.
    expect(MixinApi.isContainer(c)).toBe(false);
  });

  it("⭐ is worth its pieces at one hundredth each (D5)", () => {
    const c = makeCoins(2000);
    expect(c.getQuantity()).toBe(2000);
    expect(c.getValueMinor()).toBe(2000); // ⊙20.00
  });
});

describe("Coin — presents by value, never by count", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("⭐ a purse reads its value to the hundredth", () => {
    expect(makeCoins(1800).getPresentation()).toBe("a purse of coin (⊙18.00)");
    expect(makeCoins(50).getPresentation()).toBe("a purse of coin (⊙0.50)");
    expect(makeCoins(1).getPresentation()).toBe("a purse of coin (⊙0.01)");
  });

  it("answers to the currency's words", () => {
    const words = makeCoins(100).getKeywords();
    expect(words).toEqual(expect.arrayContaining(["zorkmid", "zorkmids", "purse"]));
  });
});

describe("Coin — mass scales with value (PG1)", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("getMass() = 0.02 g × pieces: ⊙20 is 40 g, ⊙500 is 1 kg", () => {
    expect(makeCoins(1).getMass().rawValue()).toBeCloseTo(PIECE_KG, 8);
    expect(makeCoins(2000).getMass().rawValue()).toBeCloseTo(0.04, 6);
    expect(makeCoins(50_000).getMass().rawValue()).toBeCloseTo(1, 6);
  });
});

describe("Coin — split / merge", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("splits a stack, preserving the currency and the per-piece mass", async () => {
    // split clones at the source's templatePath; stub clone so the unit
    // test doesn't need the domain collection (the stack.test precedent).
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
      return makeStuffAtPath(() => new Coin(), path);
    }) as unknown as typeof StuffApi.clone);

    const stack = makeCoins(2000);
    const env = makeStuff(() => new TestContainer());
    ContainmentApi.move(stack, env);

    const splitoff = await asApiCaller(() => stack.split(200));
    expect((splitoff as Coin).getQuantity()).toBe(200);
    expect(stack.getQuantity()).toBe(1800);
    expect((splitoff as Coin).getCurrency()).toBe("zorkmid");
    expect((splitoff as Coin).getValueMinor()).toBe(200);
    expect(stack.getValueMinor()).toBe(1800);
    expect((splitoff as Coin).getMass().rawValue()).toBeCloseTo(200 * PIECE_KG, 8);
    expect(stack.getMass().rawValue()).toBeCloseTo(1800 * PIECE_KG, 8);
  });

  it("merges stacks of one currency", () => {
    const a = makeCoins(10);
    const b = makeCoins(5);
    expect(a.canMergeWith(b)).toBe(true);
  });
});

describe("Coin — mass → encumbrance coupling (AC#1)", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("⭐ ⊙500 in coin moves the encumbrance gauge", () => {
    // ⭐ Nothing sits loose on a body (size and carrying, the W7 flip): a
    // raw move onto a body is the `loose-on-body` veto. Each stack is
    // received into a hand — the seat asks no weight.
    const light = bearerCreature(70);
    light.seatInSlot(makeCoins(100), "hand:left"); // ⊙1, 2 g
    const lightRatio = light.getLoadRatio();

    const heavy = bearerCreature(70);
    heavy.seatInSlot(makeCoins(50_000), "hand:left"); // ⊙500, 1 kg
    expect(heavy.getLoadRatio()).toBeGreaterThan(lightRatio);
  });

  it("a fortune in coin blows past carry capacity", () => {
    const big = bearerCreature(70);
    big.seatInSlot(makeCoins(10_000_000), "hand:left"); // ⊙100,000 — 200 kg
    expect(big.getLoadRatio()).toBeGreaterThan(1);
  });
});
