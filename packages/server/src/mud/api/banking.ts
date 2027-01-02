/**
 * BankingApi — the gated surface for the monetary substrate: cash, accounts,
 * the append-only ledger, and the central-bank faucet/sink.
 *
 * **Append-only log → rebuildable materialized balance** (the `lib/standing/`
 * precedent — renown / consumer / producer), with one hard addition:
 * **conservation**. Money is neither created nor destroyed except by the
 * central bank's logged mint/drain; every other posting is balanced. The
 * invariant is enforced at a single sealed chokepoint (`postTransaction`)
 * inside the logic singleton — the only code path that writes a
 * `LedgerEntry` or mutates an `AccountBalance`.
 *
 * This Api is a thin forwarding shell: the logic lives in the
 * hot-reloadable {@link BankingLogic} singleton at `/platform/idea/api/banking`,
 * reached synchronously via `StuffApi.singletonSync`. `dest /platform/idea/api/banking`
 * reloads it.
 *
 * ⭐⭐ **The reserve's doors name their callers** (money-sweep D7): each
 * door that makes or unmakes money is gated HERE to the code that calls it
 * (the table below), and the logic checks the Governor's seat where the
 * money moves and refuses `eval`. `mint` and `issueCash` have no
 * production caller at all, so they exist only in a test world.
 *
 * | door | callers |
 * |---|---|
 * | `mint`, `issueCash` | `@TestOnly` |
 * | `override` | `ReserveOverrideController` |
 * | `retire` | `ReserveRetireController`, `TestHarnessLogic` |
 * | `windowAdvance`, `windowRepay` | `ContractLogic` |
 * | `drain` | the energy pack's `PowerLedger` |
 * | `payTerms` | a shelf/stock (`ConsignmentShelfMixin`), `PowerLedger`, a brain's agent (the potash ash round) |
 * | `disburse` | `ContractLogic`, `EmploymentLogic` |
 */

import { Money } from "../lib/banking/Money";
import type { Refusal } from "../lib/errors";
import type { CurrencyTag } from "../lib/banking/Money";
import { Currency } from "../lib/banking/Currency";
import type {
  CurrencyRecord,
  Denomination,
} from "../lib/banking/Currency";
import { Account } from "../lib/banking/Account";
import type LedgerEntry from "../lib/banking/LedgerEntry";
import type {
  LedgerKind,
  PnlCategory,
  LedgerEntryFields,
  ProfitAndLoss,
  ReconcileResult,
  FullReconcileResult,
  BootAuditReport,
  EscrowHoldResult,
  HeldWageRequest,
  HeldWagePaid,
  WageAsideRequest,
  WageSetAside,
} from "../lib/banking/LedgerEntry";
import type { Container } from "../lib/spatial/Container";
import type { LedgerLeg } from "../lib/banking/Transaction";
import type { Bank } from "../lib/banking/Bank";
import type { CoffersRight } from "../lib/banking/CoffersRight";
import type { PaymentCredential } from "../lib/credential/Credential";
import type { CredentialWallet } from "../lib/credential/CredentialWallet";
import type {
  Charge,
  SettlementMethod,
  RemittanceSplit,
  SettlementReceipt,
  SettleQuote,
} from "../lib/banking/Charge";
import { type SettleRefusalReason } from "../lib/banking/Charge";
import type AccountBalance from "../lib/banking/AccountBalance";
import { Stuff } from "../lib/stuff/Stuff";
import type { Stackable } from "../lib/stuff/Stackable";
import { StuffApi } from "./stuff";
import { HotReloadApi } from "./hot-reload";
import { BankingLogic } from "../platform/idea/api/BankingLogic";
import type { PerpetualReconcile, ReserveDashboard, PriceIndex } from "../platform/idea/api/BankingLogic";
import { fileURLToPath } from "url";
import { SecurityApi } from './security';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Mixins } from '../lib/mixin';
import { AppApi } from './app';
import { AppSettingKeys } from '../lib/config/AppSettings';

export { Money, Account, Currency };
export type { PerpetualReconcile, ReserveDashboard, PriceIndex, SettleRefusalReason };
export type {
  CurrencyTag,
  CurrencyRecord,
  Denomination,
  LedgerKind,
  PnlCategory,
  LedgerEntryFields,
  ProfitAndLoss,
  ReconcileResult,
  FullReconcileResult,
  BootAuditReport,
  EscrowHoldResult,
  HeldWageRequest,
  HeldWagePaid,
  WageAsideRequest,
  WageSetAside,
  LedgerLeg,
  Charge,
  SettlementMethod,
  RemittanceSplit,
  SettlementReceipt,
  SettleQuote,
  PaymentCredential,
  CredentialWallet,
};

const LOGIC_PATH = "/platform/idea/api/banking";
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/BankingLogic", import.meta.url),
);

