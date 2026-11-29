/**
 * ⭐ **An asserted beat** (tropes D21) — a beat a PERSON says happened, in
 * words, that no ledger can detect: *I confess*, *you are beneath me*, *I
 * honor you*. A `beat` document content ships; a dialogue choice names it
 * with the `assert` effect, the player as `speaker` and the NPC as
 * `listener`. Its key may never be a detected beat's (the vocabulary is the
 * kernel's). Not durable in build 1 — a trope may only close on one (D14).
 */
export interface AssertedBeat {
  readonly key: string;
  readonly title: string;
  readonly roles: readonly string[];
  readonly description: string;
}

/** The two roles every asserted beat binds in build 1. */
export const ASSERTED_BEAT_ROLES: readonly string[] = Object.freeze(['speaker', 'listener']);
