/**
 * ContractApi — the gated surface for the work-contract (gig) substrate:
 * post / claim / abandon / the two-beat turn-in (`fulfill` captures the
 * engine-sealed proof-of-delivery at the destination, `complete` redeems
 * at the board) / the board browse.
 *
 * The labor-market half of the work system (`lib/employment/` is the one
 * common home — gig and employment are two shapes of one system, the
 * `lib/standing/` precedent). Storage is the chattel precedent: a
 * `contracts` current-state row + an append-only `contract_events` chain,
 * one writer ({@link ContractLogic}); money moves **only** through the
 * sealed banking chokepoint (escrow hold/release/revert), and every actor
 * (poster, claimer, presenter, completer) is execution-context-derived —
 * never a caller-supplied param.
 *
 * No `boot()` — turn-in verification needs no warm state, no
 * subscription, no bootstrap entry; expiry is lazy-on-read at every
 * touchpoint (the withdrawal-quota / residency observe-first posture).
 */

import { StuffApi } from "./stuff";
import { HotReloadApi } from "./hot-reload";
import { ContractLogic } from "../platform/idea/api/ContractLogic";
import type {
  IssueLoanSpec,
  IssueLoanResult,
  IssueNoteResult,
  LoanRefusal,
  WindowDefaultRate,
  TreasuryPaper,
  InstrumentLine,
  ArrearsSpec,
} from "../platform/idea/api/ContractLogic";
import type { RemittanceSplit } from "../lib/banking/Charge";
import type { ConditionData } from "../lib/employment/Condition";
import type {
  ContractRecord,
  ClaimMode,
} from "../lib/employment/ContractRecord";
import type { ContractEvent } from "../lib/employment/ContractEvent";
import type { FrontPlayGig, FrontPlayGood, FrontPlayList } from "@saxonberg/types";
import { Mixins } from "../lib/mixin";
import { fileURLToPath } from "url";
import { SecurityApi } from "./security";
import { CallSecurity } from "../lib/security/decorators";
import { SecurityPolicies } from "../lib/security/SecurityPolicies";

export type {
  IssueLoanSpec,
  IssueLoanResult,
  IssueNoteResult,
  LoanRefusal,
  WindowDefaultRate,
  TreasuryPaper,
  InstrumentLine,
  ArrearsSpec,
};

const LOGIC_PATH = "/platform/idea/api/contract";

/**
 * ⭐ Arrears are written and read by the power utility's settle and meter
 * only — the energy pack's ledger (power-utility D12; the /finalize audit).
 * A string, never an import: the kernel imports no pack.
 */
const FromTheUtilitySettle = SecurityPolicies.FromModule("/system/energy/idea/PowerLedger");
/**
 * Arrears are written by the utility's settle and by a shop that could not
 * pay its supplier's terms (money-sweep #278) — the debtor's own book.
 */
const ArrearsWriters = SecurityPolicies.AnyOf(
  FromTheUtilitySettle,
  SecurityPolicies.FromMixin(Mixins.ConsignmentShelf),
);
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/ContractLogic", import.meta.url),
);

/** What a poster asks for — the verb layer builds this from the model. */
export interface GigSpec {
  /** The board fixture's `templatePath` this gig is posted to. */
  boardPath: string;
  /** The one v1 `achieve` condition (validated; templates only). */
  condition: ConditionData;
  /** The reward, minor units (escrowed — posting fails if unfundable). */
  rewardMinor: number;
  /** The claim discipline. */
  claimMode: ClaimMode;
  /** Post as the actor's Business (escrow from the Business account). */
  asBusiness?: boolean;
  /** Optional posting lifetime (game-hours; 0/absent = the default). */
  expiresGameHours?: number;
  /**
   * ⭐ Where the work STARTS — a durable `templatePath`. Omitted ⇒ derived
   * from the poster's own environment, so an NPC posting from its floor
   * gets it right for free. Read by {@link ContractApi.openGigsFrom} —
   * the backhaul (logistics D17).
   */
  originPath?: string;
}

/** A refusal is a value with a prose-ready reason (the verb renders it). */
export type ContractRefusal = { ok: false; reason: string };

/** A posted gig: its contract and its number on its board (`<board>/gigs/<n>`, paths D11). */
export type PostGigResult = { ok: true; contractId: string; n: number } | ContractRefusal;
export type ClaimResult = { ok: true } | ContractRefusal;
export type AbandonResult = { ok: true } | ContractRefusal;
export type FulfillResult = { ok: true } | ContractRefusal;
export type CompleteResult =
  | { ok: true; paidMinor: number }
  | ContractRefusal;

