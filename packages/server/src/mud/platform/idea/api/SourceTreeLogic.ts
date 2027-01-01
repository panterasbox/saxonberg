// SourceTreeLogic — the hot-reloadable logic singleton behind
// SourceTreeApi. (Doc comment lives on the class declaration below so
// @internal lands on the reflection TypeDoc emits, not on the module.)

import { promises as fs, readFileSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { SourceTreeSandboxError } from '../../../lib/shell/SourceTreeSandboxError';
import { SerialQueue } from '../../../lib/SerialQueue';
import { ContentVersion } from '../../../lib/persistence/ContentVersion';
import YAML from 'yaml';
import { ModuleApi } from '../../../api/module';

/** Search limits (controller-liquidity C86): the defaults a caller may lower. */
const SEARCH_MAX_MATCHES = 200;
const SEARCH_MAX_BYTES = 8 * 1024 * 1024;
const SEARCH_DEADLINE_MS = 2000;
const SEARCH_MAX_PATTERN = 200;
/** How many source files `declared` reads before it gives the world a turn. */
const SOURCES_AT_ONCE = 100;
import type {
  Declared,
  DeclaredKind,
  DirEntry,
  SearchMatch,
  SearchOptions,
  SearchPattern,
  SearchResult,
} from '../../../api/source-tree';

const SourceTreeApiCallers = SecurityPolicies.FromModule('/api/source-tree#SourceTreeApi'
);

/**
 * Cached sandbox root. Computed once per process from the location of
 * THIS module — `dist/` and `src/` both resolve to the same `packages/`
 * ancestor, so the cache is correct across both build artifacts and dev
 * mode. Module-private (process-wide memo, not instance state) so the
 * stateless logic singleton stays stateless across `dest` reloads.
 */
let rootCache: string | null = null;

/**
 * ⭐ The code tree's write sections, one per absolute file path (cms D6):
 * a write reads the file, compares the version its writer named, and
 * writes inside one section, so two writers naming one version cannot
 * both land. Module scope, so a re-found logic singleton keeps it (#340);
 * a file holding it reads as restart to a live apply. ⚠ Never entered
 * from inside a section of the same path: `cp` and `mv` hold both ends,
 * in sorted order.
 */
const fileWrites = new SerialQueue();

/**
 * SourceTreeLogic — the hot-reloadable logic singleton behind
 * {@link SourceTreeApi}.
 *
 * Lives at `/platform/idea/api/source-tree` (a stateless `Stuff` singleton, no
 * backing `Template`); `SourceTreeApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Any module that grabs this singleton and
 * calls a method other than through the Api gets `SecurityError`.
 *
 * Stateless by construction (no `onCreate` override): the sandbox
 * root is memoized in the module-private `rootCache`, not on the
 * instance. The discovery body shared by `getSandboxRoot`, `resolvePath`,
 * and `toDisplayPath` lives in the module-private `sandboxRoot` free
 * function (off-class, ungated, un-callable from outside), so those
 * methods don't make intra-singleton `this.getSandboxRoot()` self-calls
 * that the gate would deny.
 *
 * The `FromModule` gate is applied **per public method**, not at the
 * class level — see {@link MaterialLogic} for why.
 *
 * @internal
 */
@Unshadowable
export class SourceTreeLogic extends ApiLogic {
  /** See {@link SourceTreeApi.settleWrites}. */
  @CallSecurity(SourceTreeApiCallers)
  public settleWrites(): Promise<void> {
    return fileWrites.allSettled();
  }

  /** See {@link SourceTreeApi.getSandboxRoot}. */
  @CallSecurity(SourceTreeApiCallers)
  public getSandboxRoot(): string {
    return sandboxRoot();
  }

  /** See {@link SourceTreeApi.readResource}. */
  @CallSecurity(SourceTreeApiCallers)
  public readResource(moduleUrl: string, relativePath: string): string {
    return readFileSync(resolveResource(moduleUrl, relativePath), 'utf-8');
  }

  /** See {@link SourceTreeApi.readYamlResource}. */
  @CallSecurity(SourceTreeApiCallers)
  public readYamlResource<T>(moduleUrl: string, relativePath: string): T {
    const raw = readFileSync(
      resolveResource(moduleUrl, relativePath),
      'utf-8',
    );
    return YAML.parse(raw) as T;
  }

  /** See {@link SourceTreeApi.readJsonResource}. */
  @CallSecurity(SourceTreeApiCallers)
  public readJsonResource<T>(moduleUrl: string, relativePath: string): T {
    const raw = readFileSync(
      resolveResource(moduleUrl, relativePath),
      'utf-8',
    );
    return JSON.parse(raw) as T;
  }

  /** See {@link SourceTreeApi.listResource}. */
  @CallSecurity(SourceTreeApiCallers)
  public listResource(moduleUrl: string, relativePath: string): string[] {
    return readdirSync(resolveResource(moduleUrl, relativePath)).sort();
  }

  /** See {@link SourceTreeApi.parseYaml}. */
  @CallSecurity(SourceTreeApiCallers)
  public parseYaml<T>(text: string): T {
    return YAML.parse(text) as T;
  }

  /** See {@link SourceTreeApi.toMudPath}. */
  @CallSecurity(SourceTreeApiCallers)
  public toMudPath(absolutePath: string): string {
    return '/' + path.relative(mudRoot(), absolutePath).split(path.sep).join('/');
  }

  /** See {@link SourceTreeApi.resolveFrom}. */
  @CallSecurity(SourceTreeApiCallers)
  public resolveFrom(filePath: string, relativeRef: string): string {
    return path.resolve(path.dirname(filePath), relativeRef);
  }

  /** See {@link SourceTreeApi.resolvePath}. */
  @CallSecurity(SourceTreeApiCallers)
  public resolvePath(
    cwd: string,
    input: string,
    opts: { home?: string } = {},
  ): string {
    const home = opts.home ?? '/';
    let candidate = input;
    if (candidate === '~') {
      candidate = home;
    } else if (candidate.startsWith('~/')) {
      candidate = path.posix.join(home, candidate.slice(2));
    }
    const root = sandboxRoot();
    const isAbsolute =
      candidate.startsWith('/') || path.isAbsolute(candidate);
    // Inside the sandbox, paths are always rooted at `root` — a
    // leading '/' means "relative to the sandbox root," not OS
    // root. Strip it before joining so `path.resolve` doesn't
    // treat it as absolute.
    const stripped = candidate.startsWith('/')
      ? candidate.slice(1)
      : candidate;
    const cwdRelative = isAbsolute
      ? path.resolve(root, stripped)
      : path.resolve(root, stripCwdLeadingSlash(cwd), stripped);
    const normalized = path.resolve(cwdRelative);
    if (
      normalized !== root &&
      !normalized.startsWith(root + path.sep)
    ) {
      throw new SourceTreeSandboxError(
        `path '${input}' resolves outside the sandbox root`,
      );
    }
    return normalized;
  }

  /** See {@link SourceTreeApi.joinLogical}. */
  @CallSecurity(SourceTreeApiCallers)
  public joinLogical(
    cwd: string,
    input: string,
    opts: { home?: string } = {},
  ): string {
    const home = opts.home ?? '/';
    let candidate = input;
    if (candidate === '~') {
      candidate = home;
    } else if (candidate.startsWith('~/')) {
      candidate = path.posix.join(home, candidate.slice(2));
    }
    const joined = candidate.startsWith('/')
      ? candidate
      : path.posix.join(cwd === '' ? '/' : cwd, candidate);
    const normalized = path.posix.normalize(joined);
    // path.posix.normalize('//') → '//', collapse to '/'.
    if (normalized === '/.' || normalized === '') return '/';
    if (normalized === '//') return '/';
    return normalized;
  }

  /** See {@link SourceTreeApi.toDisplayPath}. */
  @CallSecurity(SourceTreeApiCallers)
  public toDisplayPath(absolute: string): string {
    return displayPathOf(absolute);
  }

  /** See {@link SourceTreeApi.exists}. */
  @CallSecurity(SourceTreeApiCallers)
  public async exists(absolutePath: string): Promise<boolean> {
    if (isUnserved(absolutePath)) return false;
    try {
      await fs.access(absolutePath);
      return true;
    } catch {
      return false;
    }
  }

  /** See {@link SourceTreeApi.isFile}. */
  @CallSecurity(SourceTreeApiCallers)
  public async isFile(absolutePath: string): Promise<boolean> {
    if (isUnserved(absolutePath)) return false;
    try {
      const stat = await fs.stat(absolutePath);
      return stat.isFile();
    } catch {
      return false;
    }
  }

  /** See {@link SourceTreeApi.isDir}. */
  @CallSecurity(SourceTreeApiCallers)
  public async isDir(absolutePath: string): Promise<boolean> {
    if (isUnserved(absolutePath)) return false;
    try {
      const stat = await fs.stat(absolutePath);
      return stat.isDirectory();
    } catch {
      return false;
    }
  }

  /** See {@link SourceTreeApi.read}. */
  @CallSecurity(SourceTreeApiCallers)
  public async read(absolutePath: string): Promise<string> {
    await agentGate(absolutePath, 'read');
    requireServed(absolutePath);
    return fs.readFile(absolutePath, 'utf8');
  }

  /** See {@link SourceTreeApi.list}. */
  @CallSecurity(SourceTreeApiCallers)
  public async list(absolutePath: string): Promise<DirEntry[]> {
    await agentGate(absolutePath, 'read');
    requireServed(absolutePath);
    const ents = await fs.readdir(absolutePath, { withFileTypes: true });
    return ents.filter((ent) => !isUnserved(path.join(absolutePath, ent.name))).map((ent) => ({
      name: ent.name,
      absolutePath: path.join(absolutePath, ent.name),
      isFile: ent.isFile(),
      isDir: ent.isDirectory(),
    }));
  }

  /** See {@link SourceTreeApi.compilePattern}. */
  @CallSecurity(SourceTreeApiCallers)
  public compilePattern(pattern: string, ignoreCase: boolean): SearchPattern {
    return this._compile(pattern, ignoreCase);
  }

  /** See {@link SourceTreeApi.declared}. */
  @CallSecurity(SourceTreeApiCallers)
  public async declared<T>(kind: DeclaredKind<T>): Promise<Array<Declared<T>>> {
    const made = `new ${kind.name}`;
    const declares = new RegExp(`^export const \\w+[^=;]*= ${made}\\b`, 'm');
    // A pack's one `src/` may back several roots.
    const roots = new Set([mudRoot(), ...ModuleApi.packSources().map((p) => path.resolve(p.dir))]);
    const declaring: string[] = [];
    // Read whole, a slice at a time: ten times the speed of a promise a file,
    // and the world gets its turn between slices.
    const files = [...roots].flatMap((r) => sourceFilesUnder(r));
    for (let i = 0; i < files.length; i += SOURCES_AT_ONCE) {
      for (const file of files.slice(i, i + SOURCES_AT_ONCE)) {
        const source = readFileSync(file);
        if (source.includes(made) && declares.test(source.toString('utf-8'))) declaring.push(file);
      }
      await new Promise((turn) => setImmediate(turn));
    }
    const out: Array<Declared<T>> = [];
    for (const file of declaring.sort()) {
      const module = ModuleApi.moduleIdOfUrl(file);
      try {
        const exported = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
        for (const value of Object.values(exported)) if (value instanceof kind) out.push({ value, module });
      } catch (err) {
        const { DiagnosticApi } = await import('../../../api/diagnostics');
        await DiagnosticApi.record({ path: module, severity: 'error', message: `what it declares was not read: ${(err as Error).message}` });
      }
    }
    return out;
  }

  /**
   * See {@link SourceTreeApi.search}. ⭐ The limits are the search's own
   * (controller-liquidity D9, C86): a pattern that could backtrack
   * catastrophically is refused before it runs, and the walk stops at the
   * first of a match cap, a byte budget and a wall-clock deadline, saying
   * which.
   */
  @CallSecurity(SourceTreeApiCallers)
  public async search(
    absolutePath: string,
    pattern: string,
    opts: SearchOptions = {},
  ): Promise<SearchResult> {
    const compiled = this._compile(pattern, opts.ignoreCase === true);
    if (!compiled.ok) return compiled;
    const regex = compiled.regex;
    const maxMatches = opts.maxMatches ?? SEARCH_MAX_MATCHES;
    const maxBytes = opts.maxBytes ?? SEARCH_MAX_BYTES;
    const deadline = Date.now() + (opts.deadlineMs ?? SEARCH_DEADLINE_MS);
    const matches: SearchMatch[] = [];
    let bytes = 0;
    let truncated: 'matches' | 'bytes' | 'deadline' | null = null;
    const visitFile = async (file: string): Promise<void> => {
      const content = await fs.readFile(file, 'utf8');
      bytes += content.length;
      if (bytes > maxBytes) {
        truncated = 'bytes';
        return;
      }
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (!regex.test(lines[i]!)) continue;
        if (matches.length >= maxMatches) {
          truncated = 'matches';
          return;
        }
        matches.push({ absolutePath: file, line: i + 1, text: lines[i]! });
      }
    };
    const walk = async (dir: string, descend: boolean): Promise<void> => {
      const ents = await fs.readdir(dir, { withFileTypes: true });
      for (const ent of ents) {
        if (truncated) return;
        if (Date.now() > deadline) {
          truncated = 'deadline';
          return;
        }
        const abs = path.join(dir, ent.name);
        if (isUnserved(abs)) continue;
        if (ent.isFile()) await visitFile(abs);
        else if (ent.isDirectory() && descend) await walk(abs, true);
      }
    };
    if (isUnserved(absolutePath)) return { ok: true, matches, truncated };
    let stat;
    try {
      stat = await fs.stat(absolutePath);
    } catch {
      return { ok: true, matches, truncated };
    }
    if (stat.isFile()) await visitFile(absolutePath);
    else if (stat.isDirectory()) await walk(absolutePath, opts.recursive === true);
    return { ok: true, matches, truncated };
  }

  /**
   * Compile a search pattern, refusing one that is invalid, too long, or
   * shaped for catastrophic backtracking — a quantified group that itself
   * contains a quantifier (`(a+)+`, `(.*)*`, `(x|y+){2,}`) or a
   * backreference. Conservative by design: a refusal says which.
   */
  private _compile(pattern: string, ignoreCase: boolean): SearchPattern {
    if (pattern.length > SEARCH_MAX_PATTERN) {
      return { ok: false, reason: 'unsafe-pattern', detail: `the pattern is longer than ${SEARCH_MAX_PATTERN} characters` };
    }
    if (/\\[1-9]/.test(pattern)) {
      return { ok: false, reason: 'unsafe-pattern', detail: 'backreferences are not searched (they can run without bound)' };
    }
    if (/\((?:[^()\\]|\\.)*[+*}](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,)/.test(pattern)) {
      return { ok: false, reason: 'unsafe-pattern', detail: 'a repeated group that itself repeats can run without bound — simplify it' };
    }
    try {
      return { ok: true, regex: new RegExp(pattern, ignoreCase ? 'i' : '') };
    } catch (err) {
      return { ok: false, reason: 'bad-pattern', detail: (err as Error).message };
    }
  }

  /**
   * See {@link SourceTreeApi.write}. ⭐ The source tree's one write, so the
   * authoring record is written here (the MCP build): every writer of a
   * file — the shell, the CMS, the Studio — leaves a row, attributed to
   * whoever is acting (nobody acting, no row). ⭐ The version the writer
   * named is compared against the file's bytes inside the file's write
   * section (cms D6); answers the file's new version.
   */
  @CallSecurity(SourceTreeApiCallers)
  public async write(absolutePath: string, content: string, expected?: string): Promise<string> {
    await agentGate(absolutePath);
    return fileWrites.run(absolutePath, async () => {
      if (expected !== undefined) {
        const stale = (await fileVersion(absolutePath)).staleFor(expected);
        if (stale !== null) throw stale;
      }
      await fs.mkdir(path.dirname(absolutePath), { recursive: true });
      await fs.writeFile(absolutePath, content, 'utf8');
      // A file outside the sandbox (a test's scratch dir) is nobody's authoring.
      if (absolutePath.startsWith(sandboxRoot() + path.sep)) {
        const { ProvenanceApi } = await import('../../../api/provenance');
        await ProvenanceApi.recordAuthoring({ path: displayPathOf(absolutePath) });
      }
      return new ContentVersion({ bytes: content }).toString();
    });
  }

  /** See {@link SourceTreeApi.mkdir}. */
  @CallSecurity(SourceTreeApiCallers)
  public async mkdir(absolutePath: string): Promise<void> {
    await agentGate(absolutePath);
    await fs.mkdir(absolutePath, { recursive: true });
  }

  /** See {@link SourceTreeApi.rm}. */
  @CallSecurity(SourceTreeApiCallers)
  public async rm(
    absolutePath: string,
    opts: { recursive?: boolean } = {},
  ): Promise<void> {
    await agentGate(absolutePath);
    await fs.rm(absolutePath, {
      recursive: !!opts.recursive,
      force: true,
    });
  }

  /** See {@link SourceTreeApi.cp}. */
  @CallSecurity(SourceTreeApiCallers)
  public async cp(src: string, dst: string): Promise<void> {
    // The source is READ: its extent is asked, never a write scope.
    await agentGate(src, null);
    requireServed(src);
    await agentGate(dst);
    await bothEnds(src, dst, () => fs.cp(src, dst, { recursive: true }));
  }

  /** See {@link SourceTreeApi.mv}. */
  @CallSecurity(SourceTreeApiCallers)
  public async mv(src: string, dst: string): Promise<void> {
    await agentGate(src);
    await agentGate(dst);
    requireServed(src);
    await bothEnds(src, dst, () => fs.rename(src, dst));
  }
}