/* ── The reserve's door gates (money-sweep D7) ── */
const FromContractLogic = SecurityPolicies.FromModule("/platform/idea/api/ContractLogic#ContractLogic");
const FromPowerLedger = SecurityPolicies.FromModule("/system/energy/idea/PowerLedger");
/** A shift is the employment engine's to set aside for and to pay. */
const ShiftWageCallers = SecurityPolicies.FromModule("/platform/idea/api/EmploymentLogic#EmploymentLogic");
const OverrideCallers = SecurityPolicies.FromModule("/platform/idea/cmd/banking/reserve/ReserveOverrideController");
const SupplyCallers = SecurityPolicies.FromModule("/platform/idea/cmd/banking/reserve/ReserveSupplyController");
const RetireCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule("/platform/idea/cmd/banking/reserve/ReserveRetireController"),
  SecurityPolicies.FromModule("/platform/idea/api/TestHarnessLogic#TestHarnessLogic"),
  // Closing an account retires what its characters held (front-page D15).
  SecurityPolicies.FromModule("/platform/idea/api/PlayerLogic#PlayerLogic"),
);
const PayTermsCallers = SecurityPolicies.AnyOf(
  // A shop's counter or a consignment shelf paying its supplier (a `Stock`
  // composes the shelf).
  SecurityPolicies.FromMixin(Mixins.ConsignmentShelf),
  FromPowerLedger,
  // ⚠ The potash ash round: a brain runs as its agent (`runAsSelf`), so the
  // caller a gate sees is the NPC, never the brain module — and an NPC, who
  // keeps no account, pays only from where money sent to THEM lands: the
  // coffers of the ground they work on, never an account somebody else holds.
  SecurityPolicies.FromMixin(Mixins.Behaved, {
    where: async (caller, _target, _method, args) => {
      const payer = args[0];
      if (typeof payer !== "string" || !(caller instanceof Stuff)) return false;
      const self = caller.getIdentityPath();
      return self !== null && (await BankingApi.receivingAccountOf(self)) === payer;
    },
  }),
);
const CoffersReaders = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule("/platform/idea/cmd/banking/coffers/CoffersShowController"),
  SecurityPolicies.FromModule("/platform/idea/cmd/banking/coffers/CoffersBookController"),
);
const DisburseCallers = SecurityPolicies.AnyOf(
  FromContractLogic,
  SecurityPolicies.FromModule("/platform/idea/api/EmploymentLogic#EmploymentLogic"),
);
/** A coin about itself: the write-off's one caller is `CashMixin.onDestruct` (D7). */
const FromCash = SecurityPolicies.FromMixin(Mixins.Cash);
const NO_MINT =
  "Nothing in the game mints by hand: the reserve's issuance is the Arrival Note, a withdrawal, a wage — `reserve override` is the Governor's.";

/** Resolve the HMR-able BankingLogic singleton (sync). */
function logic(): BankingLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new (
        (HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, "BankingLogic") as
          typeof BankingLogic | null) ?? BankingLogic
      )(),
  );
}

/** What a house pays a customer for something it ruined. */
export interface IndemnifyRequest {
  /** The paying house's operating account. */
  houseAccountId: string;
  /** The paying house's organization path — whose seats may not be paid. */
  housePath: string;
  /** The customer's durable person key (`getIdentityPath()`). */
  payeeKey: string;
  amount: Money;
  memo: string;
}

export type IndemnifyResult =
  | { ok: true }
  | {
      ok: false;
      reason: "self-dealing" | "house-short" | "no-account" | "nothing-owed" | "no-persistence" | "cover-shut";
    };

/**
 * The proprietor's draw, answered (controller-liquidity C32): the refusal
 * is a REASON the verb words, never a sentence it pattern-matches.
 * `business-short` — the business holds less than the draw;
 * `no-account` — the proprietor keeps no account to draw into;
 * `frozen` — the business account is frozen.
 */
export type DrawResult =
  | { ok: true }
  | { ok: false; reason: "business-short" | "no-account" | "frozen" };

/**
 * ⭐ Which bank a `bank` verb means (the Exchange build): the institution
 * key, and the counter here when the verb is at one (cash needs it).
 */
export type BankAnswer =
  | { ok: true; bank: string; counter: (Stuff & Bank) | null }
  | {
      ok: false;
      /** `no-bank-here` · `bank-which` · `bank-unknown`, or the bank app's own refusal (its works, its license — #191). */
      reason: string;
      facts: Record<string, string>;
    };

/** A ground's coffers (`BankingApi.coffersOf`): whose, which account, kept where. */
export interface CoffersView {
  /** The ground whose coffers they are — not always the ground asked about. */
  extent: string;
  accountId: string;
  /** The institution keeping them now: the Land Bank, unless they were moved; the Central Bank for the treasury's. */
  bank: string;
}

/** A sum for coffers as it was typed, and what it is for. */
export interface CoffersAsked {
  amount: string;
  why: string;
}

/** Why coffers said no: a reason row words it. */
export interface CoffersRefusal {
  ok: false;
  reason: string;
  facts: Record<string, string | Stuff>;
}

/** What `coffers put`, `take` and `pay` did, for the row that says it. */
export type CoffersAct =
  | { ok: true; facts: { amount: string; why: string; ground: string; holds: string; payee?: Stuff } }
  | CoffersRefusal;

/** One line of coffers, told from their side. */
export interface CoffersLine {
  /** The game second it was posted. */
  at: number;
  /** Whoever was at the other end, by name, or `''`. */
  who: string;
  /** What it was for. */
  why: string;
  /** Signed; money that came straight back has no sign. */
  amount: string;
  /** The act it was part of, or `''` for work nobody chose. */
  act: string;
}

/** Coffers as one of those who hold them reads them (`BankingApi.coffersBook`). */
export interface CoffersBook {
  ok: true;
  /** What they are called, mid-sentence. */
  ground: string;
  /** Whether the ground asked about has none of its own. */
  elsewhere: boolean;
  holds: Money;
  lines: CoffersLine[];
  /** What went out and came straight back, in the same span: how much (`''` for none), and for what. */
  back: { amount: string; for: string[] };
}

export class BankingApi {
  /**
   * Mint money into an account — the central-bank faucet. Supply grows by
   * `amount`; one logged `mint` row from the issuance sentinel to the
   * target. Developer-gated at the verb layer; the actor is the
   * context-derived author, never a parameter.
   */
  @TestOnly(NO_MINT)
  public static async mint(
    toAccountId: string,
    amount: Money,
    memo = "",
    category: PnlCategory = "float",
  ): Promise<void> {
    return logic().mint(toAccountId, amount, memo, category);
  }

