// GitLogic — the hot-reloadable logic singleton behind GitApi. (Doc
// comment lives on the class declaration below so @internal lands on the
// reflection TypeDoc emits, not on the module.)

import * as path from 'node:path';
import { simpleGit, type SimpleGit } from 'simple-git';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { SourceTreeApi } from '../../../api/source-tree';
import { AccessApi } from '../../../api/access';
import { ExecutionContextApi } from '../../../api/execution-context';
import { ModuleApi } from '../../../api/module';
import { MixinApi } from '../../../api/mixin';
import type { Refusal } from '../../../lib/errors';
import { PackTrees } from '../../../lib/pack/PackLayout';
import { GitError, type FollowedMerge, type UpstreamRead } from '../../../api/git';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type {
  GitStatusResult,
  GitDiffResult,
  GitLogEntry,
  GitPublishResult,
  GitRevertResult,
} from '@saxonberg/types';

const GitApiCallers = SecurityPolicies.FromModule('/api/git#GitApi');

/** Default `log` depth when the caller doesn't cap it. */
const DEFAULT_LOG_LIMIT = 50;

/**
 * The machine committer identity every commit carries (distinct from the
 * per-avatar `--author`, which mirrors the `AuthoringEvent` ledger). The
 * box is one machine; a fresh checkout may have no git identity, so we set
 * it per-command rather than relying on repo config. Not the token.
 */
const COMMITTER_CONFIG = [
  'user.name=Saxonberg',
  'user.email=box@saxonberg.local',
];

/**
 * Cached repo root (the git working tree, where `.git` lives). Computed
 * once per process as the parent of the `SourceTreeApi` sandbox root
 * (which is the `packages/` dir itself). Module-private (process-wide
 * memo, not instance state) so the stateless singleton stays stateless
 * across `dest` reloads. The `_setRepoRootForTesting` seam overrides it.
 */
let rootCache: string | null = null;
let repoRootOverride: string | null = null;

/**
 * The absolute path to the git working tree. `repoRoot` is otherwise
 * computed from the module's own file location (via `SourceTreeApi`), so
 * tests must inject a fixture repo through {@link _setRepoRootForTesting}.
 */
function repoRoot(): string {
  if (repoRootOverride !== null) return repoRootOverride;
  if (rootCache !== null) return rootCache;
  rootCache = path.dirname(SourceTreeApi.getSandboxRoot());
  return rootCache;
}

/**
 * A `SimpleGit` bound to the repo root. Built fresh per call (cheap; a
 * thin spawn wrapper) so a `_setRepoRootForTesting` switch takes effect.
 * Author/committer/token are never baked into the base config here —
 * `--author` is passed per commit, the token per push.
 */
function git(): SimpleGit {
  return simpleGit({ baseDir: repoRoot() });
}

/**
 * The shared push credential (`GITLAB_PUSH_TOKEN`). Read **only** here.
 * Never returned, never logged, never placed in an error string.
 */
function pushToken(): string | undefined {
  const t = process.env.GITLAB_PUSH_TOKEN;
  return t && t.length > 0 ? t : undefined;
}

/** Strip the push token from any string before it can surface. */
function sanitize(message: string): string {
  const t = pushToken();
  if (!t) return message;
  return message.split(t).join('***');
}

/**
 * repo-relative → source-logical: `packages/server/src/mud/platform/thing/Foo.ts` →
 * `/server/src/mud/platform/thing/Foo.ts` (the packages-stripped, leading-`/` form
 * `AccessApi.resolveSourceFolderZone` walks against the template tree). A
 * path outside `packages/` (`docs/`, `deploy/`, root config) has **no**
 * source-logical form → `null` → the gate fails closed (untitled is nobody's
 * owner default → only a core/state writer passes. That safe default is
 * intentional: git is never a permission bypass.
 */
function toSourceLogical(repoRel: string): string | null {
  const prefix = 'packages/';
  if (!repoRel.startsWith(prefix)) return null;
  return '/' + repoRel.slice(prefix.length);
}

/**
 * Normalize a user- or panel-supplied path arg to repo-relative (the
 * space `git status`/`diff` porcelain speaks). The verb speaks
 * source-logical cwd paths (`/server/src/mud/...`), the panel speaks
 * repo-relative (`packages/...`); accept either, convert to repo-relative.
 * A leading `/` marks a source-logical path (`packages` re-prefixed);
 * anything else is already repo-relative.
 */
function repoRelOf(input: string): string {
  const p = input.trim();
  if (p.startsWith('/')) return 'packages' + p;
  return p;
}

