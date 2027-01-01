/**
 * BankTransaction — the conservation rule, as a pure value-object.
 *
 * A transaction is a `kind` plus a list of {@link LedgerLeg} transfers. The
 * **conservation invariant** is structural: each leg's counterparties are
 * constrained by its kind, so money can be created or destroyed *only* by a
 * mint/drain against the issuance sentinel, converted coin↔balance *only*
 * across the cash bridge, and otherwise merely moved between real accounts.
 * {@link BankTransaction.assertConserving} enforces this and **throws** on a
 * breach (the crafting/containment discipline: contract violations are
 * exceptions, not boolean flags).
 *
 * Kept pure and side-effect free so it runs *before* any persistence (the
 * throw is the same with or without a DB connection) and is independently
 * testable — the seam the conservation invariant test drives directly.
 * {@link BankingLogic} `postTransaction` calls it, then persists; nothing
 * else writes a {@link LedgerEntry}.
 */

import { Account } from "./Account";
import type { LedgerKind, PnlCategory } from "./LedgerEntry";

/** One transfer leg: `amount` positive minor units, `from` → `to`. */
export interface LedgerLeg {
  /** Debited account id (or a sentinel). */
  from: string;
  /** Credited account id (or a sentinel). */
  to: string;
  /** Positive minor units moved by this leg. */
  amount: number;
  /**
   * The currency this leg is denominated in. Required on every leg.
   *
   * ⚠⚠ Both endpoints are always denominated the same. See
   * {@link BankTransaction.assertConserving}.
   */
  currency: string;
  /** The P&L line this leg rolls up into. */
  category?: PnlCategory;
  /** Free-text note for the row. */
  memo?: string;
  /**
   * ⭐ The person at this leg's end, when they keep no account and the money
   * is their ground's (alpha-money D6): who was paid, or who paid. The row's
   * `toParty`. ⭐⭐ A leg whose two ends are ONE account names them always: it
   * is money that went out to them and came straight back (D7), which moves
   * nothing and is a line all the same.
   */
  toParty?: string;
}

/**
 * @internal every caller of this class sits in the `banking` subsystem —
 * it is that subsystem's private collaborator, not author surface.
 */
export class BankTransaction {
  /**
   * Validate every leg against what its `kind` may touch, throwing on the
   * first breach. The conservation chokepoint's pure half.
   */
  public static assertConserving(kind: LedgerKind, legs: LedgerLeg[]): void {
    if (legs.length === 0) {
      throw new Error(
        `BankTransaction: a '${kind}' transaction must have at least one leg`
      );
    }
    // ⚠⚠ THE NO-CROSSING RULE — a permanent invariant, not a seam.
    //
    // Conservation is N independent domains, one per currency. A leg that
    // crossed would create money in one and destroy it in another: an
    // invisible mint, which is the one bug class an economy cannot recover
    // from. There is no flag, option or kind that permits it, and there is
    // no conversion path to light up later — currencies are goods, bought
    // and sold in the market that already exists at whatever price people
    // pay. Nothing in this codebase asks what one currency is worth in
    // another, and nothing ever should.
    const currency = legs[0]!.currency;
    if (!currency) {
      throw new Error(
        `BankTransaction: every leg of a '${kind}' transaction must carry a currency`
      );
    }
    for (const leg of legs) {
      if (!leg.currency) {
        throw new Error(
          `BankTransaction: every leg of a '${kind}' transaction must carry a currency`
        );
      }
      if (leg.currency !== currency) {
        throw new Error(
          `BankTransaction: a transaction may not cross currencies ` +
            `(${currency} vs ${leg.currency}) — this is a permanent invariant`
        );
      }
    }
    for (const leg of legs) {
      if (!Number.isInteger(leg.amount) || leg.amount <= 0) {
        throw new Error(
          `BankTransaction: leg amount must be a positive integer (got ${leg.amount})`
        );
      }
      if (leg.from === leg.to && !leg.toParty) {
        throw new Error(
          `BankTransaction: a leg cannot move money to itself (${leg.from}) ` +
            `unless it says who it went out to and came back from`
        );
      }
      BankTransaction.assertLegKind(kind, leg);
    }
  }

