/**
 * Currency — the one place every currency-intrinsic fact lives.
 *
 * A currency is its **denomination table** (face value ⊕ per-coin mass, and
 * an optional issuer-chosen coin name), its **render vocabulary**, and its
 * **issuer** (who may mint it, and which office governs that). Nothing else.
 *
 * ⚠⚠ **This record carries no rate, and no reference to another currency —
 * permanently.** A `pegRate` field beside the denominations would be the
 * world-oracle shape: every reader of the currency would get an
 * authoritative cross-currency rate for free, which makes a price a
 * *property of a thing* rather than *an event between two parties*
 * (economy-slate Law 1). A peg is an **issuer's standing offer to redeem**
 * — reserves plus a published rate honoured at its own window, breakable
 * when the reserves drain — and it belongs to that issuer's offer, not to
 * the money. See docs/slates/society/currency-slate.md § *A peg is a
 * promise, not a rate*.
 *
 * **Denomination identity is `(currency, faceValue)`** — structural, not an
 * authored name. `zorkmid` is the only authored money noun in the game;
 * coins present as *"a 25-zorkmid piece"*, derived. The optional `label` is
 * for an issuer who wants named coins (a corpo scrip will; the Compact does
 * not). Culture supplies "fiver".
 *
 * **A registry, not a catalogue.** Currency records are *code*, and code is
 * not a collection — which is what lets the test-only fixture currency exist
 * without any path by which it could reach `domain`. It is also sync, pure
 * and boot-order-free, which matters because {@link Currency.faceValueOf}
 * sits on the hot path of `Coin.getMass()` and the scope-walk keyword
 * getter, and now **throws** rather than guessing. Adding a currency is a
 * code edit at the wizard tier — the reserved-matter constraint in its
 * crudest honest form (a mint is Compact-level, never a locality's own
 * call).
 *
 * The home that holds what `Coinage` used to hardcode: `Coinage` is now the
 * pure make-change *algebra* and holds **no currency data at all**.
 */

import { Quantity } from "../quantity";
import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../config/AppSettings";
import { SecurityApi } from "../../api/security";

/**
 * One coin denomination. Its **identity is its face value** within the
 * currency — there is no name key, by design.
 */
export interface Denomination {
  /**
   * Face value in whole **units** (zorkmids) — the structural identity half.
   * ⚠ Not minor: a coin's face is what is stamped on it, and a 25 stays a 25
   * whatever the currency's scale; {@link Currency.faceValueOf} converts.
   */
  readonly value: number;
  /** Per-coin mass in kilograms. */
  readonly massKg: number;
  /**
   * Optional issuer-chosen coin name. Absent → the coin presents as
   * `"a <value>-<unit> piece"`. The Compact declines to name its coins.
   */
  readonly label?: string;
}

/** One currency, whole. */
export interface CurrencyRecord {
  /** The durable join key carried on every ledger row, balance and coin. */
  readonly key: string;
  /** Render unit, singular — `"zorkmid"`. */
  readonly unit: string;
  /** Render unit, plural — `"zorkmids"`. */
  readonly plural: string;
  /**
   * ⭐ The sign written before a figure where a sentence has no room for the
   * word — a board's fare column, a sheet's money line (first-hour): `⊙`.
   */
  readonly sign: string;
  /** The institution that mints it. */
  readonly issuer: string;
  /** The office whose holder may mint it (governance.md). */
  readonly governorOffice: string;
  /**
   * How many minor units make one unit — the zorkmid is stored in
   * hundredths (`100`). ⚠ A **scale within this one currency**, never a rate
   * to another: it relates a currency to its own subunit, which no market
   * prices. Every ledger amount is integer minor; every authored or typed
   * amount is whole units and converts once, at its reader
   * (`BankingApi.money`). The hundredth is unnamed — it renders as decimals
   * of a zorkmid.
   */
  readonly minorPerUnit: number;
  /** The coin spec, **largest-first** (the order make-change walks). */
  readonly denominations: readonly Denomination[];
}

/**
 * The Compact's currency. The only shipped record; the only authored money
 * noun. `credit` was retired with the currency build — the word belongs to
 * the deferred lending subsystem (terminus-banking § 7), and to the
 * credit/debit vocabulary every ledger leg already speaks.
 */
const ZORKMID: CurrencyRecord = {
  key: "zorkmid",
  unit: "zorkmid",
  plural: "zorkmids",
  sign: "⊙",
  issuer: "central-bank",
  governorOffice: "central-bank-governor",
  minorPerUnit: 100,
  denominations: [
    { value: 25, massKg: 0.008 },
    { value: 5, massKg: 0.004 },
    { value: 1, massKg: 0.002 },
  ],
};

export class Currency {
  /** Registered records by key. Code, never a collection. */
  private static _records: Map<string, CurrencyRecord> = new Map([
    [ZORKMID.key, ZORKMID],
  ]);

  /** The record for `key`. Throws on an unknown currency. */
  public static of(key: string): CurrencyRecord {
    const record = Currency._records.get(key);
    if (!record) {
      throw new Error(
        `Currency.of: unknown currency '${key}' — a value with no currency ` +
          `record cannot be valued (registered: ${[...Currency._records.keys()].join(", ")})`
      );
    }
    return record;
  }

  /** Whether `key` names a registered currency. */
  public static has(key: string): boolean {
    return Currency._records.has(key);
  }

  /** Every registered record — what per-currency reports iterate. */
  public static all(): readonly CurrencyRecord[] {
    return [...Currency._records.values()];
  }