/** Resolve the HMR-able ContractLogic singleton (sync). */
function logic(): ContractLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        "ContractLogic",
      ) as typeof ContractLogic | null) ?? ContractLogic)(),
  );
}

export class ContractApi {
  /**
   * Post a gig to a board. The poster is context-derived; the condition
   * must be an engine-verifiable template (free-form intents are refused —
   * the contract boundary). Open-bounty escrows now; exclusive
   * funds-checks now and escrows at claim. Refuses a pre-satisfied
   * condition (a degenerate gig) and an unfundable post.
   */
  public static async post(spec: GigSpec): Promise<PostGigResult> {
    return logic().post(spec);
  }

  /**
   * Claim an exclusive gig (the claimer is context-derived): escrows the
   * reward from the issuer and locks the gig to the claimant, with a
   * game-time claim expiry. Refused on a bounty gig, a non-open state, or
   * an issuer self-claim; an unfundable hold closes the gig (`unfundable`).
   */
  public static async claim(contractId: string): Promise<ClaimResult> {
    return logic().claim(contractId);
  }

  /**
   * Abandon a held claim (claimant-only, context-derived): breach —
   * escrow reverts, the `breached` event names the claimant, the
   * issuer-side regard nudge lands, and the gig reopens.
   */
  /**
   * ⭐⭐⭐ Sweep every claimed `watch` gig and credit the claimants who
   * are standing at their posts. Returns how many were credited.
   *
   * ⚠ A guard's product is **presence with free hands**, not protection:
   * whether a theft was deterred is counterfactual and whether you were
   * attentive is not a modeled fact. What the engine can verify is that
   * you were there — so it looks, rather than asking you to say so.
   *
   * ⭐ There is deliberately **no `watch` verb**. Typing a word never made
   * anybody keep watch; standing at the post is the whole of the work,
   * and where somebody is standing is a fact the engine already holds.
   */
  public static async reconcileWatches(): Promise<number> {
    return logic().reconcileWatches();
  }

  public static async abandon(contractId: string): Promise<AbandonResult> {
    return logic().abandon(contractId);
  }

  /**
   * ⭐ Bring the claims of the person at `claimant` up to now (#410): one past
   * its deadline lapses, whoever else has read its board. Asked as they sign
   * in, so the message about it is there to be counted.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'))
  public static async settleClaimsOf(claimant: string): Promise<void> {
    return logic().settleClaimsOf(claimant);
  }

  /**
   * The capture beat (proof-of-delivery), performed **at the
   * destination**: runs the engine verification now (strict possession
   * included) and on success appends the engine-sealed `fulfilled` event
   * — no money moves, no state transition. Exclusive → claimant only;
   * open-bounty → anyone (each row redeems only for its own actor).
   */
  public static async fulfill(contractId: string): Promise<FulfillResult> {
    return logic().fulfill(contractId);
  }

  /**
   * The redeem beat (payday), at the board: settles on **either** live
   * verification **or** a valid post-claim `fulfilled` row whose actor is
   * the completer — so the payout survives later state drift. On
   * verification: escrow releases to the completer's primary account,
   * `settled` records attribution both ways, the escrow account closes.
   */
  public static async complete(contractId: string): Promise<CompleteResult> {
    return logic().complete(contractId);
  }

  /**
   * The acting claimant's live claims (context-derived; lazy expiry
   * applied) — the bare `fulfill`/`complete`/`abandon` single-active-claim
   * resolution, board-independent (the courier is away from any board).
   */
  public static async activeClaims(): Promise<ContractRecord[]> {
    return logic().activeClaims();
  }

  /** The board browse: live gigs on `boardPath` (lazy expiry applied). */
  public static async openGigsOn(boardPath: string): Promise<ContractRecord[]> {
    return logic().openGigsOn(boardPath);
  }

