/**
 * Question — one prompt on an application form: *what are we asking, and
 * what counts as an answer?*
 *
 * A named value object (the `Opening` / `Position` precedent): authored
 * row data inside an ad (its shared questions) or a seat (its
 * supplement), no rows of its own, no identity. Three kinds:
 *
 * | kind | an answer is |
 * |---|---|
 * | `text` (the default) | anything typed |
 * | `yes-no` | *yes* or *no* (`y`/`n` too) |
 * | `any-of` | one or more of the authored `choices`, comma-separated |
 *
 * `optional: true` lets the answer be empty — the applicant presses enter
 * to skip. Every other question wants an answer.
 *
 * ⭐ Why this is not a dialogue node or a `PromptApi` kind (plan C3): a
 * dialogue node is a responder's tree, an engagement with an NPC; a prompt
 * kind is the wire's shape for asking. A Question is **authored row data
 * that checks its own answer** — neither of those does that — and the
 * application keeps the question's words beside the answer, so an edit to
 * the ad later cannot change what somebody was asked.
 *
 * ⚠ The constructor validates and THROWS on a malformed row (P3: a typo is
 * not a question that accepts anything). A constructor rather than a
 * `fromData` static: `lint:lib-statics` is a ratchet (the `Opening`
 * precedent).
 *
 * {@link Question.accept} answers with a structured failure, never a
 * sentence — the words a refusal is said in are the asking verb's (W2).
 */

import { GrammarApi } from '../../api/grammar';

/** The three kinds of question. */
export const QUESTION_KINDS = ['text', 'yes-no', 'any-of'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/** The authored shape of a {@link Question}. */
export interface QuestionData {
  /** The words asked — *Why do you want to?* */
  ask: string;
  /** How it is answered. Absent = `text`. */
  kind?: QuestionKind;
  /** The list an `any-of` question chooses from (required there, refused elsewhere). */
  choices?: readonly string[];
  /** May the answer be empty? Absent = no. */
  optional?: boolean;
}

/** What {@link Question.accept} answers. `value` is the answer as kept. */
export type QuestionAnswer =
  | { ok: true; value: string }
  | { ok: false; kind: 'empty' }
  | { ok: false; kind: 'not-yes-no' }
  | { ok: false; kind: 'not-a-choice'; words: readonly string[] };

export class Question {
  /** The words asked. */
  public readonly ask: string;
  /** How it is answered. */
  public readonly kind: QuestionKind;
  /** The `any-of` list (empty for the other kinds). */
  public readonly choices: readonly string[];
  /** May the answer be empty? */
  public readonly optional: boolean;

  /** Build a question from its authored row; a malformed one THROWS. */
  public constructor(raw: unknown) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`Question: expected { ask, kind?, choices?, optional? }, got ${JSON.stringify(raw)}`);
    }
    const r = raw as Record<string, unknown>;
    const extra = Object.keys(r).filter((k) => !['ask', 'kind', 'choices', 'optional'].includes(k));
    if (extra.length > 0) {
      throw new Error(`Question: unknown field(s) ${extra.join(', ')} (a question is ask · kind · choices · optional)`);
    }
    if (typeof r.ask !== 'string' || r.ask.trim() === '') {
      throw new Error('Question: names nothing to ask (`ask:`)');
    }
    this.ask = r.ask.trim();
    const kind = r.kind ?? 'text';
    if (!(QUESTION_KINDS as readonly unknown[]).includes(kind)) {
      throw new Error(`Question '${this.ask}': kind '${String(kind)}' is not one of ${QUESTION_KINDS.join(', ')}`);
    }
    this.kind = kind as QuestionKind;
    if (r.optional !== undefined && typeof r.optional !== 'boolean') {
      throw new Error(`Question '${this.ask}': \`optional\` must be true or false`);
    }
    this.optional = r.optional === true;
    if (this.kind === 'any-of') {
      if (!Array.isArray(r.choices) || r.choices.length === 0) {
        throw new Error(`Question '${this.ask}': an any-of question needs a list of \`choices\``);
      }
      const choices = r.choices.map((c) => {
        if (typeof c !== 'string' || c.trim() === '' || c.includes(',')) {
          throw new Error(`Question '${this.ask}': choice ${JSON.stringify(c)} must be words with no comma`);
        }
        return c.trim();
      });
      const lower = choices.map((c) => c.toLowerCase());
      if (new Set(lower).size !== lower.length) {
        throw new Error(`Question '${this.ask}': a choice is listed twice`);
      }
      this.choices = choices;
    } else {
      if (r.choices !== undefined) {
        throw new Error(`Question '${this.ask}': only an any-of question has \`choices\``);
      }
      this.choices = [];
    }
  }

  /**
   * Is `raw` an answer to this question? The answer as kept: text as
   * typed (trimmed), `yes`/`no`, or the chosen choices in their authored
   * spelling and order of typing, joined by `, `.
   */
  public accept(raw: string): QuestionAnswer {
    const text = raw.trim();
    if (text === '') return this.optional ? { ok: true, value: '' } : { ok: false, kind: 'empty' };
    switch (this.kind) {
      case 'yes-no': {
        if (/^y(es)?$/i.test(text)) return { ok: true, value: 'yes' };
        if (/^no?$/i.test(text)) return { ok: true, value: 'no' };
        return { ok: false, kind: 'not-yes-no' };
      }
      case 'any-of': {
        // ⭐ Each part names a choice by the one naming rule
        // (`GrammarApi.nameAmong`) — never a hand compare. A part that
        // names none, or several, is not a choice.
        const entries = this.choices.map((c) => ({ value: c, keywords: [c.toLowerCase()], title: c }));
        const picked: string[] = [];
        const unknown: string[] = [];
        for (const part of text.split(',').map((p) => p.trim()).filter((p) => p !== '')) {
          const named = GrammarApi.nameAmong(part, entries);
          if (named.kind !== 'one') unknown.push(part);
          else if (!picked.includes(named.one)) picked.push(named.one);
        }
        if (unknown.length > 0) return { ok: false, kind: 'not-a-choice', words: unknown };
        return { ok: true, value: picked.join(', ') };
      }
      default:
        return { ok: true, value: text };
    }
  }

  /**
   * ⭐ The question as it is put to the applicant (hiring W2 — the
   * transcript's three shapes): *What would you like to do? (any of:
   * constable, show moderator)*, *Are you 18 or over? (yes/no)*, and an
   * optional one's *— optional. Press enter to skip.*
   */
  public promptLine(): string {
    let line = this.ask;
    if (this.kind === 'any-of') line += ` (any of: ${this.choices.join(', ')})`;
    if (this.kind === 'yes-no') line += ' (yes/no)';
    if (this.optional) line += ' — optional. Press enter to skip.';
    return line;
  }

  /** Is `other` the same question — the same words, asked the same way? */
  public sameAs(other: Question): boolean {
    return (
      this.ask === other.ask &&
      this.kind === other.kind &&
      this.optional === other.optional &&
      this.choices.join('\n') === other.choices.join('\n')
    );
  }

  /** The plain-data round-trip form. */
  public serialize(): QuestionData {
    return {
      ask: this.ask,
      ...(this.kind !== 'text' ? { kind: this.kind } : {}),
      ...(this.choices.length > 0 ? { choices: [...this.choices] } : {}),
      ...(this.optional ? { optional: true } : {}),
    };
  }
}
