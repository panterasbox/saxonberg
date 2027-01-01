/**
 * DeployNeed — **what a changed file costs the running world** (the
 * box following master; docs/deployment.md).
 *
 * A merge's need is DERIVED from the files it changed: each file reads as
 * one of the six words — **live** · **new things only** · **content** ·
 * **client** · **restart** · **reset** — and the merge needs the highest of
 * them. A build may RAISE it (a `deploy/needs/<branch>.yaml` in the merge,
 * `deploy/needs/`), never lower it: the raise is combined by *highest* like any file.
 * `reset` is never derived; only a raise states it.
 *
 * The table, in the order a path is tried:
 *
 * | path | need |
 * |---|---|
 * | `docs/**`, `*.md`, `e2e/**`, `packages/wire/**`, `packages/rodney/**`, `packages/mcp/**`, `tools/**`, `deploy/**`, `.gitlab-ci.yml`, `Dockerfile`, `.dockerignore`, `.claude/**`, `.githooks/**`, `**\/__tests__/**`, a pack's `wire/**`, `packages/server/scripts/**`, any `vitest*.config.*`, `typedoc.json`, `.env.example`, the repo's lint/format/spelling config, `LICENSE` | live, nothing to apply — the box never runs them |
 * | `packages/content/<pack>/pack.yaml` | restart — a pack's manifest (added or removed: a new pack) |
 * | any `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | restart — a new dependency |
 * | a pack's `content/**`, `documents/**`, `elsewhere/**`, `content.yaml`, `documents.<kind>.yaml`, `quantity-tags.yaml` | content (that pack) |
 * | `packages/client/**` | client |
 * | `packages/types/**` | client, and restart — the server's core (the server imports it) |
 * | `packages/server/src/schema/**` | restart — a schema change |
 * | `src/backend/**`, `src/services/**`, `src/index.ts`, `src/preload.js`, `src/mud/api/**` | restart — the server's core |
 * | any other source file under `src/mud/**` or a pack's `source/**` | by its RELOAD SET (below) |
 * | any `tsconfig*.json` | restart — how the server is built (it changes how the server compiles or starts) |
 * | anything else | restart — the server's core (fail closed) |
 *
 * ⭐ The reload set is the merge's changed source files and every
 * file that imports them, transitively — the UNION over the merge, and the
 * bound is on the union. It qualifies when, in this order (each set stops
 * at the first check it fails, and that check is the cause):
 *   1. `size` — at most {@link DeployNeed.DEPENDENT_LIMIT} dependents;
 *   2. `reach` — no file of it is an Api, backend, services or boot-wiring
 *      file (the branch files whose module scope registers the tree);
 *   3. `state` — no file of it holds state a second copy would split, and
 *      no export of it is an `instanceof` target (`ImportGraph`'s two reads).
 * A qualifying set is **live** when it holds only controllers, brains,
 * logic singletons and hooks — each found again at its next use — and
 * **new things only** when it holds any class, mixin or value class
 * (standing objects keep the old code until a reboot).
 *
 * ⭐ Memory: every reload keeps its generation's modules for as
 * long as the process lives. When the heap held since the cold boot passes
 * {@link DeployNeed.MEMORY_LIMIT_MB}, a merge that would RELOAD reads as
 * restart, cause `memory` — *the server needs fresh memory*.
 *
 * The table is CODE, not a document: it is the engine's own statement of
 * what it can reload, and a row an author could edit would let content
 * lower a need. A value class: built by its constructor from
 * what its caller read (the merge's files, the graph, the raises), it
 * reads nothing of its own.
 */

import { PackTrees } from '../pack/PackLayout';
import type { ImportGraph } from './ImportGraph';

/** The six needs, lowest first — the words the PM reads in `update`. */
export const DEPLOY_NEEDS = ['live', 'new things only', 'content', 'client', 'restart', 'reset'] as const;
export type DeployNeedWord = (typeof DEPLOY_NEEDS)[number];

/**
 * Why a merge needs a reboot (10): its set reaches too many files
 * (`size`), reaches the server's core (`reach`), keeps state a live copy
 * would split (`state`), the table reads a file as restart outright
 * (`table`, with its {@link DeployTableKind}), the build asks for one
 * (`raised`), or the server needs fresh memory (`memory`).
 */
