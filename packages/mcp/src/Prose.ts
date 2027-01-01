/**
 * The program's own words — what a tool call answers, as the agreed
 * transcript says it (docs/subsystems/access-tokens.md).
 *
 * The game words every refusal (a reason row, `documents/reasons/<family>/`)
 * and sends the words; the program decides only the PREFIX, by what was
 * asked: *Refused:* for a read, a `run` and any door refusal, *Not saved:*
 * for a write that did not land, *Saved; live.* / *Saved, but not live:*
 * for one that did. The door rows are lowercase fragments written to follow
 * a prefix (`the token "laptop" is revoked.`).
 *
 * {@link Prose.WORDS} is those fragments, keyed by reason code — what a
 * `run` refusal is rendered from (the envelope's note carries the reason and
 * its facts, and the game's own line for it is replaced by the prefixed
 * one). The unit test holds it to the rows on disk.
 */

import type { CmsWriteResult, Note, PromptEnvelope } from '@saxonberg/types';

/** What a REST call was: a read (`tree`, `read`, `diagnostics`) or a write. */
export type RestOp = 'read' | 'write';

/** An error body from the CMS's web API (`CmsErrorBody`, and the door's 401). */
export interface RestErrorBody {
  error?: string;
  reason?: string;
  message?: string;
  version?: string;
}

export class Prose {
  static readonly REFUSED = 'Refused:';
  static readonly NOT_SAVED = 'Not saved:';
  /** How the game's own line about a document's kind starts; it takes no other prefix. */
  static readonly NOTHING_SAVED = 'Nothing was saved:';
  static readonly STILL_RUNNING = 'Still running.';

  /**
   * The fragments the program prefixes, by reason — the reason rows'
   * `says:`, with `{{ fact }}` slots.
   */
  static readonly WORDS: Readonly<Record<string, string>> = {
    'token-unknown': 'the game does not know this token.',
    'token-revoked': 'the token "{{ name }}" is revoked.',
    'token-expired': 'the token "{{ name }}" expired on {{ date }}.',
    'token-scope-read': 'this token cannot read.',
    'token-scope-run': 'this token cannot run commands.',
    'token-scope-content': 'this token cannot write content.',
    'token-scope-documents': 'this token cannot write documents.',
    'token-scope-code': 'this token cannot write code.',
    'token-extent': 'this token runs only within {{ extent }}.',
    'token-extent-path': 'this token reaches only {{ extent }}.',
    'agent-refused': "`{{ verb }}` can't be run through an agent.",
  };

