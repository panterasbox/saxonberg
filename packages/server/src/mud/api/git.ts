/**
 * GitApi — the gated in-runtime VCS surface: turn runtime source edits
 * into commits pushed to GitLab, without opening any new authorization
 * surface. Every operation is scoped to the files the acting avatar could
 * write directly (the same `can('write', resolveSourceFolderZone(path))`
 * gate the source-write path uses); reads are wizard-tier.
 *
 * Two surfaces drive this one gated core — the `git` shell verb and the
 * CMS git panel — neither reimplements the mechanism or the gate. The
 * acting principal is derived inside {@link GitLogic} from the execution
 * context (`getActingAuthor`), **never a caller-supplied argument**, so a
 * privileged-Avatar reference cannot be substituted for the gate's
 * subject. The shared push credential (`GITLAB_PUSH_TOKEN`) and the
 * synthetic per-avatar commit author-email are hard-derived inside the
 * logic, never caller-supplied.
 *
 * Thin, security-gated forwarding shell — structural copy of
 * `source-tree.ts` / `diagnostics.ts`. The mechanism lives in the
 * hot-reloadable {@link GitLogic} singleton at `/platform/idea/api/git`, reached
 * synchronously via `StuffApi.singletonSync`. `dest /platform/idea/api/git` reloads
 * it. The error its surface throws (`GitError`) is homed here (a class
 * export, allowed by export discipline), so `GitRoutes` can
 * `instanceof`-narrow without importing the logic.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { GitLogic } from '../platform/idea/api/GitLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type {
  GitStatusResult,
  GitDiffResult,
  GitLogEntry,
  GitPublishResult,
  GitRevertResult,
  GitErrorCode,
} from '@saxonberg/types';

export type {
  GitFileStatus,
  GitStatusResult,
  GitDiffResult,
  GitLogEntry,
  GitPublishResult,
  GitRevertResult,
  GitErrorCode,
  GitErrorBody,
} from '@saxonberg/types';

/**
 * The single error class the git surface throws. The REST layer maps
 * `code` to an HTTP status:
 *   - `denied`        → 403
 *   - `bad-ref`       → 400
 *   - `nothing-to-do` → 400
 *   - `conflict`      → 409
 *   - `push-rejected` → 409
 *   - `not-a-repo`    → 404
 *
 * No new `lib/git/` module: this error lives with the surface that
 * throws it. **A `GitError` message must never carry the push token** —
 * `GitLogic` sanitizes any underlying git output before wrapping it.
 */
export class GitError extends Error {
  public readonly code: GitErrorCode;
  constructor(code: GitErrorCode, message: string) {
    super(message);
    this.name = 'GitError';
    this.code = code;
  }
}

/** One merge on the followed ref, as the follower reads it (live-ops D5). */
export interface FollowedMerge {
  /** The merge commit's full sha. */
  sha: string;
  /** Its first parent — what the tree was before it. */
  parent: string;
  /** The merge request's number (`See merge request …!<iid>`), or null for a commit with none. */
  iid: number | null;
  /** The merge request's title (the merge's second subject line), or the commit's subject. */
  title: string;
  /** What it changed against its first parent: repo-relative path and git's status letter. */
  files: { path: string; status: string }[];
  /**
   * The merge's text of each changed file the classifier reads — server and
   * pack source, and a build's raise (`deploy/needs/*.yaml`) — by
   * repo-relative path. A deleted file has none.
   */
  texts: Record<string, string>;
}

/** What {@link GitApi.upstream} read: where the checkout stands against the followed ref. */
export interface UpstreamRead {
  /** The ref followed (`origin/master`, or a local ref the drive moves). */
  ref: string;
  /** The checkout's `HEAD`. */
  head: string;
  /** The ref's commit, or empty when it could not be read. */
  target: string;
  /** The first-parent commits from `HEAD` to the ref, oldest first. */
  ahead: FollowedMerge[];
  /** The first-parent commits from `since` to `HEAD` (asked at boot: what the reboot applied), oldest first. */
  since: FollowedMerge[];
  /** Every dirty path in the checkout (staged ∪ unstaged ∪ untracked), repo-relative — a live edit. */
  dirty: string[];
  /** Why the box cannot follow the ref (no checkout, the fetch failed, the checkout diverged), or null. */
  refusal: string | null;
}

const LOGIC_PATH = '/platform/idea/api/git';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/GitLogic', import.meta.url)
);