/**
 * ⭐ The code tree's agent gate (the MCP build, D5): through an access
 * token, a file or folder is written, made, copied, moved or removed only
 * with `write:source` and inside the token's extent — the extent read
 * against the file's NAMESPACE path (`…/src/mud/world/x/Foo.ts` and a
 * pack's `source/` file both as `/world/x/Foo`), never the disk path. A file
 * under no namespace (a pack's content YAML, a doc) is outside every
 * extent (`need` null — a file copied FROM — asks the extent alone).
 * Throws the token's refusal; a hand passes. The character's own
 * gate (`AccessApi.sourceWriteRefusal`, title and the wizard flag) is the
 * caller's and runs as before — a token adds no trust.
 */
async function agentGate(
  absolutePath: string,
  need: 'write:source' | 'read' | null = 'write:source',
): Promise<void> {
  // Lazy: the access and module layers sit above this low-level logic.
  const { AccessApi } = await import('../../../api/access');
  const { ModuleApi } = await import('../../../api/module');
  const refused = AccessApi.agentRefusal(need, ModuleApi.moduleIdOfUrl(absolutePath));
  if (refused !== null) throw refused;
}

/**
 * Run `work` holding both ends' write sections, entered in sorted order
 * (cms D6) — so `mv a b` and `mv b a` at once cannot deadlock, and no
 * versioned write lands on either end mid-copy.
 */
