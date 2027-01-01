/**
 * Currency — the registry that holds every currency-intrinsic fact.
 *
 * The load-bearing tests here are the two NEGATIVE ones:
 *   - an unknown coin entry **throws** (the retired `?? 1` fallback, whose
 *     silence would revalue a coin on an unmigrated rename while the
 *     conservation audit still passed);
 *   - the record **carries no rate and no cross-currency reference**, which
 *     is what keeps a peg an issuer's promise rather than a world oracle.
 */

import { describe, it, expect, afterEach } from "vitest";
import { Currency } from "../Currency";
import type { CurrencyRecord } from "../Currency";
import { BankingApi } from '../../../api/banking';

const ZM = "zorkmid";

/** A second currency with a deliberately DIFFERENT shape from the zorkmid. */
const FIXTURE: CurrencyRecord = {
  key: "testcoin",
  unit: "testcoin",
  plural: "testcoins",
  sign: "T",
  issuer: "test-mint",
  governorOffice: "test-mint-governor",
  minorPerUnit: 1,
  denominations: [{ valueMinor: 1, massKg: 0.001, label: "chit" }],
  coinRow: "/platform/thing/issued/Coin",
};

describe("Currency — the shipped record", () => {
  it("ships exactly one currency: the zorkmid", () => {
    expect(Currency.all().map((r) => r.key)).toEqual([ZM]);
    expect(Currency.has(ZM)).toBe(true);
    expect(Currency.has("nope")).toBe(false);
  });

  it("⭐ lists ONE coin: worth a hundredth, weighing 0.02 g (D5, PG1)", () => {
    const record = Currency.of(ZM);
    expect(record.denominations.map((d) => d.valueMinor)).toEqual([1]);
    expect(record.denominations.map((d) => d.massKg)).toEqual([0.00002]);
    // The Compact declines to name its coins — no labels anywhere.
    expect(record.denominations.every((d) => d.label === undefined)).toBe(true);
  });

  it("throws on an unknown currency", () => {
    expect(() => Currency.of("not-a-currency")).toThrow(/unknown currency/);
  });
});

describe("Currency — valuation never guesses", () => {
  it("resolves the one coin and its entry", () => {
    expect(Currency.soleDenomination(ZM).valueMinor).toBe(1);
    expect(Currency.denominationOf(ZM, 1).massKg).toBeCloseTo(0.00002);
  });

  it("⭐ THROWS on an unknown entry (the retired `?? 1` fallback)", () => {
    // Valuing an unresolvable coin at 1 launders a corrupt object into the
    // money supply, and the conservation audit would pass because its
    // bottom-up term recomputes from the same broken lookup.
    expect(() => Currency.denominationOf(ZM, 7)).toThrow(/no coin worth 7/);
    expect(() => Currency.denominationOf("nope", 1)).toThrow(/unknown currency/);
  });

  it("⭐ soleDenomination throws when a list holds more than one (D5)", () => {
    Currency._registerForTesting({
      ...FIXTURE,
      key: "twopiece",
      denominations: [
        { valueMinor: 5, massKg: 0.004 },
        { valueMinor: 1, massKg: 0.001 },
      ],
    });
    try {
      expect(() => Currency.soleDenomination("twopiece")).toThrow(/change-making/);
    } finally {
      Currency._resetForTesting();
    }
  });
});

