/**
 * ContractEvent — the append-only event chain of one gig (the
 * `chattel_events` / `parcel_events` shape): one row per lifecycle act,
 * nothing overwritten, indexed on `contractId`. Money legs live **only**
 * in `bank_ledger`; an event that moved money carries the linking `txId`.
 *
 * The **`fulfilled`** row is special: it carries no money (`txId` empty) —
 * it is the engine-sealed proof-of-delivery, written only by the gated
 * logic *after* the engine itself verified the condition at the
 * destination (call security is the authentication; the narrowest
 * instance of the future general trusted-recording instrument). `complete`
 * redeems it even after later state drift.
 */

import { Document } from "../persistence/Document";
import { Collections } from "../persistence/Collections";
import type { FieldMeta } from "../mixin";
import { NarrativeApi } from "../../api/narrative";
import type { BeatOccurrence, BeatSource } from "../narrative/Beat";

export const CONTRACT_EVENT_KINDS = [
  "posted",
  "claimed",
  "fulfilled",
  "breached",
  "released-back",
  // ⭐ A claim's deadline passed with the work undone (standing D23): the
  // claim ends without fault — the escrow back, the gig reopened. No beat:
  // running out of time is not breaking your word.
  "lapsed",
  "settled",
  "reverted",
  // The economic bootstrap's credit events (D1): money legs still live
  // only in `bank_ledger`; each carries its linking `txId`.
  "advanced",
  "repaid",
  "discharged",
  "defaulted",
  "repossessed",
  "recovered",
  "escheated",
  "reclaimed",
  // ⭐ The cure: a defaulted loan whose shortfall has since been paid in
  // full. NOT `settled` — the row stays `breached` and the default stays
  // on the record; this says only that nothing is owed on it any more,
  // which is what lifts the bar on borrowing again.
  "satisfied",
  // ⭐ A utility bill the debtor's account could not cover, written (or
  // added to) as arrears (power-utility D12). Paid down by `repaid`.
  "unpaid",
] as const;

export type ContractEventKind = (typeof CONTRACT_EVENT_KINDS)[number];

/**
 * @internal every caller of this class sits in the `contract` subsystem
 * — it is that subsystem's private collaborator, not author surface.
 */
export class ContractEvent extends Document implements BeatSource {
  static collectionName = Collections.ContractEvents;
  static fieldMeta: FieldMeta = {
    contractId: { persistent: true },
    event: { persistent: true },
    actor: { persistent: true },
    counterparty: { persistent: true },
    txId: { persistent: true },
    memo: { persistent: true },
    at: { persistent: true },
    realAt: { persistent: true },
    actId: { persistent: true },
    causeId: { persistent: true },
  };

  contractId = "";
  event: ContractEventKind = "posted";
  /** The acting principal's durable key (context-derived), or "system". */
  actor = "";
  /** The other side of the act (payee on settle, issuer on revert), or "". */
  counterparty = "";
  /** The `bank_ledger` transaction this event's money legs rode, or "". */
  txId = "";
  /** Free-text note (`unfundable`, an expiry reason, …). */
  memo = "";
  /** Game-time SECONDS. */
  at = 0;
  /** Real-time epoch MILLISECONDS. */
  realAt = 0;
  /**
   * ⭐ The act this event is part of (tropes D1). A breach by a claim's
   * lapse carries the CLAIM's act — the promise was the choice, the lapse
   * is its end — not whoever's read noticed the lapse.
   */
  actId = "";
  /** The act {@link actId} follows from, or `null`. */
  causeId: string | null = null;

  /** The event chain for `contractId`, oldest-first (the ChattelEvent shape). */
  static async findByContractId(contractId: string): Promise<ContractEvent[]> {
    const rows = await ContractEvent.find<ContractEvent>({ contractId });
    return rows.sort((a, b) => a.at - b.at || a.realAt - b.realAt);
  }

    /** ⭐ Saved: hand the matcher this row (tropes D15) — it reads the stored copy. */
  protected override afterSave(): void {
    NarrativeApi.recorded(this).catch((err: unknown) => console.error("narrative: a row was not read", err));
  }

  /**
   * ⭐ What this event was, as a beat (tropes D13): a claim is a `promise`
   * to the issuer; `fulfilled` keeps it, `breached` breaks it.
   */
  occurrences(): BeatOccurrence[] {
    const beat =
      this.event === "claimed" ? "promise"
      : this.event === "fulfilled" ? "keep"
      : this.event === "breached" ? "break"
      : null;
    if (beat === null || !this.actor || !this.counterparty) return [];
    return [Object.freeze({
      beat,
      roles: Object.freeze({ promiser: this.actor, promisee: this.counterparty }),
      params: Object.freeze({ contractId: this.contractId }),
      witnesses: [],
      actId: this.actId,
      causeId: this.causeId,
      at: this.at,
      where: null,
      durable: true,
    })];
  }
}
