/**
 * MasterFollower — the box following master.
 *
 * The integration with the outside ends here (P27): git's remote on one
 * side, the mudlib's classified merges on the other. Two jobs:
 *
 *   - **the build read** — {@link build}: which commit is running, in words
 *     The version is read from the checkout, never stamped: `HEAD`'s
 *     sha and committer date through `GitApi.head()`. With no checkout (the
 *     Docker image) it reads the image's stamp, `SAXONBERG_BUILD_SHA` /
 *     `SAXONBERG_BUILD_AT`; with neither, the null build — every surface
 *     omits the line rather than make one up.
 *   - ⭐ **following** — {@link boot} arms a look every five minutes, inert
 *     unless `SAXONBERG_FOLLOW` names a ref (`origin/master` on the box; a
 *     local ref is read as it stands, which is how the drive stages merges).
 *     Each look: fetch, read the first-parent merges ahead of `HEAD`,
 *     and for each IN ORDER — classify it (`DeployNeed`, over an
 *     `ImportGraph` of the merge's own tree); if it needs a reboot, stop: it
 *     waits, and every merge behind it waits behind it; if a file
 *     it changes has a live edit on the box, stop: it is held; else advance
 *     the checkout to it and apply it — reload its set all or nothing,
 *     re-find its logic singletons and hooks, sync the packs whose rows it
 *     changed, re-read the version — and append an `apply` row. A reload
 *     that throws leaves the old code running: the checkout is rewound
 *     (`reset --keep`), the row says `failed`, and the follower looks no
 *     further until the ref moves or the world reboots. Disk and memory
 *     agree at every step, which is what makes the next reload honest.
 *
 * ⭐ The client: a merge that changes the client is applied only
 * once CI's bundle for it can be fetched — until then the follower stops at
 * it and looks again next time. The bundle is unpacked beside the served
 * one and swapped in (`dist` → `dist.previous`, `dist.incoming` → `dist`)
 * after the merge's code is live; the build read then names the new client
 * (`dist/build.json`) and `BuildSource` tells every connection. A box that
 * serves no client (`CLIENT_DIST` unset — a local or wire world) fetches
 * nothing.
 *
 * ⭐ The reference (cms W3): CI builds the engine's reference with the
 * Friday release and publishes it as the generic package `reference`.
 * After each look's merges the follower asks for the newest version; when
 * it is not the one on disk it is fetched, checked like a client bundle,
 * unpacked where the game reads it (`docs/api/`), and help re-reads it
 * (`HelpApi.reproject`). At most one fetch a look, and it never holds a
 * merge — the reference may lag master by up to a week. A server that
 * serves no client follows no reference either.
 *
 * ⭐ Memory: the heap held since the first look after a cold
 * boot is handed to the classifier, which holds every reloading merge for a
 * reboot past `DeployNeed.MEMORY_LIMIT_MB`.
 *
 * The follower never type-checks: a type error that still evaluates goes
 * live, as it does at a cold boot under `tsx`.
 */

import { execFile } from 'child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { AppApi, type FollowStatus, type MergeLine } from '../mud/api/app';
import { GitApi, type FollowedMerge } from '../mud/api/git';
import { HotReloadApi } from '../mud/api/hot-reload';
import { HelpApi } from '../mud/api/help';
import { ExecutionContextApi } from '../mud/api/execution-context';
import { StuffApi } from '../mud/api/stuff';
import { PackApi, type PackConflict } from '../mud/api/pack';
import { SubscriptionApi } from '../mud/api/subscription';
import { AppSettingKeys } from '../mud/lib/config/AppSettings';
import { PackTrees } from '../mud/lib/pack/PackLayout';
import { BuildVersion } from '../mud/lib/update/BuildVersion';
import { ImportGraph, type SourceLayout } from '../mud/lib/update/ImportGraph';
import { DEPLOY_NEEDS, DeployNeed, type DeployNeedWord, type DeployRaise } from '../mud/lib/update/DeployNeed';
import UpdateEvent from '../mud/lib/update/UpdateEvent';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';

/** The repository's root: `…/packages/server/src/backend/` is four levels down. */
const REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url)).replace(/\/$/, '');

/** The box looks for new merges every five minutes (the requirements' default). */
const DEFAULT_INTERVAL_S = 300;

const MB = 1024 * 1024;

/**
 * Where CI's client bundles are: the project's generic package
 * registry, one package `client` per commit, read anonymously.
 * `SAXONBERG_CLIENT_BUNDLES` overrides it — a `file://` root for the drive.
 */
const DEFAULT_BUNDLES = 'https://gitlab.com/api/v4/projects/panterasbox%2Fsaxonberg/packages/generic/client';

/** The bundle's file name under its commit (`.gitlab-ci.yml`'s `build-client`, `prepare.sh`). */
const BUNDLE_FILE = 'client-dist.tgz';

