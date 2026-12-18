/**
 * `lawTest` — a clause test (standing plan D26; labor-standing slate § 9c
 * *Verification*): a behavioral test of one clause of law, named by the
 * same typed id its binding carries (`LawClause`), so a renamed clause
 * breaks both at compile time.
 *
 * ```ts
 *   lawTest(LawClause.MoneyConserved, 'a sale moves money and makes none', async (play) => {
 *     await play.as(alice, () => BankingApi.settle(charge, { kind: 'credential' }));
 *     expect(...)  // what the world does, never "this function exists"
 *   });
 * ```
 *
 * ⭐ **Verification is derived, never declared.** `play.as` runs its work
 * as a genuine player command would — a marked root, the player acting —
 * with a root sink that keeps every binding the call-security gate noted.
 * The test passes only if its body passes AND some binding of its clause
 * ran; a binding no passing test of its clause ran is never verified. Code
 * that does not do the clause's work never runs in its test.
 *
 * Under `pnpm gen:laws` (`SAXONBERG_LAW_RUN` names a file) each pass
 * appends one line — `{clause, test, bindings}` — which the generator
 * turns into `src/schema/law-verification.json`.
 */

import { appendFileSync, mkdirSync } from 'fs';
import { dirname, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import { expect, it } from 'vitest';
import { ExecutionContextApi, type PresenceNote } from '../../../api/execution-context';
import type { LawClauseId } from '../LawBinding';

/** What a clause test runs its world's acts through. */
export interface LawPlay {
  /**
   * Run `fn` as `actor`'s own command (a marked root, `actor` acting) —
   * `via` the object that makes the call, when the gate wants a particular
   * caller (a floor's count is the floor's logic asking), else the actor.
   */
  as<T>(actor: object, fn: () => T | Promise<T>, via?: object): Promise<T>;
}

/** The repository's top level — a test is named relative to it. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');

/** The sink's owner: the frame the sink runs in names it. */
const OWNER = Object.freeze({ lawTest: true });

/** ⭐ A clause test: `body` passes, and a binding of `clause` ran under its play. */
export function lawTest(clause: LawClauseId, name: string, body: (play: LawPlay) => void | Promise<void>): void {
  it(`${clause} — ${name}`, async () => {
    const ran = new Set<string>();
    const keep: PresenceNote = (kind, key) => {
      if (kind === 'clause') ran.add(key);
    };
    ExecutionContextApi.installRootSink(OWNER, () => keep);
    const play: LawPlay = {
      as: (actor, fn, via) =>
        Promise.resolve(
          ExecutionContextApi.runRoot(
            via ?? actor,
            'executeCommand',
            () => {
              ExecutionContextApi.markRootPlayed();
              return fn();
            },
            { acting: { actor } },
          ),
        ),
    };
    try {
      await body(play);
    } finally {
      ExecutionContextApi.installRootSink(OWNER, () => null);
    }
    const bindings = [...ran].filter((b) => b.startsWith(`${clause}#`)).sort();
    expect(bindings, `the test of ${clause} ran none of its bindings`).not.toEqual([]);
    const out = process.env.SAXONBERG_LAW_RUN;
    if (out) {
      const file = relative(REPO, expect.getState().testPath ?? '');
      mkdirSync(dirname(out), { recursive: true });
      appendFileSync(out, JSON.stringify({ clause, test: `${file} › ${name}`, testFile: file, bindings }) + '\n');
    }
  });
}
