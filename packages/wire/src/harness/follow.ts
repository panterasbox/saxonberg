/**
 * ⭐⭐ The follow harness (live-ops W6, the plan's *Test & gate strategy*):
 * a world that follows SOMETHING, without moving the build branch and
 * without a second database (one worktree, one database).
 *
 *   - {@link startFollowing} detaches the worktree at its `HEAD`, points a
 *     local ref `refs/drive/follow` at it, and restarts the world with
 *     `SAXONBERG_FOLLOW=refs/drive/follow` and a look every few seconds (a
 *     local ref is read as it stands — no fetch);
 *   - {@link stageMerge} lands a merge-shaped commit on that ref — built
 *     with a temporary index and `git commit-tree`, so the working tree
 *     moves only when the SERVER advances it, exactly as the box's would;
 *   - {@link moveFollowTo} moves the ref (back) to a commit — how a drive
 *     takes a merge it staged off the followed branch again;
 *   - {@link stopFollowing} switches the worktree back to its branch and
 *     drops the ref.
 *
 * ⚠ A crashed drive leaves the worktree DETACHED on a drive commit. The
 * harness prints the one line that recovers it on any exit while
 * detached: `git switch <branch>`. Never commit while detached.
 */

import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { restartWorld } from './world';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

/** The local ref a following world reads. */
export const FOLLOW_REF = 'refs/drive/follow';

/** One file a staged merge changes: its repo-relative path and new text (null deletes it). */
export interface StagedChange {
  path: string;
  text: string | null;
}

/** A merge-shaped commit to land on the followed ref. */
export interface StagedMerge {
  /** The merge request number its message names (`See merge request …!<iid>`). */
  iid: number;
  /** The MR's title — the merge's second subject line. */
  title: string;
  changes: StagedChange[];
}

let followingFrom: string | null = null;

/** Run git in the repository; its trimmed stdout. */
function git(args: string[], opts: { env?: NodeJS.ProcessEnv; input?: string } = {}): string {
  return execFileSync('git', args, {
    cwd: REPO_ROOT,
    env: { ...process.env, ...(opts.env ?? {}) },
    input: opts.input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
}

/** The line that recovers a worktree a drive left detached. */
function recoveryLine(): string {
  return `follow harness: the worktree is DETACHED on a drive commit — recover with: git -C ${REPO_ROOT} switch ${followingFrom}`;
}

function onExit(): void {
  if (followingFrom !== null) console.error(recoveryLine());
}

/** The checkout's `HEAD` — what the following world has advanced to. */
export function followedHead(): string {
  return git(['rev-parse', 'HEAD']);
}

/** The followed ref's commit. */
export function followRefTip(): string {
  return git(['rev-parse', FOLLOW_REF]);
}

/**
 * ⭐ Detach the worktree at `HEAD`, point {@link FOLLOW_REF} at it, and
 * restart the world following it, a look every `intervalS` seconds.
 * Returns the commit it started from.
 */
export async function startFollowing(opts: { intervalS?: number } = {}): Promise<string> {
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch === 'HEAD') throw new Error('follow harness: the worktree is already detached — switch to its branch first');
  const head = followedHead();
  followingFrom = branch;
  process.once('exit', onExit);
  try {
    git(['switch', '--quiet', '--detach']);
    git(['update-ref', FOLLOW_REF, head]);
    process.env.SAXONBERG_FOLLOW = FOLLOW_REF;
    process.env.SAXONBERG_FOLLOW_INTERVAL_S = String(opts.intervalS ?? 3);
    await restartWorld();
  } catch (err) {
    console.error(recoveryLine());
    throw err;
  }
  return head;
}

/**
 * ⭐ Land a merge-shaped commit on {@link FOLLOW_REF}: a side commit with the
 * changes, and a merge of it onto the ref's tip whose message reads like
 * master's (*Merge branch 'drive/<iid>' into 'master'*, the title, *See
 * merge request panterasbox/saxonberg!<iid>*). The working tree is not
 * touched. Returns the merge's sha.
 */
export function stageMerge(merge: StagedMerge): string {
  const parent = followRefTip();
  const dir = mkdtempSync(join(tmpdir(), 'follow-index-'));
  const env = { GIT_INDEX_FILE: join(dir, 'index') };
  try {
    git(['read-tree', parent], { env });
    for (const change of merge.changes) {
      if (change.text === null) {
        git(['update-index', '--force-remove', '--', change.path], { env });
      } else {
        const blob = git(['hash-object', '-w', '--stdin'], { input: change.text });
        git(['update-index', '--add', '--cacheinfo', `100644,${blob},${change.path}`], { env });
      }
    }
    const tree = git(['write-tree'], { env });
    const side = git(['commit-tree', tree, '-p', parent, '-m', merge.title]);
    const message = `Merge branch 'drive/${merge.iid}' into 'master'\n\n${merge.title}\n\nSee merge request panterasbox/saxonberg!${merge.iid}`;
    const sha = git(['commit-tree', tree, '-p', parent, '-p', side, '-m', message]);
    git(['update-ref', FOLLOW_REF, sha]);
    return sha;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Move {@link FOLLOW_REF} to `sha` — take staged merges off the followed branch again. */
export function moveFollowTo(sha: string): void {
  git(['update-ref', FOLLOW_REF, sha]);
}

/** A file's text at `HEAD` (repo-relative path). */
export function textAtHead(path: string): string {
  return git(['show', `HEAD:${path}`]);
}

/** Put a tracked file back as `HEAD` has it (drop a live edit). */
export function dropLiveEdit(path: string): void {
  git(['checkout', 'HEAD', '--', path]);
}

/** Wait until the following world has advanced the checkout to `sha`; the time it took. */
export async function headReaches(sha: string, timeoutMs: number): Promise<number> {
  const t0 = Date.now();
  while (followedHead() !== sha) {
    if (Date.now() - t0 > timeoutMs) {
      throw new Error(`follow harness: HEAD did not reach ${sha.slice(0, 7)} within ${timeoutMs} ms (it is ${followedHead().slice(0, 7)})`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return Date.now() - t0;
}

/**
 * ⭐ Switch the worktree back to its branch and drop the ref. The world
 * keeps running (it can no longer follow: the ref is gone, which its PM's
 * `update` says). `restore` paths are put back first — a live edit a drive
 * made on a drive commit's file.
 */
export function stopFollowing(restore: string[] = []): void {
  if (followingFrom === null) return;
  for (const path of restore) {
    try {
      dropLiveEdit(path);
    } catch {
      // not tracked at HEAD: nothing to put back
    }
  }
  git(['switch', '--quiet', followingFrom]);
  try {
    git(['update-ref', '-d', FOLLOW_REF]);
  } catch {
    // already gone
  }
  delete process.env.SAXONBERG_FOLLOW;
  delete process.env.SAXONBERG_FOLLOW_INTERVAL_S;
  followingFrom = null;
  process.removeListener('exit', onExit);
}
