/**
 * LedgerEntry — one row of the append-only banking ledger, one document per
 * leg in the dedicated `bank_ledger` collection. The **system of record**
 * for money: every movement is a logged, attributable row, and every
 * account balance is reconstructable by replaying these rows.
 *
 * A plain `Document` (not Stuff): the row IS the transaction leg — the
 * `RenownEvent` precedent. **Dumb store, smart consumer:** the row records
 * *what happened* (kind / from→to / amount / category / attribution /
 * both clocks / a scope tag) richly enough that every later report (P&L,
 * money supply, wages paid, tax collected, velocity) is a derive-on-read
 * aggregation with **no backfill**.
 *
 * Each row is a **transfer leg**: `amount` minor units move from
 * `fromAccount` to `toAccount`. A multi-leg transaction (e.g. a payment
 * with a remittance split) shares a `txId` across its rows. Conservation is
 * structural — a real-account→real-account leg moves money without creating
 * it; the only counterparties that change total supply are the issuance
 * sentinel (mint/drain), and the cash bridge converts coin↔balance without
 * changing supply (see {@link Account}). The single chokepoint that writes
 * these rows ({@link BankingLogic} `postTransaction`) enforces those rules.
 */

import { Document } from "../persistence/Document";
import { Currency } from "./Currency";
import { Collections } from "../persistence/Collections";
import type { FieldMeta } from "../mixin";
import { NarrativeApi } from "../../api/narrative";
import { StuffApi } from "../../api/stuff";
import { Template } from "../stuff/Template";
import type { BeatOccurrence, BeatSource } from "../narrative/Beat";
import type { Stuff } from "../stuff/Stuff";
import type { Container } from "../spatial/Container";

/**
 * The transaction kind — the closed ledger vocabulary, runtime-validated
 * (every posted leg's kind must be a member; the "no untyped legs" audit).
 * `mint`/`drain` change total supply (the central bank faucet/sink);
 * `deposit`/`withdraw` bridge coin↔balance (supply-neutral); the rest move
 * money between real accounts (zero-sum) — including the escrow family
 * (`escrow-hold` issuer → escrow account, `escrow-release` escrow →
 * contractor, `escrow-revert` escrow → issuer) and the proprietor `draw`
 * (business → proprietor take-home, distinct from `wage`).
 *
 * **The two-layer discipline** (kind vs {@link PnlCategory}): `kind` is the
 * conservation/counterparty class `assertLegKind` enforces; `category` is
 * the economic line reports partition on. A **standalone movement gets its
 * own kind**; a **rider split inside a multi-leg transaction gets its own
 * category** (forced by postTransaction's one-kind-per-transaction shape —
 * the consignment split is the shipped precedent, the share-of-flow
 * `commission` split its sibling). This vocabulary is the future tax-policy
 * hook: a governance rate table keys on kinds/categories with no rework.
 *
 * ⭐ The economic bootstrap's four (D2): `advance` (a creditor funds a
 * borrower — a bank's loan, the treasury's opening advance, a working-
 * capital draw), `repayment` (a borrower pays a creditor down; also the
 * treasury paying unclaimed property back to its owner), `appropriation`
 * (the treasury spends — the Minister of Finance's act, naming its
 * destination) and `escheat` (an absentee's balance comes home to the
 * treasury). All four are real→real. The reserve's two LANES ride
 * `mint`/`drain` with a category: `window` (the temporary lane, funding
 * inventory paper and reversing when it repays) and `perpetual` (the
 * permanent lane, buying the state's perpetual by rule); `override` is the
 * Governor's recorded emergency mint. Those are the only mint/drain sites
 * `lint:no-authored-faucet` admits.
 */
export const LEDGER_KINDS = [
  "mint",
  "drain",
  "deposit",
  "withdraw",
  "transfer",
  "payment",
  "wage",
  "tax",
  "escrow-hold",
  "escrow-release",
  "escrow-revert",
  "draw",
  "advance",
  "repayment",
  "appropriation",
  "escheat",
] as const;

export type LedgerKind = (typeof LEDGER_KINDS)[number];

/**
 * The P&L line a row rolls up into — the categorized-flow tag the bar's
 * profit-and-loss read partitions on. Open vocabulary (reports tolerate
 * unknown categories).
 */
