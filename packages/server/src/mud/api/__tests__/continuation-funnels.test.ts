/**
 * ⭐ The deferred re-entry funnels are ENUMERATED (cms D9): work an access
 * token began re-admits at each deferred step, and that is true only if
 * every place a continuation is replanted asks `AccessTokenApi.continues`.
 * This test lists every caller of `runAsContinuation` and every root opened
 * with `{ acting: { continuation } }` across the kernel and every pack's
 * `src/`, and fails on one it does not know — a new funnel is a new place
 * token work could run on after its token stopped.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const MUD = fileURLToPath(new URL('../..', import.meta.url));
const CONTENT = fileURLToPath(new URL('../../../../../content', import.meta.url));

/** The three funnels, each of which asks `AccessTokenApi.continues` for a marked claim. */
const KNOWN = [
  'api/schedule.ts',
  'platform/idea/registry/WorldClockRegistry.ts',
  'platform/idea/registry/SchedulerRegistry.ts',
];

/** Where the replanting is defined, not used. */
const DEFINES = 'api/execution-context.ts';

/**
 * Replanting that is NOT deferred — the continuation is captured and run
 * in the same act, at once, so there is no later step for a token to have
 * stopped before: `SandboxLogic.runScoped` / `runGoverned` re-root `eval`
 * under a circle scope or a jurisdiction bound, inside the command that
 * asked. `SecurityApi` re-roots a read or a delivery that crosses a circle's
 * edge (`projectAcross`, `atReceiver`), inside the call that made it. A new
 * entry here needs that same reason.
 */
const IMMEDIATE = ['platform/idea/api/SandboxLogic.ts', 'api/security.ts'];

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (name === '__tests__' || name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts')) out.push(p);
  }
}

const REPLANTS = [/\brunAsContinuation\s*\(/, /acting:\s*[^,\n]*\{\s*continuation\b/];

function replanters(): string[] {
  const files: string[] = [];
  walk(MUD, files);
  if (existsSync(CONTENT)) {
    for (const pack of readdirSync(CONTENT)) {
      const src = join(CONTENT, pack, 'src');
      if (existsSync(src)) walk(src, files);
    }
  }
  const hits = new Set<string>();
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    if (REPLANTS.some((re) => re.test(text))) hits.add(relative(MUD, file));
  }
  hits.delete(DEFINES);
  for (const file of IMMEDIATE) hits.delete(file);
  return [...hits].sort();
}

describe('the deferred re-entry funnels (cms D9)', () => {
  it('every replanted continuation is one of the three funnels that re-admit a token', () => {
    expect(replanters()).toEqual([...KNOWN].sort());
  });

  it('each funnel asks AccessTokenApi.continues', () => {
    for (const file of KNOWN) {
      expect(readFileSync(join(MUD, file), 'utf8')).toContain('AccessTokenApi.continues(');
    }
  });
});
