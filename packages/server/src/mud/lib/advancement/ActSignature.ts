/**
 * ActSignature — the unit of credit assignment, and the one cross-lane
 * seam of the advancement build.
 *
 * One messy in-world act (a deal, a fight, a synthesis) exercises several
 * Disciplines at once, at different difficulties, with localized outcomes.
 * Rather than infer that decomposition after the fact, the action is
 * *authored* as a composition of Discipline-tagged sub-checks — an
 * authored Q-matrix. The engine already runs those sub-checks to resolve
 * the action; the Transcript records each {@link Subcheck} as its own
 * per-Discipline row.
 *
 * ⭐ **One output** (tropes D23): an act's signature names Discipline
 * evidence only. What an act says about a CHARACTER is a trope's reading
 * (`NarrativeApi`), never a valence authored beside the credit — the old
 * "one signature, two outputs" channel is retired.
 */

/**
 * The world-grounded hardness of a single sub-check. Difficulty is a
 * *measurement*, not a tag — the logistics difficulty IS the route, the
 * appraisal difficulty IS the lot's ambiguity. The estimator reads it to
 * weight the evidence: a trivial success and a formidable failure are both
 * unsurprising, so they barely move the estimate (desirable difficulty
 * enforced by the math, not a rule).
 */
export type Difficulty =
  | "trivial"
  | "easy"
  | "standard"
  | "hard"
  | "formidable";

export const DIFFICULTIES: readonly Difficulty[] = [
  "trivial",
  "easy",
  "standard",
  "hard",
  "formidable",
];

/** The resolved result of a single sub-check. */
export type Outcome = "failure" | "partial" | "success" | "critical";

export const OUTCOMES: readonly Outcome[] = [
  "failure",
  "partial",
  "success",
  "critical",
];

/**
 * One Discipline-tagged component of an act: "at this Discipline, against
 * this difficulty, you got this outcome." `discipline` is the durable
 * Discipline `key` (e.g. `'mixology'`), not its templatePath — so the
 * Catalog can be re-pathed without invalidating recorded evidence.
 */
export interface Subcheck {
  discipline: string;
  difficulty: Difficulty;
  outcome: Outcome;
}

/**
 * An authored act decomposed into its component sub-checks. `discipline`
 * is a *list* (one act, several Disciplines at several difficulties).
 * ⚠ The legacy parameter of `creditSignature`, which falls with the
 * `lint:discipline-by-name` sweep; new acts name an `Exercise`.
 */
export interface ActSignature {
  discipline: Subcheck[];
}
