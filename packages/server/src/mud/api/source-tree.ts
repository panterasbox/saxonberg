/**
 * SourceTreeApi — file-system surface for the on-server shell's
 * `code` tree.
 *
 * Wraps `node:fs/promises` with a single sandbox root: every operation
 * resolves paths against the configured project's `packages/`
 * directory and refuses any path that escapes it. Directory traversal
 * (`..`) is silently honoured by Node's `path.resolve`; the sandbox
 * check after resolution is what catches escape attempts.
 *
 * Exposed surface:
 *   - read / list / exists / isFile / isDir — read-only ops backing
 *     the `cat` / `ls` / `cd` controllers
 *   - write / mkdir / rm / cp / mv — mutating ops backing the `write`
 *     / `mkdir` / `rm` / `cp` / `mv` controllers (step 3)
 *   - resolvePath — `~` expansion + relative-against-cwd + sandbox
 *     enforcement; the entry point every controller threads input
 *     through before reaching for fs
 *
 * v1 surface deliberately does NOT include streaming or large-payload
 * framing — those land alongside the client-side editor handoff.
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link SourceTreeLogic} singleton at
 * `/platform/idea/api/source-tree`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/source-tree` reloads it.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SourceTreeLogic } from '../platform/idea/api/SourceTreeLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

export { SourceTreeSandboxError } from '../lib/shell/SourceTreeSandboxError';

/**
 * Anatomy of one entry returned by `list()`. Mirrors the slice of
 * `fs.Dirent` we actually use; keeping it narrow keeps callers from
 * coupling to Node's API beyond what they need.
 */
export interface DirEntry {
  /** File name (no path). */
  name: string;
  /** Absolute path inside the sandbox. */
  absolutePath: string;
  isFile: boolean;
  isDir: boolean;
}

/** The class of a declaration {@link SourceTreeApi.declared} looks for. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any constructor will do: it is matched, never called.
export type DeclaredKind<T> = new (...args: any[]) => T;

/** One constant {@link SourceTreeApi.declared} found, and the module that exports it (`/lib/cleanliness/Hygiene`). */
export interface Declared<T> {
  value: T;
  module: string;
}

/** One line {@link SourceTreeApi.search} matched. */
export interface SearchMatch {
  absolutePath: string;
  /** 1-based. */
  line: number;
  text: string;
}

/** Bounds and flags for {@link SourceTreeApi.search}; every limit has a default. */
export interface SearchOptions {
  recursive?: boolean;
  ignoreCase?: boolean;
  /** Stop after this many matches (default 200). */
  maxMatches?: number;
  /** Stop after reading this many characters (default 8 MiB). */
  maxBytes?: number;
  /** Stop after this many milliseconds (default 2000). */
  deadlineMs?: number;
}

/** A pattern refused before it runs: invalid, or shaped to run without bound. */
export type SearchRefusal = {
  ok: false;
  reason: 'bad-pattern' | 'unsafe-pattern';
  detail: string;
};

/** {@link SourceTreeApi.compilePattern}'s answer. */
export type SearchPattern = { ok: true; regex: RegExp } | SearchRefusal;

/**
 * {@link SourceTreeApi.search}'s answer: the matches, and which limit
 * stopped the walk (`null` = it finished).
 */
export type SearchResult =
  | {
      ok: true;
      matches: SearchMatch[];
      truncated: 'matches' | 'bytes' | 'deadline' | null;
    }
  | SearchRefusal;

const LOGIC_PATH = '/platform/idea/api/source-tree';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/SourceTreeLogic', import.meta.url)
);

/** Resolve the HMR-able SourceTreeLogic singleton (sync). */
function logic(): SourceTreeLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'SourceTreeLogic'
      ) as typeof SourceTreeLogic | null) ?? SourceTreeLogic)()
  );
}

export class SourceTreeApi {
  /**
   * Return the absolute path to the sandbox root. Memoised.
   *
   * Discovery: walk up until we find a directory named `packages`;
   * its parent is the sandbox root. The walk stops at the filesystem
   * root if no `packages` ancestor is found, in which case we throw —
   * the shell's code tree is meaningless without one.
   */
  public static getSandboxRoot(): string {
    return logic().getSandboxRoot();
  }

