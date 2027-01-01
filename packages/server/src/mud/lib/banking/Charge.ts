/**
 * Charge — the uniform settlement primitive's data: the thing owed.
 *
 * A Charge is `amount + payee + reason`, either **presented** (a seller/the
 * bar prices it from its stance — the payer never types the number: ordering
 * a drink, settling a tab) or **stated** (a payer-initiated transfer/gift).
 * Settlement is one flow (`BankingApi.settle`) whatever the kind and
 * whatever the {@link SettlementMethod} — the method is a *parameter*, never
 * a verb-per-method, and the payee is indifferent to how it cleared (the
 * `ContainmentApi.move` uniform-surface / polymorphic-internals pattern).
 *
 * On-ledger settlement credits `payeeAccountId` (plus any `splits` — the
 * remittance-split seam: a cut routed to a third-party account alongside the
 * main movement, reusable for service fees / tips / a later sales tax). Cash
 * settlement hands coin to `payeeContainer` instead (off the governed
 * ledger). A presented purchase carries `category` for the P&L line.
 */

import type { Money } from "./Money";
import type { PnlCategory } from "./LedgerEntry";
import type { Stuff } from "../stuff/Stuff";
import type { Container } from "../spatial/Container";

/** A cut routed to a third-party account alongside the main movement. */
export interface RemittanceSplit {
  /** The third-party account credited. */
  accountId: string;
  /** The cut, in the charge's currency. */
  amount: Money;
  /** The P&L line this cut rolls up into (e.g. `tax`, `tip`). */
  category?: PnlCategory;
}

export interface Charge {
  /** The total owed (the payer's debit). */
  amount: Money;
  /** Why — the memo carried into the ledger / scene. */
  reason: string;
  /** Presented (seller-priced) vs stated (payer-initiated). */
  presented: boolean;
  /** On-ledger destination — the payee's account. */
  payeeAccountId: string;
  /**
   * The person being paid, when it is one: the row names them where the
   * account is their ground's and not their own (alpha-money D6).
   */
  payeeKey?: string;
  /** Off-ledger destination — the receiver of cash (for the cash method). */
  payeeContainer?: Stuff & Container;
  /**
   * The good bought, where it is somebody else's and not the seller's own: a
   * seat that buys for a place may buy it only as stock (alpha-money W5).
   */
  good?: Stuff;
  /** Cuts routed to third-party accounts alongside the main leg. */
  splits?: RemittanceSplit[];
  /** The P&L line the main leg rolls up into (default `sales`). */
  category?: PnlCategory;
  /**
   * The part of the amount that is the payee's taxable revenue — ⭐ the sales
   * tax on it rides the SALE'S OWN posting (money-sweep W4): legs from the
   * payee's account to the treasury, in the same transaction id, so a sale
   * and its tax can never be half-posted. `settle` keeps that tax with the
   * payee: a creditor's repayment share is taken from what is left, and a
   * charge whose own splits leave the payee less than the tax is refused
   * (`splits-exceed`) before any leg posts. Absent = no tax (issue #128).
   */
  taxableMinor?: number;
  /**
   * Where the sale happened (the venue fixture) — the tax's covering
   * locality takes its share when it keeps a treasury of its own (energy
   * build D12). Absent: the whole tax goes to the realm.
   */
  taxAt?: Stuff | null;
  /**
   * ⭐ The reader the payer shows their line to (the Exchange build, D4): a
   * terminal a restricted carrier — a travel card — shows the line to. Set
   * by one caller (the TPA fare); absent means the payer's own use.
   */
  reader?: Stuff | null;
}

/**
 * How a charge clears — the method is the parameter. `credential` may carry
 * a `fromBank` to route this one payment from a specific linked account
 * (the `pay --from <bank>` override) without disturbing the active setting.
 * ⭐ `any` (money-sweep W4) lets the primitive choose: the credential when it
 * would clear, else coin — chosen BEFORE anything posts, so a card posting
 * that throws after it posted is never followed by a cash charge.
 */
export type SettlementMethod =
  | { kind: "cash" }
  | { kind: "credential"; fromBank?: string }
  | { kind: "any" };

/**
 * ⭐ Which leg a settlement would clear by, and for how much (first-hour
 * W0): `credential` and `cash` both pay the amount exactly — one coin at
 * the ledger's unit makes any amount (Money Act 4.1). Read without acting — the same preconditions
 * `settle` checks, asked first.
 */
export interface SettleQuote {
  by: "credential" | "cash";
  pays: Money;
}

/** A receipt the settlement scene reads to name what cleared (and how). */
export interface SettlementReceipt {
  method: "cash" | "credential";
  /** The routed account (credential method) — for the scene + corpo lookup. */
  accountId?: string;
  /** The routing account's corpo affiliation (credential method). */
  corpoKey?: string;
  /** The `bank_ledger` transaction the legs rode — the link a contract event records (economic bootstrap D12). */
  txId?: string;
}

/**
 * ⭐ Why a settlement did not clear, as a reason a caller can switch on
 * (controller-liquidity W7c, C46): `tip` falls back to the account transfer
 * only when the payer is short of coin, and used to fall back on ANY
 * failure because the only signal was a thrown sentence.
 *  - `no-payer` — nobody is acting.
 *  - `cannot-hold-coin` — the payer is not a container (cash method).
 *  - `insufficient-coin` — not enough coin in hand.
 *  - `needs-payee` — cash with no receiver and no account to bridge to.
 *  - `splits-exceed` — the riders are more than the charge.
 *  - `insufficient-funds` — the account cannot cover it.
 *
 * ⭐ Thrown as a `Refusal` (`lib/errors.ts`, failure-model D3) with these
 * codes, each a platform reason row; this union is the list of codes the
 * settlement throws. The root words an uncaught one from its row.
 */
export type SettleRefusalReason =
  | "no-payer"
  | "cannot-hold-coin"
  | "insufficient-coin"
  | "needs-payee"
  | "splits-exceed"
  | "insufficient-funds";

