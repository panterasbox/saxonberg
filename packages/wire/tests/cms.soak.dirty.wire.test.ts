/**
 * ⛔ **A SOAK file** (a span step — `pnpm wire:soak cms`, run by the soak
 * lane after merge, never in a blocking run). The span twin of the CMS
 * build's blocking step 12 (the cms requirements' § Soak, retired at the
 * merge sweep — what it holds is cms.md and help.md now):
 *
 *   1. `span` `staged` — across a week of the box following master: after
 *      each merge the reference CI publishes with the Friday release is
 *      fetched and re-read, and `help api` answers; the public wiki page
 *      answers throughout.
 *
 * Staged with the follow harness: the world follows a local ref
 * (`startFollowing({ client })`, which also points it at a `file://`
 * reference store of its own), a run of merge-shaped commits lands on it,
 * and after each one a Friday-release-shaped reference package —
 * `<store>/<key>/reference.tgz`, the layout CI's `build-reference` uploads —
 * is published with a newer key. The drive waits for the world to serve
 * it (its `reference.json` names the key), asks `help api`, and fetches
 * `/wiki/main/lambret` with no cookie between every step.
 *
 * ⚠ The following world unpacks the reference where the game reads it,
 * `packages/server/docs/api/` — so the worktree's own reference is set
 * aside first and put back in `afterAll` (a crashed run says where it is).
 * The packages carry this worktree's own `author-surface.json`, so the
 * reference the world serves is a real one.
 *
 * ⚠ The follow harness DETACHES the worktree while it runs; a crashed run
 * prints the one line that recovers it (`git switch <branch>`).
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000
 * WIRE_SOAK=1 npx vitest run tests/cms.soak.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CLIENT_ROOT,
  PLAZA,
  SERVER_URL,
  declareFile,
  followedHead,
  headReaches,
  isOwnedTestWorld,
  plain,
  stageMerge,
  standIn,
  startFollowing,
  stopFollowing,
} from '../src/harness';

export const DIRTY_REASON =
  'follows a staged branch (the worktree is detached while it runs), restarts the world, and swaps the reference the world serves';

declareFile({
  file: 'cms.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'species-and-names', 'wiki-starter'],
  dirtyReason: DIRTY_REASON,
});

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const API_DIR = join(REPO, 'packages/server/docs/api');
const ASIDE = `${API_DIR}.cms-soak-aside`;
/** The follow harness's reference store (`startFollowing({ client })`). */
const REFERENCES = join(CLIENT_ROOT, 'references');
/** How many merges the span lands, one Friday-shaped reference after each. */
const MERGES = 4;
const RUN = Date.now().toString(36);

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The reference files the package carries, copied from the set-aside reference. */
let surface: Buffer | null = null;
let fields: Buffer | null = null;

/** Play CI's `build-reference` for `key`: `<store>/<key>/reference.tgz`. */
function publishReference(key: string): void {
  const stage = mkdtempSync(join(tmpdir(), 'cms-soak-reference-'));
  try {
    writeFileSync(join(stage, 'author-surface.json'), surface!);
    if (fields !== null) writeFileSync(join(stage, 'authorable-fields.json'), fields);
    writeFileSync(join(stage, 'reference.json'), JSON.stringify({ key }));
    mkdirSync(join(REFERENCES, key), { recursive: true });
    execFileSync('tar', ['-czf', join(REFERENCES, key, 'reference.tgz'), '-C', stage, ...readdirSync(stage)]);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

/** The key of the reference the world serves now, or ''. */
function servedKey(): string {
  try {
    return String((JSON.parse(readFileSync(join(API_DIR, 'reference.json'), 'utf8')) as { key?: unknown }).key ?? '');
  } catch {
    return '';
  }
}

/** The public page answers, with no cookie. */
async function publicPageAnswers(): Promise<void> {
  const res = await fetch(`${SERVER_URL()}/wiki/main/lambret`);
  expect(res.status).toBe(200);
  expect(await res.text()).toContain('<title>Lambret — the Saxonberg wiki</title>');
}

beforeAll(() => {
  if (!isOwnedTestWorld()) return;
  if (existsSync(ASIDE)) throw new Error(`${ASIDE} exists: a crashed run left the reference aside — move it back to ${API_DIR} first`);
  if (!existsSync(join(API_DIR, 'author-surface.json'))) {
    throw new Error(`${API_DIR} has no reference: build one (\`pnpm -C packages/server run docs\`) or copy CI's before the soak`);
  }
  surface = readFileSync(join(API_DIR, 'author-surface.json'));
  fields = existsSync(join(API_DIR, 'authorable-fields.json')) ? readFileSync(join(API_DIR, 'authorable-fields.json')) : null;
  renameSync(API_DIR, ASIDE);
  mkdirSync(API_DIR, { recursive: true });
});

afterAll(() => {
  stopFollowing();
  if (existsSync(ASIDE)) {
    rmSync(API_DIR, { recursive: true, force: true });
    renameSync(ASIDE, API_DIR);
  }
});

suite.skipIf(!isOwnedTestWorld())('the CMS — the soak drive', () => {
  it('1. [span · staged] the box follows master: after each merge the newest reference is read and `help api` answers; the public page answers throughout', async () => {
    const start = await startFollowing({ intervalS: 3, client: { sha: followedHead(), marker: `cms-soak-${RUN}` } });
    expect(start).toMatch(/^[0-9a-f]{40}$/);
    await publicPageAnswers();

    for (let i = 1; i <= MERGES; i++) {
      // A merge lands on the followed branch, and the world takes it.
      const sha = stageMerge({
        iid: 9000 + i,
        title: `cms soak: merge ${i} of ${MERGES}`,
        changes: [{ path: `docs/soak-notes/cms-soak-${RUN}-${i}.md`, text: `merge ${i}\n` }],
      });
      await headReaches(sha, 180_000);
      await publicPageAnswers();

      // The Friday release's reference, newer than the last.
      const key = `2026-12-${String(10 + i).padStart(2, '0')}-${RUN}${i}`;
      publishReference(key);
      const t0 = Date.now();
      while (servedKey() !== key) {
        if (Date.now() - t0 > 180_000) throw new Error(`the world never served reference ${key} (serves "${servedKey()}")`);
        await publicPageAnswers();
        await sleep(2_000);
      }
      console.info(`[cms soak] merge ${i}: reference ${key} served in ${Date.now() - t0} ms`);

      const s = await standIn(PLAZA, 'cms-soak');
      try {
        const api = plain(await s.prose('help api'));
        expect(api).not.toContain('api index unavailable');
        expect(api).toMatch(/\bapi \(\d{3,}\): AccessApi\b/);
      } finally {
        s.close();
      }
      await publicPageAnswers();
    }
  }, 3_600_000);
});