  /**
   * Read a **shipped resource** — an authored data file that lives in the
   * source tree next to (or near) the module asking for it. Synchronous:
   * these loads happen in static initialisers, `onCreate`, and lazy
   * first-use paths that cannot await.
   *
   * `moduleUrl` is the caller's own `import.meta.url`. That is a language
   * construct rather than an import, which is how a mudlib module names a
   * file without reaching outside `src/mud/` — the read itself happens
   * here, in the Api tier (see docs/architecture.md § The import
   * boundary). The resolved path must stay inside the sandbox root, the
   * same rule the async surface enforces.
   *
   * @param moduleUrl the caller's `import.meta.url`
   * @param relativePath path relative to the calling module's directory
   */
  public static readResource(moduleUrl: string, relativePath: string): string {
    return logic().readResource(moduleUrl, relativePath);
  }

  /**
   * {@link SourceTreeApi.readResource} + a YAML parse — the shape almost
   * every authored data file in the tree actually wants (command specs,
   * char-gen rosters, theme catalogues).
   */
  public static readYamlResource<T>(
    moduleUrl: string,
    relativePath: string,
  ): T {
    return logic().readYamlResource<T>(moduleUrl, relativePath);
  }

  /**
   * {@link SourceTreeApi.readResource} + a JSON parse. Used for build
   * artifacts the runtime consumes (the author-surface projection) as
   * well as authored JSON.
   */
  public static readJsonResource<T>(
    moduleUrl: string,
    relativePath: string,
  ): T {
    return logic().readJsonResource<T>(moduleUrl, relativePath);
  }

  /**
   * List the filenames in a **shipped resource directory**, sorted.
   * Synchronous, and resolved from the caller's own `import.meta.url`
   * exactly as {@link SourceTreeApi.readResource} is — the pair a
   * projector needs when the authored data is a DIRECTORY of files rather
   * than one file (the schema docs, one per collection).
   *
   * The async {@link SourceTreeApi.list} is the shell's `ls`: it takes an
   * absolute path and returns typed entries. This is the resource form,
   * and returns names because that is what a caller then hands back to
   * `readYamlResource`.
   *
   * @param moduleUrl the caller's `import.meta.url`
   * @param relativePath directory path relative to the calling module
   */
  public static listResource(
    moduleUrl: string,
    relativePath: string,
  ): string[] {
    return logic().listResource(moduleUrl, relativePath);
  }

  /**
   * Parse a YAML (or JSON — YAML is a superset) document out of a string
   * that did not come from the file system: a command argument, a CMS
   * field, a pasted spec. Throws on malformed input; callers that are
   * handling user text should catch and turn it into a rejection note.
   *
   * Lives on the source-tree face because it is the same parser the
   * resource reads use, exposed for text that is already in hand.
   */
  public static parseYaml<T>(text: string): T {
    return logic().parseYaml<T>(text);
  }

  /**
   * Map an absolute source path to its `/`-rooted **mud template path** —
   * the namespace dispatch and the clone pipeline speak
   * (`…/src/mud/platform/idea/cmd/perception/LookController.ts` →
   * `/platform/idea/cmd/perception/LookController`, extension aside).
   *
   * Pure path arithmetic, no I/O. The mud root is derived once inside the
   * Api tier, which is why callers need neither `path` nor the root
   * constant — before this existed, `CommandDefinition` and
   * `CommandLogic` each computed their own copy of it.
   */
  public static toMudPath(absolutePath: string): string {
    return logic().toMudPath(absolutePath);
  }

  /**
   * Resolve `relativeRef` against the **directory containing**
   * `filePath`, returning an absolute path. The sibling-file rule an
   * authored spec uses when it points at something next to itself (a
   * `controller:` ref relative to its own YAML view).
   *
   * Pure path arithmetic, no I/O, no sandbox check — pair it with
   * {@link SourceTreeApi.toMudPath} or a resource read, which do check.
   */
  public static resolveFrom(filePath: string, relativeRef: string): string {
    return logic().resolveFrom(filePath, relativeRef);
  }

  /**
   * Resolve an absolute path inside the sandbox.
   *
   * Pipeline:
   *   1. `~` (alone or as a leading segment) expands to `home`.
   *   2. Relative paths resolve against `cwd`.
   *   3. The result is normalised (collapsing `..` / `.` segments).
   *   4. The normalised result must lie inside `getSandboxRoot()`;
   *      otherwise throws `SourceTreeSandboxError`.
   *
   * `cwd` and `home` are themselves treated as already-sandboxed
   * paths — callers are expected to maintain that invariant by
   * routing every cwd write through `resolvePath`.
   */
  public static resolvePath(
    cwd: string,
    input: string,
    opts: { home?: string } = {},
  ): string {
    return logic().resolvePath(cwd, input, opts);
  }