function bothEnds(a: string, b: string, work: () => Promise<void>): Promise<void> {
  const [first, second] = [a, b].sort() as [string, string];
  if (first === second) return fileWrites.run(first, work);
  return fileWrites.run(first, () => fileWrites.run(second, work));
}

/** What a source file's name ends in, when it has an ending; any other ending is not source. */
const SOURCE_ENDING = /\.(?:tsx?|[cm]?js|jsx|json|ya?ml|md|txt|css|html|svg|png|ogg|woff2|snap|msh|webmanifest)$/i;

/**
 * ⭐ Is this a file the code tree does not serve? The tree is the project's
 * SOURCE, open to every reader; what merely lies in the checkout is not
 * source — a dot-file or dot-directory (an environment file, a run's own
 * files), an installed package, a file with an ending no source has (a key,
 * a log, a dump, a backup). Read as absent.
 */
function isUnserved(absolutePath: string): boolean {
  const root = sandboxRoot();
  if (!absolutePath.startsWith(root + path.sep)) return false;
  const parts = absolutePath.slice(root.length + 1).split(path.sep);
  if (parts.some((p) => (p.startsWith('.') && p !== '.') || p === 'node_modules')) return true;
  const leaf = parts[parts.length - 1]!;
  return leaf.includes('.') && leaf !== '.' && !SOURCE_ENDING.test(leaf);
}