  /**
   * ⭐ Play's goods on the front page (front-page D81): the open supply
   * orders every house has posted, on any board, highest pay first — the
   * top `limit` in the page's words with each buyer's public name and its
   * pay, and how many are open in all. Public and anonymous (B6): an order
   * on a board kept for a group is left off, and nothing in it names a
   * person, a path or an id.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async frontGoods(limit: number): Promise<FrontPlayList<FrontPlayGood>> {
    return logic().frontGoods(limit);
  }

  /**
   * ⭐ Play's courier runs on the front page (front-page D83): every house's
   * open courier run, on any board, as posted — its title (*Courier:
   * whatever needs stocking, from Market Street*), the house's
   * public name and its reward as a fixed sum (*3z*), highest first; the top
   * `limit` and how many are open in all. Public and anonymous (B6): a run on
   * a board kept for a group is left off; nothing names a person, a path or
   * an id.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async frontCouriers(limit: number): Promise<FrontPlayList<FrontPlayGig>> {
    return logic().frontCouriers(limit);
  }

  /**
   * ⭐ **How much work `identityPath` has FINISHED** — settled gigs, by
   * count. The labor market's entry criterion: a house that asks for two
   * completed gigs is asking for something a newcomer can go and do this
   * afternoon off the nearest board, which is what makes the refusal a
   * direction rather than a wall.
   *
   * ⚠ Keyed on the durable IDENTITY path, never the template path —
   * every player Avatar shares one of the latter.
   */
  public static async settledGigsBy(identityPath: string): Promise<number> {
    return logic().settledGigsBy(identityPath);
  }

  /**
   * ⭐ **The backhaul read** (logistics D17): live gigs whose work STARTS
   * at `originPath`, wherever they are posted. Lazy expiry applied, same
   * as the board browse.
   *
   * A wagon returning empty has done half the work for all the cost, and
   * *you cannot solve your own backhaul* — you need somebody else's cargo
   * going the other way. That is a coordination problem with visible
   * waste, and all it costs is this read plus a field.
   */
  public static async openGigsFrom(
    originPath: string,
  ): Promise<ContractRecord[]> {
    return logic().openGigsFrom(originPath);
  }

  /**
   * One gig's current-state row (lazy expiry applied), or null. ⚠ Answers
   * its parties (issuer, claimant, holder — an organization's people for
   * it) and the system; anyone else is refused `accounts-not-yours`
   * (privacy-holes D6). So does {@link eventsFor}.
   */
  public static async contractById(
    contractId: string,
  ): Promise<ContractRecord | null> {
    return logic().contractById(contractId);
  }

  /** One gig's append-only event chain, oldest-first. */
  public static async eventsFor(contractId: string): Promise<ContractEvent[]> {
    return logic().eventsFor(contractId);
  }

  /* ── the credit face (economic bootstrap D1/D12) ── */

  /**
   * ⭐ Issue a loan at a chartered bank's counter — rung 1 (inventory
   * finance, funded at the window) or rung 2 (working capital, from the
   * bank's own balance). Every gate is a read of the borrower's own
   * ledger, and a refusal names the number.
   */
  public static async issueLoan(spec: IssueLoanSpec): Promise<IssueLoanResult> {
    return logic().issueLoan(spec);
  }

  /**
   * The standing facility: a business's opening advance — a 0% loan from
   * the Treasury on its first account, secured by that account. Keyed on
   * the business's durable path (it must be resident). Refused (a value)
   * when already advanced or when the treasury cannot cover it.
   */
  public static async openingAdvance(businessKey: string): Promise<IssueLoanResult> {
    return logic().openingAdvance(businessKey);
  }

  /**
   * ⭐ The supply orders a house's own row opens it with, posted once, as the
   * house, out of what it holds, when that first covers them all. Keyed on
   * the house's path. Answers whether that is settled; false: ask again.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/EmploymentLogic#EmploymentLogic'))
  public static async openingOrders(houseKey: string): Promise<boolean> {
    return logic().openingOrders(houseKey);
  }

  /**
   * ⭐ The Arrival Note: the member issues a note to the Treasury and
   * receives the principal as coin in hand; the paper is filed in their
   * own papers. Keyed on the member's identity path (they must be
   * resident). Idempotent per member; refused (a value) when the treasury
   * cannot cover it.
   */
  public static async issueNote(memberKey: string): Promise<IssueNoteResult> {
    return logic().issueNote(memberKey);
  }

  /** A wage landed for `workerKey`: every open note they issued is discharged. Returns the ids. */
  public static async onWageLanded(workerKey: string): Promise<string[]> {
    return logic().onWageLanded(workerKey);
  }

  /** The lazy discharge: a note past its game-days active is forgiven on any touch. Returns the ids. */
  public static async reconcileNotes(issuerKey: string): Promise<string[]> {
    return logic().reconcileNotes(issuerKey);
  }