/** Resolve the HMR-able GitLogic singleton (sync). */
function logic(): GitLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'GitLogic'
      ) as typeof GitLogic | null) ?? GitLogic)()
  );
}

export class GitApi {
  private constructor() {}

  /**
   * The working-tree status: current branch, tracking/divergence summary,
   * the dirty set, and non-blocking warnings. Wizard-tier (reads engine
   * source state). Throws `GitError('not-a-repo')` off a git working
   * tree, `GitError('denied')` for a non-wizard.
   *
   * Takes **no `actor` argument by design** — the acting principal is
   * resolved from the execution context inside the logic.
   */
  public static status(): Promise<GitStatusResult> {
    return logic().status();
  }

  /**
   * A unified diff of the working tree, optionally scoped to one path
   * (repo-relative or source-logical — both are accepted and normalized).
   * Wizard-tier.
   */
  public static diff(pathArg?: string): Promise<GitDiffResult> {
    return logic().diff(pathArg);
  }

  /**
   * ⭐ The checkout's `HEAD`: its full sha and committer date (ISO-8601) —
   * the one read the running build's version is made from (live-ops D3).
   * `null` off a git working tree (the Docker image has none).
   *
   * Gated to the system roots that read the build: the boot sequence
   * (`runAsSystem('boot', …)`) and the follower's tick (`'update'`). Only
   * the framework, the Api tier and `backend/` may plant such a root, so
   * world code can neither call it nor borrow a caller that may.
   */
  @CallSecurity(SecurityPolicies.SystemRootOf('boot', 'update'))
  public static head(): Promise<{ sha: string; at: string } | null> {
    return logic().head();
  }

  /**
   * ⭐ Where the checkout stands against the followed ref (live-ops D5):
   * fetch it (a `<remote>/<branch>` ref; a local ref is read as it stands),
   * then the first-parent merges from `HEAD` to it — each with its MR
   * number, title, changed files and the texts the classifier reads — and
   * the dirty set. `since` (a sha) also reads the merges from it to `HEAD`:
   * what the last reboot applied. Never throws for a ref it cannot follow:
   * `refusal` says why.
   *
   * Gated to the follower's tick (a root naming the system `update`): only
   * the framework, the Api tier and `backend/` may plant one.
   */
  @CallSecurity(SecurityPolicies.SystemRootOf('update'))
  public static upstream(ref: string, opts?: { since?: string }): Promise<UpstreamRead> {
    return logic().upstream(ref, opts?.since);
  }

  /**
   * ⭐ Move the checkout forward to `sha` — a fast-forward only, which git
   * refuses when a dirty file would be overwritten (live-ops D5). The
   * follower's act; an author's acts on their own edits are `publish` and
   * `revert`. Gated to the follower's tick (`update`).
   */
  @CallSecurity(SecurityPolicies.SystemRootOf('update'))
  public static advanceTo(sha: string): Promise<void> {
    return logic().advanceTo(sha);
  }

  /**
   * ⭐ Move the checkout back to `sha` after a merge failed to load
   * (`git reset --keep`, which refuses to touch a dirty file — live-ops D7).
   * Gated to the follower's tick (`update`).
   */
  @CallSecurity(SecurityPolicies.SystemRootOf('update'))
  public static rewindTo(sha: string): Promise<void> {
    return logic().rewindTo(sha);
  }

  /** Recent commits (whole-branch, or path-filtered). Wizard-tier. */
  public static log(opts?: {
    limit?: number;
    pathArg?: string;
  }): Promise<GitLogEntry[]> {
    return logic().log(opts);
  }

  /**
   * Snapshot-and-push: stage **only** the dirty files in zones the actor
   * may write, commit them `--author`'d to the acting avatar, and push the
   * current branch. Files the actor may not write are left dirty
   * (`skippedPaths`). A push rejection (protected branch / non-fast-forward)
   * leaves the commit durable locally (`pushed:false`, re-pushable).
   * `dryRun` reports the split and touches nothing. Write tier.
   */
  public static publish(
    message: string,
    opts?: { dryRun?: boolean }
  ): Promise<GitPublishResult> {
    return logic().publish(message, opts);
  }

  /**
   * Additive rollback: revert a commit, scoped to files the actor may
   * write. A commit touching **any** path outside the actor's write
   * permission is rejected (`GitError('denied')`); no partial revert.
   * Write tier.
   */
  public static revert(sha: string): Promise<GitRevertResult> {
    return logic().revert(sha);
  }
}

SecurityApi.decorateApiClass(GitApi);