  /**
   * Drain money out of an account — the central-bank sink. Supply shrinks
   * by `amount`; one logged `drain` row to the issuance sentinel. Throws if
   * the account holds less than `amount`. `category` is the P&L line it
   * reads under (`utility` for a power utility's imports — power-utility
   * D11); `other` by default, as it always posted.
   */
  @CallSecurity(FromPowerLedger)
  public static async drain(
    fromAccountId: string,
    amount: Money,
    memo = "",
    category: PnlCategory = "other",
  ): Promise<void> {
    return logic().drain(fromAccountId, amount, memo, category);
  }

  /**
   * ⭐ The write-off where coin dies (money-sweep D4): one `drain` from the
   * cash bridge to issuance, category `shrinkage` — the attributed tier of
   * the write-off. Its ONE caller is a coin destroyed with value
   * (`CashMixin.onDestruct`), which is synchronous, so the posting is
   * enqueued in the ledger's order and not awaited; a failure to post is
   * logged, and the boot audit's residual covers a posting that never lands.
   * Not `drain`: destroyed coin has no account.
   */
  @CallSecurity(FromCash)
  public static recordShrinkage(currency: string, minor: number, where: string): void {
    logic().recordShrinkage(currency, minor, where);
  }

  /**
   * A creditor funds a borrower — one `advance` leg, real→real, floor-
   * checked. A bank's loan, the treasury's opening advance, a working-
   * capital draw. Returns the transaction id.
   */
  public static async advance(
    fromAccountId: string,
    toAccountId: string,
    amount: Money,
    memo: string,
  ): Promise<string> {
    return logic().advance(fromAccountId, toAccountId, amount, memo);
  }

  /**
   * ⭐ Escheat (economic bootstrap D17): `amount` from a real account to the
   * treasury — category `escheat` (an estate passing) or `recovery` (an
   * open note recovered from the balance that secured it). Conserving.
   */
  public static async escheat(
    fromAccountId: string,
    amount: Money,
    category: "escheat" | "recovery",
    memo: string,
  ): Promise<string> {
    return logic().escheat(fromAccountId, amount, category, memo);
  }

  /**
   * ⭐ Reclaim (D17): unclaimed property paid by the treasury to a returning
   * member (or passed to a beneficiary) — kind `repayment`, category
   * `unclaimed`. The perpetual rule reconciles first; the treasury cannot
   * refuse a claim.
   */
  public static async reclaim(toAccountId: string, amount: Money, memo: string): Promise<string> {
    return logic().reclaim(toAccountId, amount, memo);
  }

  /**
   * A house pays its supplier: one `payment` leg, payer → supplier,
   * all-or-throw. No ownership check — the verb pays as the house; the floor
   * applies. `category` is the P&L line: `terms` (the default — a shop
   * paying for a terms good that sold, which the rung-1 gate counts),
   * `utility` (a premises paying its power utility, the credit back, and a
   * utility paying a source for what it supplied — power-utility S12).
   * A `utility` leg's `memo` is one neutral body (`12.4 kWh at the general
   * store`) that each side reads with its own prefix
   * (`LedgerEntry.memoFor`). `payeeKey` is who is being paid, for the row of
   * somebody who keeps no account.
   */
  @CallSecurity(PayTermsCallers)
  public static async payTerms(
    shopAccountId: string,
    supplierAccountId: string,
    amount: Money,
    memo: string,
    category: "terms" | "utility" = "terms",
    payeeKey?: string,
  ): Promise<string> {
    return logic().payTerms(shopAccountId, supplierAccountId, amount, memo, category, payeeKey);
  }

  /**
   * ⭐⭐ Where money sent to `key` lands (alpha-money D6) — a player, a house,
   * an institution or anybody else, by identity path. A player's own account,
   * or null when they have none (they are paid in coin); a house's own, or
   * its ground's coffers; for a person who is not a player, the coffers of
   * the ground they work on (`at`, the house this is paid for work at, else
   * whoever employs them, else where they belong). Null on ground nobody
   * holds. Ask this of a payee, and `primaryAccountIdOf` of a payer.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async receivingAccountOf(key: string, at?: string): Promise<string | null> {
    return logic().receivingAccountOf(key, at);
  }

  /**
   * Test seam: what a row would say of `amount` moved from `from` to `to` under
   * `right` by whoever is acting, or the refusal. It posts nothing.
   */
  @TestOnly("The check on coffers is asked by the door that posts: a payment, a wage, `treasury appropriate`.")
  public static async _clearsForTesting(right: CoffersRight, from: string, to: string, amount: Money): Promise<string> {
    return logic()._clearsForTesting(right, from, to, amount);
  }

  /**
   * The account the house at `key` (its account path) is ALREADY paid from, or
   * null: a company's if it has opened one, else its ground's coffers.
   * `EmploymentApi.operatingAccountOf` for asking without acting: it opens no
   * company's account and lends nothing, so it is the read before a sale, and
   * the one that takes the account off somebody (a seat ended, a body died).
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async standingAccountOf(key: string): Promise<string | null> {
    return logic().standingAccountOf(key);
  }

  /**
   * ⭐⭐ The **coffers** the ground at `path` pays from and is paid into
   * (alpha-money D1–D3): whose they are, the account, and the bank keeping
   * it now. Opened on nothing at first touch. Null for ground nobody holds.
   * Ground that uses the Compact's answers the treasury's own account. It
   * says nothing of what they hold.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async coffersOf(path: string): Promise<CoffersView | null> {
    return logic().coffersOf(path);
  }

  /**
   * ⭐ The coffers the ground at `path` pays from, as the one asking may read
   * them: what they hold, and their lines. `today`'s leave out what went out
   * and came straight back, which has a sum of its own; `all` is every line.
   * Refused to anybody who is not one of those who hold that ground.
   */
  @CallSecurity(CoffersReaders)
  public static coffersBook(path: string, span: "today" | "all"): Promise<CoffersBook | CoffersRefusal> {
    return logic().coffersBook(path, span);
  }