export type DeployCause = 'size' | 'reach' | 'state' | 'table' | 'raised' | 'memory';

/** The change's kind when the table reads a file as restart outright (the reasons a reboot names). */
export type DeployTableKind = 'core' | 'pack' | 'schema' | 'dependency' | 'manifest' | 'build';

/** One file a merge changed: its repo-relative path and git's status letter (`A` · `M` · `D` · `R` · `C` · `T`). */
export interface ChangedFile {
  path: string;
  status: string;
}

/** A build's raise (`deploy/needs/<branch>.yaml`): the word and why. */
export interface DeployRaise {
  need: DeployNeedWord;
  why: string;
}

/** What the classifier is handed besides the files. */
export interface DeployNeedInputs {
  /** The repository's absolute root — the graph is keyed by absolute path. */
  repoRoot: string;
  /** The raises the merge's `deploy/needs/*.yaml` state. */
  raises?: readonly DeployRaise[];
  /** The heap held since the cold boot settled, in MB; 0 when unread. */
  heldMb?: number;
}

/** A file's own reading, before the merge combines them. */
type FileReading =
  | { kind: 'nothing' }
  | { kind: 'content'; pack: string }
  | { kind: 'client' }
  | { kind: 'restart'; table: DeployTableKind }
  | { kind: 'source'; abs: string; deleted: boolean };

const rank = (need: DeployNeedWord): number => DEPLOY_NEEDS.indexOf(need);

/**
 * Out of the running world: nothing to apply (the table's first row —
 * a file the box never runs: another program, the image recipe, a test
 * runner's or a linter's config).
 */
const NOTHING_TO_APPLY: readonly RegExp[] = [
  /^docs\//,
  /\.md$/,
  /^e2e\//,
  /^packages\/wire\//,
  /^packages\/rodney\//,
  /^packages\/mcp\//,
  /^tools\//,
  /^deploy\//,
  /^\.gitlab-ci\.yml$/,
  /^Dockerfile$/,
  /^\.dockerignore$/,
  /^\.claude\//,
  /^\.githooks\//,
  /^\.demo-tmp\//,
  /(^|\/)__tests__\//,
  /^packages\/content\/[^/]+\/wire\//,
  /^packages\/server\/scripts\//,
  /(^|\/)vitest[^/]*\.config\.[cm]?[jt]s$/,
  /(^|\/)typedoc\.json$/,
  /(^|\/)\.env\.example$/,
  /^\.(?:eslintrc|prettierrc)[^/]*$/,
  /^\.(?:gitignore|prettierignore|eslintignore)$/,
  /^cspell\.json$/,
  /^LICENSE$/,
];

/**
 * What a pack ships as data, from the pack's own folder: the rows, the
 * documents and what stands on other ground, each tree's own file beside it
 * (`content.yaml`, `documents.<kind>.yaml`), and the quantity tags.
 */
const PACK_DATA = new RegExp(
  `^(?:(?:${PackTrees.content}|${PackTrees.documents}|${PackTrees.elsewhere})/` +
    `|${PackTrees.content}\\.yaml$|${PackTrees.documents}\\.[^/]+\\.yaml$|quantity-tags\\.yaml$)`,
);

/** A pack's code, from the pack's own folder. */
const PACK_SOURCE = new RegExp(`^${PackTrees.source}/.+\\.(?:ts|js|mjs)$`);

/** How the server compiles or starts: restart, *changes how the server is built*. */
const BUILD_CONFIG: readonly RegExp[] = [/(^|\/)tsconfig[^/]*\.json$/];

/** The server's core: an Api, the backend, the transport, the entry and the loader. */
const CORE: readonly RegExp[] = [
  /^packages\/server\/src\/backend\//,
  /^packages\/server\/src\/services\//,
  /^packages\/server\/src\/index\.ts$/,
  /^packages\/server\/src\/preload\.js$/,
  /^packages\/server\/src\/mud\/api\//,
];

/**
 * A file a reload set may not hold (the reach check): an Api, the backend, the
 * transport, the entry, and boot wiring — the branch files whose module
 * scope registers the tree (`lint:module-scope`'s exempt call), which every
 * file of the world composes.
 */
