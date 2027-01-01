/**
 * gen-authorship — who wrote the content, read from git (standing plan
 * D28–D30).
 *
 * Writes `packages/server/.generated/authorship.json` — uncommitted, and
 * regenerated at every update of a running game (deploy/dev/update.sh) and
 * at every image build (an image carries no `.git`, so CI runs this before
 * `docker build`). The running game reads it once, through
 * `AuthorshipProjection`, and `ProvenanceApi.sharesOf(path)` answers from
 * it: a pack row's credit is split between the identities whose lines
 * survive in it.
 *
 * ## What it reads
 *
 * Every row the packs ship at HEAD, and every document of the
 * {@link CREDITED_KINDS}, keyed by its address (`PackLayout`, the installer's
 * own rule: the lounge pack's `content/agent/dave.yaml` is
 * `/world/lounge/agent/dave`), is blamed with `git blame -M -C -w --porcelain --ignore-revs-file` — moves,
 * copies and whitespace do not move credit. A row's shares are its
 * surviving lines per identity, **unweighted** (recency and a creator's
 * floor are off at alpha). Deletion earns nothing: a deleted line survives
 * nowhere.
 *
 * ## Three corrections (D29)
 *
 *   1. A commit whose message carries a `Mechanical: <what>` trailer is
 *      ignored, as is every commit listed in the committed
 *      `.git-blame-ignore-revs` (history that predates the trailer) — blame
 *      passes their lines through to whoever wrote them before.
 *   2. The credited identity is the commit's AUTHOR email. An author listed
 *      in `tools/authorship/agents.txt` hands the commit to the commit's
 *      human `Co-Authored-By` trailers, in equal parts; with none, its lines
 *      credit nobody.
 *   3. An in-game commit (`<playerId>@saxonberg.local`, GitLogic's) is
 *      named as it is; the game maps it to that player.
 *
 * ## The cache
 *
 * `.generated/authorship-cache.json` keeps each file's blame by its blob
 * id, and each commit's author and trailers (a commit never changes), so
 * an update re-blames only the files that changed. A change to the ignored
 * commits drops every file's blame (it moves credit in unchanged files).
 * The agent list is applied after the cache, so editing it costs nothing.
 *
 * ## The bindings (W8, D28)
 *
 * `bindings` — per clause of law, the code bound to it (`@law`, read at
 * HEAD by `law-bindings.ts`): each binding's member blamed over its span
 * (decorators included), credited as a row's lines are; `verified` when
 * the committed `src/schema/law-verification.json` (`pnpm gen:laws`)
 * records a passing test of its clause at the binding's and the test's
 * current digests; `verifiedAt` the last commit to touch the binding or
 * its test. An unverified binding is written too — the game pays none.
 *
 * Usage:
 *   pnpm gen:authorship                  # write the projection
 *   pnpm gen:authorship --pack <id>      # print one pack's rows and who wrote them (writes no projection)
 */