  /**
   * Pure logical-path resolution for tree-shaped paths. Same `~` and
   * cwd-relative semantics as {@link resolvePath}, but without the
   * filesystem sandbox check — used for the template tree where
   * paths are virtual identifiers, not OS file paths.
   *
   * Returns a normalised absolute path beginning with `/`. The
   * absence of a sandbox means a `..` segment can resolve to a
   * shorter path, even all the way up to `/`. Callers that need a
   * specific bound enforce it themselves.
   */
  public static joinLogical(
    cwd: string,
    input: string,
    opts: { home?: string } = {},
  ): string {
    return logic().joinLogical(cwd, input, opts);
  }

  /**
   * Convert an absolute sandbox-rooted path back to its display
   * form (`/<sub-path>`). Inverse of the leading-`/` semantics in
   * `resolvePath` — used by controllers when echoing a normalised
   * path back to the player.
   */
  public static toDisplayPath(absolute: string): string {
    return logic().toDisplayPath(absolute);
  }

  public static async exists(absolutePath: string): Promise<boolean> {
    return logic().exists(absolutePath);
  }

  public static async isFile(absolutePath: string): Promise<boolean> {
    return logic().isFile(absolutePath);
  }

  public static async isDir(absolutePath: string): Promise<boolean> {
    return logic().isDir(absolutePath);
  }

  /**
   * A file's text. ⭐ Through an access token, refused without `read` or
   * outside the token's extent (cms D8) — the extent read against the
   * file's namespace path, as a write's is.
   */
  public static async read(absolutePath: string): Promise<string> {
    return logic().read(absolutePath);
  }

  /**
   * ⭐ Every exported constant the kernel or a discovered pack declares with
   * `export const X = new <kind>(…)`, in path order. Read from the source and
   * then loaded, so the answer is what is declared, never what happens to
   * have been imported already. How a class that owns a word (a house rule's
   * subject) is found with no list anywhere naming it. A module that will not
   * load is said in `errors` and left out. It loads what it finds, so each
   * reader is named here.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/catalogue/LawCatalogue'))
  public static async declared<T>(kind: DeclaredKind<T>): Promise<Array<Declared<T>>> {
    return logic().declared(kind);
  }

  /** A folder's entries — gated for an access token as {@link read} is. */
  public static async list(absolutePath: string): Promise<DirEntry[]> {
    return logic().list(absolutePath);
  }

  /**
   * Search the file (or the directory, one level or with `recursive` the
   * whole subtree) at `absolutePath` for `pattern`, line by line. ⭐ The
   * limits are the search's own (controller-liquidity D9): an unsafe
   * pattern is refused before it runs, and the walk stops at a match cap,
   * a byte budget or a deadline, saying which.
   */
  public static async search(
    absolutePath: string,
    pattern: string,
    opts: SearchOptions = {},
  ): Promise<SearchResult> {
    return logic().search(absolutePath, pattern, opts);
  }

  /**
   * Compile a search pattern under the same safety rule `search` applies
   * (the content tree's grep matches rows, not files, and uses this).
   */
  public static compilePattern(
    pattern: string,
    ignoreCase = false,
  ): SearchPattern {
    return logic().compilePattern(pattern, ignoreCase);
  }

  /**
   * Write a file's bytes. ⭐ `expected` is the version the writer READ
   * (cms D6, D7): compared against the file inside its write section and
   * refused `stale-version` when it moved; omitted, the write waits its
   * turn and lands. Answers the file's new version.
   */
  public static async write(
    absolutePath: string,
    content: string,
    expected?: string,
  ): Promise<string> {
    return logic().write(absolutePath, content, expected);
  }

  public static async mkdir(absolutePath: string): Promise<void> {
    return logic().mkdir(absolutePath);
  }

  public static async rm(
    absolutePath: string,
    opts: { recursive?: boolean } = {},
  ): Promise<void> {
    return logic().rm(absolutePath, opts);
  }

  public static async cp(src: string, dst: string): Promise<void> {
    return logic().cp(src, dst);
  }

  public static async mv(src: string, dst: string): Promise<void> {
    return logic().mv(src, dst);
  }

  /**
   * ⭐ Resolves once every file write queued at the moment of the call
   * has landed (P32): the planned stop waits on it before the process
   * ends, so a write in flight is kept rather than cut. Only a root may
   * call it (`SystemRoot`, as `WorldClockApi.shutdown`: the stop runs
   * under its own root).
   */
  @CallSecurity(SecurityPolicies.SystemRoot)
  static settleWrites(): Promise<void> {
    return logic().settleWrites();
  }
}

SecurityApi.decorateApiClass(SourceTreeApi);
