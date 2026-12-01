/**
 * Ad — the form a seat is applied for through: *what the work is, who
 * posted it, which jobs it is for, and what it asks everyone.*
 *
 * The value class over a document of kind `ad` (hiring D2), read by path
 * (`DocumentApi.read`) at each use — nothing writes one in this build and
 * nothing caches one. Paths are `<pack root>/ads/<leaf>` (the kind's
 * `shipped: { dir: ads }`).
 *
 * | field | says |
 * |---|---|
 * | `title` | what it is called — a title, never a reserved word |
 * | `lines` | the words about the work |
 * | `questions` | the shared {@link Question}s, asked once whichever jobs are ticked |
 * | `postedBy` | the organization that posted it (G3) |
 * | `jobs` | `{organization, position}` of each job it is for (G11) |
 * | `realm` | `ooc` — read from anywhere (G13); absent = in the fiction. The one word an ad's realm says: it is a claim to be read with no place to walk to, so any other value is refused rather than read as in-fiction (a typo is not an ad nobody can find) |
 *
 * ⭐⭐ **Two-way, both authored, followed on use** (D8). The ad's `jobs`
 * is its claim; the seat's own `ads` is the employer's consent. A job
 * counts only when both agree (`EmploymentApi.jobsOf`), so nobody
 * advertises someone else's job, and the same holds for `realm` against
 * the poster's own row. A one-sided pair is silent at the act and loud
 * before boot (`lint:openings`).
 *
 * ⚠ The constructor validates and THROWS on a malformed row — a
 * constructor, not a `fromData` static, because `lint:lib-statics` is a
 * ratchet (the `Opening` precedent).
 */

import { Question, type QuestionAnswer, type QuestionData } from './Question';
import type { Position, SeatRef } from './Position';

/** The authored shape of an `ad` document's data. */
export interface AdData {
  title: string;
  lines?: readonly string[];
  questions?: readonly QuestionData[];
  postedBy: string;
  jobs: readonly SeatRef[];
  realm?: 'ooc';
}

/** One question with the answer given, kept together (an edit later cannot change what was asked). */
export interface AnsweredQuestion {
  ask: string;
  answer: string;
  /**
   * ⭐ `any-of` when the question was a choose-any-of — the answer is then
   * a stated interest, which a guild's roster shows as *wants* (hiring D7).
   * Kept on the record for the same reason the words are: an edit to the
   * ad later cannot change what somebody said they want. Absent otherwise.
   */
  kind?: 'any-of';
}

/** What {@link Ad.validate} answers: every answer as kept, or the first that is not one. */
export type AdAnswers =
  | { ok: true; answers: readonly AnsweredQuestion[] }
  | { ok: false; at: number; question: Question; answer: Exclude<QuestionAnswer, { ok: true }> };

export class Ad {
  /** The document's path. */
  public readonly path: string;
  /** What it is called. */
  public readonly title: string;
  /** The words about the work. */
  public readonly lines: readonly string[];
  /** The shared questions. */
  public readonly questions: readonly Question[];
  /** The posting organization's path. */
  public readonly postedBy: string;
  /** `ooc`, or absent = in the fiction. */
  public readonly realm: 'ooc' | undefined;
  private readonly _jobs: readonly SeatRef[];