import { execFile } from 'child_process';
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { cpus, tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import YAML from 'yaml';
import { InstallerKinds, PackLayout, PackTrees, type PackGrounds, type PackPlace } from '../src/mud/lib/pack/PackLayout';
import { bindingsIn, isVerified, lawClauses, readVerification, type LawBindingSite } from './law-bindings';

/** One identity's surviving lines in a row. */
export interface AuthorshipShare {
  id: string;
  lines: number;
}

/** The projection the game reads (D28). */
export interface AuthorshipFile {
  /** The commit the projection was read at. */
  commit: string;
  /** A row's or a document's address → its identities, most lines first. */
  rows: Record<string, AuthorshipShare[]>;
  /** A clause's citation → the code bound to it, and who wrote it (W8). */
  bindings: Record<string, BindingCredit[]>;
}

/** One binding of a clause, as the projection carries it. */
export interface BindingCredit {
  /** The key the gate notes: `<clause>#<member>`. */
  binding: string;
  module: string;
  /** `<Class>.<member>`. */
  member: string;
  coverage: number | null;
  credits: 'code' | 'data' | null;
  /** A passing test of its clause ran it, at its current code and test. */
  verified: boolean;
  /** The last commit to touch the binding or its test (null when unverified). */
  verifiedAt: string | null;
  /** The clause test that verified it (null when unverified). */
  test: string | null;
  /** Each identity's surviving lines in the member. */
  shares: AuthorshipShare[];
}

export interface GenAuthorshipOptions {
  /** The repository's top level. */
  repo: string;
  /** Where the projection is written; omitted → written nowhere. */
  out?: string;
  /** Where the cache lives; omitted → no cache. */
  cache?: string;
  /** Only these packs (by directory name). */
  packs?: readonly string[];
  /** Parallel blames. */
  concurrency?: number;
}

export interface GenAuthorshipResult {
  file: AuthorshipFile;
  /** How many files were blamed now, and how many came from the cache. */
  blamed: number;
  cached: number;
}

/** Bump when the cache's shape or the blame flags change. */
const CACHE_VERSION = 1;

/**
 * The document kinds whose writers are credited beside the rows': the ones a
 * place or an institution is made of. A recipe, a reason, a law or a wiki page
 * is not in the projection.
 */
export const CREDITED_KINDS: ReadonlySet<string> = new Set([
  'capital-split',
  'capital-terms',
  'command-view',
  'illustration',
  'illustration-pen',
  'office',
  'pen',
  'provider',
  'text',
  'tpa-agency',
]);

const PACK_FILE = /^packages\/content\/([^/]+)\/(.+)$/;
const SHA = /^[0-9a-f]{40}$/;
const EMAIL_IN = /<([^<>\s]+@[^<>\s]+)>/;

interface CacheFile {
  version: number;
  ignored: string;
  files: Record<string, { blob: string; commits: Record<string, number> }>;
  commits: Record<string, { author: string; coauthors: string[] }>;
}

function git(repo: string, args: readonly string[]): Promise<string> {
  return new Promise((ok, fail) => {
    execFile('git', ['-C', repo, ...args], { maxBuffer: 256 * 1024 * 1024 }, (err, stdout) => {
      if (err) fail(err);
      else ok(stdout);
    });
  });
}

/** The emails a list file names (one a line; `#` starts a comment). */
function emailList(file: string): Set<string> {
  if (!existsSync(file)) return new Set();
  const out = new Set<string>();
  for (const raw of readFileSync(file, 'utf-8').split('\n')) {
    const line = raw.replace(/#.*/, '').trim().toLowerCase();
    if (line) out.add(line);
  }
  return out;
}

/** The commits blame passes over: the committed list and every `Mechanical:` commit (D29). */
async function ignoredRevs(repo: string): Promise<string[]> {
  const revs = new Set<string>();
  const listed = join(repo, '.git-blame-ignore-revs');
  if (existsSync(listed)) {
    for (const raw of readFileSync(listed, 'utf-8').split('\n')) {
      const line = raw.replace(/#.*/, '').trim().toLowerCase();
      if (SHA.test(line)) revs.add(line);
    }
  }
  const mechanical = await git(repo, ['log', '--format=%H', '-E', '--grep=^Mechanical: ', 'HEAD']);
  for (const line of mechanical.split('\n')) if (SHA.test(line.trim())) revs.add(line.trim());
  return [...revs].sort();
}

/** Each surviving line's commit, counted (porcelain: one header line per blamed line). */
function countBlame(porcelain: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const line of porcelain.split('\n')) {
    const m = /^([0-9a-f]{40}) \d+ \d+(?: \d+)?$/.exec(line);
    if (m) counts[m[1]!] = (counts[m[1]!] ?? 0) + 1;
  }
  return counts;
}

/** Run `fn` over `items`, `n` at a time. */
async function pool<T>(items: readonly T[], n: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) await fn(items[next++]!);
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, worker));
}

/** Each named commit's author and its `Co-Authored-By` emails, read in batches. */
async function readCommits(repo: string, shas: readonly string[], into: CacheFile['commits']): Promise<void> {
  for (let i = 0; i < shas.length; i += 200) {
    const batch = shas.slice(i, i + 200);
    const out = await git(repo, [
      'show',
      '-s',
      '--format=%H%x00%ae%x00%(trailers:key=Co-Authored-By,valueonly,separator=%x1f)%x1e',
      ...batch,
    ]);
    for (const record of out.split('\x1e')) {
      const [sha, author, trailers] = record.replace(/^\s+/, '').split('\x00');
      if (!sha || !SHA.test(sha)) continue;
      const coauthors = (trailers ?? '')
        .split('\x1f')
        .map((t) => EMAIL_IN.exec(t)?.[1]?.toLowerCase())
        .filter((e): e is string => !!e);
      into[sha] = { author: (author ?? '').trim().toLowerCase(), coauthors };
    }
  }
}

