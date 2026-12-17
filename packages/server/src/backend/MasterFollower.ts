/**
 * MasterFollower — the box following master (live-ops S4, D1, D5, D7).
 *
 * The integration with the outside ends here (P27): git's remote on one
 * side, the mudlib's classified merges on the other. Two jobs:
 *
 *   - **the build read** — {@link build}: which commit is running, in words
 *     (D3). The version is read from the checkout, never stamped: `HEAD`'s
 *     sha and committer date through `GitApi.head()`. With no checkout (the
 *     Docker image) it reads the image's stamp, `SAXONBERG_BUILD_SHA` /
 *     `SAXONBERG_BUILD_AT`; with neither, the null build — every surface
 *     omits the line rather than make one up.
 *   - ⭐ **following** — {@link boot} arms a look every five minutes, inert
 *     unless `SAXONBERG_FOLLOW` names a ref (`origin/master` on the box; a
 *     local ref is read as it stands, which is how the drive stages merges).
 *     Each look (D5): fetch, read the first-parent merges ahead of `HEAD`,
 *     and for each IN ORDER — classify it (`DeployNeed`, over an
 *     `ImportGraph` of the merge's own tree); if it needs a reboot, stop: it
 *     waits, and every merge behind it waits behind it (ruling 7); if a file
 *     it changes has a live edit on the box, stop: it is held; else advance
 *     the checkout to it and apply it (D7) — reload its set all or nothing,
 *     re-find its logic singletons and hooks, sync the packs whose rows it
 *     changed, re-read the version — and append an `apply` row. A reload
 *     that throws leaves the old code running: the checkout is rewound
 *     (`reset --keep`), the row says `failed`, and the follower looks no
 *     further until the ref moves or the world reboots. Disk and memory
 *     agree at every step, which is what makes the next reload honest.
 *
 * ⭐ Memory (ruling 10): the heap held since the first look after a cold
 * boot is handed to the classifier, which holds every reloading merge for a
 * reboot past `DeployNeed.MEMORY_LIMIT_MB`.
 *
 * The follower never type-checks: a type error that still evaluates goes
 * live, as it does at a cold boot under `tsx` (D7).
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { AppApi, type FollowStatus, type MergeLine } from '../mud/api/app';
import { GitApi, type FollowedMerge } from '../mud/api/git';
import { HotReloadApi } from '../mud/api/hot-reload';
import { ExecutionContextApi } from '../mud/api/execution-context';
import { StuffApi } from '../mud/api/stuff';
import { PackApi, type PackConflict } from '../mud/api/pack';
import { SubscriptionApi } from '../mud/api/subscription';
import { AppSettingKeys } from '../mud/lib/config/AppSettings';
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
  private waiting: Waiting = { failed: null, held: null, needsReboot: null, behind: null };
  /** A merge failed to load: the ref's commit at that look — the follower waits for it to move. */
  private stoppedAt: string | null = null;
  /** `<sha>:<outcome>` already on the ledger this process — a waiting merge is written once. */
  private readonly recorded = new Set<string>();
  /** What each applied content merge's syncs held or left waiting (W7) — read again at `status`. */
  private contentNotes: ContentNote[] = [];

  private constructor() {}

  public static get(): MasterFollower {
    if (!MasterFollower.instance) MasterFollower.instance = new MasterFollower();
    return MasterFollower.instance;
  }

  /**
   * ⭐ Read the running build and record it as `AppApi`'s version: the
   * checkout's `HEAD`, else the image's stamp, else the null build. `.N` is
   * the `boot` rows of the build's week written before this process started
   * (D18 — the boots in the week, less this one; a crash boot counts).
   *
   * Must run directly under a system root named `boot` or `update`
   * (`ExecutionContextApi.runRoot`, acting as that system) — `GitApi.head` and
   * `AppApi.recordVersion` admit nothing else.
   */
  public async build(): Promise<BuildVersion> {
    const head = (await GitApi.head()) ?? MasterFollower.imageStamp();
    const phase = AppApi.setting(AppSettingKeys.versionPhase);
    const bare = new BuildVersion(head ? { ...head, phase, restartsThisWeek: 0 } : null);
    let version = bare;
    if (bare.isKnown()) {
      const earlier = await UpdateEvent.find<UpdateEvent>({
        kind: 'boot',
        version: { $regex: `^${bare.weekName().replace('.', '\\.')}\\+` },
        at: { $lt: MasterFollower.processStartedAt() },
      });
      version = new BuildVersion({ sha: bare.sha, at: bare.at, phase, restartsThisWeek: earlier.length });
    }
    AppApi.recordVersion(version);
    return version;
  }

  /**
   * ⭐ Arm following (D1): inert unless `SAXONBERG_FOLLOW` names a ref. The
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
   * ⭐ The kernel's `src/` and every capability pack's `src/`, read from disk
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
      if (!existsSync(join(dir, 'src')) || !existsSync(join(dir, 'package.json'))) continue;
      walk(join(dir, 'src'));
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name?: string };
      if (manifest.name) packages.set(manifest.name, dir);
    }
    return { sources, layout: { mudRoot: join(serverSrc, 'mud'), packages }, repoRoot: REPO_ROOT };
  }

  /* ─────────────────────────────── the look ─────────────────────────────── */

  /** One look (D5): runs directly under the `update` root {@link boot} plants. */
  private async look(): Promise<void> {
    if (this.looking || this.ref === null || !AppApi.isWorldOpen()) return;
    this.looking = true;
    try {
      await this.lookOnce(this.ref);
    } finally {
      this.looking = false;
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

    // A failed merge holds the follower until the ref moves (D7).
    if (this.stoppedAt !== null && this.stoppedAt === read.target) return;
    this.stoppedAt = null;
    const waiting: Waiting = { failed: null, held: null, needsReboot: null, behind: null };
    this.waiting = waiting;
    if (read.ahead.length === 0) return;

    const scan = this.scanSources();
    let sources = scan.sources;
    let head = read.head;
    let blocker: MergeLine | null = null;
    for (const merge of read.ahead) {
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
      // A live edit: the path itself, or an untracked directory holding it.
      const dirty = merge.files.find((f) =>
        read.dirty.some((d) => d === f.path || (d.endsWith('/') && f.path.startsWith(d))),
      );
      if (dirty) {
        waiting.held = { merge: line, file: dirty.path };
        blocker = line;
        await this.recordOnce(merge, 'held', need, { held: dirty.path });
        continue;
      }

      // ── apply (D7) ──
      await GitApi.advanceTo(merge.sha);
      let reloaded = 0;
      try {
        if (need.reloadSet.length > 0) {
          const report = await HotReloadApi.reloadSet(need.reloadSet);
          reloaded = report.reloaded.length;
        }
      } catch (err) {
        // The registry is untouched (all or nothing): the old code still runs.
        await GitApi.rewindTo(head);
        const error = err instanceof Error ? err.message : String(err);
        console.error(`MasterFollower: ${MasterFollower.words(line)} failed to load; the old code is still running:`, err);
        waiting.failed = line;
        blocker = line;
        this.stoppedAt = read.target;
        await this.recordOnce(merge, 'failed', need, { error: error.slice(0, 500) });
        continue;
      }
      const after = await this.afterReload(need);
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
   * D7's steps after the reload: re-find each logic singleton of the set
   * (destruct it; its Api makes the next one from the new class), reload
   * the hook manifest once if a hook is in it, and sync every pack whose
   * rows the merge changed — and only those. A failure here is named on the
   * row; the code is already live.
   *
   * ⭐ Each sync's own word on what it would not do (W7): the rows it held
   * because somebody edited them live (a conflict the sync opened), and the
   * rows whose delete waits on what somebody keeps (D13) — read off the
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
   * The raises a merge's `deploy/needs/*.yaml` state (D6). A file that does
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