export type PnlCategory =
  | "sales"
  | "cogs"
  | "wages"
  | "subsidy"
  | "tax"
  | "transfer"
  | "deposit"
  | "withdraw"
  | "float"
  | "fare"
  | "networkFee"
  | "fee"
  | "onboarding"
  | "consignment"
  /** A house paying for what it ruined — the laundress's cover, a
   * warranty, an insurer (cleanliness D26; named generically). */
  | "damages"
  | "escrow"
  | "draw"
  | "commission"
  | "piecework"
  // The economic bootstrap's lines (D2).
  | "window"
  | "perpetual"
  | "override"
  /** The Governor's recorded retirement — the override's inverse (a drain). */
  | "retire"
  | "advance"
  | "repayment"
  | "interest"
  | "terms"
  /** A premises paying its power utility, a credit back, a utility's import or street-lighting line (power-utility S12). */
  | "utility"
  | "appropriation"
  | "escheat"
  | "unclaimed"
  | "recovery"
  | "arrival"
  | "opening"
  /** Coin destroyed with value — the attributed write-off, posted by the coin itself (money-sweep D4). */
  | "shrinkage"
  /** The boot audit's residual write-off — supply the record cannot find (money-sweep D9). */
  | "write-off"
  | "other";

/**
 * The fields a caller supplies for one ledger leg — the
 * `BankingLogic.postTransaction` leg shape. `amount` is positive minor
 * units; `fromAccount`/`toAccount` are real account ids or {@link Account}
 * sentinels.
 */
/**
 * A categorized read of one account's ledger — the bar's P&L instrument. A
 * derive-on-read consumer (the rich tagging means no backfill): per-category
 * signed net (money in − money out, in minor units) plus the running
 * `balance` that sits red by design (a count, never a worth-assertion).
 */
export interface ProfitAndLoss {
  /** The account this P&L is for. */
  account: string;
  /** Per-category signed net flow (positive = net in), minor units. */
  lines: Partial<Record<PnlCategory, number>>;
  /** The running balance (materialized), minor units — red by design. */
  balance: number;
}

/**
 * The conservation audit — the reconciliation invariant. Top-down minted
 * supply must equal bottom-up (Σ account balances + Σ circulating coins, the
 * coins outside bank vaults). `cashInExistence = supply − accountTotal` is
 * the cash-in-hand figure even though cash transactions are off-ledger.
 */
export interface ReconcileResult {
  /** The currency this reconciliation is for. Reports never sum across. */
  currency: string;
  /** Σ mints − Σ drains over the central-bank log. */
  supply: number;
  /** Σ of every materialized account balance. */
  accountTotal: number;
  /** Σ face value of coins NOT resting in a bank vault. */
  circulatingCoin: number;
  /** `supply − accountTotal` — cash in existence (held outside accounts). */
  cashInExistence: number;
  /**
   * Σ of the negative account balances, as a positive number — money that
   * is spendable but was never issued.
   *
   * ⭐ `accountTotal` NETS, so an overdraft cancels itself out of the supply
   * figure: a world where every venue is unfunded reports a supply of zero
   * while its workers hold real, spendable wages. Conservation still holds;
   * what stops meaning anything is "money supply". Reported, never blocked —
   * running a venue red is the deficit-as-target design.
   */
  overdraft: number;
  /** Whether `supply === accountTotal + circulatingCoin`. */
  balanced: boolean;
}

/**
 * ⭐ The four places a zorkmid can be (alpha-money D12), in minor units. Every
 * account and every coin outside a vault is in exactly one.
 */
export interface MoneyPlaces {
  /** Ground's money, wherever it banks: every piece of ground's coffers, the treasury's among them. */
  coffers: number;
  /** In a player's own account, or in coin on them, signed in or out. */
  players: number;
  /** Held against a posted job. */
  jobs: number;
  /** Anything else: a company's or a corporation's account, a till's float, coin in a till, on a floor, on somebody who is not a player. */
  elsewhere: number;
}

/**
 * The **complete** conservation read — the follow-the-money instrument.
 *
 * {@link ReconcileResult} is *circulating*-value only: it walks live coin
 * instances, so it cannot see coin captured into `holder_snapshots`, and it
 * excludes vault float. Both are real reservoirs of durable value, and an
 * audit conducted with a gauge that cannot see them is theater. This shape
 * adds the two missing terms, at the cost of being async (the snapshot term
 * is a collection read).
 *
 * Use this wherever the question is *"is the money right?"*; use the sync
 * {@link ReconcileResult} only where a hot path forbids an await.
 */
