/**
 * ⭐ Every line of the agreed transcript that the program says, verbatim,
 * from its reason code (docs/subsystems/access-tokens.md) — and the fragments the
 * program prefixes held to the game's own reason rows on disk.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { PromptEnvelope } from '@saxonberg/types';
import { Prose } from '../Prose';

const REASONS = fileURLToPath(new URL('../../../content/platform/documents/reasons/', import.meta.url));

/** A reason row's `says:`, unquoted. */
function says(reason: string): string {
  const family = reason === 'agent-refused' ? 'command' : 'token';
  const row = readFileSync(`${REASONS}${family}/${reason}.reason.yaml`, 'utf8');
  const line = /^says:\s*(.*)$/m.exec(row)?.[1]?.trim() ?? '';
  const quote = line[0];
  return quote === '"' || quote === "'" ? line.slice(1, -1).replace(/\\"/g, '"') : line;
}

const LOT = '/world/hinkley/lot-7';
/** What the game sends for a reason: its row, its facts filled. */
const msg = (reason: string, facts: Record<string, string> = {}): string => Prose.fragment(reason, facts)!;

describe('Prose — the fragments are the game’s rows', () => {
  it.each(Object.keys(Prose.WORDS))('%s', (reason) => {
    expect(Prose.WORDS[reason]).toBe(says(reason));
  });
});

describe('Prose — the transcript, line by line', () => {
  it('write → Saved; live.', () => {
    expect(
      Prose.saved({ backend: 'content', path: `${LOT}/thing/bench`, reloaded: false, version: '9c41d07e' })
    ).toBe('Saved; live. Now version 9c41d07e.');
  });

  it('write, stale → Not saved: changed since you read it', () => {
    const line = 'Not saved: changed since you read it (now version 9c41d07e). Read it again.';
    // The game's 409 already carries the whole line — never prefixed twice.
    expect(Prose.restError('write', 409, { error: 'stale', reason: 'token-stale-version', version: '9c41d07e', message: line })).toBe(line);
    expect(Prose.restError('write', 409, { error: 'stale', version: '9c41d07e' })).toBe(line);
  });

  it.each([
    ['token-scope-code', 'Not saved: this token cannot write code.'],
    ['token-scope-documents', 'Not saved: this token cannot write documents.'],
    ['token-scope-content', 'Not saved: this token cannot write content.'],
  ])('write without its scope (%s)', (reason, line) => {
    expect(Prose.restError('write', 403, { error: 'denied', reason, message: msg(reason) })).toBe(line);
  });

  it('write code without the pen → the character’s own refusal', () => {
    expect(Prose.restError('write', 403, { error: 'denied', message: 'you hold no title over /platform/…' })).toBe(
      'Not saved: you hold no title over /platform/….'
    );
  });

  it('run outside the extent', () => {
    expect(
      Prose.refusedRunOf([{ kind: 'refused', reason: 'token-extent', facts: { extent: LOT } }])?.line
    ).toBe(`Refused: this token runs only within ${LOT}.`);
  });

  it.each(['read', 'write'] as const)('any tool, revoked (%s)', (op) => {
    expect(Prose.restError(op, 401, { error: 'token', reason: 'token-revoked', message: msg('token-revoked', { name: 'laptop' }) })).toBe(
      'Refused: the token "laptop" is revoked.'
    );
  });

  it('a revoked token’s run (its reopen refused at the door)', () => {
    expect(
      Prose.refusedRunOf([{ kind: 'refused', reason: 'token-revoked', facts: { name: 'laptop' } }])?.line
    ).toBe('Refused: the token "laptop" is revoked.');
  });

  it.each([
    ['say', "Refused: `say` can't be run through an agent."],
    ['token', "Refused: `token` can't be run through an agent."],
  ])('a command that refuses agents (%s)', (verb, line) => {
    expect(Prose.refusedRunOf([{ kind: 'refused', reason: 'agent-refused', facts: { verb } }])?.line).toBe(line);
  });

  it('tree / read / diagnostics without read', () => {
    expect(Prose.restError('read', 403, { error: 'denied', reason: 'token-scope-read', message: msg('token-scope-read') })).toBe(
      'Refused: this token cannot read.'
    );
  });

  it('run without run', () => {
    expect(Prose.refusedRunOf([{ kind: 'refused', reason: 'token-scope-run', facts: {} }])?.line).toBe(
      'Refused: this token cannot run commands.'
    );
  });

  it('outside the extent: a read is refused, a write is not saved', () => {
    const body = { error: 'denied', reason: 'token-extent-path', message: msg('token-extent-path', { extent: LOT }) };
    expect(Prose.restError('read', 403, body)).toBe(`Refused: this token reaches only ${LOT}.`);
    expect(Prose.restError('write', 403, body)).toBe(`Not saved: this token reaches only ${LOT}.`);
  });

  it('any tool, expired', () => {
    expect(
      Prose.restError('read', 401, { error: 'token', reason: 'token-expired', message: msg('token-expired', { name: 'laptop', date: '12 January' }) })
    ).toBe('Refused: the token "laptop" expired on 12 January.');
  });

  it('any tool, a secret the game does not know', () => {
    expect(Prose.restError('write', 401, { error: 'token', reason: 'token-unknown', message: msg('token-unknown') })).toBe(
      'Refused: the game does not know this token.'
    );
  });

  it('write code, saved but it does not compile → Saved, but not live', () => {
    expect(
      Prose.saved({ backend: 'source', path: '/x.ts', reloaded: false, reloadDetail: "Expected ';'.", version: '9c41d07e' })
    ).toBe("Saved, but not live: Expected ';'. Now version 9c41d07e.");
  });

  it('a long act → Still running.', () => {
    expect(Prose.STILL_RUNNING).toBe('Still running.');
  });

  it('a question → its words', () => {
    const prompt = {
      type: 'prompt',
      frameId: 1,
      promptId: 'p1',
      outcome: { notes: [{ kind: 'prompt-text', label: 'Lock what?', foreground: true }] },
    } as PromptEnvelope;
    expect(Prose.question(prompt)).toBe('Lock what?');
  });

  it('an answer is sent as the client would send it: a yes or no, a choice by its label, a thing by its name', () => {
    const ask = (note: unknown): PromptEnvelope =>
      ({ type: 'prompt', frameId: 1, promptId: 'p1', outcome: { notes: [note] } }) as PromptEnvelope;
    const confirm = ask({ kind: 'prompt-confirm', label: 'Buy it?', defaultAnswer: 'no', foreground: true });
    expect(Prose.answerTo(confirm, 'No')).toBe('no');
    expect(Prose.answerTo(confirm, 'y')).toBe('yes');
    const choice = ask({
      kind: 'prompt-choice',
      label: 'Which style?',
      choices: [{ label: 'Plain oak', response: 'oak' }],
      foreground: true,
    });
    expect(Prose.answerTo(choice, 'plain oak')).toBe('oak');
    const thing = ask({
      kind: 'prompt-mql-object',
      label: 'Lock what?',
      matches: [{ stuffId: 's9', displayName: 'the gate' }],
      foreground: true,
    });
    expect(Prose.answerTo(thing, 'gate')).toBe('s9');
    expect(Prose.answerTo(thing, 'the door')).toBe('the door');
    const text = ask({ kind: 'prompt-text', label: 'Why?', foreground: true });
    expect(Prose.answerTo(text, 'because')).toBe('because');
  });

  it('a refusal the game words itself is not the program’s', () => {
    expect(Prose.refusedRunOf([{ kind: 'refused', reason: 'locked', facts: {} }])).toBeNull();
  });
});

describe('Prose — illustrate (images D15): the game’s own lines, said as they came', () => {
  /** A reason row's `says:` by family — the illustrate rows are whole lines, never prefixed. */
  const row = (family: string, reason: string): string => {
    const text = readFileSync(`${REASONS}${family}/${reason}.reason.yaml`, 'utf8');
    const line = /^says:\s*(.*)$/m.exec(text)?.[1]?.trim() ?? '';
    return line.slice(1, -1);
  };

  it('a token without the scope → the requirements’ line, verbatim', () => {
    const line = 'This token cannot commission images: it lacks the illustrate scope.';
    expect(row('token', 'token-scope-illustrate')).toBe(line);
    expect(Prose.illustrateError(403, { error: 'denied', reason: 'token-scope-illustrate', message: line })).toBe(line);
    // A game-worded refusal under `run` is the game's own line, not the program's.
    expect(Prose.refusedRunOf([{ kind: 'refused', reason: 'token-scope-illustrate', facts: {} }])).toBeNull();
  });

  it('not the seat → the game’s words', () => {
    const line = row('illustrate', 'not-prime-minister');
    expect(Prose.illustrateError(403, { error: 'denied', reason: 'not-prime-minister', message: line })).toBe(line);
  });

  it('a door’s fragment still takes Refused:', () => {
    expect(Prose.illustrateError(403, { error: 'denied', reason: 'token-scope-read', message: msg('token-scope-read') })).toBe(
      'Refused: this token cannot read.'
    );
    expect(
      Prose.illustrateError(401, { error: 'token', reason: 'token-revoked', message: msg('token-revoked', { name: 'laptop' }) })
    ).toBe('Refused: the token "laptop" is revoked.');
  });
});