  private static denominationOf(
    currency: string,
    denomination: number
  ): Denomination {
    const found = Currency.of(currency).denominations.find(
      (d) => d.value === denomination
    );
    if (!found) {
      throw new Error(
        `Currency: '${currency}' has no denomination ${denomination} — a coin ` +
          `whose denomination does not resolve is a corrupt object, not a ` +
          `coin worth 1 (did a migration not run?)`
      );
    }
    return found;
  }

  /**
   * The value **in minor units** of one coin of `denomination` — its face
   * (whole units) times the currency's {@link CurrencyRecord.minorPerUnit}.
   *
   * ⚠⚠ **Throws on an unknown pair — deliberately.** The retired `?? 1`
   * fallback silently revalued every high denomination to 1 on an
   * unmigrated rename, *and the conservation audit still passed*, because
   * its bottom-up term recomputed from the same broken lookup. Valuation
   * must never guess.
   */
  public static faceValueOf(currency: string, denomination: number): number {
    return (
      Currency.denominationOf(currency, denomination).value *
      Currency.of(currency).minorPerUnit
    );
  }

  /** The per-coin mass of `denomination`. Throws on an unknown pair. */
  public static perCoinMass(
    currency: string,
    denomination: number
  ): Quantity<"kg"> {
    return Quantity.of(
      Currency.denominationOf(currency, denomination).massKg,
      "kg"
    );
  }

  /**
   * The currency's base coin — the one-unit coin (face 1). Every currency
   * must have one, or exact change in whole units is not generally makeable
   * — asserted at registration. There is no coin below a unit: cash is
   * whole units, and a cash total rounds to the nearest one (`Coinage`).
   */
  public static baseDenomination(currency: string): number {
    const base = Currency.of(currency).denominations.find((d) => d.value === 1);
    if (!base) {
      throw new Error(
        `Currency.baseDenomination: '${currency}' has no one-unit coin`
      );
    }
    return base.value;
  }

  /**
   * A human amount string from **minor units** — `"1 zorkmid"`,
   * `"12 zorkmids"`, and, only when the amount has a fraction, two decimals:
   * `"2.06 zorkmids"`, `"-0.24 zorkmids"`. A whole amount renders exactly
   * as it did before money had a subunit.
   */
  /**
   * ⭐ An amount by its sign — `⊙12`, `⊙0.37` (first-hour): the board's
   * column and the sheet's money line. Whole units print bare; a fraction
   * prints its hundredths.
   *
   * @internal the callable door is `Money.renderSign()`; its one caller.
   */
  public static renderSign(minor: number, currency: string): string {
    const record = Currency.of(currency);
    const per = record.minorPerUnit;
    const abs = Math.abs(minor);
    const sign = minor < 0 ? "-" : "";
    const whole = Math.floor(abs / per);
    const fraction = abs % per;
    const digits = String(per - 1).length;
    return fraction === 0
      ? `${sign}${record.sign}${whole}`
      : `${sign}${record.sign}${whole}.${String(fraction).padStart(digits, "0")}`;
  }

  public static renderMinor(minor: number, currency: string): string {
    const record = Currency.of(currency);
    const per = record.minorPerUnit;
    const abs = Math.abs(minor);
    const sign = minor < 0 ? "-" : "";
    const whole = Math.floor(abs / per);
    const fraction = abs % per;
    if (fraction === 0) {
      const unit = whole === 1 ? record.unit : record.plural;
      return `${sign}${whole} ${unit}`;
    }
    const digits = String(per - 1).length;
    return `${sign}${whole}.${String(fraction).padStart(digits, "0")} ${record.plural}`;
  }

  /**
   * How a coin of this denomination presents — the issuer's `label` when
   * it chose one, else the derived `"25-zorkmid piece"`. No author writes
   * a coin name; a second issuer's coins render correctly the moment its
   * table exists.
   *
   * ⚠ **A STEM**, no article: the register supplies it. A `label` an
   * issuer authors is a stem too.
   */
  public static describeDenomination(
    currency: string,
    denomination: number
  ): string {
    const record = Currency.of(currency);
    const denom = Currency.denominationOf(currency, denomination);
    return denom.label ?? `${denom.value}-${record.unit} piece`;
  }

  /**
   * Test seam — register an extra currency. The fixture currency exists
   * only through here, which is why it can never reach a live collection.
   */
  public static _registerForTesting(record: CurrencyRecord): void {
    SecurityApi.assertTestOnly("Currency._registerForTesting");
    if (!record.denominations.some((d) => d.value === 1)) {
      throw new Error(
        `Currency._registerForTesting: '${record.key}' has no one-unit coin — ` +
          `exact change would not be generally makeable`
      );
    }
    Currency._records.set(record.key, record);
  }

  /** Test seam — drop every non-shipped record. */
  public static _resetForTesting(): void {
    SecurityApi.assertTestOnly("Currency._resetForTesting");
    Currency._records = new Map([[ZORKMID.key, ZORKMID]]);
  }

  /**
   * The value of a coin stack, in minor units.
   *
   * `value = faceValue(currency, denomination) × quantity`
   *
   * @internal ⚠ it was a module-private `stackValue` in BOTH `Bank.ts`
   * and `BankingLogic.ts`, byte-identical. Taking three NUMBERS rather
   * than the `CashLike` shape each file declared for itself is what let
   * it move: the arithmetic is shared, the narrowing stays local to
   * whichever file needs `Stuff & Stackable` and whichever needs less.
   */
  public static stackValue(
    currency: string,
    denomination: number,
    quantity: number,
  ): number {
    return Currency.faceValueOf(currency, denomination) * quantity;
  }
}