/**
 * ⭐ Where CI's reference is (cms W3): the generic package
 * `reference`, one version per build (`<date>-<sha>`, CI's
 * `build-reference`), read anonymously; the newest is the one the box
 * serves. `SAXONBERG_REFERENCE_PACKAGES` overrides it — a `file://` root
 * whose newest-named folder is the newest, for a drive and a test.
 */
const DEFAULT_REFERENCE = 'https://gitlab.com/api/v4/projects/panterasbox%2Fsaxonberg/packages/generic/reference';

/** The reference package's file under its version (`.gitlab-ci.yml`'s `build-reference`, `prepare.sh` step 6). */
const REFERENCE_FILE = 'reference.tgz';

/**
 * The files the reference package carries, unpacked over the ones the game
 * reads (`docs/api/`, beside where the help catalogue reads them):
 * the projection, the Studio's field schema, and the stamp naming its version.
 */
const REFERENCE_MEMBERS = ['author-surface.json', 'authorable-fields.json', 'reference.json'] as const;

const run = promisify(execFile);

/** The kernel's and every pack's source, as the import graph reads it. */
export interface SourceScan {
  /** Absolute path → text, for every `.ts`/`.js`/`.mjs` (tests excluded). */
  sources: Map<string, string>;
  layout: SourceLayout;
  repoRoot: string;
}

/** A row of a pack, as a sync's conflict names it. */
interface RowAt {
  pack: string;
  path: string;
}

/** What one applied merge's syncs held, and the deletes they left waiting on what is kept. */
interface ContentNote {
  merge: MergeLine;
  held: RowAt[];
  keeping: RowAt[];
}

/** The conflicts that are a row somebody edited live, held against the pack. */
const EDITED_LIVE: ReadonlySet<PackConflict['reason']> = new Set<PackConflict['reason']>([
  'both-changed',
  'deleted-vs-edited',
  'wiki-cas',
]);

/** The follower's picture of what waits, rebuilt at every look. */
interface Waiting {
  failed: MergeLine | null;
  held: { merge: MergeLine; file: string } | null;
  client: MergeLine | null;
  needsReboot: FollowStatus['needsReboot'];
  behind: FollowStatus['behind'];
}

export class MasterFollower {
  private static instance: MasterFollower;

  /** The ref followed, or null — the box follows nothing. */
  private ref: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private looking = false;
  /** The heap after the first look (the cold boot settled), bytes; null before it. */
  private baselineHeap: number | null = null;
  /** Has the first look read what the last reboot applied? */
  private readSince = false;
  private refusal: string | null = null;
  private appliedAtReboot: MergeLine[] = [];
  /** The merges applied in place since this process booted, in order. */
  private live: FollowStatus['live'] = [];
  private waiting: Waiting = { failed: null, held: null, client: null, needsReboot: null, behind: null };
  /** A merge failed to load: the ref's commit at that look — the follower waits for it to move. */
  private stoppedAt: string | null = null;
  /** `<sha>:<outcome>` already on the ledger this process — a waiting merge is written once. */
  private readonly recorded = new Set<string>();
  /** What each applied content merge's syncs held or left waiting — read again at `status`. */
  private contentNotes: ContentNote[] = [];
  /**
   * Merges waiting for their client bundle, and when a look first found it
   * missing (ms) — logged once each, and named in \`update\` only once
   * {@link DeployNeed.BUNDLE_PATIENCE_MIN} has passed.
   */
  private readonly bundleAwaited = new Map<string, number>();
  /** The look in flight, if any — what the stop waits out before its save. */
  private inFlight: Promise<void> | null = null;
  /** Stopped (the world reached zero, or the checkout could not be rewound): no further look starts. */
  private stopped = false;
  /** A reference version that could not be had, so the next look does not log it again. */
  private referenceRefused: string | null = null;

  private constructor() {}

  public static get(): MasterFollower {
    if (!MasterFollower.instance) MasterFollower.instance = new MasterFollower();
    return MasterFollower.instance;
  }

  /**
   * ⭐ Read the running build and record it as `AppApi`'s version: the
   * checkout's `HEAD`, else the image's stamp, else the null build. `.N` is
   * the `boot` rows of the build's week written before this process started
   * (the boots in the week, less this one; a crash boot counts).
   *
   * Must run directly under a system root named `boot` or `update`
   * (`ExecutionContextApi.runRoot`, acting as that system) — `GitApi.head` and
   * `AppApi.recordVersion` admit nothing else.
   */
  public async build(): Promise<BuildVersion> {
    const head = (await GitApi.head()) ?? MasterFollower.imageStamp();
    const phase = AppApi.setting(AppSettingKeys.versionPhase);
    const client = MasterFollower.servedClient();
    const bare = new BuildVersion(head ? { ...head, phase, restartsThisWeek: 0, ...(client ? { client } : {}) } : null);
    let version = bare;
    if (bare.isKnown()) {
      const earlier = await UpdateEvent.find<UpdateEvent>({
        kind: 'boot',
        version: { $regex: `^${bare.weekName().replace('.', '\\.')}\\+` },
        at: { $lt: MasterFollower.processStartedAt() },
      });
      version = new BuildVersion({
        sha: bare.sha,
        at: bare.at,
        phase,
        restartsThisWeek: earlier.length,
        ...(client ? { client } : {}),
      });
    }
    AppApi.recordVersion(version);
    return version;
  }

