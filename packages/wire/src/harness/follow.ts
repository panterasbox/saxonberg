/**
 * ⭐⭐ The follow harness (the plan's *Test & gate strategy*):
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
 *     drops the ref;
 *   - ⭐ with `client: true` (drive 9b) the world also SERVES a
 *     client — a stamped stand-in bundle under this port's root — and
 *     fetches bundles from a `file://` root there, where
 *     {@link publishClientBundle} plays CI's `build-client`.
 *
 * ⚠ A crashed drive leaves the worktree DETACHED on a drive commit. The
 * harness prints the one line that recovers it on any exit while
 * detached: `git switch <branch>`. Never commit while detached.
 */

import { execFileSync } from 'child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { restartWorld } from './world';
import { WIRE_STATE_ROOT } from '../runner/boot';

/** The served client and CI's bundle store, for a world that serves one (drive 9b). */
export const CLIENT_ROOT = join(WIRE_STATE_ROOT, 'client');
const CLIENT_DIST_DIR = join(CLIENT_ROOT, 'dist');
const CLIENT_BUNDLES_DIR = join(CLIENT_ROOT, 'bundles');
/**
 * CI's references (built with the Friday release), for a world that serves a client (cms W3): such a
 * world also follows the reference, so a drive points it at an empty store
 * of its own — never the registry, and never over the worktree's own docs.
 */
const REFERENCE_PACKAGES_DIR = join(CLIENT_ROOT, 'references');

/** A stand-in client: an `index.html` that says `marker`, stamped `sha` (`build.json`). */
function writeStandInClient(dir: string, sha: string, marker: string): void {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), `<!doctype html><title>Saxonberg</title><p>${marker}</p>\n`);
  writeFileSync(join(dir, 'assets', `${marker.replace(/\W+/g, '-')}.js`), `// ${marker}\n`);
  writeFileSync(join(dir, 'build.json'), JSON.stringify({ sha, at: new Date().toISOString() }));
}

/**
 * ⭐ Play CI's `build-client` for commit `sha`: a stand-in bundle whose page
 * says `marker`, packed as `client-dist.tgz` under `<bundles>/<sha>/` — the
 * file the following world fetches on its next look.
 */
export function publishClientBundle(sha: string, marker: string): void {
  const dir = mkdtempSync(join(tmpdir(), 'client-bundle-'));
  try {
    writeStandInClient(dir, sha, marker);
    const out = join(CLIENT_BUNDLES_DIR, sha);
    mkdirSync(out, { recursive: true });
    execFileSync('tar', ['-czf', join(out, 'client-dist.tgz'), '-C', dir, '.']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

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
export async function startFollowing(opts: { intervalS?: number; client?: { sha: string; marker: string } } = {}): Promise<string> {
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
    if (opts.client) {
      rmSync(CLIENT_ROOT, { recursive: true, force: true });
      writeStandInClient(CLIENT_DIST_DIR, opts.client.sha, opts.client.marker);
      mkdirSync(CLIENT_BUNDLES_DIR, { recursive: true });
      process.env.CLIENT_DIST = CLIENT_DIST_DIR;
      process.env.SAXONBERG_CLIENT_BUNDLES = `file://${CLIENT_BUNDLES_DIR}`;
      mkdirSync(REFERENCE_PACKAGES_DIR, { recursive: true });
      process.env.SAXONBERG_REFERENCE_PACKAGES = `file://${REFERENCE_PACKAGES_DIR}`;
    }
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
  // A world that served a client keeps serving it until its next restart.
  delete process.env.CLIENT_DIST;
  delete process.env.SAXONBERG_CLIENT_BUNDLES;
  delete process.env.SAXONBERG_REFERENCE_PACKAGES;
  followingFrom = null;
  process.removeListener('exit', onExit);
}