/** Throw for a file {@link isUnserved} — worded as the missing file it reads as. */
function requireServed(absolutePath: string): void {
  if (!isUnserved(absolutePath)) return;
  throw Object.assign(new Error(`ENOENT: no such file or directory, '${displayPathOf(absolutePath)}'`), { code: 'ENOENT' });
}

/** A file's version now: its bytes, or nothing stored. A directory is not a file's version. */
async function fileVersion(absolutePath: string): Promise<ContentVersion> {
  try {
    return new ContentVersion({ bytes: await fs.readFile(absolutePath, 'utf8') });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return new ContentVersion(null);
    throw err;
  }
}

/**
 * A sandbox-rooted display path (`/server/src/mud/lib/…`) for an absolute
 * one — the form a source write is gated and recorded under. Module-private
 * so `toDisplayPath` and the write share it with no self-call.
 */
function displayPathOf(absolute: string): string {
  const root = sandboxRoot();
  if (absolute === root) return '/';
  if (!absolute.startsWith(root + path.sep)) {
    throw new SourceTreeSandboxError(
      `'${absolute}' is not inside the sandbox root`,
    );
  }
  const tail = absolute.slice(root.length).replaceAll(path.sep, '/');
  return tail.startsWith('/') ? tail : '/' + tail;
}