  /**
   * ⭐ Put money of your own into the coffers the ground at `path` pays from:
   * out of your bank, or your hand, whichever covers it. Anybody may.
   */
  @CallSecurity(SecurityPolicies.FromModule("/platform/idea/cmd/banking/coffers/CoffersPutController"))
  public static coffersPut(path: string, asked: CoffersAsked): Promise<CoffersAct> {
    return logic().coffersPut(path, asked);
  }

  /**
   * ⭐⭐ Take money out of the coffers the ground at `path` pays from, into your
   * bank, or your hand if you have none. Whoever holds that ground may; where
   * more than one does, another of them has to say yes.
   */
  @CallSecurity(SecurityPolicies.FromModule("/platform/idea/cmd/banking/coffers/CoffersTakeController"))
  public static coffersTake(path: string, asked: CoffersAsked): Promise<CoffersAct> {
    return logic().coffersTake(path, asked);
  }

  /** {@link coffersTake}, to a player: their bank, or coin if they have none and are here. */
  @CallSecurity(SecurityPolicies.FromModule("/platform/idea/cmd/banking/coffers/CoffersPayController"))
  public static coffersPay(path: string, payee: Stuff, asked: CoffersAsked): Promise<CoffersAct> {
    return logic().coffersPay(path, payee, asked);
  }

  /**
   * The treasury's account id — the ONE state account, `/compact/executive/organization/treasury`'s,
   * custodied at the Central Bank; opened on first touch (economic
   * bootstrap D9).
   */
  public static async treasuryAccountId(currency: string): Promise<string> {
    return logic().treasuryAccountId(currency);
  }

  /**
   * ⭐ The perpetual rule — lane two: the reserve buys the state's perpetual
   * up to `reserve.moneyPerActiveMember × active members`, minting the
   * shortfall into the treasury; never redeems. Runs on every treasury
   * touch. Returns what it computed and what (if anything) it minted.
   */
  public static async reconcilePerpetual(currency: string): Promise<PerpetualReconcile> {
    return logic().reconcilePerpetual(currency);
  }

  /**
   * ⭐ The window — lane one: a chartered bank presents secured paper and
   * receives `amount` (the principal already cut by the haircut) as a
   * `mint` into its account, category `window`, memo the contract. The
   * contract face is the only caller. ⚠ Throws while the window is shut
   * (`reserve.windowOpen` 0 — the alpha's setting); the loan refuses first.
   */
  @CallSecurity(FromContractLogic)
  public static async windowAdvance(
    bankAccountId: string,
    amount: Money,
    contractId: string,
  ): Promise<void> {
    return logic().windowAdvance(bankAccountId, amount, contractId);
  }

  /**
   * The window's reversal: the bank repays the reserve and the money is
   * extinguished (a `drain`) — as much of `amount` as the bank's account
   * holds. Returns the minor units drained; the rest is the caller's to
   * keep on its record (money-sweep Q4).
   */
  @CallSecurity(FromContractLogic)
  public static async windowRepay(
    bankAccountId: string,
    amount: Money,
    contractId: string,
  ): Promise<number> {
    return logic().windowRepay(bankAccountId, amount, contractId);
  }

  /**
   * The Governor's recorded emergency mint — the one hand-typed number
   * left: `amount` into `toAccountId`, category `override`, memo the
   * reason, actor the officer from context. Refuses an empty reason.
   */
  @CallSecurity(OverrideCallers)
  public static async override(
    toAccountId: string,
    amount: Money,
    reason: string,
  ): Promise<void> {
    return logic().override(toAccountId, amount, reason);
  }

  /**
   * ⭐ The Governor's recorded retirement — the override's inverse: `amount`
   * from `fromAccountId` back to the reserve (a `drain`, category `retire`,
   * memo the reason, actor the officer from context), so the money supply
   * falls by it. Refuses an empty reason; throws `Refusal('retire-over-balance')`
   * — posting nothing — when the account holds less than `amount`.
   */
  @CallSecurity(RetireCallers)
  public static async retire(
    fromAccountId: string,
    amount: Money,
    reason: string,
  ): Promise<void> {
    return logic().retire(fromAccountId, amount, reason);
  }

  /**
   * The Minister of Finance spends: an `appropriation` leg to `toOwnerKey`'s
   * primary account. The perpetual rule reconciles first; refuses below
   * balance. Returns the transaction id.
   *
   * ⭐ `opts.fromOwnerPath` sources the money from **that owner's** primary
   * account instead of the realm treasury — a locality paying its own bill
   * from its own budget Business. Absent = the realm treasury (the default,
   * envelope's behavior). A transfer either way; the sealed chokepoint and
   * conservation are untouched.
   */
  public static async appropriate(
    toOwnerKey: string,
    amount: Money,
    memo: string,
    opts?: { fromOwnerPath?: string },
  ): Promise<string> {
    return logic().appropriate(toOwnerKey, amount, memo, opts);
  }

  /**
   * Cash genesis as a WITHDRAWAL: a `withdraw` leg from `accountId` to the
   * cash bridge plus the coin into `into`. Supply-neutral, floor-checked.
   * The Arrival Note's principal and an unbanked wage ride this (a till's
   * float is a transfer to the branch's till account — money-sweep D9);
   * {@link issueCash} — the mint — survives for the test harness only.
   */
  @CallSecurity(DisburseCallers)
  public static async disburse(
    accountId: string,
    into: Stuff & Container,
    amount: Money,
    category: PnlCategory,
  ): Promise<Stuff> {
    return logic().disburse(accountId, into, amount, category);
  }

