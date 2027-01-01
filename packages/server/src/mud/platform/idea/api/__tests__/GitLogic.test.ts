/**
 * GitLogic (via GitApi) — the whole in-runtime-VCS security spine.
 *
 * Driven through the gated `GitApi` (the FromModule gate resolves the Api
 * as caller). The mechanism runs against a real throwaway git repo with a
 * **local bare remote** (Phase 6 fixture) — DB-free, no network, no real
 * GitLab. `GitLogic.repoRoot()` is pointed at the fixture work tree via the
 * sanctioned `_setRepoRootForTesting` seam.
 *
 * The acting principal is spied onto the execution context
 * (`getActingAuthor` → a fake avatar); the access predicates
 * (`isWizard` / `can` / `resolveSourceFolderZone`) are spied so the
 * per-path write gate is controllable without an AccessRegistry bootstrap.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { GitApi } from '../../../../api/git';
import { GitLogic, _setRepoRootForTesting } from '../GitLogic';
import { AccessApi } from '../../../../api/access';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { StuffApi } from '../../../../api/stuff';
import { SecurityError } from '../../../../lib/security/errors';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { AccessToken, type TokenScope } from '../../../../lib/identity/AccessToken';

/** An access token's mark, acting: `scopes`, no extent. */
function actingThrough(scopes: TokenScope[]): void {
  const token = new AccessToken('e'.repeat(64), {
    playerId: 'alice',
    userId: 'u-alice',
    name: 'laptop',
    scopes,
    extent: null,
    issuedAt: 0,
    expiresAt: Number.MAX_SAFE_INTEGER,
    lastUsedAt: null,
    revokedAt: null,
  });
  vi.spyOn(ExecutionContextApi, 'getActingAgent').mockReturnValue(token.toMark());
}

/** A fake acting avatar: its presentation (no `Named` mixin on a fake) and
 * getPlayerId feed the synthetic --author. */
const ACTOR = {
  getName: () => 'Alice',
  getPresentation: () => 'Alice',
  getPlayerId: () => 'alice',
  getTemplatePath: () => '/platform/agent/Avatar/alice',
} as unknown as Stuff;

// The two source paths under test (repo-relative), and their
// source-logical forms (the space gateSourceWrite / resolveSourceFolderZone
// speak). One writable, one not.
const BAR_REL = 'packages/server/src/mud/lib/lounge/Bar.ts';
const OTHER_REL = 'packages/server/src/mud/obj/Other.ts';
const DOCS_REL = 'docs/foo.md';
// A pack's code, which the follower's classifier reads, and a row, which it does not.
const PACK_REL = 'packages/content/trade-glass/source/thing/Gather.ts';
const PACK_ROW_REL = 'packages/content/trade-glass/content/thing/gather.yaml';
const BAR_LOGICAL = '/server/src/mud/lib/lounge/Bar.ts';
// A pack's content row in the same writable slice — content, not code.
const ROW_REL = 'packages/server/src/mud/lib/lounge/bar.yaml';
const ROW_LOGICAL = '/server/src/mud/lib/lounge/bar.yaml';

/** Set of source-logical paths the spied `can('write')` allows. */
let writable: Set<string>;

let work: string;
let bare: string;

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