  /**
   * ⭐ Close every open posting `issuerKey` made, each stake back to the
   * account it came from (front-page D15): what an account closing for good
   * owes the board, before its balance is retired. A claimed gig is somebody's
   * work already and stands. Returns how many closed.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PlayerLogic#PlayerLogic'))
  public static async closePostingsOf(issuerKey: string, memo: string): Promise<number> {
    return logic().closePostingsOf(issuerKey, memo);
  }

  /**
   * ⭐ Recover an open Arrival Note from the balance that secured it
   * (economic bootstrap D17): `min(balance, owed)` primary → treasury as a
   * `recovery` leg; the row settles whatever was there — non-recourse.
   * Returns the amount recovered.
   */
  public static async recoverNote(memberKey: string): Promise<number> {
    return logic().recoverNote(memberKey);
  }

  /**
   * ⭐ Write an UNCLAIMED PROPERTY row (D17): the treasury holds `amountMinor`
   * for `memberKey`, at no rate, reclaimable on return. Returns the row id.
   */
  public static async writeUnclaimed(memberKey: string, amountMinor: number): Promise<string | null> {
    return logic().writeUnclaimed(memberKey, amountMinor);
  }

  /**
   * ⭐ Write ARREARS (power-utility D12): a utility bill — or a shop's
   * supplier terms (money-sweep #278) — the debtor's account could not cover — issuer the debtor, holder the utility,
   * `origin` the premises extent; no rate, security or default horizon,
   * never a repayment share. An unpaid day adds to the open row for that
   * premises. Clearing is {@link recordRepayment}. Returns the row id.
   */
  @CallSecurity(ArrearsWriters)
  public static async writeArrears(spec: ArrearsSpec): Promise<string | null> {
    return logic().writeArrears(spec);
  }

  /**
   * What `debtorKey` owes on arrears for premises `origin` — the open row,
   * its balance and its creditor — or `null`; to `creditorKey` only, when
   * named (a credit row belongs to the holder who earned it).
   */
  @CallSecurity(FromTheUtilitySettle)
  public static async arrearsOwed(
    debtorKey: string,
    origin: string,
    creditorKey?: string,
  ): Promise<{ contractId: string; owedMinor: number; creditorKey: string } | null> {
    return logic().arrearsOwed(debtorKey, origin, creditorKey);
  }

  /** Every open arrears row `debtorKey` owes for premises `origin`, each with its creditor. */
  @CallSecurity(FromTheUtilitySettle)
  public static async arrearsOn(
    debtorKey: string,
    origin: string,
  ): Promise<Array<{ contractId: string; owedMinor: number; creditorKey: string }>> {
    return logic().arrearsOn(debtorKey, origin);
  }

  /**
   * ⭐ Reclaim every unclaimed row `memberKey` holds — the treasury pays
   * their primary account (it cannot refuse). Returns the total paid.
   */
  public static async reclaimUnclaimed(memberKey: string): Promise<number> {
    return logic().reclaimUnclaimed(memberKey);
  }

  /**
   * The rider splits a `settle` appends: the payee's open loans take their
   * posted share of this inflow, oldest first, interest before principal.
   */
  public static async repaymentSplitsFor(
    payeeAccountId: string,
    amountMinor: number,
  ): Promise<Array<RemittanceSplit & { contractId: string }>> {
    return logic().repaymentSplitsFor(payeeAccountId, amountMinor);
  }

  /** Record a repayment that landed on `contractId` (reduces what is owed; repays the window; settles at zero). */
  public static async recordRepayment(contractId: string, amountMinor: number, txId: string): Promise<void> {
    return logic().recordRepayment(contractId, amountMinor, txId);
  }

  /**
   * Reveal default: every open loan (of `borrowerKey`, or all) whose
   * borrower has had no inflows for the Schedule's horizon is marked
   * defaulted and its security acted on. Returns how many defaulted.
   */
  public static async reconcileLoans(borrowerKey: string | null = null): Promise<number> {
    return logic().reconcileLoans(borrowerKey);
  }

  /** The reserve's inflation dial: defaulted window advances over all window advances. */
  public static async windowDefaultRate(currency: string): Promise<WindowDefaultRate> {
    return logic().windowDefaultRate(currency);
  }

  /** The Treasury's paper: opening advances and notes owed to it, unclaimed property it holds. */
  public static async treasuryPaper(currency: string): Promise<TreasuryPaper> {
    return logic().treasuryPaper(currency);
  }

  /**
   * Every open instrument `ownerKey` issues or holds, as readable lines
   * (`wallet`, `house book`, `bank book`). ⚠ Answers the owner, an
   * organization's people, and the system; anyone else is refused
   * `accounts-not-yours` (privacy-holes D6).
   */
  public static async instrumentsOf(ownerKey: string): Promise<InstrumentLine[]> {
    return logic().instrumentsOf(ownerKey);
  }
}

SecurityApi.decorateApiClass(ContractApi);