/**
 * Return the absolute path to the sandbox root. Memoized in
 * `rootCache`. Module-private — shared by `getSandboxRoot`,
 * `resolvePath`, and `toDisplayPath` so there are no intra-singleton
 * self-calls.
 *
 * Discovery: walk up from this module's directory until we find a
 * directory named `packages` — that directory IS the sandbox root. The
 * walk stops at the filesystem root if no `packages` ancestor is found,
 * in which case we throw — the shell's code tree is meaningless without
 * one.
 */
function sandboxRoot(): string {
  if (rootCache !== null) return rootCache;
  const here = path.dirname(fileURLToPath(import.meta.url));
  let dir = here;
  while (path.basename(dir) !== 'packages') {
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(
        `SourceTreeApi: could not locate a 'packages' ancestor of ` +
          `${here} — sandbox root is undefined`,
      );
    }
    dir = parent;
  }
  rootCache = dir;
  return dir;
}

/**
 * Strip a leading `/` from a cwd value before joining onto the sandbox
 * root with `path.resolve`. Sandbox cwds use leading `/` for "relative
 * to sandbox root" semantics; the resolver uses OS conventions where a
 * leading `/` means absolute.
 */
function stripCwdLeadingSlash(cwd: string): string {
  if (cwd.startsWith('/')) return cwd.slice(1);
  return cwd;
}