  /**
   * The price index over the basket `reserve.indexBasket` names: the mean
   * of every priced key's ask over its authored base, as a whole percentage
   * (one hundred is par). Journalism, never an oracle — the Gazette prints it.
   */
  public static priceIndex(): Promise<PriceIndex> {
    return logic().priceIndex();
  }

  /** The Governor's numbers for one currency — never a total across currencies. */
  public static async reserveDashboard(currency: string): Promise<ReserveDashboard> {
    return logic().reserveDashboard(currency);
  }

  /**
   * The currency a bare amount is denominated in — `banking.compactCurrency`
   * when set, else the only registered currency.
   *
   * ⭐ Moved off `BankingApi.compactCurrency()`, which was a **settings read wearing a
   * value class's name**: the answer comes from an `AppApi` dial and the
   * registry, not from any one currency. 65 call sites across banking,
   * retail, employment and six packs asked a value object a question only
   * the banking system can answer.
   *
   * @throws when the dial is unset and more than one currency is registered
   *   — the compact currency cannot be guessed.
   */
  public static compactCurrency(): string {
    let configured = '';
    try {
      configured = AppApi.setting(AppSettingKeys.bankingCompactCurrency) || '';
    } catch {
      configured = '';
    }
    if (configured) return configured;
    const all = Currency.all();
    const only = all[0];
    if (all.length === 1 && only) return only.key;
    throw new Error(
      'BankingApi.compactCurrency: banking.compactCurrency is unset and more ' +
        'than one currency is registered — the compact currency cannot be guessed',
    );
  }

  /**
   * ⭐ An authored or typed amount of **whole zorkmids** as `Money` — the one
   * conversion from what a person writes (a price on a row, a wage, a dial,
   * `bank withdraw 5`) to what the ledger stores (minor units, hundredths of
   * a zorkmid). Every reader converts once, here; a field whose name ends
   * `Minor` already holds minor and never passes through this.
   *
   * In the compact currency. A fractional `units` is accepted to the
   * hundredth (a dial may be `0.5`); anything finer **throws** — nothing
   * below a hundredth is ever stored.
   */
  public static money(units: number): Money {
    const currency = BankingApi.compactCurrency();
    const scaled = units * Currency.of(currency).minorPerUnit;
    const minor = Math.round(scaled);
    if (!Number.isFinite(scaled) || Math.abs(scaled - minor) > 1e-6) {
      throw new Error(
        `BankingApi.money: ${units} is finer than the currency's smallest unit`,
      );
    }
    return Money.of(minor, currency);
  }

  /**
   * The sync materialized balance of `accountId` (0 for an unknown id).
   * ⚠ A person's balance answers only to that person and the system;
   * anyone else is refused `accounts-not-yours` (privacy-holes D7). An
   * institution's reads for anyone.
   */
  public static balanceOf(accountId: string): Money {
    return logic().balanceOf(accountId);
  }

  /**
   * Drop a circle scope's in-memory balance overlay — the sandbox reap
   * seam (a session's play-money dies with its session; the stamped
   * ledger rows are discarded separately by the PM seam). @internal
   */
  public static discardScopeOverlay(scope: string): void {
    logic().discardScopeOverlay(scope);
  }

  /** The sync total money supply (Σ mints − Σ drains). */
  public static moneySupply(currency: string): Money {
    return logic().moneySupply(currency);
  }

  /**
   * Every ledger row touching `accountId` on either side — the substrate
   * read. ⚠ Answers only the account's owner, an organization's people
   * for its books (`opensBooksTo`), and the system; anyone else is refused
   * `accounts-not-yours` (privacy-holes D6). So does {@link latestDayOf}
   * and {@link profitAndLoss}.
   */
  public static async entriesFor(accountId: string): Promise<LedgerEntry[]> {
    return logic().entriesFor(accountId);
  }

  /**
   * ⭐ The account's legs on one P&L line from the game day of its latest
   * such leg, oldest first — the legs of the most recent settle (a power
   * utility's on `house book`). Empty when it has none.
   */
  public static async latestDayOf(accountId: string, category: PnlCategory): Promise<LedgerEntry[]> {
    return logic().latestDayOf(accountId, category);
  }

  /**
   * Replay the ledger for `accountId` into its balance — the audit seam.
   * Byte-identical to the materialized cache (the rebuild-from-log
   * invariant).
   */
  public static async rebuildBalance(accountId: string): Promise<Money> {
    return logic().rebuildBalance(accountId);
  }

  /** Rebuild the supply aggregate from a full ledger scan — the audit/repair. */
  public static async recomputeSupply(): Promise<void> {
    return logic().recomputeSupply();
  }

  /**
   * ⭐ Re-load the balance and supply mirrors from their rows, after the
   * nightly wipe emptied `bank_accounts` and `bank_supply`. Without it the
   * mirrors still hold the wiped night's money, the perpetual believes it
   * already bought, and the treasury cannot pay a returning character's
   * Arrival Note. The wipe's alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/record#RecordApi'))
  public static async rewarm(): Promise<void> {
    return logic().rewarm();
  }

  /* ───────────────────────── custodial bank ops ───────────────────────── */

  /**
   * Open the acting owner's account at a **bank** (an institution key,
   * e.g. `goodkin` — your account exists at the bank and is serviceable
   * at every branch of it; the verb layer passes the branch's
   * `getBank()`). Idempotent; the first account an owner opens becomes
   * their primary (receive-by-identity default); the bank's `corpoKey`
   * affiliation is recorded on the row. The owner is the context-derived
   * author, never a parameter. Returns the durable account id.
   */
  public static async openAccount(
    bank: string,
    corpoKey: string,
    currency: string
  ): Promise<string> {
    return logic().openAccount(bank, corpoKey, currency);
  }

  /** The acting owner's account id at the `bank` institution. */
  public static async myAccountAt(bank: string): Promise<string | null> {
    return logic().myAccountAt(bank);
  }