/** Write a file (creating parent dirs) under the work tree. */
function put(rel: string, content: string): void {
  const abs = path.join(work, rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

/** Stage + commit everything and return the new HEAD sha. */
function commitAll(message: string): string {
  git(work, ['add', '-A']);
  git(work, ['commit', '-m', message]);
  return git(work, ['rev-parse', 'HEAD']).trim();
}

beforeEach(() => {
  bare = mkdtempSync(path.join(tmpdir(), 'gitlogic-bare-'));
  work = mkdtempSync(path.join(tmpdir(), 'gitlogic-work-'));
  git(bare, ['-c', 'init.defaultBranch=main', 'init', '--bare']);
  git(work, ['-c', 'init.defaultBranch=main', 'init']);
  git(work, ['config', 'user.email', 'fixture@saxonberg.local']);
  git(work, ['config', 'user.name', 'Fixture']);
  git(work, ['remote', 'add', 'origin', bare]);

  put(BAR_REL, 'export const bar = 0;\n');
  put(OTHER_REL, 'export const other = 0;\n');
  put(DOCS_REL, '# docs\n');
  commitAll('initial');
  git(work, ['push', '-u', 'origin', 'main']);

  _setRepoRootForTesting(work);

  writable = new Set<string>([BAR_LOGICAL, ROW_LOGICAL]);
  vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(ACTOR);
  vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(ACTOR);
  vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
  // Echo the source-logical path as the "zone" so `can` can key on it.
  vi.spyOn(AccessApi, 'resolveSourceFolderZone').mockImplementation(
    async (p: string) => ({ logical: p }) as unknown as Stuff
  );
  vi.spyOn(AccessApi, 'can').mockImplementation(
    async (_actor: unknown, _action: string, resource: unknown) =>
      writable.has((resource as { logical?: string })?.logical ?? '__none__')
  );
});

afterEach(() => {
  _setRepoRootForTesting(null);
  vi.restoreAllMocks();
  rmSync(bare, { recursive: true, force: true });
  rmSync(work, { recursive: true, force: true });
});

describe('GitApi.status', () => {
  it('reports the dirty set (repo-relative + porcelain codes)', async () => {
    put(BAR_REL, 'export const bar = 1;\n');
    const s = await GitApi.status();
    expect(s.branch).toBe('main');
    const bar = s.files.find((f) => f.path === BAR_REL);
    expect(bar).toBeDefined();
    expect(bar?.workingDir).toBe('M');
  });

  it('is OPEN to a non-wizard — reading is not authoring (wizard-axis D14)', async () => {
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    await expect(GitApi.status()).resolves.toMatchObject({ branch: 'main' });
  });

  it('is denied with no acting avatar (fails closed)', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null as never);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null as never);
    await expect(GitApi.status()).rejects.toMatchObject({ code: 'denied' });
  });

  it('fails loud off a git working tree', async () => {
    const notRepo = mkdtempSync(path.join(tmpdir(), 'gitlogic-norepo-'));
    _setRepoRootForTesting(notRepo);
    try {
      await expect(GitApi.status()).rejects.toMatchObject({
        code: 'not-a-repo',
      });
    } finally {
      rmSync(notRepo, { recursive: true, force: true });
    }
  });

  it('warns (does not block) when local diverges from remote', async () => {
    // Advance the bare remote ahead of local via a throwaway clone, then
    // fetch so local knows it is behind.
    const other = mkdtempSync(path.join(tmpdir(), 'gitlogic-adv-'));
    try {
      git(other, ['clone', bare, '.']);
      git(other, ['config', 'user.email', 'adv@saxonberg.local']);
      git(other, ['config', 'user.name', 'Adv']);
      writeFileSync(path.join(other, 'advance.txt'), 'x\n', 'utf8');
      git(other, ['add', '-A']);
      git(other, ['commit', '-m', 'advance remote']);
      git(other, ['push', 'origin', 'main']);
      git(work, ['fetch', 'origin']);

      const s = await GitApi.status();
      expect(s.diverged).toBe(true);
      expect(s.behind).toBeGreaterThan(0);
      expect(s.warnings.length).toBeGreaterThan(0);
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });
});

describe('GitApi.diff / log', () => {
  it('diff is open to a non-wizard', async () => {
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    await expect(GitApi.diff()).resolves.toBeDefined();
  });

  it('log is open to a non-wizard', async () => {
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    await expect(GitApi.log()).resolves.toBeDefined();
  });

  it('log returns the commit history', async () => {
    const rows = await GitApi.log({ limit: 10 });
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0]?.message).toContain('initial');
  });

  it('diff scoped to a path returns a patch', async () => {
    put(BAR_REL, 'export const bar = 2;\n');
    const d = await GitApi.diff(BAR_REL);
    expect(d.path).toBe(BAR_REL);
    expect(d.patch).toContain('bar = 2');
  });
});