/**
 * Resolve a module-relative resource path to an absolute one, refusing
 * anything that escapes the sandbox root.
 *
 * `moduleUrl` is the caller's own `import.meta.url` — a language
 * construct, not an import, so a mudlib module can supply it without
 * reaching outside `src/mud/`. That is what lets the shipped-resource
 * reads live here while their callers stay inside the import boundary.
 */
function resolveResource(moduleUrl: string, relativePath: string): string {
  const here = path.dirname(fileURLToPath(moduleUrl));
  const absolute = path.resolve(here, relativePath);
  const root = sandboxRoot();
  if (absolute !== root && !absolute.startsWith(root + path.sep)) {
    throw new SourceTreeSandboxError(
      `SourceTreeApi: resource '${relativePath}' resolves outside the ` +
        `sandbox root`,
    );
  }
  return absolute;
}

/** Every source module under `dir`: no test, no declaration file, no hidden directory. */
function sourceFilesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== '__tests__' && e.name !== 'node_modules' && !e.name.startsWith('.')) out.push(...sourceFilesUnder(full));
    } else if (/\.[jt]s$/.test(e.name) && !/\.d\.ts$/.test(e.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * The mud tree's own root — the anchor of the `/`-rooted template
 * namespace. Derived from THIS module's location (`<mud>/platform/idea/api/`), so
 * `src/` and `dist/` both land on their own `mud` directory. Memoized
 * process-wide; module-private so the logic singleton stays stateless.
 */
let mudRootCache: string | null = null;

function mudRoot(): string {
  if (mudRootCache) return mudRootCache;
  const here = path.dirname(fileURLToPath(import.meta.url));
  mudRootCache = path.resolve(here, '../../..');
  return mudRootCache;
}