export interface FullReconcileResult extends ReconcileResult {
  /** Σ face value of coins resting in a bank vault. */
  vaultCoin: number;
  /** Σ face value of coins captured inside `holder_snapshots`. */
  snapshotCoin: number;
  /** Where all of it is. */
  places: MoneyPlaces;
  /** The four places added up. */
  found: number;
  /**
   * Whether `supply === found`, which is
   * `accountTotal + circulatingCoin + snapshotCoin`: the boot audit's own
   * identity. Vault coin is backed by accounts and is not added.
   */
  fullyBalanced: boolean;
  /**
   * How much MORE is in the world than was ever issued (minor units), or 0 —
   * always a bug, never posted (money-sweep D9). A shortfall is the other
   * way out of balance, and the boot audit's to write off.
   */
  surplus: number;
  /** How much LESS is in the world than was put in (minor units), or 0. */
  missing: number;
  /**
   * What may be said of it. `unproved` — some of it could not be counted, so
   * neither that it agrees nor that any is missing.
   */
  outcome: "agrees" | "missing" | "surplus" | "unproved";
  /** Why it is `unproved`, else null. */
  unproved: string | null;
}

/**
 * ⭐ What one boot audit found for one currency (money-sweep D9) — runtime
 * state of the boot that ran it, read by `reserve supply`.
 */
export interface BootAuditReport {
  currency: string;
  /** Real time the audit ran (epoch ms). */
  at: number;
  /**
   * `balanced` — supply equals reality; `written-off` — a shortfall was
   * drained as the residual write-off; `surplus` — reality above supply,
   * NOT posted; `incomplete` — a term could not be proved, nothing posted.
   */
  outcome: "balanced" | "written-off" | "surplus" | "incomplete";
  /** The residual tier: the shortfall this audit wrote off (minor units). */
  residual: number;
  /** Reality above supply — never posted (minor units). */
  surplus: number;
  /** The attributed tier: `shrinkage` rows since the newest write-off before this audit. */
  attributed: { count: number; sum: number };
  /** Account and supply copies the ledger replay repaired. */
  repaired: number;
  /** Why the audit is incomplete; null otherwise. */
  reason: string | null;
}

/**
 * The result of an escrow hold — a **refusal is a value, not a throw** (a
 * short issuer balance is an expected outcome the contract lifecycle folds
 * into prose; no credit, anywhere). A successful hold carries the minted
 * ledger `txId` so the contract event chain can reference its money legs.
 */
export type EscrowHoldResult =
  | { ok: true; txId: string }
  | { ok: false; reason: "insufficient-funds" };

/** A shift's wage, to be set aside out of coffers before it is worked (alpha-money D9). Sums are for the shift so far, not for the hour. */
export interface WageAsideRequest {
  /** The house the shift is at, and whose shift: one hold each. */
  house: string;
  worker: string;
  /** The coffers it comes out of. */
  fromAccountId: string;
  /** When the shift began (game seconds). */
  since: number;
  /** What the shift has earned up to now. */
  earnedMinor: number;
  /** …and will have earned an hour from now. */
  throughMinor: number;
  /** Does the shift still stand? Asked where the money moves: one that has ended holds nothing more. */
  stands: () => boolean;
}

/** `covered`: the next hour is set aside. Where it is not, what was already worked is, as far as there is money for it. */
export interface WageSetAside {
  covered: boolean;
  heldMinor: number;
}

/** A shift that has ended, to be paid out of what was set aside for it. */
export interface HeldWageRequest {
  house: string;
  worker: string;
  /** The coffers what was not worked goes back into. */
  restToAccountId: string;
  since: number;
  /** What was earned: never more is paid than is held. */
  earnedMinor: number;
  /** The worker's own hands, if they are here and keep no account. */
  coinTo: (Stuff & Container) | null;
}

/** `keptMinor` is earned and still held: the worker has no account and was not there to be handed it. */
export interface HeldWagePaid {
  paidMinor: number;
  inCoin: boolean;
  keptMinor: number;
}