  /** Every account the acting owner holds (the multi-account read). */
  public static async accountsOf(): Promise<AccountBalance[]> {
    return logic().accountsOf();
  }

  /**
   * Every account id `ownerKey` holds, its primary first — what a wallet
   * minted fresh at login links again (the wallet app is
   * re-cloned each login, so after a restart it held no account at all).
   */
  public static async accountIdsOf(ownerKey: string): Promise<string[]> {
    return logic().accountIdsOf(ownerKey);
  }

  /** The `ownerKey`'s primary account id — the receive-by-identity target. */
  public static async primaryAccountIdOf(
    ownerKey: string,
  ): Promise<string | null> {
    return logic().primaryAccountIdOf(ownerKey);
  }

  /** The corpo affiliation recorded on an account (readable via corpo). */
  public static async corpoKeyOf(accountId: string): Promise<string | null> {
    return logic().corpoKeyOf(accountId);
  }

  /**
   * The **owner key** recorded on an account — a player path, or a
   * Business's account path. What `buy` reads off the receipt's routing
   * account to decide whom the chattel is stamped to: a business's
   * account active in the wallet means the purchase is the business's.
   */
  public static async ownerKeyOf(accountId: string): Promise<string | null> {
    return logic().ownerKeyOf(accountId);
  }

  /**
   * ⭐ Which bank a `bank` verb means for the acting person (the Exchange
   * build, D9): a bank named (`at goodkin`) among `counter` — the counter
   * here, or `null` — and the bank apps on their line; else the counter; else
   * their one bank app. Two apps and no name refuses `bank-which`; none,
   * `no-bank-here`. It replaces the controller's old *the bank here* read.
   */
  public static bankFor(word: string | undefined, counter: (Stuff & Bank) | null): BankAnswer {
    return logic().bankFor(word, counter);
  }

  /**
   * Link `accountId` into `actor`'s payment credential — the one on their
   * line at the Exchange (the Exchange build: the issuer writes the line
   * directly), else a carried card (an NPC). Returns false when the actor
   * holds none.
   */
  public static linkAccount(actor: Stuff, accountId: string): boolean {
    return logic().linkAccount(actor, accountId);
  }

  /**
   * The inverse: take `accountId` out of the actor's reachable
   * credential. Best-effort; a missing credential is a no-op.
   */
  public static unlinkAccount(actor: Stuff, accountId: string): void {
    return logic().unlinkAccount(actor, accountId);
  }

  /**
   * Transfer balance → balance (conserving); only from your own account.
   * `payeeKey` is who it is for, named on the row when they keep no account.
   */
  public static async transfer(
    fromAccountId: string,
    toAccountId: string,
    amount: Money,
    memo = "",
    payeeKey?: string,
  ): Promise<void> {
    return logic().transfer(fromAccountId, toAccountId, amount, memo, payeeKey);
  }

  /* ──────────────── settlement + the credential ladder ──────────────── */

  /**
   * The uniform settlement primitive — one Charge, one method-as-parameter.
   * Cash hands coin to the payee (off the governed ledger); credential
   * authorizes an on-ledger debit/credit routed through the owning corpo
   * bank (with optional remittance splits). Returns a receipt the scene
   * reads to name what cleared.
   */
  public static async settle(
    charge: Charge,
    method: SettlementMethod,
  ): Promise<SettlementReceipt> {
    return logic().settle(charge, method);
  }

  /**
   * ⭐ Could the person acting pay `amount` now — by their payment
   * credential's balance, or by coin in hand? Read-only; asked BEFORE a
   * service is performed, so a mend nobody can pay for is refused rather
   * than done on the house (repair P1). Name the `payee` account where it is
   * known: what would come straight back needs no money behind it.
   */
  public static canSettle(amount: Money, reader: Stuff | null = null, payee: string | null = null): Promise<boolean> {
    return logic().canSettle(amount, reader, payee);
  }

  /**
   * ⭐ Why the person acting, for whom {@link canSettle} answered no, cannot pay
   * `amount`: the card they show is somebody else's, or they are short of coin.
   * For a board that refuses before a service is done; `settle` says the same itself.
   */
  @CallSecurity(SecurityPolicies.FromMixin(Mixins.PricedOffer))
  public static settleRefusal(amount: Money, reader: Stuff | null = null): Promise<Refusal> {
    return logic().settleRefusal(amount, reader);
  }

  /**
   * ⭐ Which leg `payer` settling `amount` would clear by, and what it would
   * take (first-hour W0): `{ by: 'credential', pays }` exactly, else
   * `{ by: 'cash', pays }`, else null. ⭐ Another person's money is private
   * (#260): a player `payer` who is not the person acting is never read —
   * the answer is null, as for nobody who could pay. `reader` is the
   * terminal the credential would be shown to, as on a `Charge`. The same
   * preconditions `settle` checks, the frozen holder included — read
   * without acting, so a price can be shown as the amount it will take.
   */
  public static quoteSettle(
    payer: Stuff,
    amount: Money,
    reader: Stuff | null = null,
    payee: string | null = null,
  ): Promise<SettleQuote | null> {
    return logic().quoteSettle(payer, amount, reader, payee);
  }

  /**
   * ⭐ The coin `holder` carries (first-hour W0), as cash settlement counts
   * it. A player's answers only to that player and the system (the rule
   * `balanceOf` keeps); anything else reads for anyone.
   */
  public static cashOnHand(holder: Stuff): Money {
    return logic().cashOnHand(holder);
  }

  /** The acting owner's routing payment credential (implant-first), or null. */
  public static activeCredential(): PaymentCredential | null {
    return logic().activeCredential();
  }