  /**
   * ⭐ Arm following: inert unless `SAXONBERG_FOLLOW` names a ref. The
   * look runs every five minutes (`SAXONBERG_FOLLOW_INTERVAL_S` overrides
   * it for a drive), each under a root of its own acting as the system
   * `update` — the only root `GitApi`'s moving reads, `HotReloadApi.reloadSet`
   * and `AppApi.recordVersion` admit.
   */
  public boot(): void {
    const ref = (process.env.SAXONBERG_FOLLOW ?? '').trim();
    if (!ref || this.ref !== null) return;
    this.ref = ref;
    const seconds = Number(process.env.SAXONBERG_FOLLOW_INTERVAL_S ?? DEFAULT_INTERVAL_S);
    const intervalMs = Math.max(1, Number.isFinite(seconds) ? seconds : DEFAULT_INTERVAL_S) * 1000;
    const next = (): void => {
      if (this.stopped) return;
      this.timer = setTimeout(() => {
        void ExecutionContextApi.runRoot(null, 'system:update', () => this.look(), { acting: { system: 'update' } })
          .catch((err: unknown) => console.error('MasterFollower: a look failed:', err))
          .finally(next);
      }, intervalMs);
      this.timer.unref();
    };
    next();
    console.info(`MasterFollower: following ${ref} — a look every ${Math.round(intervalMs / 1000)} s`);
  }

  /**
   * ⭐ Stop following — the world's zero (`Backend.requestStop`): no look
   * starts again, a look in flight finishes the merge it is on and goes no
   * further, and the answer settles once it has — so its `apply` row is on
   * the ledger before the stop's save and `stop` row, never after.
   */
  public stop(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    return this.inFlight ?? Promise.resolve();
  }

  /**
   * What the follower knows, as the Prime Minister reads it in `update`.
   * The content lines are read again from the packs' records each time: a
   * row resolved since (`pack resolve`, a sync that found nobody keeping
   * it any more) drops out of them.
   */
  public async status(): Promise<FollowStatus> {
    if (this.ref === null) {
      return {
        ref: null,
        refusal: 'it is not set to follow one',
        appliedAtReboot: [],
        live: [],
        failed: null,
        held: null,
        client: null,
        needsReboot: null,
        behind: null,
        content: [],
        keeping: [],
      };
    }
    const { content, keeping } = await this.contentLines();
    return {
      ref: this.ref,
      refusal: this.refusal,
      appliedAtReboot: [...this.appliedAtReboot],
      live: [...this.live],
      ...this.waiting,
      content,
      keeping,
    };
  }

  /** The notes as they stand now: each held row still held, each waiting delete still waiting. */
  private async contentLines(): Promise<Pick<FollowStatus, 'content' | 'keeping'>> {
    const open = new Map<string, Map<string, PackConflict>>();
    const conflictsOf = async (pack: string): Promise<Map<string, PackConflict>> => {
      let byPath = open.get(pack);
      if (byPath === undefined) {
        const [report] = await PackApi.status(pack);
        byPath = new Map((report?.record?.conflicts ?? []).map((c) => [c.path, c]));
        open.set(pack, byPath);
      }
      return byPath;
    };
    const content: FollowStatus['content'] = [];
    const keeping: FollowStatus['keeping'] = [];
    for (const note of this.contentNotes) {
      const held: RowAt[] = [];
      for (const r of note.held) {
        const c = (await conflictsOf(r.pack)).get(r.path);
        if (c !== undefined && EDITED_LIVE.has(c.reason)) held.push(r);
      }
      if (held.length > 0) {
        content.push({ merge: note.merge, held: held.length, packs: [...new Set(held.map((r) => r.pack))] });
      }
      const rows: string[] = [];
      let kept = 0;
      for (const r of note.keeping) {
        const c = (await conflictsOf(r.pack)).get(r.path);
        if (c === undefined || c.reason !== 'deleted-vs-kept') continue;
        rows.push(r.path);
        kept += c.kept ?? 0;
      }
      if (rows.length > 0) keeping.push({ merge: note.merge, rows, kept });
    }
    return { content, keeping };
  }

