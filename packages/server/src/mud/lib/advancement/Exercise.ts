/**
 * ⭐⭐ **What an act exercises** (tropes D9, D32) — the authored half of an
 * act's evidence: which Discipline(s) the act's DEFINITION says it works,
 * at what difficulty by default, and which beat the work is (`attempt` —
 * working matter or a task; `aid` — relieving another's harm).
 *
 * The definition is the row the act already uses — a recipe, a joint, an
 * operation, a host kind. ⛔ Never a name in code: an `Exercise` is built in
 * ONE place, `Exercise.from`, from the row's own data,
 * which also refuses a Discipline no row defines (`lint:discipline-by-name`
 * holds `new Exercise(` there and nowhere else). A row that names no
 * Discipline yields none and credits nothing.
 *
 * `AdvancementMixin.recordExercise(exercise, result)` adds the outcome and
 * writes the transcript row(s), naming the definition; the outcome, the
 * counterparty and a measured difficulty are the act's.
 */
import { DIFFICULTIES, type Difficulty, type Subcheck } from "./ActSignature";
import { StuffApi } from "../../api/stuff";
import { TemplatePaths } from "../paths";
import type DisciplineCatalogue from "../../platform/idea/catalogue/DisciplineCatalogue";

/** One Discipline an act works, without its outcome (a `Subcheck`'s authored half). */
export type ExerciseLine = Omit<Subcheck, "outcome">;

/** The beat the work is (tropes D11): solitary work, or care for another. */
export type ExerciseBeat = "attempt" | "aid";

/**
 * The row fields an `Exercise` is read from — normalized by each definition
 * family's own parse from its own data (`discipline` and `difficulty` on a
 * recipe; `competence.discipline` and `difficulty` on a joint or an
 * operation; `exercises:` on a host kind).
 */
export interface ExerciseSource {
  discipline?: unknown;
  difficulty?: unknown;
  beat?: unknown;
}

export class Exercise {
  /**
   * ⭐⭐ **The one place an Exercise is made** (tropes D9) — from a
   * DEFINITION row's own data (`source`, normalized by that family's parse:
   * a recipe's `discipline`/`difficulty`, a joint's or an operation's
   * `competence.discipline`/`difficulty`, a host kind's `exercises:`).
   * `definition` is the row's path. A row that names no Discipline answers
   * `null` and credits nothing — there is no default. A Discipline the
   * resident dictionary does not define is refused, loudly.
   * `lint:discipline-by-name` holds `new Exercise(` here and forbids a
   * literal in `source`. (The `Quantity.of` shape: a value class's factory.)
   */
  static from(definition: string, source: ExerciseSource | null | undefined): Exercise | null {
    const discipline = source?.discipline;
    if (typeof discipline !== "string" || discipline === "") return null;
    const dictionary = StuffApi.findByTemplatePath<DisciplineCatalogue>(TemplatePaths.disciplineCatalogue);
    if (dictionary?.isWarm() && !dictionary.has(discipline)) {
      throw new Error(`${definition}: exercises '${discipline}', which no Discipline row defines`);
    }
    const difficulty: Difficulty = DIFFICULTIES.includes(source!.difficulty as Difficulty)
      ? (source!.difficulty as Difficulty)
      : "standard";
    const beat: ExerciseBeat = source!.beat === "aid" ? "aid" : "attempt";
    return new Exercise(definition, [{ discipline, difficulty }], beat);
  }

  /** The definition's path — the row the act used (a recipe, a joint, …). */
  readonly definition: string;
  readonly lines: readonly ExerciseLine[];
  readonly beat: ExerciseBeat;

  /** ⚠ Built only by {@link Exercise.from} (the lint holds it there). */
  constructor(definition: string, lines: readonly ExerciseLine[], beat: ExerciseBeat) {
    this.definition = definition;
    this.lines = Object.freeze(lines.map((l) => Object.freeze({ ...l })));
    this.beat = beat;
    Object.freeze(this);
  }

  /** The default difficulty of the first line — what the act is, at a glance. */
  get difficulty(): Difficulty {
    return this.lines[0]?.difficulty ?? "standard";
  }
}