/** Who a commit's lines credit (D29): its author, or — an agent's — its human co-authors in equal parts. */
function creditsOf(commit: { author: string; coauthors: string[] }, agents: ReadonlySet<string>): Array<{ id: string; part: number }> {
  if (!agents.has(commit.author)) return commit.author ? [{ id: commit.author, part: 1 }] : [];
  const humans = [...new Set(commit.coauthors.filter((e) => !agents.has(e)))];
  return humans.map((id) => ({ id, part: 1 / humans.length }));
}

function readCache(file: string | undefined): CacheFile {
  const empty: CacheFile = { version: CACHE_VERSION, ignored: '', files: {}, commits: {} };
  if (!file || !existsSync(file)) return empty;
  try {
    const c = JSON.parse(readFileSync(file, 'utf-8')) as CacheFile;
    return c.version === CACHE_VERSION ? c : empty;
  } catch {
    // An unreadable cache is a cold one: every file is blamed again.
    return empty;
  }
}

/**
 * ⭐ The bindings pass (W8, D28): every `@law` binding at HEAD, blamed over
 * its member's span, with its verdict from the committed verification
 * record. Keyed by clause citation.
 */
async function bindingsPass(
  repo: string,
  ignoreFile: string,
  commits: CacheFile['commits'],
  agents: ReadonlySet<string>,
): Promise<Record<string, BindingCredit[]>> {
  const show = async (path: string): Promise<string | null> => {
    try {
      return await git(repo, ['show', `HEAD:${path}`]);
    } catch {
      // Not at HEAD: a binding or test that is not committed credits nothing yet.
      return null;
    }
  };
  const clauseText = await show('packages/server/src/mud/lib/governance/LawBinding.ts');
  if (clauseText === null) return {};
  const clauses = lawClauses(clauseText);
  let listed = '';
  try {
    listed = await git(repo, ['grep', '-l', '-F', '@law(', 'HEAD', '--', 'packages/server/src/mud', 'packages/content']);
  } catch {
    // `git grep` exits 1 when nothing matches: no bindings at HEAD.
    return {};
  }
  const sites: LawBindingSite[] = [];
  for (const raw of listed.split('\n')) {
    const path = raw.replace(/^HEAD:/, '').trim();
    if (!path.endsWith('.ts') || path.includes('/__tests__/')) continue;
    const text = await show(path);
    if (text !== null) sites.push(...bindingsIn(join(repo, path), text, clauses, [], repo));
  }
  const records = new Map(readVerification(join(repo, 'packages/server/src/schema/law-verification.json')).bindings.map((r) => [r.binding, r]));
  const out: Record<string, BindingCredit[]> = {};
  for (const site of sites.sort((a, b) => a.binding.localeCompare(b.binding))) {
    const blame = {
      commits: countBlame(
        await git(repo, ['blame', '-M', '-w', '--porcelain', '--ignore-revs-file', ignoreFile, '-L', `${site.start},${site.end}`, 'HEAD', '--', site.module]),
      ),
    };
    await readCommits(repo, Object.keys(blame.commits).filter((sha) => !commits[sha]), commits);
    const lines = new Map<string, number>();
    for (const [sha, n] of Object.entries(blame.commits)) {
      const c = commits[sha];
      if (!c) continue;
      for (const { id, part } of creditsOf(c, agents)) lines.set(id, (lines.get(id) ?? 0) + n * part);
    }
    const record = records.get(site.binding);
    const testText = record ? await show(record.testFile) : null;
    const verified = isVerified(site, record, testText);
    let verifiedAt: string | null = null;
    if (verified && record) {
      // The newest of the commits the binding's lines and its test last came from, by history (not clock).
      const testSha = (await git(repo, ['log', '-1', '--format=%H', 'HEAD', '--', record.testFile])).trim();
      const candidates = [...Object.keys(blame.commits), ...(testSha ? [testSha] : [])];
      verifiedAt = (await git(repo, ['rev-list', '-1', '--topo-order', ...candidates])).trim() || null;
    }
    (out[site.clause] ??= []).push({
      binding: site.binding,
      module: site.module,
      member: site.member,
      coverage: site.coverage,
      credits: site.credits,
      verified,
      verifiedAt,
      test: verified && record ? record.test : null,
      shares: [...lines]
        .map(([id, n]) => ({ id, lines: Math.round(n * 100) / 100 }))
        .filter((x) => x.lines > 0)
        .sort((a, b) => b.lines - a.lines || a.id.localeCompare(b.id)),
    });
  }
  return out;
}