  /**
   * ⭐ The kernel's `src/` and every capability pack's `source/`, read from disk
   * now — what `ImportGraph` is built from (tests and declarations left
   * out). The testharness's `reload-set` reads the same scan.
   */
  public scanSources(): SourceScan {
    const serverSrc = join(REPO_ROOT, 'packages', 'server', 'src');
    const sources = new Map<string, string>();
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        if (name === '__tests__' || name === 'node_modules') continue;
        const at = join(dir, name);
        if (statSync(at).isDirectory()) walk(at);
        else if (/\.(ts|js|mjs)$/.test(name) && !name.endsWith('.d.ts') && !name.includes('.test.')) {
          sources.set(at, readFileSync(at, 'utf8'));
        }
      }
    };
    walk(serverSrc);
    const packages = new Map<string, string>();
    const contentDir = join(REPO_ROOT, 'packages', 'content');
    for (const pack of readdirSync(contentDir)) {
      const dir = join(contentDir, pack);
      const source = join(dir, PackTrees.source);
      if (!existsSync(source)) continue; // a pack with no code of its own
      walk(source);
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name?: string };
      if (manifest.name) packages.set(manifest.name, dir);
    }
    return { sources, layout: { mudRoot: join(serverSrc, 'mud'), packages }, repoRoot: REPO_ROOT };
  }

  /* ─────────────────────────────── the look ─────────────────────────────── */

  /** One look: runs directly under the `update` root {@link boot} plants. */
  private async look(): Promise<void> {
    if (this.looking || this.stopped || this.ref === null || !AppApi.isWorldOpen()) return;
    this.looking = true;
    const once = this.lookOnce(this.ref);
    this.inFlight = once.then(
      () => undefined,
      () => undefined,
    );
    try {
      await once;
      // ⭐ The reference rides beside the merges, never in front of them:
      // asked once per look, after the merges, and a reference that cannot
      // be had holds nothing.
      if (!this.stopped) await this.followReference();
    } finally {
      this.looking = false;
      this.inFlight = null;
    }
  }

  /* ───────────────────────────── the reference ───────────────────────────── */

  /** Where the game reads the reference (`HelpCatalogue`, `StudioLogic`'s field schema). */
  private static referenceDir(): string {
    return join(REPO_ROOT, 'packages', 'server', 'docs', 'api');
  }

  /** Move `from` over `to` — a rename, or a copy across filesystems (the work dir is the system's tmp). */
  private static renameOver(from: string, to: string): void {
    try {
      renameSync(from, to);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
      cpSync(from, to);
    }
  }

  /** The reference package root, or null when this server serves no built artifacts (no `CLIENT_DIST`). */
  private static referenceRoot(): string | null {
    if (MasterFollower.clientDist() === null) return null;
    return ((process.env.SAXONBERG_REFERENCE_PACKAGES ?? '').trim() || DEFAULT_REFERENCE).replace(/\/$/, '');
  }

  /** The version of the reference on disk (its `reference.json`), or empty. */
  private static servedReference(): string {
    const file = join(MasterFollower.referenceDir(), 'reference.json');
    if (!existsSync(file)) return '';
    try {
      const key = (JSON.parse(readFileSync(file, 'utf8')) as { key?: unknown }).key;
      return typeof key === 'string' ? key : '';
    } catch (err) {
      console.error(`MasterFollower: ${file} does not read:`, err);
      return '';
    }
  }

  /**
   * ⭐ The newest reference CI has published, or null when none can be
   * read: the registry's newest `reference` version (its package list,
   * newest first), or — for a `file://` root — the greatest folder name.
   */
  private static async latestReference(root: string): Promise<string | null> {
    if (root.startsWith('file:')) {
      const dir = fileURLToPath(root);
      if (!existsSync(dir)) return null;
      const names = readdirSync(dir).filter((n) => existsSync(join(dir, n, REFERENCE_FILE))).sort();
      return names.at(-1) ?? null;
    }
    const m = /^(.*\/projects\/[^/]+)\/packages\/generic\/([^/]+)$/.exec(root);
    if (!m) {
      console.error(`MasterFollower: ${root} is not a generic package address; the reference is not followed`);
      return null;
    }
    const list = `${m[1]}/packages?package_type=generic&package_name=${m[2]}&order_by=created_at&sort=desc&per_page=1`;
    const res = await fetch(list, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return null;
    const [newest] = (await res.json()) as { version?: unknown }[];
    return typeof newest?.version === 'string' && /^[\w.+-]+$/.test(newest.version) ? newest.version : null;
  }

  /**
   * ⭐ Follow CI's reference (cms W3): when CI has published a
   * newer one than the box reads, fetch it, check it as the client bundle
   * is checked (every member a plain file at a path that stays inside),
   * confirm its stamp names the version asked for, put its files where the
   * game reads them, and have help re-read it. At most one fetch a look;
   * one that fails is logged once and tried again at the next look. A box
   * that serves no client (a local or wire world) follows nothing.
   *
   * Runs under the look's `update` root — `HelpApi.reproject`'s gate.
   */
  private async followReference(): Promise<void> {
    const root = MasterFollower.referenceRoot();
    if (root === null) return;
    let key: string | null;
    try {
      key = await MasterFollower.latestReference(root);
    } catch (err) {
      console.error(`MasterFollower: the newest reference could not be read from ${root}:`, err);
      return;
    }
    if (key === null || key === MasterFollower.servedReference()) return;
    const url = `${root}/${key}/${REFERENCE_FILE}`;
    const dir = MasterFollower.referenceDir();
    const work = mkdtempSync(join(tmpdir(), 'saxonberg-reference-'));
    try {
      let tgz = join(work, REFERENCE_FILE);
      if (url.startsWith('file:')) {
        tgz = fileURLToPath(url);
      } else {
        const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
      }
      const refused = await MasterFollower.unsafeMember(tgz);
      if (refused !== null) throw new Error(`refused — ${refused}`);
      const unpacked = join(work, 'unpacked');
      mkdirSync(unpacked);
      await run('tar', ['-xzf', tgz, '-C', unpacked, '--no-same-owner', '--no-same-permissions']);
      const stamp = JSON.parse(readFileSync(join(unpacked, 'reference.json'), 'utf8')) as { key?: unknown };
      if (stamp.key !== key) throw new Error(`its reference.json names ${String(stamp.key)}, not ${key}`);
      if (!existsSync(join(unpacked, 'author-surface.json'))) throw new Error('it holds no author-surface.json');
      mkdirSync(dir, { recursive: true });
      // The stamp last: a box stopped half-way reads as the old version and fetches again.
      for (const name of REFERENCE_MEMBERS) {
        if (name === 'reference.json' || !existsSync(join(unpacked, name))) continue;
        MasterFollower.renameOver(join(unpacked, name), join(dir, name));
      }
      MasterFollower.renameOver(join(unpacked, 'reference.json'), join(dir, 'reference.json'));
      this.referenceRefused = null;
      await HelpApi.reproject();
      console.info(`MasterFollower: the reference ${key} is served`);
    } catch (err) {
      if (this.referenceRefused !== key) {
        this.referenceRefused = key;
        console.error(`MasterFollower: the reference ${key} could not be had (${url}); the one served stays:`, err);
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }

  private async lookOnce(ref: string): Promise<void> {
    const since = this.readSince ? undefined : await MasterFollower.lastRunningSha();
    const read = await GitApi.upstream(ref, since ? { since } : undefined);
    if (!this.readSince && read.refusal === null) {
      this.appliedAtReboot = read.since.map(MasterFollower.line);
      this.readSince = true;
    }
    this.refusal = read.refusal;
    if (read.refusal !== null) return;
    if (this.baselineHeap === null) this.baselineHeap = process.memoryUsage().heapUsed;

    // A failed merge holds the follower until the ref moves.
    if (this.stoppedAt !== null && this.stoppedAt === read.target) return;
    this.stoppedAt = null;
    const waiting: Waiting = { failed: null, held: null, client: null, needsReboot: null, behind: null };
    this.waiting = waiting;
    if (read.ahead.length === 0) return;

    const scan = this.scanSources();
    let sources = scan.sources;
    let head = read.head;
    let blocker: MergeLine | null = null;
    for (const merge of read.ahead) {
      // The world reached zero: the merge applied last stands, and nothing more is applied.
      if (this.stopped) break;
      const line = MasterFollower.line(merge);
      if (blocker !== null) {
        waiting.behind ??= { blocker, merges: [] };
        waiting.behind.merges.push(line);
        continue;
      }
      const tree = MasterFollower.overlay(sources, merge, scan.repoRoot);
      const graph = new ImportGraph(tree, scan.layout);
      const heldMb = (process.memoryUsage().heapUsed - (this.baselineHeap ?? 0)) / MB;
      const need = new DeployNeed(merge.files, graph, {
        repoRoot: scan.repoRoot,
        raises: MasterFollower.raisesOf(merge),
        heldMb,
      });

      if (!need.appliesLive()) {
        waiting.needsReboot = {
          ...line,
          cause: need.cause ?? 'table',
          tableKind: need.tableKind,
          why: need.why,
          reaches: need.reaches,
        };
        blocker = line;
        await this.recordOnce(merge, 'waiting', need, {
          ...(need.cause === 'size' ? { reaches: need.reaches } : {}),
        });
        continue;
      }
      // A live edit: the path itself, or an untracked directory holding it —
      // in what the merge changes, or in any file its reload set would
      // re-evaluate (a dependent edited live would go live under `update`).
      const isDirty = (path: string): boolean =>
        read.dirty.some((d) => d === path || (d.endsWith('/') && path.startsWith(d)));
      const prefix = `${scan.repoRoot}/`;
      const dirty =
        merge.files.map((f) => f.path).find(isDirty) ??
        need.reloadSet.map((f) => (f.startsWith(prefix) ? f.slice(prefix.length) : f)).find(isDirty);
      if (dirty) {
        waiting.held = { merge: line, file: dirty };
        blocker = line;
        await this.recordOnce(merge, 'held', need, { held: dirty });
        continue;
      }

      // The client's bundle: fetched BEFORE the advance, so a merge
      // whose bundle CI has not published yet stops here, and the next look
      // tries again — the merges behind it go with it then.
      // It waits like any other merge that cannot apply yet: the PM's status
      // names it, and every merge behind it waits behind it.
      const bundle = need.client ? await MasterFollower.stageBundle(merge.sha) : 'none';
      if (bundle === 'missing') {
        const since = this.bundleAwaited.get(merge.sha) ?? Date.now();
        if (!this.bundleAwaited.has(merge.sha)) {
          this.bundleAwaited.set(merge.sha, since);
          console.info(`MasterFollower: ${MasterFollower.words(line)} waits for its client bundle; the next look tries again`);
        }
        // CI is still building it, most likely: only a bundle missing past
        // the patience reads as a failed build.
        if (Date.now() - since >= DeployNeed.BUNDLE_PATIENCE_MIN * 60_000) waiting.client = line;
        blocker = line;
        continue;
      }

      // ── apply ──
      await GitApi.advanceTo(merge.sha);
      let reloaded = 0;
      try {
        if (need.reloadSet.length > 0) {
          const report = await HotReloadApi.reloadSet(need.reloadSet);
          reloaded = report.reloaded.length;
        }
      } catch (err) {
        // The registry is untouched (all or nothing): the old code still runs.
        if (bundle === 'staged') MasterFollower.dropStagedBundle();
        let error = err instanceof Error ? err.message : String(err);
        console.error(`MasterFollower: ${MasterFollower.words(line)} failed to load; the old code is still running:`, err);
        waiting.failed = line;
        blocker = line;
        this.stoppedAt = read.target;
        try {
          await GitApi.rewindTo(head);
        } catch (rewind) {
          // ⚠ The worst state the box can be in: the checkout holds the new
          // code and memory the old. No further look may reload against a
          // disk that is not what runs; the follower stops until a reboot.
          const why = rewind instanceof Error ? rewind.message : String(rewind);
          console.error(
            `MasterFollower: the checkout could not be rewound to ${head.slice(0, 7)} after ${MasterFollower.words(line)} failed — ` +
              'the disk and the running code now disagree; following stops until a reboot:',
            rewind,
          );
          error = `${error}; the rewind failed too: ${why}`;
          this.stopped = true;
        }
        await this.recordOnce(merge, 'failed', need, { error: error.slice(0, 500) });
        continue;
      }
      const after = await this.afterReload(need);
      if (bundle === 'staged') MasterFollower.swapBundle();
      head = merge.sha;
      sources = tree;
      await this.build();
      SubscriptionApi.poke(SUBSCRIPTION_SOURCES.build, null);
      this.live.push({ ...line, need: need.need, reloaded });
      if (after.held.length + after.keeping.length > 0) {
        this.contentNotes.push({ merge: line, held: after.held, keeping: after.keeping.map(({ pack, path }) => ({ pack, path })) });
      }
      const kept = after.keeping.reduce((n, r) => n + r.kept, 0);
      await this.recordOnce(merge, 'applied', need, {
        reloaded,
        ...(after.held.length > 0 ? { held: after.held.map((r) => `${r.pack}:${r.path}`).join(', ').slice(0, 500) } : {}),
        ...(kept > 0 ? { kept } : {}),
        ...(after.error ? { error: after.error } : {}),
      });
      console.info(
        `MasterFollower: ${MasterFollower.words(line)} is live (${need.need}` +
          `${reloaded > 0 ? `, ${reloaded} file(s) reloaded` : ''}${need.packs.length ? `, ${need.packs.join(', ')} synced` : ''})`,
      );
    }
  }

  /**
   * The steps after the reload: re-find each logic singleton of the set
   * (destruct it; its Api makes the next one from the new class), reload
   * the hook manifest once if a hook is in it, and sync every pack whose
   * rows the merge changed — and only those. A failure here is named on the
   * row; the code is already live.
   *
   * ⭐ Each sync's own word on what it would not do: the rows it held
   * because somebody edited them live (a conflict the sync opened), and the
   * rows whose delete waits on what somebody keeps — read off the
   * pack's record before and after, so a conflict already open is not this
   * merge's.
   */
  private async afterReload(need: DeployNeed): Promise<{ error: string | null; held: RowAt[]; keeping: (RowAt & { kept: number })[] }> {
    const problems: string[] = [];
    for (const file of need.reloadSet) {
      const logic = /\/mud\/platform\/idea\/api\/([A-Za-z]+)Logic\.ts$/.exec(file);
      if (!logic) continue;
      const feature = logic[1]!.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
      const resident = StuffApi.findByTemplatePath(`/platform/idea/api/${feature}`);
      if (resident) StuffApi.destruct(resident);
    }
    if (need.reloadSet.some((f) => /\/mud\/platform\/idea\/hooks\//.test(f))) {
      await HotReloadApi.reloadHookManifest();
    }
    const held: RowAt[] = [];
    const keeping: (RowAt & { kept: number })[] = [];
    const openOf = async (pack: string): Promise<PackConflict[]> =>
      (await PackApi.status(pack))[0]?.record?.conflicts ?? [];
    for (const pack of need.packs) {
      try {
        const before = new Set((await openOf(pack)).map((c) => `${c.path}\u0000${c.reason}`));
        await PackApi.sync(pack);
        for (const c of await openOf(pack)) {
          if (before.has(`${c.path}\u0000${c.reason}`)) continue;
          if (EDITED_LIVE.has(c.reason)) held.push({ pack, path: c.path });
          else if (c.reason === 'deleted-vs-kept') keeping.push({ pack, path: c.path, kept: c.kept ?? 0 });
        }
      } catch (err) {
        problems.push(`${pack}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return { error: problems.length > 0 ? problems.join('; ').slice(0, 500) : null, held, keeping };
  }

  /** Append an `apply` row once per merge and outcome in this process. */
  private async recordOnce(
    merge: FollowedMerge,
    outcome: 'applied' | 'waiting' | 'held' | 'failed',
    need: DeployNeed,
    extra: { reloaded?: number; reaches?: number; held?: string; kept?: number; error?: string },
  ): Promise<void> {
    const key = `${merge.sha}:${outcome}`;
    if (this.recorded.has(key)) return;
    this.recorded.add(key);
    const version = AppApi.version();
    await new UpdateEvent()
      .fill({
        kind: 'apply',
        at: Date.now(),
        sha: version.sha,
        version: version.stamp(),
        ...(merge.iid !== null ? { iid: merge.iid } : {}),
        title: merge.title,
        need: need.need,
        ...(need.cause !== null ? { cause: need.tableKind ? `table:${need.tableKind}` : need.cause } : {}),
        outcome,
        ...extra,
      })
      .save();
  }

  /** The merge's tree, as text: `HEAD`'s scan with the merge's changed source in place. */
  private static overlay(base: Map<string, string>, merge: FollowedMerge, repoRoot: string): Map<string, string> {
    const tree = new Map(base);
    for (const f of merge.files) {
      const abs = `${repoRoot}/${f.path}`;
      if (f.status === 'D') tree.delete(abs);
      else if (merge.texts[f.path] !== undefined && !f.path.startsWith('deploy/')) tree.set(abs, merge.texts[f.path]!);
    }
    return tree;
  }

  /**
   * The raises a merge's `deploy/needs/*.yaml` state. A file that does
   * not read as `need:` + `why:` raises to restart and says so — a raise
   * can only fail upward.
   */
  private static raisesOf(merge: FollowedMerge): DeployRaise[] {
    const out: DeployRaise[] = [];
    for (const f of merge.files) {
      if (!/^deploy\/needs\/[^/]+\.ya?ml$/.test(f.path) || f.status === 'D') continue;
      let data: { need?: unknown; why?: unknown } = {};
      try {
        data = (parseYaml(merge.texts[f.path] ?? '') ?? {}) as typeof data;
      } catch {
        data = {};
      }
      const need = typeof data.need === 'string' ? data.need.trim() : '';
      const why = typeof data.why === 'string' ? data.why.trim() : '';
      if ((DEPLOY_NEEDS as readonly string[]).includes(need) && why) {
        out.push({ need: need as DeployNeedWord, why });
      } else {
        out.push({ need: 'restart', why: `${f.path} does not say what it needs` });
      }
    }
    return out;
  }

  /** The sha the process before this one was running: the newest ledger row before this boot. */
  private static async lastRunningSha(): Promise<string | undefined> {
    const before = await UpdateEvent.find<UpdateEvent>(
      { at: { $lt: MasterFollower.processStartedAt() } },
      { sort: { at: -1 }, limit: 1 },
    );
    const sha = before[0]?.sha;
    return sha ? sha : undefined;
  }

  private static line(merge: FollowedMerge): MergeLine {
    return { sha: merge.sha, iid: merge.iid, title: merge.title };
  }

  /** *!893 lamps*, for the log. */
  private static words(line: MergeLine): string {
    return line.iid !== null ? `!${line.iid} ${line.title}`.trim() : `${line.sha.slice(0, 7)} ${line.title}`.trim();
  }

  /* ───────────────────────────── the client ───────────────────────────── */

  /** The served client bundle's directory (`CLIENT_DIST`), or null when this server serves none. */
  private static clientDist(): string | null {
    const dist = (process.env.CLIENT_DIST ?? '').trim().replace(/\/$/, '');
    return dist && existsSync(dist) ? dist : null;
  }

  /** A bundle's own stamp (`build.json`'s `sha`), or empty when it has none. */
  private static bundleSha(dir: string): string {
    const file = join(dir, 'build.json');
    if (!existsSync(file)) return '';
    try {
      const sha = (JSON.parse(readFileSync(file, 'utf8')) as { sha?: unknown }).sha;
      return typeof sha === 'string' ? sha.trim() : '';
    } catch (err) {
      console.error(`MasterFollower: ${file} does not read:`, err);
      return '';
    }
  }

  /** ⭐ The client bundle the box serves now, or empty — what `BuildSource` carries as `client`. */
  private static servedClient(): string {
    const dist = MasterFollower.clientDist();
    return dist === null ? '' : MasterFollower.bundleSha(dist);
  }

  /**
   * Fetch CI's bundle for `sha` and unpack it beside the served one
   * (`<dist>.incoming`), verified by its own `build.json`. `none` when this
   * server serves no client; `missing` when the bundle cannot be had yet
   * (not published, unreachable, or not the commit it claims).
   */
  private static async stageBundle(sha: string): Promise<'none' | 'staged' | 'missing'> {
    const dist = MasterFollower.clientDist();
    if (dist === null) return 'none';
    const root = ((process.env.SAXONBERG_CLIENT_BUNDLES ?? '').trim() || DEFAULT_BUNDLES).replace(/\/$/, '');
    const url = `${root}/${sha}/${BUNDLE_FILE}`;
    const incoming = `${dist}.incoming`;
    const work = mkdtempSync(join(tmpdir(), 'saxonberg-bundle-'));
    try {
      let tgz = join(work, BUNDLE_FILE);
      if (url.startsWith('file:')) {
        tgz = fileURLToPath(url);
        if (!existsSync(tgz)) return 'missing';
      } else {
        const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
        if (!res.ok) return 'missing';
        writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
      }
      const refused = await MasterFollower.unsafeMember(tgz);
      if (refused !== null) {
        console.error(`MasterFollower: the bundle at ${url} is refused — ${refused}`);
        return 'missing';
      }
      rmSync(incoming, { recursive: true, force: true });
      mkdirSync(incoming, { recursive: true });
      await run('tar', ['-xzf', tgz, '-C', incoming, '--no-same-owner', '--no-same-permissions']);
      const stamped = MasterFollower.bundleSha(incoming);
      if (stamped !== sha || !existsSync(join(incoming, 'index.html'))) {
        console.error(`MasterFollower: the bundle at ${url} is not ${sha.slice(0, 7)}'s (its build.json says ${stamped || 'nothing'})`);
        rmSync(incoming, { recursive: true, force: true });
        return 'missing';
      }
      return 'staged';
    } catch (err) {
      console.error(`MasterFollower: the client bundle at ${url} could not be fetched:`, err);
      rmSync(incoming, { recursive: true, force: true });
      return 'missing';
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }

  /**
   * ⭐ Why a bundle may not be unpacked, or null when it may: every member
   * must be a plain file or a directory, at a relative path that never
   * climbs out (`..`) — a link, a device or an absolute path could write
   * outside the bundle's directory or point the served client anywhere.
   * Read from the archive's own listing, BEFORE anything is extracted.
   */
  private static async unsafeMember(tgz: string): Promise<string | null> {
    const { stdout: names } = await run('tar', ['-tzf', tgz], { maxBuffer: 64 * MB });
    for (const name of names.split('\n')) {
      if (name === '') continue;
      if (name.startsWith('/')) return `an absolute path (${name})`;
      if (name.split('/').includes('..')) return `a path that climbs out (${name})`;
    }
    const { stdout: listing } = await run('tar', ['-tvzf', tgz], { maxBuffer: 64 * MB });
    for (const row of listing.split('\n')) {
      if (row === '') continue;
      const type = row.charAt(0);
      if (type !== '-' && type !== 'd') return `a member that is not a file or a directory (${row.trim()})`;
    }
    return null;
  }

  /**
   * ⭐ Swap the staged bundle in: `dist` → `dist.previous`, `dist.incoming`
   * → `dist`. The static server reads per request, so it serves the new
   * client at once. The previous bundle's hashed assets are carried over
   * (never overwriting), so a page still open on the old client can load
   * the chunks it has not loaded yet until its player refreshes.
   */
  private static swapBundle(): void {
    const dist = MasterFollower.clientDist();
    if (dist === null) return;
    const previous = `${dist}.previous`;
    rmSync(previous, { recursive: true, force: true });
    renameSync(dist, previous);
    renameSync(`${dist}.incoming`, dist);
    const oldAssets = join(previous, 'assets');
    const newAssets = join(dist, 'assets');
    // Never through a link: a copy follows it wherever it points.
    const linked = (p: string): boolean => existsSync(p) && lstatSync(p).isSymbolicLink();
    if (linked(oldAssets) || linked(newAssets)) {
      console.error(`MasterFollower: an assets directory is a link; the previous client's chunks are not carried over`);
    } else if (existsSync(oldAssets)) {
      cpSync(oldAssets, newAssets, { recursive: true, force: false });
    }
    console.info(`MasterFollower: serving client ${MasterFollower.bundleSha(dist).slice(0, 7)} (the previous at ${previous})`);
  }

  /** A merge that staged a bundle failed to load: the bundle goes with it. */
  private static dropStagedBundle(): void {
    const dist = MasterFollower.clientDist();
    if (dist !== null) rmSync(`${dist}.incoming`, { recursive: true, force: true });
  }

  /** The Docker image's stamp (no checkout there), or null. */
  private static imageStamp(): { sha: string; at: string } | null {
    const sha = (process.env.SAXONBERG_BUILD_SHA ?? '').trim();
    const at = (process.env.SAXONBERG_BUILD_AT ?? '').trim();
    return sha && at && !Number.isNaN(Date.parse(at)) ? { sha, at } : null;
  }

  /** When this process started (ms since the epoch) — every boot row before it is an earlier boot. */
  private static processStartedAt(): number {
    return Math.floor(performance.timeOrigin);
  }
}