describe('GitApi.publish', () => {
  it('stages only writable dirty files; leaves the rest dirty', async () => {
    put(BAR_REL, 'export const bar = 1;\n'); // writable
    put(OTHER_REL, 'export const other = 1;\n'); // not writable

    const r = await GitApi.publish('edit bar and other');
    expect(r.committed).toBe(true);
    expect(r.committedPaths).toEqual([BAR_REL]);
    expect(r.skippedPaths).toContain(OTHER_REL);

    // Other.ts is still dirty in the working tree.
    const st = git(work, ['status', '--porcelain']);
    expect(st).toContain(OTHER_REL);
    // The commit tree contains only Bar.ts.
    const changed = git(work, [
      'diff-tree',
      '--no-commit-id',
      '--name-only',
      '-r',
      'HEAD',
    ]);
    expect(changed).toContain('lib/lounge/Bar.ts');
    expect(changed).not.toContain('obj/Other.ts');
  });

  it('commit carries --author = avatar + synthetic email', async () => {
    put(BAR_REL, 'export const bar = 1;\n');
    await GitApi.publish('edit bar');
    const authored = git(work, [
      'log',
      '-1',
      '--format=%an <%ae>',
    ]).trim();
    expect(authored).toBe('Alice <alice@saxonberg.local>');
  });

  it('pushes the current branch to the (bare) remote', async () => {
    put(BAR_REL, 'export const bar = 1;\n');
    const r = await GitApi.publish('edit bar');
    expect(r.pushed).toBe(true);
    const localSha = git(work, ['rev-parse', 'HEAD']).trim();
    const remote = git(work, ['ls-remote', bare, 'refs/heads/main']).trim();
    expect(remote.startsWith(localSha)).toBe(true);
  });

  it('publishes an untracked file the wizard authored', async () => {
    put('packages/server/src/mud/lib/lounge/New.ts', 'export const n = 1;\n');
    writable.add('/server/src/mud/lib/lounge/New.ts');
    const r = await GitApi.publish('add new');
    expect(r.committed).toBe(true);
    expect(r.committedPaths).toContain(
      'packages/server/src/mud/lib/lounge/New.ts'
    );
  });

  it('commits nothing when no writable file is dirty', async () => {
    put(OTHER_REL, 'export const other = 1;\n'); // not writable
    const r = await GitApi.publish('try');
    expect(r.committed).toBe(false);
    expect(r.committedPaths).toEqual([]);
    expect(r.detail).toContain('nothing you may write');
  });

  it('treats a docs/ path (outside packages/) as un-publishable', async () => {
    put(DOCS_REL, '# docs edited\n');
    const r = await GitApi.publish('edit docs');
    // docs/ has no source-logical form → core-owned → denied for a wizard.
    expect(r.committed).toBe(false);
    expect(r.skippedPaths).toContain(DOCS_REL);
  });

  it('⭐ a non-wizard with title publishes content but never a .ts (wizard-axis D2)', async () => {
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    put(BAR_REL, 'export const bar = 1;\n'); // code, in a held slice
    put(ROW_REL, 'class: /x\n'); // content, in the same slice
    const r = await GitApi.publish('content only');
    expect(r.committed).toBe(true);
    expect(r.committedPaths).toEqual([ROW_REL]);
    expect(r.skippedPaths).toContain(BAR_REL);
  });

  it('--dry-run reports the split and touches nothing', async () => {
    put(BAR_REL, 'export const bar = 1;\n');
    put(OTHER_REL, 'export const other = 1;\n');
    const before = git(work, ['rev-parse', 'HEAD']).trim();
    const r = await GitApi.publish('probe', { dryRun: true });
    expect(r.dryRun).toBe(true);
    expect(r.committed).toBe(false);
    expect(r.committedPaths).toEqual([BAR_REL]);
    expect(r.skippedPaths).toContain(OTHER_REL);
    expect(git(work, ['rev-parse', 'HEAD']).trim()).toBe(before);
    expect(git(work, ['diff', '--cached', '--name-only']).trim()).toBe('');
  });

  it('is denied with no acting avatar', async () => {
    vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(null as never);
    vi.spyOn(ExecutionContextApi, 'getActor').mockReturnValue(null as never);
    await expect(GitApi.publish('x')).rejects.toMatchObject({
      code: 'denied',
    });
  });

  it('⭐ through an access token without write:source, publish is refused and nothing is committed', async () => {
    actingThrough(['read', 'write:content']);
    put(BAR_REL, 'export const bar = 1;\n');
    const before = git(work, ['rev-parse', 'HEAD']).trim();
    await expect(GitApi.publish('by agent')).rejects.toMatchObject({ reason: 'token-scope-code' });
    expect(git(work, ['rev-parse', 'HEAD']).trim()).toBe(before);
    // With the scope, the token adds nothing: the publish lands.
    actingThrough(['write:source']);
    expect((await GitApi.publish('by agent')).committed).toBe(true);
  });
});

