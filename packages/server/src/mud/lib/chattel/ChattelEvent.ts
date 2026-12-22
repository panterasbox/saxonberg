/**
 * ChattelEvent — the append-only chain-of-title for movable-good
 * ownership (the `parcel_events` / `renown_events` precedent). One row
 * per title act; a transfer never overwrites history, so prior owners
 * stay recoverable. Indexed on `chattelId`.
 *
 * Kinds diverge from the parcel side deliberately: chattel keeps a
 * terminal `released` event (a destroyed good's chain-of-title should
 * terminate legibly), where a parcel `retire` is a silent administrative
 * delete.
 */

import { Document } from "../persistence/Document";
import { Collections } from "../persistence/Collections";
import type { ChattelOwner } from "./ChattelRecord";
import type { FieldMeta } from "../mixin";
import { NarrativeApi } from "../../api/narrative";
import type { BeatOccurrence, BeatSource } from "../narrative/Beat";

export type ChattelEventKind = "mint" | "transfer" | "released";

/**
 * ⭐ Why a title moved (tropes D7) — the fact the transferring site holds,
 * so the row says gift or sale BY ITSELF and a look-back after a restart
 * reads it with nothing else: `unrequited` (a gift — `give`, `title
 * transfer`), `sale` (the money leg's `txId`), `terms` (a contract's or a
 * business's terms — a tract's crop to its operator, stock taken in, a
 * repossession), `restored` (back to who held it — a consignment reclaim).
 */
export type ChattelBasis =
  | { kind: "unrequited" }
  | { kind: "sale"; txId: string }
  | { kind: "terms" }
  | { kind: "restored" };

/** The stored form of {@link ChattelBasis}; `''` on a mint, a release or a restamp. */
export type ChattelBasisKind = ChattelBasis["kind"] | "";

export class ChattelEvent extends Document implements BeatSource {
  static collectionName = Collections.ChattelEvents;
  static fieldMeta: FieldMeta = {
    chattelId: { persistent: true },
    event: { persistent: true },
    from: { persistent: true },
    to: { persistent: true },
    actor: { persistent: true },
    at: { persistent: true },
    actId: { persistent: true },
    causeId: { persistent: true },
    basis: { persistent: true },
    txId: { persistent: true },
  };

  chattelId: string = "";
  event: ChattelEventKind = "transfer";
  from: ChattelOwner | null = null;
  to: ChattelOwner | null = null;
  /** The acting author's durable templatePath (context-derived), or "". */
  actor: string = "";
  /** Real-time epoch millis. */
  at: number = 0;
  /** ⭐ The act this title moved in (tropes D1); `''` for system work. */
  actId: string = "";
  /** The act {@link actId} follows from, or `null`. */
  causeId: string | null = null;
  /** ⭐ Why it moved — on a `transfer` only (tropes D7). */
  basis: ChattelBasisKind = "";
  /** The sale's money leg (`bank_ledger.txId`) when `basis` is `sale`. */
  txId: string = "";

  /** The chain-of-title for `chattelId`, oldest-first. */
  static async findByChattelId(chattelId: string): Promise<ChattelEvent[]> {
    const rows = await ChattelEvent.find<ChattelEvent>({ chattelId });
    return rows.sort((a, b) => a.at - b.at);
  }

    /** ⭐ Saved: hand the matcher this row (tropes D15) — it reads the stored copy. */
  protected override afterSave(): void {
    NarrativeApi.recorded(this).catch((err: unknown) => console.error("narrative: a row was not read", err));
  }

  /**
   * ⭐ What this title move was, as a beat (tropes D13): an `unrequited`
   * transfer the from-party chose is a `give` (goods); a `sale` is an
   * `exchange`. A mint, a release, a restamp or terms are no beat. `at` is
   * `0`: this ledger keeps real time only, and a chattel beat is only ever
   * a trope's closing step (it is never looked back at).
   */
  occurrences(): BeatOccurrence[] {
    if (this.event !== "transfer") return [];
    const from = this.from && (this.from.kind === "player" || this.from.kind === "organization") ? this.from.templatePath : "";
    const to = this.to && (this.to.kind === "player" || this.to.kind === "organization") ? this.to.templatePath : "";
    if (!from || !to || from === to) return [];
    const common = {
      witnesses: [],
      actId: this.actId,
      causeId: this.causeId,
      at: 0,
      where: null,
      durable: true,
    };
    if (this.basis === "unrequited" && this.actor === from) {
      return [Object.freeze({
        ...common,
        beat: "give",
        roles: Object.freeze({ giver: from, receiver: to }),
        params: Object.freeze({ what: "goods", chattelId: this.chattelId }),
      })];
    }
    if (this.basis === "sale") {
      return [Object.freeze({
        ...common,
        beat: "exchange",
        roles: Object.freeze({ seller: from, buyer: to }),
        params: Object.freeze({ what: "goods", chattelId: this.chattelId, txId: this.txId }),
      })];
    }
    return [];
  }
}