export interface LedgerEntryFields {
  kind: LedgerKind;
  /** Debited account (or a sentinel — issuance / cash bridge). */
  fromAccount: string;
  /** Credited account (or a sentinel). */
  toAccount: string;
  /** Positive minor units moved by this leg. */
  amount: number;
  /** The currency this leg is denominated in. */
  currency: string;
  /** Free-text note for the row. */
  memo?: string;
  /** The P&L line this row rolls up into. */
  category?: PnlCategory;
  /** Durable key of the acting principal (from execution context). */
  actor?: string;
  /** Address-prefix scope where it happened, or `null` = global. */
  locality?: string | null;
  /** Shared id grouping the legs of one multi-leg transaction. */
  txId?: string;
  /** Game-time SECONDS magnitude (world clock). */
  at?: number;
  /** Real-time epoch MILLISECONDS (wall clock). */
  realAt?: number;
}

export default class LedgerEntry extends Document implements BeatSource {
  static collectionName = Collections.BankLedger;
  static fieldMeta: FieldMeta = {
    kind: { persistent: true },
    fromAccount: { persistent: true },
    toAccount: { persistent: true },
    amount: { persistent: true },
    currency: { persistent: true },
    memo: { persistent: true },
    category: { persistent: true },
    actor: { persistent: true },
    locality: { persistent: true },
    txId: { persistent: true },
    at: { persistent: true },
    realAt: { persistent: true },
    actId: { persistent: true },
    causeId: { persistent: true },
    fromParty: { persistent: true },
    toParty: { persistent: true },
    heldBefore: { persistent: true },
    right: { persistent: true },
  };

  /** The transaction kind. */
  kind: LedgerKind = "transfer";
  /** Debited account id (or a sentinel) — indexed. */
  fromAccount = "";
  /** Credited account id (or a sentinel) — indexed. */
  toAccount = "";
  /** Positive minor units moved by this leg. */
  amount = 0;
  /**
   * The currency this leg is denominated in.
   *
   * ⚠⚠ **A leg may never cross currencies** — `fromAccount` and `toAccount`
   * are always denominated the same. There is no leg kind that converts, and
   * this is a **permanent invariant, not a seam awaiting an exchange**:
   * currencies are goods, bought and sold in the market that already exists
   * at whatever price people pay. Relaxing it would create money in one
   * currency and destroy it in another — an invisible mint, the one bug
   * class an economy cannot recover from.
   *
   * ⚠ Defaults to `""` so an unmigrated row is loud, never plausible.
   */
  currency = "";
  /**
   * Free-text note. For a `utility` leg it is one NEUTRAL body (`12.4 kWh
   * at the general store`) and each side adds its own prefix — see
   * {@link memoFor}.
   */
  memo = "";
  /** The P&L line this row rolls up into. */
  category: PnlCategory = "other";
  /** Durable key of the acting principal (or `'system'`). */
  actor = "system";
  /** Address-prefix scope where it happened, or `null` = global. */
  locality: string | null = null;
  /** Shared id grouping the legs of one multi-leg transaction. */
  txId = "";
  /** Game-time SECONDS magnitude — the world clock. */
  at = 0;
  /** Real-time epoch MILLISECONDS — the wall clock. */
  realAt = 0;
  /**
   * ⭐ The act this leg is part of (tropes D1) — the choice's id, kept by a
   * continuation; `''` for a named system's work with no act.
   */
  actId = "";
  /** The act {@link actId} follows from, or `null` (tropes D1). */
  causeId: string | null = null;
  /**
   * ⭐ WHO paid — the paying account's recorded owner (a person's identity
   * path, or an institution's path), not the account (tropes D6). `''` for
   * a sentinel or escrow leg.
   */
  fromParty = "";
  /**
   * WHO was paid — the receiving account's recorded owner (tropes D6), or the
   * person paid where they keep no account of their own (alpha-money D6). On a
   * row that {@link cameStraightBack} it is who the money went out to.
   */
  toParty = "";
  /**
   * What the paying account held just before this posting, minor units —
   * with `amount`, the share of their means the payer spent (tropes D6).
   * `0` for a sentinel-paid leg.
   */
  heldBefore = 0;
  /**
   * ⭐ By what right this leg took money out of a piece of ground's coffers
   * (alpha-money D5; `CoffersRight`): `holder`, `minister`, `governor`,
   * `seat:stock`, `engine:<cause>`. `''` for a leg out of anything else. A
   * seat's says ` unprompted` when nobody typed it, ` by token` when an
   * access token did.
   */
  right = "";