  /** The per-kind counterparty rule for one leg. */
  private static assertLegKind(kind: LedgerKind, leg: LedgerLeg): void {
    const fromSentinel = Account.isSentinel(leg.from);
    const toSentinel = Account.isSentinel(leg.to);
    switch (kind) {
      case "transfer":
      case "payment":
      case "wage":
      case "tax":
      case "escrow-hold":
      case "escrow-release":
      case "escrow-revert":
      case "draw":
      case "advance":
      case "repayment":
      case "appropriation":
      case "escheat":
        // Pure on-ledger movement — both sides must be real accounts, or
        // the posting would create/destroy money outside a logged mint.
        // The escrow family moves through a per-contract REAL account
        // (never a sentinel — a sentinel has no balance row, which would
        // take held funds out of the reconcile audit while in flight).
        if (fromSentinel || toSentinel) {
          throw new Error(
            `BankTransaction: a '${kind}' leg must move between real ` +
              `accounts (got ${leg.from} → ${leg.to}); only mint/drain may ` +
              `touch the issuance sentinel.`
          );
        }
        break;
      case "mint":
        // Issuance → a real account (credit a balance) OR the cash bridge
        // (mint physical coin into the world). Both grow supply.
        if (leg.from !== Account.ISSUANCE) {
          throw new Error(
            `BankTransaction: a 'mint' leg must be sourced from issuance ` +
              `(got ${leg.from} → ${leg.to}).`
          );
        }
        if (toSentinel && leg.to !== Account.CASH_BRIDGE) {
          throw new Error(
            `BankTransaction: a 'mint' leg may target a real account or the ` +
              `cash bridge, not ${leg.to}.`
          );
        }
        break;
      case "drain":
        // A real account OR the cash bridge → issuance. Both shrink supply.
        if (leg.to !== Account.ISSUANCE) {
          throw new Error(
            `BankTransaction: a 'drain' leg must sink to issuance ` +
              `(got ${leg.from} → ${leg.to}).`
          );
        }
        if (fromSentinel && leg.from !== Account.CASH_BRIDGE) {
          throw new Error(
            `BankTransaction: a 'drain' leg may come from a real account or ` +
              `the cash bridge, not ${leg.from}.`
          );
        }
        break;
      case "deposit":
        // ⭐ A sale paid in coin carries its own tax (money-sweep W4, #278):
        // the seller's account → a treasury, real to real, in the deposit's
        // own transaction — never a second posting that could half-fail.
        if (leg.category === "tax" && !fromSentinel && !toSentinel) break;
        if (leg.from !== Account.CASH_BRIDGE || toSentinel) {
          throw new Error(
            `BankTransaction: a 'deposit' leg must be the cash bridge → a ` +
              `real account (got ${leg.from} → ${leg.to}).`
          );
        }
        break;
      case "withdraw":
        // ⭐ A withdrawal carries its own fee (money-sweep finalize): the
        // customer's account → the branch and the corpo, real to real, in
        // the withdrawal's own transaction — charged with the coin, never
        // after it is handed over.
        if (leg.category === "fee" && !fromSentinel && !toSentinel) break;
        if (leg.to !== Account.CASH_BRIDGE || fromSentinel) {
          throw new Error(
            `BankTransaction: a 'withdraw' leg must be a real account → the ` +
              `cash bridge (got ${leg.from} → ${leg.to}).`
          );
        }
        break;
      default: {
        // Exhaustiveness backstop — a kind this switch doesn't name would
        // otherwise fall through *unchecked* (the audit's one genuine hole).
        // The `never` binding makes a new LedgerKind a compile error here.
        const unhandled: never = kind;
        throw new Error(
          `BankTransaction: no counterparty rule for kind '${String(unhandled)}'`
        );
      }
    }
  }

  /**
   * The net supply change a conserving transaction produces: mint adds,
   * drain removes, everything else is supply-neutral.
   */
  public static supplyDelta(
    kind: LedgerKind,
    legs: LedgerLeg[]
  ): { currency: string; minted: number; drained: number; lanes: Record<string, { minted: number; drained: number }> } {
    // Safe after assertConserving: every leg shares one currency.
    const currency = legs[0]?.currency ?? "";
    const total = legs.reduce((sum, leg) => sum + leg.amount, 0);
    // Per lane — by the leg's category — so a lane's outstanding is a
    // running sum and never a scan (economic bootstrap W9).
    const lanes: Record<string, { minted: number; drained: number }> = {};
    if (kind === "mint" || kind === "drain") {
      for (const leg of legs) {
        const category = leg.category ?? "other";
        const cur = lanes[category] ?? { minted: 0, drained: 0 };
        if (kind === "mint") cur.minted += leg.amount;
        else cur.drained += leg.amount;
        lanes[category] = cur;
      }
    }
    if (kind === "mint") return { currency, minted: total, drained: 0, lanes };
    if (kind === "drain") return { currency, minted: 0, drained: total, lanes };
    return { currency, minted: 0, drained: 0, lanes };
  }
}
