/**
 * Coinage — the make-change **algebra**. Two routines, no data.
 *
 * ⚠ **This file holds no currency data.** Face values, per-coin masses and
 * coin names are currency-intrinsic and live on the currency record
 * ({@link Currency}) — the single place. Coinage reads that table and does
 * arithmetic over it, so a second issuer's coins make change correctly the
 * moment its record exists, with nothing here to edit.
 *
 * A denomination's *identity* is its **face value** within its currency —
 * there is no name key. See {@link Currency} for why.
 *
 * - {@link Coinage.dispense} — largest-first breakdown of an arbitrary value
 *   into fresh coins (mint / withdraw): a real cash machine hands out
 *   efficient coins, not a pile of ones.
 * - {@link Coinage.planSpend} — the bounded exact-selection for cash payment:
 *   take coins from a fixed supply summing *exactly* to a value, or null.
 *   Cash payment is exact-cash-or-card (the 1-unit coin makes exact usually
 *   possible; else the card), so a failed plan falls back to the card.
 *
 * ⭐ **Cash is whole units.** Money is stored in minor units (hundredths of
 * a zorkmid) but there is no coin below a unit: a cash total rounds to the
 * nearest unit ({@link Coinage.cashTotal}) and a card pays exact — the
 * no-penny practice. Both routines take and return values in **minor
 * units**; a denomination's face stays in whole units.
 *
 * The mass gradient is the point: higher denominations are more value-dense
 * (heavier absolute, far lighter per unit), so the ceiling coin caps how
 * light cash can ever get. Above the comfort gradient a fortune is
 * physically too heavy to carry and wealth must go on the weightless ledger
 * — the honest cap on cash (banking-requirements § the coinage).
 */

import { Currency } from "./Currency";

/** A planned quantity of one denomination (a dispense/spend line). */
export interface CoinLine {
  readonly currency: string;
  /** Face value in whole units — the denomination's identity. */
  readonly denomination: number;
  readonly count: number;
}

/** A held supply of one denomination (what a container has of it). */
export interface CoinSupply {
  readonly currency: string;
  /** Face value in whole units — the denomination's identity. */
  readonly denomination: number;
  readonly quantity: number;
}

/**
 * @internal every caller of this class sits in the `banking` subsystem —
 * it is that subsystem's private collaborator, not author surface.
 */
export class Coinage {
  /**
   * The cash total for a `value` in minor units — rounded to the nearest
   * whole unit (half a unit rounds up, away from zero), in minor units. A
   * cash payment of 3.24 zorkmids is 3 zorkmids of coin; of 3.50, 4.
   */
  static cashTotal(currency: string, value: number): number {
    const per = Currency.of(currency).minorPerUnit;
    const sign = value < 0 ? -1 : 1;
    return sign * Math.round(Math.abs(value) / per) * per;
  }

  /**
   * Largest-first breakdown of `value` (minor units) into fresh coins — the
   * dispense side (mint / withdraw). Because every currency has a one-unit
   * coin (asserted at registration), every whole-unit value is exactly
   * representable. ⚠ Throws on a value with a fraction of a unit: the ledger
   * moved first, so a fraction here is a caller that skipped
   * {@link Coinage.cashTotal}, and dropping it would break conservation.
   * Returns [] for value ≤ 0.
   */
  static dispense(currency: string, value: number): CoinLine[] {
    const lines: CoinLine[] = [];
    if (value <= 0) return lines;
    const per = Currency.of(currency).minorPerUnit;
    if (value % per !== 0) {
      throw new Error(
        `Coinage.dispense: ${value} minor is not a whole number of units — ` +
          `cash is whole units`
      );
    }
    let remaining = value / per;
    for (const d of Currency.of(currency).denominations) {
      const count = Math.floor(remaining / d.value);
      if (count > 0) {
        lines.push({ currency, denomination: d.value, count });
        remaining -= count * d.value;
      }
    }
    return lines;
  }

  /**
   * Plan taking coins summing to *exactly* the cash total of `value` (minor
   * units, rounded to the nearest unit by {@link Coinage.cashTotal}) from a
   * bounded `supply` (largest-first, cashier's algorithm). Returns the per-denomination take,
   * or **null** when the held coins cannot make the value exactly (the
   * exact-cash-or-card fallback signal). Correct for the canonical 1/5/25
   * set: greedy never fails there when a solution exists.
   *
   * Supply entries of a different currency are ignored — a payer holding two
   * currencies pays in the one the charge names.
   */
  static planSpend(
    currency: string,
    supply: readonly CoinSupply[],
    value: number
  ): CoinLine[] | null {
    const total = Coinage.cashTotal(currency, value);
    if (total <= 0) return [];
    const have = new Map<number, number>();
    for (const s of supply) {
      if (s.currency !== currency) continue;
      have.set(s.denomination, (have.get(s.denomination) ?? 0) + s.quantity);
    }
    const plan: CoinLine[] = [];
    let remaining = total / Currency.of(currency).minorPerUnit;
    for (const d of Currency.of(currency).denominations) {
      const avail = have.get(d.value) ?? 0;
      const want = Math.min(Math.floor(remaining / d.value), avail);
      if (want > 0) {
        plan.push({ currency, denomination: d.value, count: want });
        remaining -= want * d.value;
      }
    }
    return remaining === 0 ? plan : null;
  }
}