  /**
   * ⭐⭐ Did this money go out and come straight back (alpha-money D7)? Both
   * ends are one account: a line in its book, and nothing to its balance.
   */
  cameStraightBack(): boolean {
    return this.fromAccount === this.toAccount;
  }

  /** What this leg did to `accountId`, signed minor units: in, out, or 0 for money that came straight back. */
  deltaFor(accountId: string): number {
    return (this.toAccount === accountId ? this.amount : 0) - (this.fromAccount === accountId ? this.amount : 0);
  }

  /**
   * ⭐ The note as the holder of `accountId` reads it — the ONE place a leg
   * is worded from a side. Every category but `utility` reads its memo as
   * stored. A `utility` leg stores one neutral body and each reader adds its
   * own prefix (power-utility review fix 3): a `statement` (a person's
   * `bank statement`) names the counterparty — `Terminus Power: 12.4 kWh
   * at the general store` — and a house's `book` names the category word —
   * `power: 12.4 kWh at the general store`.
   */
  async memoFor(accountId: string, reader: "statement" | "book" = "statement"): Promise<string> {
    if (this.category !== "utility" || this.memo === "") return this.memo;
    if (reader === "book") return `power: ${this.memo}`;
    const party = accountId === this.toAccount ? this.fromParty : this.toParty;
    return `${await LedgerEntry.partyName(party)}: ${this.memo}`;
  }

  /** A party as a counterparty is named: its presentation (*Terminus Power*), or its path's leaf. */
  private static async partyName(party: string): Promise<string> {
    if (party === "") return party;
    // A party with a row stands up by it; one with none (minted) is named
    // if it is live.
    const at =
      (await Template.findByPath(party)) !== null
        ? await StuffApi.singleton(party).catch(() => null)
        : (StuffApi.findByTemplatePath(party) ?? null);
    return at?.getPresentation() ?? (party.split("/").pop() ?? party);
  }

  /**
   * The leg as a line in the books of `accountId` — signed from its side,
   * to the currency's least unit, then its memo as the book reads it:
   * `+2.06  power: 12.4 kWh at the general store`. Money that came straight
   * back has no side, and so no sign.
   */
  async bookLineFor(accountId: string): Promise<string> {
    const per = Currency.of(this.currency).minorPerUnit;
    const digits = String(per - 1).length;
    const sign = this.cameStraightBack() ? "" : accountId === this.toAccount ? "+" : "-";
    return `${sign}${(this.amount / per).toFixed(digits)}  ${await this.memoFor(accountId, "book")}`;
  }

    /** ⭐ Saved: hand the matcher this row (tropes D15) — it reads the stored copy. */
  protected override afterSave(): void {
    NarrativeApi.recorded(this).catch((err: unknown) => console.error("narrative: a row was not read", err));
  }

  /**
   * ⭐ What this leg was, as a beat (tropes D13): a `transfer` between two
   * different people is a `give` (money — what they held before makes the
   * share); a `sales` leg is an `exchange`. Every other leg — a wage, an
   * escrow hold, a mint, money that came straight back — is no beat.
   */
  occurrences(): BeatOccurrence[] {
    if (this.cameStraightBack()) return [];
    if (!this.fromParty || !this.toParty || this.fromParty === this.toParty) return [];
    const common = {
      witnesses: [],
      actId: this.actId,
      causeId: this.causeId,
      at: this.at,
      where: this.locality,
      durable: true,
    };
    if (this.category === "transfer") {
      return [Object.freeze({
        ...common,
        beat: "give",
        roles: Object.freeze({ giver: this.fromParty, receiver: this.toParty }),
        params: Object.freeze({
          what: "money",
          amount: this.amount,
          share: this.heldBefore > 0 ? this.amount / this.heldBefore : 0,
        }),
      })];
    }
    if (this.category === "sales") {
      return [Object.freeze({
        ...common,
        beat: "exchange",
        roles: Object.freeze({ seller: this.toParty, buyer: this.fromParty }),
        params: Object.freeze({ what: "money", amount: this.amount }),
      })];
    }
    return [];
  }
}
