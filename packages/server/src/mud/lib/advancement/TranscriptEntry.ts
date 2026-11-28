/**
 * TranscriptEntry — one row of a character's Transcript: the append-only
 * evidence ledger advancement derives Competence from. One document per
 * sub-check in the dedicated `transcripts` collection.
 *
 * A plain `Document` (not Stuff): the row IS the entry — the chronicle
 * spine (one row per entry, owner-indexed, no growing array, the
 * `ContactsMixin` 16MB anti-precedent). It is the **sibling** of the
 * chronicle, not a realm inside it: the `deed` / `claim` provenance
 * *concept* is reused, but the schema is the structured learning-event
 * `{discipline, difficulty, outcome}` rather than chronicle's narrative
 * `text` / `order` / `who` — the renown↔regard "sibling, not child"
 * relationship.
 *
 * **What happened, never the score.** The Transcript stores raw evidence;
 * Competence is *derived on read* over it and never stored. Re-legislating
 * the estimator re-scores history without rewriting a row.
 *
 * Two provenances, by `kind`:
 *   - **deed** — a world demonstration (you *did* the thing); minted by a
 *     consumer loop at the moment of resolution.
 *   - **claim** — a study / LMS attestation (you *studied* it); the
 *     academy faucet. Defined for the deferred learning-platform bridge;
 *     no consumer mints claims this increment.
 *
 * `owner` is the durable per-character key (`templatePath`); `discipline`
 * is the durable Discipline `key` (not its templatePath) so Catalog
 * re-paths leave evidence valid. The `transcripts` collection is indexed
 * on `owner` (see `PersistenceManager.createIndexes`) so the owner-scoped
 * read and the future per-player cleanup cascade stay
 * O(rows-for-this-owner).
 */

import { Document } from "../persistence/Document";
import { Collections } from "../persistence/Collections";
import type { Difficulty, Outcome } from "./ActSignature";
import type { FieldMeta } from "../mixin";
import { NarrativeApi } from "../../api/narrative";
import type { BeatOccurrence, BeatSource } from "../narrative/Beat";

/**
 * The fields that compose one Transcript row. `discipline` / `difficulty`
 * / `outcome` are the sub-check; `kind` / `when` / `tags` are act-level
 * context the build seam defaults (`kind` → `deed`, `when` → the
 * game-time witness).
 */
export interface TranscriptEntryFields {
  kind?: "deed" | "claim";
  discipline: string;
  difficulty: Difficulty;
  outcome: Outcome;
  /** Game-time seconds; defaults to "now" when omitted. */
  when?: number | null;
  tags?: string[];
  /** The minting archetype (claims only) — see the field doc. */
  archetype?: string;
  /** ⭐ The act and its people (tropes D9–D11) — see the fields. */
  actId?: string;
  causeId?: string | null;
  definition?: string;
  counterparty?: string;
  ending?: TranscriptEnding;
  beat?: TranscriptBeat;
}

/** How the work ended, when it did not end in its outcome: `abandoned` (D10). */
export type TranscriptEnding = "" | "abandoned";
/** The beat a row is (tropes D11); `''` for a row from an un-moved site. */
export type TranscriptBeat = "" | "attempt" | "aid";

export default class TranscriptEntry extends Document implements BeatSource {
  static collectionName = Collections.Transcripts;
  static fieldMeta: FieldMeta = {
    owner: { persistent: true },
    kind: { persistent: true },
    when: { persistent: true },
    discipline: { persistent: true },
    difficulty: { persistent: true },
    outcome: { persistent: true },
    tags: { persistent: true },
    archetype: { persistent: true },
    actId: { persistent: true },
    causeId: { persistent: true },
    definition: { persistent: true },
    counterparty: { persistent: true },
    ending: { persistent: true },
    beat: { persistent: true },
  };

  /** Durable owner key (the character's `templatePath`) — indexed. */
  owner = "";
  /** Provenance: a world `deed` or a study `claim`. */
  kind: "deed" | "claim" = "deed";
  /** Game-time SECONDS magnitude — the estimator folds entries in this order. */
  when: number | null = null;
  /** The exercised Discipline's durable `key`. */
  discipline = "";
  /** The world-grounded difficulty of the sub-check. */
  difficulty: Difficulty = "standard";
  /** The resolved outcome of the sub-check. */
  outcome: Outcome = "failure";
  /** Open vocabulary — persisted but inert in v1. */
  tags: string[] = [];
  /**
   * ⭐⭐ **Which archetype minted this row** — `""` for anything a
   * character actually did.
   *
   * `kind` separates *authored* from *earned*. It does **not** separate
   * an **archetype claim** from a **deviation claim**, and those are
   * different things: an author who writes "a bartender, but unusually
   * blunt" is stating a departure from a baseline, and
   * `deviation = current derived − archetype baseline` is uncomputable
   * without knowing which baseline.
   *
   * ⚠ It costs one field now and is **unrecoverable later**: provenance
   * separability cannot be retrofitted, because unwinding a sum with no
   * seams is not possible afterwards at any price.
   */
  archetype = "";
  /** ⭐ The act this row is evidence of (tropes D1); `''` for system work. */
  actId = "";
  /** The act {@link actId} follows from — for an `abandoned` row, the act that ended it. */
  causeId: string | null = null;
  /**
   * ⭐ The definition the act used (tropes D9) — the recipe, joint, operation
   * or host kind whose row named the Discipline. `''` from a site the sweep
   * has not moved yet (a falling count, `lint:discipline-by-name`).
   */
  definition = "";
  /** ⭐ Whom the work was on or for (tropes D11) — a patient; `''` for solitary work. */
  counterparty = "";
  /** ⭐ `abandoned` when the actor's own act ended the work (D10) — recorded, never credited. */
  ending: TranscriptEnding = "";
  /** The beat the row is (`attempt` / `aid`), from the definition (D11). */
  beat: TranscriptBeat = "";

    /** ⭐ Saved: hand the matcher this row (tropes D15) — it reads the stored copy. */
  protected override afterSave(): void {
    NarrativeApi.recorded(this).catch((err: unknown) => console.error("narrative: a row was not read", err));
  }

  /**
   * ⭐ What this row was, as a beat (tropes D13): work named by its
   * definition is an `attempt` — or `aid` when the definition is care and
   * there was somebody cared for. A row from a site the sweep has not
   * moved (no `beat`), and a claim, are no beat.
   */
  occurrences(): BeatOccurrence[] {
    if (this.kind !== "deed" || this.beat === "" || !this.owner) return [];
    const aid = this.beat === "aid" && this.counterparty !== "";
    return [Object.freeze({
      beat: aid ? "aid" : "attempt",
      roles: Object.freeze(
        (aid
          ? { helper: this.owner, helped: this.counterparty }
          : this.counterparty
            ? { worker: this.owner, for: this.counterparty }
            : { worker: this.owner }) as Record<string, string>,
      ),
      params: Object.freeze({
        definition: this.definition,
        discipline: this.discipline,
        difficulty: this.difficulty,
        outcome: this.outcome,
        ending: this.ending,
        counterparty: this.counterparty,
      }),
      witnesses: [],
      actId: this.actId,
      causeId: this.causeId,
      at: this.when ?? 0,
      where: null,
      durable: true,
    })];
  }
}