  /** A reason's fragment with its facts filled, or null for a reason the program does not prefix. */
  static fragment(reason: string, facts: Record<string, unknown> = {}): string | null {
    const words = Prose.WORDS[reason];
    if (words === undefined) return null;
    return words.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) => String(facts[key] ?? ''));
  }

  /** `prefix` + `words`, the words ending in a stop — unless they already carry a prefix. */
  static line(prefix: string, words: string): string {
    const text = words.trim();
    if ([Prose.REFUSED, Prose.NOT_SAVED, Prose.NOTHING_SAVED].some((said) => text.startsWith(said))) return text;
    return `${prefix} ${/[.!?]$/.test(text) ? text : `${text}.`}`;
  }

  /**
   * A `run` refusal the program says itself — a door's (the token's scope,
   * extent, revocation) or a command that refuses agents — found among an
   * envelope's notes: the prefixed line, and the game's own fragment it
   * replaces. Null when the refusal is the game's own and its line already
   * says it.
   */
  static refusedRunOf(notes: readonly Note[]): { line: string; fragment: string } | null {
    for (const n of notes) {
      if (n.kind !== 'refused') continue;
      const fragment = Prose.fragment(n.reason, n.facts);
      if (fragment !== null) return { line: Prose.line(Prose.REFUSED, fragment), fragment };
    }
    return null;
  }

  /**
   * What a refused REST call says: a refusal at the door (401) always
   * *Refused:*; any other failure of a write *Not saved:*, of a read
   * *Refused:*. The words are the game's (`message`); a stale write's
   * already carry their prefix.
   */
  static restError(op: RestOp, status: number, body: RestErrorBody): string {
    const fallback = body.reason !== undefined ? Prose.fragment(body.reason) : null;
    const words = body.message ?? fallback ?? body.error ?? `the game answered ${status}`;
    if (status === 409) {
      return words.startsWith(Prose.NOT_SAVED)
        ? words
        : Prose.line(
            Prose.NOT_SAVED,
            `changed since you read it (now version ${body.version ?? '?'}). Read it again.`
          );
    }
    if (status === 401) return Prose.line(Prose.REFUSED, words);
    return Prose.line(op === 'write' ? Prose.NOT_SAVED : Prose.REFUSED, words);
  }

  /**
   * What a refused `illustrate` call says (images D15). An act the game
   * refused in its own words — the seat, the scope, a draft still being
   * drawn — arrives as the reason row words it, a whole line, and is said
   * as it came; a door's fragment (a revoked token, `read` missing) takes
   * *Refused:* like any other tool's.
   */
  static illustrateError(status: number, body: RestErrorBody): string {
    const own = body.reason !== undefined && Prose.WORDS[body.reason] === undefined;
    if (status === 403 && own && body.message !== undefined) return body.message;
    return Prose.restError('read', status, body);
  }

  /**
   * A write that landed. Content and documents are live once saved (a row's
   * clones re-hydrate, a document is read where it is used); code is live
   * only when its module reloaded — a reload that failed says what broke.
   */
  static saved(result: CmsWriteResult): string {
    if (result.backend === 'source' && !result.reloaded) {
      const broke = (result.reloadDetail ?? 'it did not reload').trim().replace(/[.!?]+$/, '');
      return `Saved, but not live: ${broke}. Now version ${result.version}.`;
    }
    return `Saved; live. Now version ${result.version}.`;
  }

  /**
   * What a typed line sends as the answer to `prompt` — what the client's
   * own answer would be (D15: *the next `run` is the answer, the same as
   * typing it*). The question lists choices and things by their LABELS, so
   * a line naming one is sent as the choice's response or the thing's id —
   * the click the client would send; a yes-or-no takes `y`/`yes`/`n`/`no`
   * as the client's prompt bar does. Anything else is sent as typed.
   */
  static answerTo(prompt: PromptEnvelope, typed: string): string {
    const bare = (text: string): string => text.trim().toLowerCase().replace(/^(a|an|the|some)\s+/, '');
    const said = typed.trim().toLowerCase();
    for (const n of prompt.outcome.notes) {
      switch (n.kind) {
        case 'prompt-confirm':
          if (said === 'y' || said === 'yes') return 'yes';
          if (said === 'n' || said === 'no') return 'no';
          return typed;
        case 'prompt-choice':
          return (
            n.choices.find((c) => bare(c.label) === bare(typed) || c.response.toLowerCase() === said)?.response ??
            typed
          );
        case 'prompt-mql-object':
          return n.matches.find((m) => bare(m.displayName) === bare(typed))?.stuffId ?? typed;
        case 'prompt-mql-many':
          return JSON.stringify(
            typed
              .split(',')
              .map((part) => n.matches.find((m) => bare(m.displayName) === bare(part))?.stuffId)
              .filter((id): id is string => id !== undefined)
          );
        default:
          break;
      }
    }
    return typed;
  }

  /**
   * Does this prompt frame ask something? A question, or a question asked
   * again because its answer was refused (`prompt-validation-failed`, the
   * prompt still open); never the word that one was answered or withdrawn
   * (`prompt-dismissed`).
   */
  static asks(prompt: PromptEnvelope): boolean {
    return prompt.outcome.notes.some((n) => n.kind.startsWith('prompt-') && n.kind !== 'prompt-dismissed' && n.kind !== 'prompt-refresh');
  }

  /**
   * A question the game asked: its label, and the answers it offers when it
   * offers some, one to a line — what the client shows at an open prompt.
   */
  static question(prompt: PromptEnvelope): string {
    for (const n of prompt.outcome.notes) {
      switch (n.kind) {
        case 'prompt-choice':
          return [n.label, ...n.choices.map((c) => `  ${c.label}`)].join('\n');
        case 'prompt-mql-object':
        case 'prompt-mql-many':
          return [n.label, ...n.matches.map((m) => `  ${m.displayName}`)].join('\n');
        case 'prompt-confirm':
        case 'prompt-text':
        case 'prompt-compose':
          return n.label;
        case 'prompt-validation-failed':
          return n.message;
        default:
          break;
      }
    }
    return '';
  }
}
