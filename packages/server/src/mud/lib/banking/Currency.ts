/**
 * Currency — the one place every currency-intrinsic fact lives.
 *
 * A currency is its **coin list** (each entry a value in minor units ⊕ a
 * per-coin mass, and an optional issuer-chosen coin name), its **render
 * vocabulary**, and its **issuer** (who may mint it, and which office
 * governs that). Nothing else.
 *
 * ⚠⚠ **This record carries no rate, and no reference to another currency —
 * permanently.** A `pegRate` field beside the coin list would be the
 * world-oracle shape: every reader of the currency would get an
 * authoritative cross-currency rate for free, which makes a price a
 * *property of a thing* rather than *an event between two parties*
 * (economy-slate Law 1). A peg is an **issuer's standing offer to redeem**
 * — reserves plus a published rate honored at its own window, breakable
 * when the reserves drain — and it belongs to that issuer's offer, not to
 * the money. See docs/slates/society/currency-slate.md § *A peg is a
 * promise, not a rate*.
 *
 * ⭐⭐ **One coin, at the ledger's unit** (money-sweep D5, Money Act 4.1).
 * The zorkmid's list holds ONE entry: a piece worth one hundredth, weighing
 * 0.02 g. With one piece every amount pays exactly, so there is no change
 * to make and no rounding. The list stays a list (owner, 2026-12-13) so a
 * second piece is a list entry plus the recorded change-making design —
 * and {@link Currency.soleDenomination} is the single place a second entry
 * fails loudly until that design is built.
 *
 * **A registry, not a catalogue.** Currency records are *code*, and code is
 * not a collection — which is what lets the test-only fixture currency exist
 * without any path by which it could reach `domain`. It is also sync, pure
 * and boot-order-free, which matters because a coin's value and mass are
 * read from here on the hot path of `getMass()`, and the read **throws**
 * rather than guessing. Adding a currency is a code edit at the wizard tier
 * — the reserved-matter constraint in its crudest honest form (a mint is
 * Compact-level, never a locality's own call).
 */

import { AppApi } from "../../api/app";
import { AppSettingKeys } from "../config/AppSettings";
import { SecurityApi } from "../../api/security";

/**
 * One coin on a currency's list. Its **identity is its value** within the
 * currency — there is no name key, by design.
 */
export interface Denomination {
  /** What one piece is worth, in the currency's MINOR units (hundredths). */
  readonly valueMinor: number;
  /** Per-piece mass in kilograms. */
  readonly massKg: number;
  /**
   * Optional issuer-chosen coin name. The Compact declines to name its
   * coin: a stack presents by its value (`a purse of coin (⊙18.00)`).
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
  /** The coin spec, **largest-first** (one entry today; a second piece is a list entry). */
  readonly denominations: readonly Denomination[];
  /**
   * ⭐ The ONE row this currency's coin is cloned from (money-sweep D6) —
   * what issuance clones, what live coin is enumerated by, and what a
   * stack's `setCurrency` checks its own row against. A coin at any other
   * row is refused its currency, so enumerating by this row is complete
   * by construction.
   */
  readonly coinRow: string;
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
  // ⭐ One piece worth one hundredth, weighing 0.02 g (PG1): ⊙20 is 40 g,
  // ⊙500 is 1 kg — the old one-zorkmid piece's weight per value.
  denominations: [{ valueMinor: 1, massKg: 0.00002 }],
  coinRow: "/platform/thing/issued/Coin",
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

  /**
   * The record whose sign is `sign` (`⊙`), or null — how a typed amount
   * (`⊙0.50`) names its currency (money-sweep PG2). The owner answers the
   * question rather than handing back its table (lint:whole-table).
   */
  public static bySign(sign: string): CurrencyRecord | null {
    for (const record of Currency._records.values()) {
      if (record.sign === sign) return record;
    }
    return null;
  }

  /** Every registered record — what per-currency reports iterate. */
  public static all(): readonly CurrencyRecord[] {
    return [...Currency._records.values()];
  }


  /**
   * The ONE coin `currency` issues — what issuance, splits and payment
   * speak. ⚠⚠ **Throws when the list holds more than one**: a second piece
   * needs the change-making design (requirements Q1, recorded), and this is
   * the single place it fails loudly until that is built.
   */
  public static soleDenomination(currency: string): Denomination {
    const list = Currency.of(currency).denominations;
    const sole = list[0];
    if (!sole || list.length !== 1) {
      throw new Error(
        `Currency.soleDenomination: '${currency}' lists ${list.length} coins — ` +
          `more than one needs the change-making design (money-sweep D5)`
      );
    }
    return sole;
  }

  /**
   * The list entry worth `valueMinor` — what a coin stack reads its value
   * and mass from, by its own entry.
   *
   * ⚠⚠ **Throws on an unknown pair — deliberately.** The retired `?? 1`
   * fallback silently revalued a coin on an unmigrated rename, *and the
   * conservation audit still passed*, because its bottom-up term recomputed
   * from the same broken lookup. Valuation must never guess.
   */
  public static denominationOf(
    currency: string,
    valueMinor: number
  ): Denomination {
    const found = Currency.of(currency).denominations.find(
      (d) => d.valueMinor === valueMinor
    );
    if (!found) {
      throw new Error(
        `Currency: '${currency}' has no coin worth ${valueMinor} minor — a ` +
          `coin whose entry does not resolve is a corrupt object, not a coin`
      );
    }
    return found;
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
   * prints its hundredths. `fixed` always prints the hundredths — `⊙18.00`,
   * the purse's line (money-sweep D5).
   *
   * @internal the callable doors are `Money.renderSign()` and
   * `Money.renderSignFixed()`.
   */
  public static renderSign(minor: number, currency: string, fixed = false): string {
    const record = Currency.of(currency);
    const per = record.minorPerUnit;
    const abs = Math.abs(minor);
    const sign = minor < 0 ? "-" : "";
    const whole = Math.floor(abs / per);
    const fraction = abs % per;
    const digits = String(per - 1).length;
    return fraction === 0 && (!fixed || per === 1)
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
   * Test seam — register an extra currency. The fixture currency exists
   * only through here, which is why it can never reach a live collection.
   *
   * @internal — a test seam: the fixture currency enters only here, and no shipped code calls
   * it.
   */
  public static _registerForTesting(record: CurrencyRecord): void {
    SecurityApi.assertTestOnly("Currency._registerForTesting");
    if (record.denominations.length === 0) {
      throw new Error(
        `Currency._registerForTesting: '${record.key}' lists no coin`
      );
    }
    Currency._records.set(record.key, record);
  }

  /**
   * Test seam — drop every non-shipped record.
   *
   * @internal — a test seam: a suite drops the records it registered.
   */
  public static _resetForTesting(): void {
    SecurityApi.assertTestOnly("Currency._resetForTesting");
    Currency._records = new Map([[ZORKMID.key, ZORKMID]]);
  }
}