  /** Read an ad document at `path`; a malformed one THROWS. */
  public constructor(path: string, data: unknown) {
    const where = `Ad ${path}`;
    if (typeof path !== 'string' || !path.startsWith('/')) {
      throw new Error(`Ad: expected a document path, got ${JSON.stringify(path)}`);
    }
    this.path = path;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error(`${where}: expected a mapping`);
    }
    const d = data as Record<string, unknown>;
    if (typeof d.title !== 'string' || d.title.trim() === '') {
      throw new Error(`${where}: names no \`title\``);
    }
    this.title = d.title.trim();
    if (d.lines !== undefined && (!Array.isArray(d.lines) || d.lines.some((l) => typeof l !== 'string'))) {
      throw new Error(`${where}: \`lines\` must be a list of lines`);
    }
    this.lines = ((d.lines as string[] | undefined) ?? []).map((l) => l.trim()).filter((l) => l !== '');
    if (d.questions !== undefined && !Array.isArray(d.questions)) {
      throw new Error(`${where}: \`questions\` must be a list`);
    }
    this.questions = ((d.questions as unknown[] | undefined) ?? []).map((q) => new Question(q));
    if (typeof d.postedBy !== 'string' || !d.postedBy.startsWith('/')) {
      throw new Error(`${where}: \`postedBy\` must name the posting organization's path`);
    }
    this.postedBy = d.postedBy;
    if (!Array.isArray(d.jobs) || d.jobs.length === 0) {
      throw new Error(`${where}: an ad is for at least one job (\`jobs:\`)`);
    }
    this._jobs = d.jobs.map((j, i) => {
      const raw = (j ?? {}) as Record<string, unknown>;
      const extra = Object.keys(raw).filter((k) => k !== 'organization' && k !== 'position');
      if (
        typeof raw.organization !== 'string' ||
        !raw.organization.startsWith('/') ||
        typeof raw.position !== 'string' ||
        raw.position === '' ||
        extra.length > 0
      ) {
        throw new Error(`${where}: jobs[${i}] must be { organization: <path>, position: <key> }`);
      }
      return { organization: raw.organization, position: raw.position };
    });
    const seen = new Set<string>();
    for (const j of this._jobs) {
      const k = `${j.organization}#${j.position}`;
      if (seen.has(k)) throw new Error(`${where}: lists ${j.position} at ${j.organization} twice`);
      seen.add(k);
    }
    if (d.realm !== undefined && d.realm !== 'ooc') {
      throw new Error(
        `${where}: realm '${String(d.realm)}' — an ad says \`realm: ooc\` to be read from anywhere, ` +
          `or says nothing and is read where its jobs are`,
      );
    }
    this.realm = d.realm;
  }

  /**
   * The jobs the ad CLAIMS, as authored. ⚠ Not the jobs it is for: a claim
   * counts only when the seat names the ad back (`EmploymentApi.jobsOf`).
   */
  public jobs(): readonly SeatRef[] {
    return this._jobs;
  }

  /** Does the ad say it is read from anywhere (`realm: ooc`)? Honored only when its poster says the same. */
  public readFromAnywhere(): boolean {
    return this.realm === 'ooc';
  }

  /**
   * ⭐ What an applicant ticking `seats` is asked, in order: the shared
   * questions, then each ticked seat's supplements — each question ONCE,
   * however many of the ticked seats ask it.
   */
  public questionsFor(seats: readonly Position[] = []): readonly Question[] {
    const out: Question[] = [];
    for (const q of [...this.questions, ...seats.flatMap((s) => s.questions)]) {
      if (!out.some((o) => o.sameAs(q))) out.push(q);
    }
    return out;
  }

  /**
   * Check `answers` — one per {@link questionsFor}`(seats)`, in order —
   * and return them as kept beside their questions, or the first that is
   * not an answer. ⚠ A count that does not match THROWS: that is the
   * asking code's mistake, never the applicant's.
   */
  public validate(answers: readonly string[], seats: readonly Position[] = []): AdAnswers {
    const questions = this.questionsFor(seats);
    if (answers.length !== questions.length) {
      throw new Error(
        `Ad ${this.path}: ${String(answers.length)} answer(s) for ${String(questions.length)} question(s)`,
      );
    }
    const kept: AnsweredQuestion[] = [];
    for (let i = 0; i < questions.length; i++) {
      const question = questions[i]!;
      const answer = question.accept(answers[i]!);
      if (!answer.ok) return { ok: false, at: i, question, answer };
      kept.push({ ask: question.ask, answer: answer.value, ...(question.kind === 'any-of' ? { kind: 'any-of' as const } : {}) });
    }
    return { ok: true, answers: kept };
  }
}