describe('GitApi.revert', () => {
  it('reverts an in-scope commit, authored to the actor', async () => {
    put(BAR_REL, 'export const bar = 9;\n');
    const sha = commitAll('change bar');
    const r = await GitApi.revert(sha);
    expect(r.reverted).toBe(true);
    // The revert commit exists and is authored to the actor.
    const authored = git(work, ['log', '-1', '--format=%an <%ae>']).trim();
    expect(authored).toBe('Alice <alice@saxonberg.local>');
    // Bar.ts is back to its pre-change content.
    const head = git(work, ['show', 'HEAD:' + BAR_REL]);
    expect(head).toContain('bar = 0');
  });

  it('rejects a commit touching an out-of-scope path', async () => {
    put(OTHER_REL, 'export const other = 9;\n');
    const sha = commitAll('change other');
    const before = git(work, ['rev-parse', 'HEAD']).trim();
    await expect(GitApi.revert(sha)).rejects.toMatchObject({ code: 'denied' });
    // No new commit was created.
    expect(git(work, ['rev-parse', 'HEAD']).trim()).toBe(before);
  });

  it('⭐ through an access token without write:source, revert is refused', async () => {
    put(BAR_REL, 'export const bar = 9;\n');
    const sha = commitAll('change bar');
    actingThrough(['read']);
    await expect(GitApi.revert(sha)).rejects.toMatchObject({ reason: 'token-scope-code' });
    expect(git(work, ['rev-parse', 'HEAD']).trim()).toBe(sha);
  });

  it('rejects a malformed ref (defense in depth)', async () => {
    await expect(GitApi.revert('bad ref; rm -rf')).rejects.toMatchObject({
      code: 'bad-ref',
    });
  });

  it('a non-wizard cannot revert a commit that touched a .ts', async () => {
    put(BAR_REL, 'export const bar = 9;\n');
    const sha = commitAll('change bar');
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    await expect(GitApi.revert(sha)).rejects.toMatchObject({
      code: 'denied',
    });
  });
});