  // Note: switching a credential's active account and freezing it are the
  // `PaymentCredential` value-object's own behavior — call `credential
  // .setActiveAccount(id)` / `.setFrozen(true)` directly (the caller holds the
  // record). They were thin forwards through here with no gate to route.

  /**
   * Issue/reissue a payment card linked 1:1 to `accountId`, into inventory —
   * the acting principal's, or `holder`'s when named (the house card a
   * purchasing NPC is dealt at hire; nobody is acting as the NPC then).
   */
  public static async issueCard(
    accountId: string,
    capMinor: number,
    holder?: Stuff,
  ): Promise<Stuff & CredentialWallet> {
    return logic().issueCard(accountId, capMinor, holder);
  }

  /* ──────────────── wages + reporting ──────────────── */

  /**
   * ⭐ A house pays a customer for what it ruined (cleanliness D26) — the
   * laundress's posted cover; named generically so a warranty or an
   * insurer inherits it. Refused, in a reason, when the payee holds a seat
   * at the paying house (self-dealing), the house is short, the payee
   * has no account, or the indemnity is shut (`banking.indemnityOpen`, 0
   * for the alpha — `shut`).
   */
  public static async indemnify(req: IndemnifyRequest): Promise<IndemnifyResult> {
    return logic().indemnify(req);
  }

  /**
   * Pay a wage from an employer account to a worker — the P&L's labor line
   * (`wage`/`wages`) — wherever {@link receivingAccountOf} says they are paid
   * for work at the house `at`. *Who* is employed is authored; this is the
   * payment only. Developer/employer-gated at the verb layer.
   */
  public static async payWage(
    employerAccountId: string,
    workerKey: string,
    amount: Money,
    category: PnlCategory = "wages",
    memo = "wage",
    at?: string,
  ): Promise<void> {
    return logic().payWage(employerAccountId, workerKey, amount, category, memo, at);
  }

  /**
   * Pay the proprietor's **draw** — business account → the proprietor's
   * primary account, kind `draw` (owner take-home is not a wage; the
   * distinct leg kind is the future tax wedge). Solvency-checked: refuses
   * — as a {@link DrawResult} reason, nothing posted — when the business
   * balance is short, the account is frozen, or the proprietor has no
   * account. The verb layer resolves the business from the acting
   * proprietor (participant contract), never a spoofable param. Throws only
   * on a non-positive amount (a caller's bug, not a refusal).
   */
  public static async payDraw(
    businessAccountId: string,
    proprietorKey: string,
    amount: Money,
  ): Promise<DrawResult> {
    return logic().payDraw(businessAccountId, proprietorKey, amount);
  }

  /* ──────────────── escrow (the contract system's agent) ──────────────── */

  /**
   * Hold `amount` for a contract: issuer account → the per-contract escrow
   * account (`escrow:contract:<id>` — a REAL row owned by the contract,
   * custodied at the default commercial bank, so `reconcile` counts held
   * funds throughout). Returns a refusal value on a short issuer balance
   * (no credit); a successful hold carries the ledger `txId` the contract
   * event chain references.
   */
  public static async escrowHold(
    fromAccountId: string,
    contractId: string,
    amount: Money,
  ): Promise<EscrowHoldResult> {
    return logic().escrowHold(fromAccountId, contractId, amount);
  }

  /**
   * Release held funds to the contractor (`escrow-release`). Throws on an
   * over-release — the per-contract account makes the invariant breach
   * loud instead of silently commingling another contract's stake.
   * `payeeKey` is who earned it, for the row of somebody with no account.
   */
  public static async escrowRelease(
    contractId: string,
    toAccountId: string,
    amount: Money,
    payeeKey?: string,
  ): Promise<string> {
    return logic().escrowRelease(contractId, toAccountId, amount, payeeKey);
  }

  /** Revert held funds to the issuer (`escrow-revert`; breach/expiry). */
  public static async escrowRevert(
    contractId: string,
    toAccountId: string,
    amount: Money,
  ): Promise<string> {
    return logic().escrowRevert(contractId, toAccountId, amount);
  }

  /**
   * The in-flight escrow balance for a contract (sync warm read) — the
   * legibility surface: the stakes are real because the money is locked
   * and visible.
   */
  public static escrowBalanceOf(contractId: string): Money {
    return logic().escrowBalanceOf(contractId);
  }

  /**
   * ⭐ Set the next hour of a player's shift aside out of the coffers they are
   * paid from, before they work it (alpha-money D9). Asked again each hour, it
   * brings what is held up to what the shift will have earned an hour from now,
   * so an hour is set aside once however many times this is asked. `covered:
   * false` when there is not enough, and the shift cannot go on.
   */
  @CallSecurity(ShiftWageCallers)
  public static async setWageAside(req: WageAsideRequest): Promise<WageSetAside> {
    return logic().setWageAside(req);
  }

  /**
   * ⭐ End a shift's set-aside: what was not worked goes back where it came from,
   * and what was earned to the worker, into their account or their hands. With
   * neither, it stays held for them. Asked again, it finds nothing and pays nothing.
   */
  @CallSecurity(ShiftWageCallers)
  public static async payHeldWage(req: HeldWageRequest): Promise<HeldWagePaid> {
    return logic().payHeldWage(req);
  }

  /** What is held for `worker` at `house`, now: a running shift's, or a wage they have still to collect. */
  @CallSecurity(ShiftWageCallers)
  public static wageHeld(house: string, worker: string): Money {
    return logic().wageHeld(house, worker);
  }

  /**
   * Close a contract's escrow account at a terminal transition: asserts the
   * balance is zero, then deletes the `bank_accounts` row (the ledger legs
   * remain the permanent record). Idempotent; live escrow rows scale with
   * open contracts only.
   */
  public static async escrowClose(contractId: string): Promise<void> {
    return logic().escrowClose(contractId);
  }