/** ⭐ Read authorship of every pack row from git, through the cache. */
export async function generateAuthorship(opts: GenAuthorshipOptions): Promise<GenAuthorshipResult> {
  const { repo } = opts;
  const commit = (await git(repo, ['rev-parse', 'HEAD'])).trim();
  const packs = opts.packs ? new Set(opts.packs) : null;

  const rowFiles: Array<{ path: string; blob: string; templatePath: string }> = [];
  const shipped: Array<{ path: string; blob: string; pack: string; rel: string }> = [];
  for (const line of (await git(repo, ['ls-tree', '-r', '-z', '--full-tree', 'HEAD', '--', 'packages/content'])).split('\0')) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const [, type, blob] = line.slice(0, tab).split(' ');
    const path = line.slice(tab + 1);
    const m = PACK_FILE.exec(path);
    if (type === 'blob' && blob && m) shipped.push({ path, blob, pack: m[1]!, rel: m[2]! });
  }
  const kinds = new Set<string>([
    ...InstallerKinds,
    ...shipped.flatMap(({ rel }) => /([^/]+)\.kind\.yaml$/.exec(rel)?.[1] ?? []),
  ]);
  for (const manifest of shipped.filter((f) => f.rel === 'pack.yaml')) {
    if (packs && !packs.has(manifest.pack)) continue;
    const { root, grounds } = YAML.parse(await git(repo, ['show', `HEAD:${manifest.path}`])) as { root?: unknown; grounds?: PackGrounds };
    if (typeof root !== 'string') throw new Error(`${manifest.path} does not say its root.`);
    const layout = new PackLayout(root, grounds);
    for (const { path, blob, pack, rel } of shipped) {
      // Code is credited by its bindings, and data beside it has no address.
      if (pack !== manifest.pack || rel.startsWith(`${PackTrees.source}/`)) continue;
      let place: PackPlace | null;
      try {
        place = layout.read(rel, kinds);
      } catch (err) {
        throw new Error(`pack '${pack}': ${(err as Error).message}`);
      }
      if (place && (place.tree === 'content' || CREDITED_KINDS.has(place.kind!))) rowFiles.push({ path, blob, templatePath: place.address });
    }
  }

  const revs = await ignoredRevs(repo);
  const ignored = createHash('sha256').update(revs.join('\n')).digest('hex');
  const cache = readCache(opts.cache);
  if (cache.ignored !== ignored) {
    cache.files = {};
    cache.ignored = ignored;
  }

  const ignoreFile = join(tmpdir(), `authorship-ignore-${process.pid}-${Date.now()}`);
  writeFileSync(ignoreFile, revs.join('\n') + '\n');
  const stale = rowFiles.filter((f) => cache.files[f.path]?.blob !== f.blob);
  const agents = emailList(join(repo, 'tools', 'authorship', 'agents.txt'));
  let bindings: Record<string, BindingCredit[]> = {};
  try {
    await pool(stale, opts.concurrency ?? Math.min(8, cpus().length), async (f) => {
      const out = await git(repo, ['blame', '-M', '-C', '-w', '--porcelain', '--ignore-revs-file', ignoreFile, 'HEAD', '--', f.path]);
      cache.files[f.path] = { blob: f.blob, commits: countBlame(out) };
    });
    // The bindings: a whole projection's, never one pack's.
    if (!packs) bindings = await bindingsPass(repo, ignoreFile, cache.commits, agents);
  } finally {
    rmSync(ignoreFile, { force: true });
  }

  const wanted = new Set<string>();
  for (const f of rowFiles) for (const sha of Object.keys(cache.files[f.path]?.commits ?? {})) wanted.add(sha);
  await readCommits(repo, [...wanted].filter((sha) => !cache.commits[sha]), cache.commits);

  const rows: Record<string, AuthorshipShare[]> = {};
  for (const f of rowFiles) {
    const lines = new Map<string, number>();
    for (const [sha, n] of Object.entries(cache.files[f.path]?.commits ?? {})) {
      const c = cache.commits[sha];
      if (!c) continue;
      for (const { id, part } of creditsOf(c, agents)) lines.set(id, (lines.get(id) ?? 0) + n * part);
    }
    const shares = [...lines]
      .map(([id, n]) => ({ id, lines: Math.round(n * 100) / 100 }))
      .filter((s) => s.lines > 0)
      .sort((a, b) => b.lines - a.lines || a.id.localeCompare(b.id));
    if (shares.length === 0) continue;
    // Two packs' files at one path: one row, its lines summed.
    const merged = new Map((rows[f.templatePath] ?? []).map((s) => [s.id, s.lines]));
    for (const s of shares) merged.set(s.id, (merged.get(s.id) ?? 0) + s.lines);
    rows[f.templatePath] = [...merged]
      .map(([id, n]) => ({ id, lines: n }))
      .sort((a, b) => b.lines - a.lines || a.id.localeCompare(b.id));
  }

  // Only what HEAD still has stays cached (a full run's view).
  if (!packs) {
    const live = new Set(rowFiles.map((f) => f.path));
    for (const path of Object.keys(cache.files)) if (!live.has(path)) delete cache.files[path];
  }
  if (opts.cache) {
    mkdirSync(dirname(opts.cache), { recursive: true });
    writeFileSync(opts.cache, JSON.stringify(cache));
  }

  const file: AuthorshipFile = { commit, rows, bindings };
  if (opts.out) {
    mkdirSync(dirname(opts.out), { recursive: true });
    writeFileSync(opts.out, JSON.stringify(file, null, 1) + '\n');
  }
  return { file, blamed: stale.length, cached: rowFiles.length - stale.length };
}