describe('GitApi.upstream / advanceTo / rewindTo — the follower', () => {
  /** Run `fn` as the follower's tick does: directly under a root acting as the system `update`. */
  const asUpdate = <T>(fn: () => Promise<T>): Promise<T> =>
    ExecutionContextApi.runRoot(null, 'system:update', fn, { acting: { system: 'update' } });

  /** Land a merge request on the remote's main from a throwaway clone; its sha. */
  function landMerge(iid: number, title: string, files: Record<string, string>): string {
    const other = mkdtempSync(path.join(tmpdir(), 'gitlogic-merge-'));
    try {
      git(other, ['clone', '-q', bare, '.']);
      git(other, ['config', 'user.email', 'adv@saxonberg.local']);
      git(other, ['config', 'user.name', 'Adv']);
      git(other, ['switch', '-q', '-c', 'feature']);
      for (const [rel, text] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(other, rel)), { recursive: true });
        writeFileSync(path.join(other, rel), text, 'utf8');
      }
      git(other, ['add', '-A']);
      git(other, ['commit', '-q', '-m', title]);
      git(other, ['switch', '-q', 'main']);
      git(other, ['merge', '--no-ff', '-q', '-m', `Merge branch 'feature' into 'main'\n\n${title}\n\nSee merge request p/s!${iid}`, 'feature']);
      git(other, ['push', '-q', 'origin', 'main']);
      return git(other, ['rev-parse', 'HEAD']).trim();
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  }

  it('admits only a root acting as `update`', () => {
    expect(() => GitApi.upstream('origin/main')).toThrow(SecurityError);
    expect(() => GitApi.advanceTo('HEAD')).toThrow(SecurityError);
    expect(() => GitApi.rewindTo('HEAD')).toThrow(SecurityError);
  });

  it('reads the merges ahead — number, title, files, the texts the classifier reads — and the dirty set', async () => {
    const before = git(work, ['rev-parse', 'HEAD']).trim();
    const sha = landMerge(42, 'the lounge bar', {
      [BAR_REL]: 'export const bar = 1;\n',
      'deploy/needs/the-bar.yaml': 'need: restart\nwhy: the bar moves\n',
      [DOCS_REL]: '# docs, again\n',
      [PACK_REL]: 'export class Gather {}\n',
      [PACK_ROW_REL]: 'class: /trade/glass/thing/Gather\n',
    });
    put(OTHER_REL, 'export const other = 9;\n'); // a live edit
    const read = await asUpdate(() => GitApi.upstream('origin/main'));
    expect(read.refusal).toBeNull();
    expect(read.head).toBe(before);
    expect(read.target).toBe(sha);
    expect(read.ahead).toHaveLength(1);
    const m = read.ahead[0]!;
    expect([m.sha, m.parent, m.iid, m.title]).toEqual([sha, before, 42, 'the lounge bar']);
    expect(m.files.map((f) => `${f.status} ${f.path}`).sort()).toEqual(
      [`M ${BAR_REL}`, `M ${DOCS_REL}`, `A ${PACK_REL}`, `A ${PACK_ROW_REL}`, 'A deploy/needs/the-bar.yaml'].sort(),
    );
    expect(Object.keys(m.texts).sort()).toEqual([BAR_REL, PACK_REL, 'deploy/needs/the-bar.yaml'].sort());
    // The pack file is where a real one is, or this proves nothing.
    expect(existsSync(fileURLToPath(new URL(`../../../../../../../../${PACK_REL}`, import.meta.url)))).toBe(true);
    expect(m.texts[BAR_REL]).toBe('export const bar = 1;\n');
    expect(read.dirty).toContain(OTHER_REL);

    // Forward, then back.
    await asUpdate(() => GitApi.advanceTo(sha));
    expect(git(work, ['rev-parse', 'HEAD']).trim()).toBe(sha);
    const since = await asUpdate(() => GitApi.upstream('origin/main', { since: before }));
    expect(since.ahead).toEqual([]);
    expect(since.since.map((x) => x.iid)).toEqual([42]);
    await asUpdate(() => GitApi.rewindTo(before));
    expect(git(work, ['rev-parse', 'HEAD']).trim()).toBe(before);
  });

  it('refuses to follow a checkout with commits of its own, and a ref that is not there', async () => {
    landMerge(43, 'upstream moves', { [DOCS_REL]: '# moved\n' });
    put(BAR_REL, 'export const bar = 7;\n');
    commitAll('a publish nobody merged');
    const read = await asUpdate(() => GitApi.upstream('origin/main'));
    expect(read.refusal).toMatch(/the checkout has 1 commit\(s\) origin\/main does not/);
    const none = await asUpdate(() => GitApi.upstream('refs/drive/nowhere'));
    expect(none.refusal).toBe('there is no refs/drive/nowhere');
  });
});

describe('GitLogic singleton encapsulation', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });
  afterEach(() => {
    StuffApi.clearAll();
  });

  it('denies a direct logic-method call from a non-GitApi caller', () => {
    const logic = makeStuffAtPath(() => new GitLogic(), '/platform/idea/api/git');
    expect(StuffApi.findByTemplatePath('/platform/idea/api/git')).toBe(logic);
    // The test module is not mud/api/git#GitApi; the FromModule gate on
    // the logic's own methods denies synchronously.
    expect(() => logic.status()).toThrow(SecurityError);
  });
});