/**
 * The acting principal — resolved from the execution context
 * (`getActingAuthor`), **NEVER a caller-supplied argument** (the CMS /
 * provenance anti-spoof property). A context with no derivable actor
 * yields `null` → every gate fails closed. Verbatim from `CmsLogic`.
 */
function actingActor(): Stuff | null {
  return (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
}

/**
 * Source-tree write gate — the one predicate,
 * `AccessApi.sourceWriteRefusal`, asked per touched file: a code file asks
 * for the wizard axis and title, anything else (a pack's content YAML) for
 * title only. Returns null on allow, a human-readable reason on deny.
 */
async function gateSourceWrite(
  actor: Stuff | null,
  sourceLogical: string
): Promise<string | null> {
  return AccessApi.sourceWriteRefusal(actor, sourceLogical, 'write');
}

/**
 * ⭐ Through an access token (the MCP build, D5), a file is published or
 * reverted only with `write:source` and inside the token's extent — the
 * extent read against the file's NAMESPACE path, as the source tree's own
 * write reads it. `null` when no token is acting or it allows the file; a
 * token adds no trust, so the character's own gate is asked as well.
 */
function agentRefusalFor(repoRel: string): Refusal | null {
  return AccessApi.agentRefusal('write:source', ModuleApi.moduleIdOfUrl(path.join(repoRoot(), repoRel)));
}

/** The avatar-scoped commit author: `<Name> <playerId@saxonberg.local>`.
 * Hard-derived from the acting avatar, never caller-supplied; the synthetic
 * email keeps real (Google) addresses out of the public repo history.
 * ⭐ Asked through the typed surface (paths review): `getPlayerId` is every
 * Stuff's, the name the `Named` mixin's — no structural cast. */
function syntheticAuthor(actor: Stuff): string {
  const name = MixinApi.isNamed(actor) ? actor.getName() : actor.getPresentation();
  return `${name} <${actor.getPlayerId()}@saxonberg.local>`;
}

/** Fail loud off a git working tree (never a silent no-op). */
async function assertRepo(): Promise<void> {
  if (!(await git().checkIsRepo())) {
    throw new GitError('not-a-repo', 'not a git working tree');
  }
}

/** A commit sha or a safe ref: hex, or the git ref charset (no shell
 * metacharacters). Defense-in-depth — simple-git spawns without a shell. */
function isSafeRef(sha: string): boolean {
  return /^[0-9a-zA-Z_./~^-]{1,100}$/.test(sha);
}

/**
 * The changed files whose text the follower's classifier reads: server and
 * pack source (the import graph, the state checks) and a build's raise.
 */
function classifierReads(repoRel: string): boolean {
  const [top, content, pack, tree] = repoRel.split('/');
  const inPackSource = top === 'packages' && content === 'content' && pack !== undefined && tree === PackTrees.source;
  return (
    /^packages\/server\/src\/mud\/.+\.(?:ts|js|mjs)$/.test(repoRel) ||
    (inPackSource && /\.(?:ts|js|mjs)$/.test(repoRel)) ||
    /^deploy\/needs\/[^/]+\.ya?ml$/.test(repoRel)
  );
}

/** One first-parent commit, read for the follower (see `FollowedMerge`). */
async function readMerge(sha: string): Promise<FollowedMerge | null> {
  const [parents = '', ...body] = (await git().raw(['log', '-1', '--format=%P%n%B', sha])).split('\n');
  const parent = parents.trim().split(/\s+/)[0] ?? '';
  if (!parent) return null;
  const text = body.join('\n');
  const iid = /See merge request \S*!(\d+)/.exec(text);
  const lines = body.map((l) => l.trim()).filter((l) => l.length > 0 && !/^See merge request /.test(l));
  // A merge's subject is git's; the MR's title is the line after it.
  const title = (/^Merge branch /.test(lines[0] ?? '') ? lines[1] : lines[0]) ?? '';
  const files = (await git().raw(['diff', '--name-status', '--no-renames', parent, sha]))
    .split('\n')
    .map((l) => l.split('\t'))
    .filter((p): p is [string, string] => p.length >= 2 && p[0]!.length > 0)
    .map(([status, path]) => ({ status: status.slice(0, 1), path }));
  const texts: Record<string, string> = {};
  for (const f of files) {
    if (f.status === 'D' || !classifierReads(f.path)) continue;
    texts[f.path] = await git().show([`${sha}:${f.path}`]);
  }
  return { sha, parent, iid: iid ? Number(iid[1]) : null, title, files, texts };
}

/** The first-parent commits in `from..to`, oldest first, each read. */
async function mergesBetween(from: string, to: string): Promise<FollowedMerge[]> {
  const shas = (await git().raw(['rev-list', '--first-parent', '--reverse', `${from}..${to}`]))
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const out: FollowedMerge[] = [];
  for (const sha of shas) {
    const m = await readMerge(sha);
    if (m) out.push(m);
  }
  return out;
}

/**
 * Push the current branch to `origin`, authenticating with the shared
 * token via a per-command `http.extraHeader` bearer (so the token never
 * enters a remote URL / `git remote -v`). A rejection (protected branch /
 * non-fast-forward) is **not** an error: the local commit is durable and
 * re-pushable — return `pushed:false` with a sanitized reason. Any git
 * output is token-sanitized before it surfaces.
 */
async function pushCurrentBranch(branch: string): Promise<{
  pushed: boolean;
  detail: string;
}> {
  const token = pushToken();
  const args: string[] = [];
  if (token) {
    args.push('-c', `http.extraHeader=AUTHORIZATION: bearer ${token}`);
  }
  args.push('push', 'origin', `HEAD:${branch}`);
  try {
    await git().raw(args);
    return { pushed: true, detail: `pushed ${branch}` };
  } catch (err) {
    const reason = sanitize((err as Error).message ?? 'push failed');
    return {
      pushed: false,
      detail: `push to ${branch} rejected (commit retained locally): ${reason}`,
    };
  }
}

/**
 * GitLogic — the hot-reloadable logic singleton behind {@link GitApi}.
 *
 * Lives at `/platform/idea/api/git` (a stateless `Stuff` singleton, no backing
 * `Template`); `GitApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Any module that grabs this singleton and calls
 * a method other than through the Api gets `SecurityError`.
 *
 * Stateless by construction (no `onCreate` override): the repo root is
 * memoized in the module-private `rootCache`, and all non-gate logic lives
 * in module-private free functions (the token read, the path-space
 * translations, the verbatim source-write gate, the push) so there are no
 * intra-singleton `this.x()` self-calls the gate would deny — the
 * `SourceTreeLogic` / `CmsLogic` pattern.
 *
 * The whole security spine: reads are OPEN to any signed-in avatar
 * (wizard-axis D14 — reading is not authoring); `publish` / `revert` run
 * the one source-write predicate per affected path (a `.ts` asks for the
 * wizard axis, content for title). The
 * push token and the synthetic author email are hard-derived here, never
 * caller-supplied.
 *
 * The `FromModule` gate is applied **per public method**, not at the class
 * level.
 *
 * @internal
 */
@Unshadowable
export class GitLogic extends ApiLogic {
  /** See {@link GitApi.status}. */
  @CallSecurity(GitApiCallers)
  public async status(): Promise<GitStatusResult> {
    const actor = actingActor();
    if (!actor) throw new GitError('denied', 'sign in to read git status');
    await assertRepo();
    const s = await git().status();
    const diverged = s.ahead > 0 || s.behind > 0 || s.tracking == null;
    const warnings: string[] = [];
    if (diverged) {
      warnings.push(
        s.tracking == null
          ? `branch '${s.current ?? '(detached)'}' has no upstream tracking branch`
          : `local branch diverges from ${s.tracking} (ahead ${s.ahead}, behind ${s.behind})`
      );
    }
    return {
      branch: s.current ?? '(detached)',
      tracking: s.tracking,
      ahead: s.ahead,
      behind: s.behind,
      diverged,
      files: s.files.map((f) => ({
        path: f.path,
        index: f.index,
        workingDir: f.working_dir,
      })),
      warnings,
    };
  }

  /**
   * See {@link GitApi.head}. No actor: the gate on the Api static admits only
   * the boot sequence and the follower's tick. `null` off a git working tree
   * (the image), never a throw — the version then falls to the image's stamp.
   */
  @CallSecurity(GitApiCallers)
  public async head(): Promise<{ sha: string; at: string } | null> {
    if (!(await git().checkIsRepo().catch(() => false))) return null;
    const out = (await git().raw(['log', '-1', '--format=%H %cI'])).trim();
    const [sha, at] = out.split(' ');
    return sha && at ? { sha, at } : null;
  }

  /** See {@link GitApi.upstream}. */
  @CallSecurity(GitApiCallers)
  public async upstream(ref: string, since?: string): Promise<UpstreamRead> {
    const read: UpstreamRead = { ref, head: '', target: '', ahead: [], since: [], dirty: [], refusal: null };
    if (!isSafeRef(ref)) return { ...read, refusal: `${ref} is not a ref` };
    if (!(await git().checkIsRepo())) return { ...read, refusal: 'there is no checkout' };
    // A `<remote>/<branch>` ref is fetched first; a local ref is read as it stands.
    const remotes = (await git().raw(['remote'])).split('\n').map((r) => r.trim()).filter(Boolean);
    const slash = ref.indexOf('/');
    if (slash > 0 && remotes.includes(ref.slice(0, slash))) {
      try {
        await git().raw(['fetch', '--quiet', ref.slice(0, slash), ref.slice(slash + 1)]);
      } catch (err) {
        // @quiet answered as the refusal the PM's `update` prints (The box can't follow master: …)
        return { ...read, refusal: `the fetch failed — ${sanitize((err as Error).message ?? '').split('\n')[0]}` };
      }
    }
    read.head = (await git().revparse(['HEAD'])).trim();
    try {
      read.target = (await git().raw(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])).trim();
    } catch {
      // @quiet a ref that does not resolve is answered as a refusal just below
      read.target = '';
    }
    if (!read.target) return { ...read, refusal: `there is no ${ref}` };
    // The checkout must be behind the ref, never beside it: a commit of its
    // own (a publish nobody merged) is a fork the follower will not resolve.
    const own = Number((await git().raw(['rev-list', '--count', `${read.target}..${read.head}`])).trim());
    if (own > 0) return { ...read, refusal: `the checkout has ${own} commit(s) ${ref} does not` };
    read.ahead = await mergesBetween(read.head, read.target);
    if (since && isSafeRef(since) && since !== read.head) {
      try {
        read.since = await mergesBetween(since, read.head);
      } catch {
        // @quiet a `since` this history does not hold (a rewound drive) has nothing the reboot applied
        read.since = [];
      }
    }
    read.dirty = (await git().status()).files.map((f) => f.path);
    return read;
  }

  /** See {@link GitApi.advanceTo}. */
  @CallSecurity(GitApiCallers)
  public async advanceTo(sha: string): Promise<void> {
    if (!isSafeRef(sha)) throw new GitError('bad-ref', `not a valid commit ref: ${sha}`);
    await git().raw(['merge', '--ff-only', '--quiet', sha]);
  }

  /** See {@link GitApi.rewindTo}. */
  @CallSecurity(GitApiCallers)
  public async rewindTo(sha: string): Promise<void> {
    if (!isSafeRef(sha)) throw new GitError('bad-ref', `not a valid commit ref: ${sha}`);
    await git().raw(['reset', '--keep', '--quiet', sha]);
  }

  /** See {@link GitApi.diff}. */
  @CallSecurity(GitApiCallers)
  public async diff(pathArg?: string): Promise<GitDiffResult> {
    const actor = actingActor();
    if (!actor) throw new GitError('denied', 'sign in to read git diffs');
    await assertRepo();
    const rel = pathArg ? repoRelOf(pathArg) : undefined;
    // Pathspec after `--`, never interpolated into a command string.
    const patch = rel
      ? await git().diff(['--', rel])
      : await git().diff();
    return rel ? { path: rel, patch } : { patch };
  }

  /** See {@link GitApi.log}. */
  @CallSecurity(GitApiCallers)
  public async log(opts?: {
    limit?: number;
    pathArg?: string;
  }): Promise<GitLogEntry[]> {
    const actor = actingActor();
    if (!actor) throw new GitError('denied', 'sign in to read git log');
    await assertRepo();
    const rel = opts?.pathArg ? repoRelOf(opts.pathArg) : undefined;
    const result = await git().log({
      maxCount: opts?.limit ?? DEFAULT_LOG_LIMIT,
      ...(rel ? { file: rel } : {}),
    });
    return result.all.map((c) => ({
      sha: c.hash,
      author: `${c.author_name} <${c.author_email}>`,
      date: c.date,
      message: c.message,
    }));
  }

  /** See {@link GitApi.publish}. */
  @CallSecurity(GitApiCallers)
  public async publish(
    message: string,
    opts?: { dryRun?: boolean }
  ): Promise<GitPublishResult> {
    const actor = actingActor();
    if (!actor) throw new GitError('denied', 'sign in to publish');
    await assertRepo();
    const s = await git().status();
    const branch = s.current ?? '(detached)';

    // The dirty set is staged ∪ unstaged ∪ untracked — a wizard's new
    // (untracked) file must be publishable, not just tracked edits.
    const committedPaths: string[] = [];
    const skippedPaths: string[] = [];
    for (const f of s.files) {
      const logical = toSourceLogical(f.path);
      // A `null` logical (path outside packages/) still flows in → the
      // gate resolves it to core-owned → denied unless you hold it.
      const denial = await gateSourceWrite(actor, logical ?? f.path);
      if (denial !== null) {
        skippedPaths.push(f.path);
        continue;
      }
      // A file the character may publish is never quietly left behind by
      // the token: the whole publish is refused.
      const refused = agentRefusalFor(f.path);
      if (refused !== null) throw refused;
      committedPaths.push(f.path);
    }

    if (committedPaths.length === 0) {
      return {
        committed: false,
        committedPaths,
        skippedPaths,
        pushed: false,
        branch,
        detail: 'nothing you may write is dirty',
        ...(opts?.dryRun ? { dryRun: true } : {}),
      };
    }

    // `--dry-run`: report the split and touch nothing — no stage, no
    // commit, no push.
    if (opts?.dryRun) {
      return {
        committed: false,
        committedPaths,
        skippedPaths,
        pushed: false,
        branch,
        detail: `would commit ${committedPaths.length} file(s)`,
        dryRun: true,
      };
    }

    // Explicit `--` + array args: simple-git spawns without a shell, so
    // no path can be interpreted as an option or injected.
    await git().add(['--', ...committedPaths]);
    await git().raw([
        ...COMMITTER_CONFIG.flatMap((c) => ['-c', c]),
        'commit',
        '--author',
        syntheticAuthor(actor),
        '-m',
        message,
      ]);
    const sha = (await git().revparse(['HEAD'])).trim();

    const push = await pushCurrentBranch(branch);
    return {
      committed: true,
      sha,
      committedPaths,
      skippedPaths,
      pushed: push.pushed,
      branch,
      detail:
        `committed ${committedPaths.length} file(s)` +
        (skippedPaths.length > 0
          ? `, left ${skippedPaths.length} you may not write`
          : '') +
        `; ${push.detail}`,
    };
  }

  /** See {@link GitApi.revert}. */
  @CallSecurity(GitApiCallers)
  public async revert(sha: string): Promise<GitRevertResult> {
    const actor = actingActor();
    if (!actor) throw new GitError('denied', 'sign in to revert');
    await assertRepo();
    if (!isSafeRef(sha)) {
      throw new GitError('bad-ref', `not a valid commit ref: ${sha}`);
    }

    // Every path the commit touched must be writable by the actor — any
    // out-of-scope path rejects the whole revert (no partial revert).
    const raw = await git().raw([
      'diff-tree',
      '--no-commit-id',
      '--name-only',
      '-r',
      sha,
    ]);
    const touched = raw
      .split('\n')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    for (const p of touched) {
      const refused = agentRefusalFor(p);
      if (refused !== null) throw refused;
      const denial = await gateSourceWrite(actor, toSourceLogical(p) ?? p);
      if (denial !== null) {
        throw new GitError(
          'denied',
          `revert touches a path you may not write: ${p}`
        );
      }
    }

    // `git revert` has no `--author`, so revert (no-commit) then commit
    // with the actor as author. A conflict aborts and surfaces cleanly.
    try {
      await git().raw(['revert', '--no-commit', sha]);
    } catch (err) {
      try {
        await git().raw(['revert', '--abort']);
      } catch {
        // best-effort abort; the reset below is the safety net
      }
      throw new GitError(
        'conflict',
        `revert of ${sha} conflicts and was aborted: ${sanitize(
          (err as Error).message ?? 'conflict'
        )}`
      );
    }
    await git().raw([
        ...COMMITTER_CONFIG.flatMap((c) => ['-c', c]),
        'commit',
        '--author',
        syntheticAuthor(actor),
        '-m',
        `Revert ${sha}`,
      ]);
    const newSha = (await git().revparse(['HEAD'])).trim();
    return {
      reverted: true,
      sha: newSha,
      detail: `reverted ${sha} in ${touched.length} file(s)`,
    };
  }
}

/**
 * Test-only seam: point `repoRoot()` at a fixture repo. `repoRoot` is
 * otherwise computed from this module's own file location, which is the
 * live source tree — no acceptance test may touch that. Pass `null` to
 * restore the computed root.
 */
// eslint-disable-next-line no-restricted-syntax -- test-only white-box seam: inject a fixture repo root (the module otherwise computes it from its own file location); mirrors SourceTreeLogic's rootCache pattern.
export function _setRepoRootForTesting(root: string | null): void {
  repoRootOverride = root;
  rootCache = null;
}