async function main(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url));
  const server = resolve(here, '..');
  const repo = (await git(server, ['rev-parse', '--show-toplevel'])).trim();
  const generated = join(server, '.generated');
  const at = process.argv.indexOf('--pack');
  const pack = at >= 0 ? process.argv[at + 1] : undefined;
  if (at >= 0 && !pack) {
    console.error('gen:authorship: --pack wants a pack id');
    process.exit(2);
  }
  const started = performance.now();
  const { file, blamed, cached } = await generateAuthorship({
    repo,
    cache: join(generated, 'authorship-cache.json'),
    ...(pack ? { packs: [pack] } : { out: join(generated, 'authorship.json') }),
  });
  const rows = Object.keys(file.rows).length;
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  if (pack) {
    const ids = new Map<string, number>();
    for (const shares of Object.values(file.rows)) for (const s of shares) ids.set(s.id, (ids.get(s.id) ?? 0) + s.lines);
    console.log(`gen:authorship: pack '${pack}' — ${rows} row(s) at ${file.commit.slice(0, 10)}, ${ids.size} identit${ids.size === 1 ? 'y' : 'ies'}:`);
    for (const [id, n] of [...ids].sort((a, b) => b[1] - a[1])) console.log(`  ${id}  ${Math.round(n)} line(s)`);
  } else {
    console.log(`gen:authorship: ${rows} row(s) at ${file.commit.slice(0, 10)} → .generated/authorship.json`);
    const all = Object.values(file.bindings).flat();
    console.log(`gen:authorship: ${all.length} law binding(s), ${all.filter((b) => b.verified).length} verified.`);
  }
  console.log(`gen:authorship: ${blamed} file(s) blamed, ${cached} from the cache, ${seconds}s.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err: unknown) => {
    console.error('gen:authorship failed:', err);
    process.exit(1);
  });
}