  /**
   * The default custodian bank (`banking.defaultCustodianBank`, an
   * institution key — `goodkin`). **The legacy-restamp last resort, not a
   * default to build on**: custody is a relationship — a business banks
   * where its authored `banksAt` says, a worker's first account opens at
   * the payer's bank, escrow at the issuer's bank. This value exists for
   * the boot restamp of orphaned legacy rows (no relationship derivable)
   * and as a person-tier retail anchor in tests. Never pass it as a
   * business's custodian.
   */
  public static defaultCustodianBank(): string {
    return logic().defaultCustodianBank();
  }

  /**
   * The first **live branch** of `bank` (an institution key), or null
   * when no branch of it is standing. The custodian-validation and
   * transfer paths' one question about where an institution actually is,
   * kept by the counters as they stand up and go.
   */
  public static branchOf(bank: string): (Stuff & Bank) | null {
    return logic().branchOf(bank);
  }

  /**
   * The custodian bank (an institution key) recorded on an account, or
   * null for an unknown/uncustodied row — the relationship read a payer
   * derives a payee's new account from (e.g. a contract payout opens
   * where the escrow is custodied).
   */
  public static async custodianOf(accountId: string): Promise<string | null> {
    return logic().custodianOf(accountId);
  }

  /**
   * A categorized read of an account's ledger — the bar's P&L: per-category
   * signed net flow + a running balance that sits red by design (Law 1: a
   * count, not a worth-assertion). A derive-on-read consumer, no backfill.
   */
  public static async profitAndLoss(accountId: string): Promise<ProfitAndLoss> {
    return logic().profitAndLoss(accountId);
  }

  /* ──────────────── reporting consumers ──────────────── */

  /**
   * Mint physical cash into `into` — the central-bank cash faucet (the
   * genesis of circulating coin; supply grows). Returns the coin stack.
   */
  @TestOnly(NO_MINT)
  public static async issueCash(
    into: Stuff & Container,
    amount: Money,
    category: PnlCategory = "float",
  ): Promise<Stuff> {
    return logic().issueCash(into, amount, category);
  }

  /**
   * The conservation audit: top-down supply vs bottom-up (Σ account balances
   * + Σ circulating coins). `balanced` is the reconciliation invariant; one
   * of the two and only two reporting consumers (with the bar P&L).
   */
  public static reconcile(currency: string): ReconcileResult {
    return logic().reconcile(currency);
  }

  /**
   * The **complete** conservation audit for `currency` — supply against
   * every reservoir of value, including vault float and coin captured in
   * `holder_snapshots`, and which of four places each zorkmid is in
   * (`places`, alpha-money D12). ⚠ Reads every saved record in the world, so
   * only the audit verb asks it, for the Governor; {@link reconcile} stays
   * sync and circulating-only for paths that cannot await.
   */
  @CallSecurity(SupplyCallers)
  public static async fullReconcile(
    currency: string
  ): Promise<FullReconcileResult> {
    return logic().fullReconcile(currency);
  }

  /**
   * ⭐⭐ **The boot audit** (money-sweep D9) — once per boot, after the
   * world has read every snapshot and before the listener opens: per
   * currency, rebuild the balances and supply from the ledger, PROVE every
   * term was read, then write a shortfall off (one `drain` from the cash
   * bridge, category `write-off`) or alarm on a surplus (never posted). An
   * incomplete read posts nothing. `dryRun` posts, repairs and records
   * nothing — a read of the identity.
   *
   * Gated to the boot root: the one caller is `AppBootstrap`.
   */
  @CallSecurity(SecurityPolicies.SystemRootOf("boot"))
  public static async bootAudit(opts?: { dryRun?: boolean }): Promise<BootAuditReport[]> {
    return logic().bootAudit(opts);
  }

  /**
   * The last boot audit of `currency` — when it ran, what it wrote off
   * (the residual), the attributed tier since the previous write-off, or
   * why it was incomplete or found a surplus. Null until the audit has run.
   */
  public static lastBootAudit(currency: string): BootAuditReport | null {
    return logic().lastBootAudit(currency);
  }

  /**
   * Ensure a venue's P&L account exists (owner = the venue's durable
   * path, custodied at the `bank` institution), creating a primary one if
   * absent — lazily, on first banking interaction at the venue. The bar's
   * account the order/pnl/payroll flows resolve.
   *
   * ⭐ It opens on NOTHING (economic bootstrap D9): a business's capital is
   * the treasury's advance, a loan the employment seam asks the contract
   * face for on a history-less account — never a number minted here.
   */
  public static async ensureVenueAccount(
    ownerPath: string,
    bank: string,
    corpoKey: string,
    currency: string,
  ): Promise<string> {
    return logic().ensureVenueAccount(ownerPath, bank, corpoKey, currency);
  }

  /**
   * Ensure the corpo's own treasury account exists — the royalty target,
   * keyed on `corpoKey`, held at `bankPath` (the corpo's own bank). The mirror
   * of {@link ensureVenueAccount}; corpo income begins from the first fee.
   */
  public static async ensureCorpoTreasury(
    corpoKey: string,
    bank: string,
    currency: string
  ): Promise<string> {
    return logic().ensureCorpoTreasury(corpoKey, bank, currency);
  }

  /**
   * Enroll an owner's account at a `corpoKey`-affiliated bank into the Circle
   * (the Goodkin enrollment write) — the recognized-standing perk (raised
   * quota). Returns false when the owner has no such account yet (the officer
   * nudges instead of enrolling). The `bank-circle` dialogue effect.
   */
  public static async enrollCircle(
    ownerKey: string,
    corpoKey: string,
  ): Promise<boolean> {
    return logic().enrollCircle(ownerKey, corpoKey);
  }
}

SecurityApi.decorateApiClass(BankingApi);
