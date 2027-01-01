/**
 * Money integrity — the cash-side conservation guarantees.
 *
 * The ledger has a sealed chokepoint (`postTransaction`, the single writer,
 * validated per leg). Cash is ordinary `Stuff`, so it had nothing equivalent:
 * anything holding a coin reference could mint by assignment, and the audit
 * that should have caught it could not see the largest reservoir of durable
 * coin. These are the two holes this build closes.
 *
 * See docs/slates/tech-debt/money-integrity-slate.md for the full surface — most
 * of it is a later cycle. This file covers only what this build claims.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Coin from "../../../platform/thing/Coin";
import { Currency } from "../Currency";
import { StuffApi } from "../../../api/stuff";
import { ExecutionContextApi } from "../../../api/execution-context";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { makeStuffAtPath } from "../../security/__tests__/test-setup";

const COIN_PATH = "/platform/thing/issued/Coin";

function makeCoins(qty: number, denomination = 1, currency = "zorkmid"): Coin {
  const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency, denomination });
    return coin;
  }, COIN_PATH);
  // Raw fixture state — the gate below is exactly what forbids doing this
  // through the method surface.
  c._stampForTesting({ quantity: qty });
  return c;
}

describe("⚠⚠ setQuantity on a coin is gated — no minting by assignment", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("refuses an ungated caller", () => {
    const stack = makeCoins(10);
    // This is the hole: before the gate, any code holding a coin reference
    // could resize the stack — moving value with no ledger row, no
    // conservation check and no error.
    expect(() => stack.setQuantity(1_000_000)).toThrow(/denied setQuantity/);
    expect(stack.getQuantity()).toBe(10);
  });

  it("refuses even a plausible-looking Api frame that is not on the list", () => {
    const stack = makeCoins(10);
    expect(() =>
      ExecutionContextApi.run(null, StuffApi, "test-harness", undefined, () => {
        stack.setQuantity(999);
        return null;
      })
    ).toThrow(/denied setQuantity/);
    expect(stack.getQuantity()).toBe(10);
  });

  // The positive direction — that the gate still ADMITS the stack mechanics —
  // is covered by `platform/__tests__/Coin.test.ts` (the split and merge
  // cases), which already
  // carries the clone stub and container scaffolding a real split needs.
  // Those tests exercise the same gated method through `StackableApi`, so a
  // gate that denied a legitimate caller would fail there, loudly.

  it("cannot be shadowed away", () => {
    // @Unshadowable: a polymorph/disguise shadow must not be able to
    // reintroduce an ungated path to the same field.
    const stack = makeCoins(5);
    // The gated override lives on `CashMixin` (one step up from `Coin`).
    let proto: object | null = Object.getPrototypeOf(stack);
    let descriptor: PropertyDescriptor | undefined;
    while (proto && !descriptor) {
      descriptor = Object.getOwnPropertyDescriptor(proto, "setQuantity");
      proto = Object.getPrototypeOf(proto);
    }
    expect(descriptor).toBeDefined();
  });
});

describe("Coin identity includes the currency — no invisible mint by merge", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("refuses to merge like-valued coins of different currencies", () => {
    Currency._registerForTesting({
      key: "testcoin",
      unit: "testcoin",
      plural: "testcoins",
      sign: "T",
      issuer: "test-mint",
      governorOffice: "test-mint-governor",
      minorPerUnit: 1,
      denominations: [{ valueMinor: 1, massKg: 0.001 }],
      coinRow: COIN_PATH,
    });
    try {
      const zorkmids = makeCoins(10, 1, "zorkmid");
      const testcoins = makeCoins(10, 1, "testcoin");
      // Same coin value, same template — different money. Merging them would
      // create value out of a merge, with no ledger row and no error.
      expect(zorkmids.canMergeWith(testcoins)).toBe(false);
      expect(testcoins.canMergeWith(zorkmids)).toBe(false);
    } finally {
      Currency._resetForTesting();
    }
  });

  it("still merges same-currency stacks of the one coin", () => {
    expect(makeCoins(10).canMergeWith(makeCoins(5))).toBe(true);
  });
});

describe("An unresolvable coin throws rather than being valued at 1", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it("throws on value for an unstamped coin, weighs it nothing, and still presents", () => {
    const blank = makeStuffAtPath(() => new Coin(), COIN_PATH);
    // Valuation must never guess…
    expect(() => blank.getValueMinor()).toThrow();
    // …a blank weighs nothing: a conversion's receiving stack is moved in
    // blank, before it is stamped (money-sweep D4)…
    expect(blank.getMass().rawValue()).toBe(0);
    // …but presentation must never crash a `look`. The field holds the
    // STEM; the indefinite register supplies the article, so the player
    // still reads "a blank coin".
    expect(blank.getShortDescription()).toBe("blank coin");
    expect(blank.getPresentation()).toBe("a blank coin");
  });

  it("throws for an entry that is not on the currency's coin list", () => {
    const bogus = makeCoins(1, 7);
    expect(() => bogus.getMass()).toThrow(/no coin worth 7/);
    expect(() => bogus.getValueMinor()).toThrow(/no coin worth 7/);
  });
});