const UNRELOADABLE: readonly RegExp[] = [
  /\/packages\/server\/src\/mud\/api\//,
  /\/packages\/server\/src\/backend\//,
  /\/packages\/server\/src\/services\//,
  /\/packages\/server\/src\/index\.ts$/,
  /\/packages\/server\/src\/preload\.js$/,
  /\/packages\/server\/src\/mud\/lib\/stuff\/(?:Stuff|Thing|Idea|Agent|Place|Shadow)\.ts$/,
];

/** Found again at their next use, so a reload reaches everyone: controllers, brains, logic singletons, hooks. */
const FOUND_AT_USE: readonly RegExp[] = [/\/idea\/cmd\//, /\/behavior\//, /\/mud\/platform\/idea\/api\//, /\/mud\/platform\/idea\/hooks\//];

export class DeployNeed {
  /**
   * ⭐ The most dependents a reload set may have (the size check): the engine's
   * statement of what it has been tested to reload. A constant, not a
   * setting; it moves down only without the owner.
   */
  static readonly DEPENDENT_LIMIT = 40;

  /**
   * ⭐ The heap the reloads may hold before a merge that would reload waits
   * for a reboot instead: 256 MB on the 2 GB box (measured: ≈1.8 MB a
   * 40-file generation, never returned). An engineering constant, re-set
   * from the soak's readings.
   */
  static readonly MEMORY_LIMIT_MB = 256;

  /**
   * How long a merge may wait for its client bundle before \`update\` says
   * the build failed, in minutes of the follower's looks: CI's
   * \`build-client\` takes about ten minutes after a merge, so a bundle still
   * missing at thirty is a build that failed, not one still running. Until
   * then the merge waits silently (the merges behind it already read
   * *Waiting behind*). An engineering constant.
   */
  static readonly BUNDLE_PATIENCE_MIN = 30;

  /** The merge's need: the highest of its files' and its raises. */
  readonly need: DeployNeedWord;
  /** Why it needs a reboot (restart or reset), else null. */
  readonly cause: DeployCause | null;
  /** The table's kind when `cause` is `table`, else null. */
  readonly tableKind: DeployTableKind | null;
  /** The raise's reason when `cause` is `raised`, else empty. */
  readonly why: string;
  /** The reload set (absolute paths), when it qualifies and the merge applies; else empty. */
  readonly reloadSet: readonly string[];
  /** How many files the set reaches (its changed files and their dependents), qualified or not. */
  readonly reaches: number;
  /** The packs whose content the merge changed — each synced, and only those. */
  readonly packs: readonly string[];
  /** Does the merge change the client (a bundle to serve)? */
  readonly client: boolean;

  constructor(files: readonly ChangedFile[], graph: ImportGraph, inputs: DeployNeedInputs) {
    const readings = files.map((f) => DeployNeed.#read(f, inputs.repoRoot));
    let need: DeployNeedWord = 'live';
    let table: DeployTableKind | null = null;
    const packs = new Set<string>();
    let client = false;
    const sources: string[] = [];
    const deletedSources: string[] = [];
    for (const r of readings) {
      if (r.kind === 'content') {
        packs.add(r.pack);
        if (rank(need) < rank('content')) need = 'content';
      } else if (r.kind === 'client') {
        client = true;
        if (rank(need) < rank('client')) need = 'client';
      } else if (r.kind === 'restart') {
        need = 'restart';
        if (table === null || DeployNeed.#tableOrder(r.table) < DeployNeed.#tableOrder(table)) table = r.table;
      } else if (r.kind === 'source') {
        (r.deleted ? deletedSources : sources).push(r.abs);
      }
    }
    // A types change is the client's AND the server's core.
    if (files.some((f) => f.path.startsWith('packages/types/'))) client = true;

    // ── the reload set ──
    let cause: DeployCause | null = table !== null ? 'table' : null;
    let reloadSet: string[] = [];
    let reaches = 0;
    if (sources.length + deletedSources.length > 0) {
      const changed = [...sources, ...deletedSources];
      const dependents = graph.dependentsOf(changed);
      const set = [...new Set([...sources, ...dependents])];
      reaches = new Set([...changed, ...dependents]).size;
      const setCause = DeployNeed.#disqualifier(set, dependents.size, graph);
      if (setCause !== null) {
        if (cause === null) cause = setCause;
        need = 'restart';
      } else {
        const word: DeployNeedWord = set.every((f) => FOUND_AT_USE.some((re) => re.test(f))) ? 'live' : 'new things only';
        if (rank(need) < rank(word)) need = word;
        reloadSet = set;
      }
    }

    // ── memory: only a merge that would reload waits for it ──
    if (need !== 'restart' && reloadSet.length > 0 && (inputs.heldMb ?? 0) > DeployNeed.MEMORY_LIMIT_MB) {
      need = 'restart';
      cause = 'memory';
    }

    // ── the raises: combined by highest, never lowering ──
    let why = '';
    for (const raise of inputs.raises ?? []) {
      if (rank(raise.need) > rank(need)) {
        need = raise.need;
        why = raise.why;
        // A raise past what the files derived is the build's own reason.
        if (rank(raise.need) >= rank('restart')) cause = 'raised';
      }
    }
    if (cause === 'raised') table = null;
    if (rank(need) < rank('restart')) {
      cause = null;
      table = null;
    } else {
      reloadSet = [];
    }
    this.need = need;
    this.cause = cause;
    this.tableKind = cause === 'table' ? table : null;
    this.why = cause === 'raised' ? why : '';
    this.reloadSet = reloadSet;
    this.reaches = reaches;
    this.packs = [...packs].sort();
    this.client = client;
  }

  /** Is the merge applied in place as it lands (live · new things only · content · client)? */
  appliesLive(): boolean {
    return rank(this.need) < rank('restart');
  }

  /** One file's own reading (the table, in order). */
  static #read(file: ChangedFile, repoRoot: string): FileReading {
    const p = file.path;
    if (NOTHING_TO_APPLY.some((re) => re.test(p))) return { kind: 'nothing' };
    const pack = /^packages\/content\/([^/]+)\/(.*)$/.exec(p);
    if (pack && pack[2] === 'pack.yaml') {
      return { kind: 'restart', table: file.status === 'A' || file.status === 'D' ? 'pack' : 'manifest' };
    }
    if (/(^|\/)package\.json$/.test(p) || p === 'pnpm-lock.yaml' || p === 'pnpm-workspace.yaml') {
      return { kind: 'restart', table: 'dependency' };
    }
    if (pack && PACK_DATA.test(pack[2]!)) return { kind: 'content', pack: pack[1]! };
    if (p.startsWith('packages/client/')) return { kind: 'client' };
    if (p.startsWith('packages/types/')) return { kind: 'restart', table: 'core' };
    if (p.startsWith('packages/server/src/schema/')) return { kind: 'restart', table: 'schema' };
    if (CORE.some((re) => re.test(p))) return { kind: 'restart', table: 'core' };
    const source =
      /^packages\/server\/src\/mud\/.+\.(?:ts|js|mjs)$/.test(p) || (pack && PACK_SOURCE.test(pack[2]!));
    if (source && !p.endsWith('.d.ts')) {
      return { kind: 'source', abs: `${repoRoot.replace(/\/$/, '')}/${p}`, deleted: file.status === 'D' };
    }
    if (BUILD_CONFIG.some((re) => re.test(p))) return { kind: 'restart', table: 'build' };
    // Fail closed: what the table does not name reads as restart.
    return { kind: 'restart', table: 'core' };
  }

  /** Why a reload set does not qualify (the checks, in order), or null. */
  static #disqualifier(set: readonly string[], dependents: number, graph: ImportGraph): DeployCause | null {
    if (dependents > DeployNeed.DEPENDENT_LIMIT) return 'size';
    if (set.some((f) => UNRELOADABLE.some((re) => re.test(f)))) return 'reach';
    if (set.some((f) => graph.stateOf(f).length > 0 || graph.instanceofTargets(f).length > 0)) return 'state';
    return null;
  }

  /** Which table kind names a merge that has several: the change's kind before the core. */
  static #tableOrder(kind: DeployTableKind): number {
    return ['pack', 'manifest', 'schema', 'dependency', 'build', 'core'].indexOf(kind);
  }
}