describe("Currency — presentation derives, it is never authored", () => {
  it("renders amounts off the record's own vocabulary", () => {
    expect(Currency.renderMinor(100, ZM)).toBe("1 zorkmid");
    expect(Currency.renderMinor(1200, ZM)).toBe("12 zorkmids");
    expect(Currency.renderMinor(-100, ZM)).toBe("-1 zorkmid");
    expect(Currency.renderMinor(0, ZM)).toBe("0 zorkmids");
  });

  it("⭐ the hundredth: a fraction shows two decimals, only when there is one", () => {
    expect(Currency.of(ZM).minorPerUnit).toBe(100);
    expect(Currency.renderMinor(300, ZM)).toBe("3 zorkmids");
    expect(Currency.renderMinor(2000, ZM)).toBe("20 zorkmids");
    expect(Currency.renderMinor(206, ZM)).toBe("2.06 zorkmids");
    expect(Currency.renderMinor(11794, ZM)).toBe("117.94 zorkmids");
    expect(Currency.renderMinor(-206, ZM)).toBe("-2.06 zorkmids");
    expect(Currency.renderMinor(24, ZM)).toBe("0.24 zorkmids");
    expect(Currency.renderMinor(1, ZM)).toBe("0.01 zorkmids");
    expect(Currency.renderMinor(110, ZM)).toBe("1.10 zorkmids");
  });

  it("a scale of 1 renders every amount whole (a currency with no subunit)", () => {
    Currency._registerForTesting(FIXTURE);
    try {
      expect(Currency.renderMinor(7, "testcoin")).toBe("7 testcoins");
      expect(Currency.renderMinor(1, "testcoin")).toBe("1 testcoin");
    } finally {
      Currency._resetForTesting();
    }
  });

  it("⭐ BankingApi.money converts an authored/typed whole amount once", () => {
    expect(BankingApi.money(3).minor).toBe(300);
    expect(BankingApi.money(3).render()).toBe("3 zorkmids");
    expect(BankingApi.money(20).render()).toBe("20 zorkmids");
    expect(BankingApi.money(0.5).minor).toBe(50); // a dial may hold a fraction
    expect(BankingApi.money(0.07).minor).toBe(7); // float noise absorbed
    expect(() => BankingApi.money(0.001)).toThrow(/finer/); // nothing below a hundredth
    expect(() => BankingApi.money(Number.NaN)).toThrow();
  });

  it("⭐ the fixed render always prints the hundredths — a purse's line", () => {
    expect(Currency.renderSign(1800, ZM, true)).toBe("⊙18.00");
    expect(Currency.renderSign(50, ZM, true)).toBe("⊙0.50");
    expect(Currency.renderSign(1800, ZM)).toBe("⊙18");
  });
});

describe("⚠⚠ Currency — no rate, no cross-currency reference, permanently", () => {
  afterEach(() => Currency._resetForTesting());

  it("has no field that could hold an exchange rate", () => {
    // A `pegRate` beside the denominations is the WORLD-ORACLE shape: every
    // reader of the currency would get an authoritative cross-currency rate
    // for free, which makes a price a property of a thing rather than an
    // event between two parties. A peg is an issuer's standing offer to
    // redeem — it belongs to that offer, not to the money.
    //
    // This test fails the moment somebody adds one.
    const banned = /rate|peg|exchange|convert|worth|value.?of|per.?unit/i;
    // ⭐ `minorPerUnit` is the ONE sanctioned match (D14): a scale between
    // a currency and its OWN subunit (the zorkmid's unnamed hundredth),
    // which no market prices — never a rate against another currency.
    const ownScale = "minorPerUnit";
    for (const record of [Currency.of(ZM), FIXTURE]) {
      for (const key of Object.keys(record)) {
        if (key === ownScale) continue;
        expect(key).not.toMatch(banned);
      }
      for (const denom of record.denominations) {
        for (const key of Object.keys(denom)) {
          expect(key).not.toMatch(banned);
        }
      }
    }
  });

  it("names no other currency anywhere in its record", () => {
    Currency._registerForTesting(FIXTURE);
    const others = Currency.all()
      .map((r) => r.key)
      .filter((k) => k !== ZM);
    const serialized = JSON.stringify(Currency.of(ZM));
    for (const other of others) {
      expect(serialized).not.toContain(other);
    }
  });
});

describe("Currency — the compact-currency accessor", () => {
  afterEach(() => Currency._resetForTesting());

  it("falls back to the sole registered currency when unwarmed", () => {
    // Currency-agnostic, not a zorkmid branch: with one currency registered
    // there is nothing to guess between.
    expect(BankingApi.compactCurrency()).toBe(ZM);
  });

  it("refuses to guess once a second currency exists", () => {
    Currency._registerForTesting(FIXTURE);
    expect(() => BankingApi.compactCurrency()).toThrow(/cannot be guessed/);
  });
});

describe("Currency — the test-only registration seam", () => {
  afterEach(() => Currency._resetForTesting());

  it("refuses a currency that lists no coin", () => {
    expect(() =>
      Currency._registerForTesting({
        ...FIXTURE,
        key: "coinless",
        denominations: [],
      })
    ).toThrow(/lists no coin/);
  });

  it("leaves the shipped set alone after a reset", () => {
    Currency._registerForTesting(FIXTURE);
    expect(Currency.all()).toHaveLength(2);
    Currency._resetForTesting();
    expect(Currency.all().map((r) => r.key)).toEqual([ZM]);
  });
});
