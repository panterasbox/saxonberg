/**
 * PackApi — the content-pack installer surface.
 *
 * A **content pack** is a standalone, git-versioned package
 * (`@saxonberg/content-*`) of rows (`content/`), documents (`documents/`) and,
 * at the **capability rung**, the TypeScript classes those rows name
 * (`source/`); `PackLayout` says which file is what, and at which address. The pack files are the **source of
 * truth**; the database is a *derived install* of them, and a pack's
 * code loads through the same class-path resolver as the kernel's.
 *
 * This Api reconciles packs into the running game:
 * - {@link PackApi.install} — the boot pass: discover every shipped pack,
 *   reconcile each into Mongo (writes only — nothing is live yet).
 * - {@link PackApi.sync} — the runtime pass (the `pack sync` dev verb):
 *   reconcile one pack AND re-hydrate the affected live singletons, so a
 *   file edit goes live with no restart.
 * - {@link PackApi.discoverPacks} — read + order the shipped pack manifests.
 *
 * Reconcile is **ownership-scoped, non-destructive, and three-way**: every
 * installed row (a `content` template, a
 * `documents` row of a declared kind) carries a `sourcePack` stamp; a run
 * only ever touches rows stamped by *that* pack; a row at one of its
 * keys that it did not stamp is refused — the packs are the only writer. A pack's referenced backing classes must resolve (the
 * `requires-kernel` check) or the install aborts before any write — this is
 * the enforced content-pack ↔ mod boundary (a pack assumes classes; a mod
 * brings them).
 *
 * Thin forwarding shell: the logic lives in the hot-reloadable
 * {@link PackLogic} singleton at `/platform/idea/api/pack`.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { PackLogic } from '../platform/idea/api/PackLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { ParcelOwner } from '../lib/parcel/ParcelRecord';
import type { AmenityRecord } from '../lib/parcel/Amenity';

/**
 * A group a pack REQUIRES (`requires.groups[]`; paths D6): the group kept at
 * `path` — under the pack's root or a root it claims — found there or filed
 * empty. The installer grants title over the group's OWN path to `holder`
 * (an office, an organization or a group; absent, the pack's maintainers —
 * and the maintainers group itself the Prime Minister's office), so the pen
 * over the group is never whoever holds the extent around it. Members are
 * NPC rows the pack ships under its own claims — the only membership a pack
 * may author (the NPC-only fence, checked at `gatePack`).
 */
export interface RequiredGroup {
  path: string;
  /** Required prose: what the group is for. */
  purpose: string;
  /** What a line calls the group (`the Moderators' Guild`); absent, its leaf. */
  title?: string;
  /** Who holds the pen over the group's own path, as a title holder (`{ office }` · `{ organization }` · `{ group }` in the manifest). */
  holder?: ParcelOwner;
  members?: Array<{ id: string; role?: 'admin' | 'member' }>;
}

/**
 * A title a pack CLAIMS (`requires.title[]`, wave 3). `holder` absent means
 * the pack's maintainers; `{group}` names a group by its PATH, which this
 * pack or a `dependsOn` pack declares; `{organization}` must be a row one of
 * them ships; `{office}` names a Compact office by its key — the seat holds
 * the title directly (paths Q3; the Surveyor General's `/address`, W11).
 */
export interface RequiredTitle {
  extent: string;
  holder?: ParcelOwner;
  landUse?: string;
  areaM2?: number;
  parentParcel?: string;
  /** The feeder node metering this ground (energy build). */
  feeder?: string;
  /** The electric posture this premises declares (energy build). */
  powerBand?: string;
  /** Where this premises takes its water: a supply path or `none` (water-supply build). */
  waterSource?: string;
  /** Where this premises' waste goes: a sink path or `none` (sanitation D9). */
  wasteSink?: string;
  /** Where a body's need is met on this premises: `none` or an elsewhere, per need (sanitation R1d). */
  amenities?: AmenityRecord;
  /** …and at one place of it, by path: a door it names (`via`), `none` or an elsewhere (sanitation R1d). */
  amenitiesAt?: Record<string, AmenityRecord>;
  /** This premises' own power source — a template path; beside a feeder, its backup (power-utility S11). */
  powerSource?: string;
  /** The order this premises' power meter starts with: appliance template paths (power-utility S11). */
  powerOrder?: string[];
  /** Whether this premises' power meter starts enrolled in demand response (power-utility S11). */
  demandResponse?: boolean;
  /** Who pays the power bill of the premises on this ground: an account owner's identity path (alpha-places). */
  powerPayer?: string;
  /** Whose coffers this ground uses: `own`, or another ground's extent (alpha-money D3). */
  coffers?: string;
  /** …and the other half: the extents that may use this ground's. */
  coffersServe?: string[];
  /**
   * Who reads the extent — `private` (its holder's people) or `public` —
   * set when the path has no setting of its own, and never over one
   * (bodies D153, the owner's G-B5: a guild's members-only body).
   */
  readers?: 'private' | 'public';
}

export interface PackRequires {
  groups: RequiredGroup[];
  title: RequiredTitle[];
}

/**
 * One eager-at-boot template a pack declares (`boot[]`, wave 3). `role`
 * says WHY it is eager: `sync-read` (something resolves it synchronously)
 * or `producer` (its onCreate produces state nothing else would).
 * `reason` is required prose. The union of every applied pack's list is
 * what `BootstrapManager` runs.
 */
export interface PackBootEntry {
  template: string;
  role: 'sync-read' | 'producer';
  reason: string;
  dependsOn?: string[];
}

/** Who maintains a pack: a group by its path (default `<root>/groups/maintainers`, held by the Prime Minister's office) or an organization row. */
export type PackMaintainers = { group: string } | { organization: string };

/** A content pack's manifest (`pack.yaml`). */
export interface PackManifest {
  /** Stable pack id (the `sourcePack` stamp value). */
  id: string;
  /** Reserved release label; nothing reads/enforces it in v1. */
  version: string;
  description?: string;
  /** Ids of packs that must install before this one. */
  dependsOn: string[];
  /**
   * The pack's document root: every document-kind row the pack ships
   * lands at `root + '/<contentDir>/<name>'` and is owned by `root`.
   * Optional in `pack.yaml` (defaults to `/<id>`); must start with `/`.
   */
  root: string;
  /**
   * The other ground it stands on: a folder's name to the address it means
   * (`{ wiki: '/wiki' }`), for its rows and documents. See `PackLayout`.
   */
  grounds: Readonly<Record<string, string>>;
  /**
   * Paths on its ground that any pack may file entries in, each at the address
   * of the thing it is about (the wiki, the addresses). `lint:pack-layout` holds it.
   */
  registers: readonly string[];
  /** What the registries grant this pack at install (wave 3). */
  requires: PackRequires;
  /** The pack's eager-at-boot templates (wave 3). */
  boot: PackBootEntry[];
  /** Who maintains it (wave 3); default `{ group: '<id>-maintainers' }`. */
  maintainers: PackMaintainers;
  /**
   * ⭐ A test-only pack (`testOnly: true` in `pack.yaml`; default false): the
   * test suite's own scaffold, installed only in a test environment and
   * refused, with a boot line, everywhere else. No live pack may depend on
   * one. See content-packs.md § The manifest.
   */
  testOnly: boolean;
}

/** What the requires phase did for one pack. */
export interface PackRequiresResult {
  groupsCreated: string[];
  groupsFound: string[];
  titlesGranted: string[];
  titlesKept: string[];
  /**
   * Titles a former pack holder still held, by a pack's grant alone — no one
   * bought them — moved back to the claim's holder.
   */
  titlesRegranted: string[];
  titleConflicts: string[];
  membersAdded: string[];
  /**
   * Domain rows left out because their covering extent is held by nobody in
   * the pack's holder set (a sale), each with who holds it — the boot
   * report names both.
   */
  skippedSold: Array<{ path: string; heldBy: string }>;
}

/** What a single pack's install/sync run touched. Change lists hold record keys. */
export interface PackReconcileResult {
  packId: string;
  /** Record keys newly written. */
  inserted: string[];
  /** Record keys whose stored body was overwritten from the file. */
  updated: string[];
  /** Stamped rows whose file vanished, removed. */
  deleted: string[];
  /** Rows the DB changed and the file did not — the DB was kept. */
  kept: string[];
  /** merge-missing kinds (settings): files whose missing keys were merged in. */
  merged: string[];
  /** archive-never-reap kinds (subjects): rows archived because their file vanished. */
  archived: string[];
  /** Rows both sides changed differently — untouched, recorded, diagnosed. */
  conflicts: string[];
  /** Pinned rows skipped before any comparison. Reported every time. */
  pinnedSkipped: number;
  /** Rows whose baseline was (re)normalized from what was written (a
   * stamped row with no baseline — the pre-written registries). */
  normalized: number;
  /** (unit, scale) tag pairs (re)loaded; 0 when the pack has no quantity kind. */
  quantityTables: number;
  /**
   * Document rows written (insert/update) per document kind
   * (`{ emote: 34, msh: 3 }`); absent kinds are absent keys.
   */
  documents: Record<string, number>;
  /** Live instances re-hydrated (sync only; 0 at boot). */
  reapplied: number;
  /** Set when the pack FAILED — boot continued without it (install only). */
  failure: PackFailure | null;
  /** The requires phase's outcomes (wave 3). */
  requires: PackRequiresResult;
  /** The pack's `boot:` entries by role (wave 3). */
  boot: Record<'sync-read' | 'producer', number>;
  /** A maintainers group with ≥1 member, or an organization with ≥1 position holder. */
  staffed: boolean;
  /** `capability` when the pack ships a `source/`, else `data` (D4). */
  rung: 'capability' | 'data';
  /** Every class the pack's rows name → `kernel`, or the pack `source/` file that backs it. */
  classOrigins: Record<string, string>;
  /** `pack sync` only: the `source/`-relative files hot-swapped because their hash changed. */
  codeReloaded: string[];
}

/** Why a pack's install failed; recorded on its `pack_installs` row. */
export interface PackFailure {
  /**
   * `read` | `flat-key` | `requires-kernel` | `topics` | `reconcile` |
   * `sold-parent` (a row extends a row left out by a sale, absent from the store).
   */
  step: string;
  error: string;
  file?: string;
}

/** One row's baseline as installed: kind, hash, and the hash's preimage. */
export interface PackRowBaseline {
  kind: string;
  /** `sha256:<hex>` over the canonical body. */
  hash: string;
  /**
   * The canonical serialization the hash was taken over. Stored beside
   * the hash because `pack diff` must render three bodies, and in the
   * both-changed cell the baseline content is recoverable from nowhere
   * else (not the file, not the DB, not a git ref the DB is not pinned
   * to).
   */
  body: string;
  /**
   * CAS kinds (wiki): the page revision the baseline was taken at — the
   * `baseRev` the next submit compares against.
   */
  rev?: number;
}

/** An open three-way conflict on one row. Recomputed every reconcile. */
export interface PackConflict {
  path: string;
  kind: string;
  detectedAt: string;
  baselineHash: string;
  dbHash: string;
  packHash: string;
  reason:
    | 'both-changed'
    | 'deleted-vs-edited'
    | 'deleted-vs-extended'
    | 'wiki-cas'
    | 'title'
    | 'deleted-vs-kept';
  /**
   * A human sentence the reason alone cannot carry — today, which rows
   * still extend a parent the pack wanted to reap.
   */
  detail?: string;
  /**
   * ⭐ `deleted-vs-kept` only: how many instances of the row
   * the pack deleted are in somebody's keeping — live and kept
   * (`isKept()`), or in the record of a host that is not loaded. Absent
   * on every other conflict.
   */
  kept?: number;
}

/**
 * The installer's per-deployment ledger row (`pack_installs`, one per
 * pack) — slate A17.1's schema plus `rows[].body` and `conflicts`.
 */
export interface PackInstallRecord {
  packId: string;
  version: string;
  appliedAt: string;
  /** Who applied: an Avatar templatePath, or `bootstrap` at boot. */
  principal: string;
  /** `staged` is reserved (unwritten this cycle). */
  status: 'applied' | 'staged' | 'failed';
  failure: PackFailure | null;
  /** Reserved; written `{}` this cycle. */
  parameters: Record<string, unknown>;
  /** Baselines keyed by record key (`/world/…`, `/name-banks/<key>`, `/emotes/<verb>`). */
  rows: Record<string, PackRowBaseline>;
  /** Record keys the operator has claimed; skipped before any comparison. */
  pins: string[];
  conflicts: PackConflict[];
  /** RAM-only kinds that ran (`quantity`) — noted, never baselined. */
  sideEffects: { kinds: string[] };
  /** The manifest's `requires:` as applied — what the nightly `reprovision` re-grants. */
  requires: PackRequires;
  /** The manifest's `boot:` as applied (`[]` on a failed pack) — what `bootManifest` reads. */
  boot: PackBootEntry[];
  maintainers: PackMaintainers;
  /** Derived at install: `capability` when the pack ships a `source/`, else `data`. */
  rung: 'capability' | 'data';
  /**
   * `source/`-relative file → sha256 of the source the install (or the
   * last `pack sync`) ran against. `pack status` compares it to disk:
   * a differing file is code the running server has not loaded.
   */
  codeVersions: Record<string, string>;
}

/** One discovered-or-recorded pack, as `pack status` reports it. */
export interface PackStatusReport {
  packId: string;
  /** Present in this build's `@saxonberg/content-*` deps. */
  discovered: boolean;
  /** `test-only` when the pack ships in this build but this is not a test world, so it was refused. */
  refused: 'test-only' | null;
  /** The manifest version (when discovered). */
  manifestVersion: string | null;
  /** `capability` (ships `source/`) or `data`; `null` when neither discovered nor recorded. */
  rung: 'capability' | 'data' | null;
  /**
   * Capability packs only: `current` when every `source/` file on disk
   * matches what the record installed against, `stale` when an edit
   * has not been loaded (`pack sync` in dev; a restart in prod).
   */
  code: 'current' | 'stale' | null;
  /** The pack ids it depends on (derived from its `package.json`). */
  dependsOn: string[];
  /** The install record (when one exists for this deployment). */
  record: Pick<
    PackInstallRecord,
    'version' | 'appliedAt' | 'principal' | 'status' | 'failure' | 'pins' | 'conflicts'
  > | null;
  /** Who maintains it and whether anyone actually does (wave 3). */
  maintainers: { group: string; staffed: boolean } | null;
  /** Extents the pack claims that somebody else holds. */
  titleConflicts: string[];
}

/** One entry of the boot union — `BootstrapManager`'s input shape, from packs. */
export interface PackBootManifestEntry {
  templatePath: string;
  dependsOn?: string[];
  /** Which pack declared it (the duplicate error names both). */
  packId: string;
  role: 'sync-read' | 'producer';
}

/** `pack provision <id>` — the pack's structure as the registries hold it now. */
export interface PackProvisionReport {
  packId: string;
  maintainers: { group: string; staffed: boolean; members: string[] };
  groups: Array<{ path: string; members: number }>;
  titles: Array<{ extent: string; holder: string; outcome: string }>;
}

/** Who a pack's diagnostics route to. */
export interface PackMaintainersInfo {
  maintainers: PackMaintainers;
  staffed: boolean;
  /** Where an unstaffed pack's traffic goes: the executive. */
  fallback: { organization: string };
}

/** One planned action from a dry run. */
export interface PackPlannedAction {
  op:
    | 'insert'
    | 'update'
    | 'delete'
    | 'keep'
    | 'converge'
    | 'conflict'
    | 'pinned-skip'
    | 'normalize'
    /** archive-never-reap kinds (subjects): a vanished file archives its row. */
    | 'archive'
    /** merge-missing kinds (settings): missing keys merged into the singleton. */
    | 'merge'
    /** CAS kinds (wiki): the write is submitted to the kind's own edit path. */
    | 'submit'
    /** domain rows whose covering extent was sold out of the pack's holder set — never written. */
    | 'skip-sold';
  key: string;
  kind: string;
}

/** The full change set a `sync` WOULD apply — computed, never written. */
export interface PackDryRunReport {
  packId: string;
  actions: PackPlannedAction[];
  conflicts: string[];
  pinnedSkipped: number;
}

/** One body in a three-way diff: the hash and a readable rendering. */
export interface PackDiffBody {
  hash: string;
  body: string;
}

/** The three bodies for one record key. Absent sides are `null`. */
export interface PackDiffEntry {
  path: string;
  kind: string;
  /** As installed (from the record). */
  baseline: PackDiffBody | null;
  /** The database row now. */
  yours: PackDiffBody | null;
  /** The pack file now. */
  theirs: PackDiffBody | null;
}

export interface PackDiffReport {
  packId: string;
  entries: PackDiffEntry[];
}

/** How `pack resolve` settles a conflict. There is no bare keep. */
export type PackResolveMode = 'take-pack' | 'keep-pin' | 'export';

const LOGIC_PATH = '/platform/idea/api/pack';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/PackLogic', import.meta.url),
);

/** Resolve the HMR-able PackLogic singleton (sync). */
function logic(): PackLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'PackLogic',
      ) as typeof PackLogic | null) ?? PackLogic)(),
  );
}

export class PackApi {
  /**
   * Boot pass: discover every shipped content pack (from `server`'s
   * `@saxonberg/content-*` deps), order by `dependsOn`, and reconcile each
   * into the DB. Writes rows only — no re-hydrate (nothing is live yet).
   * Returns one {@link PackReconcileResult} per pack. Throws (before any
   * write for that pack) if a pack references a class the kernel lacks.
   *
   * `packRoots` overrides discovery with explicit pack-root dirs (tests).
   */
  public static async install(
    packRoots?: string[],
  ): Promise<PackReconcileResult[]> {
    return logic().install(packRoots);
  }

  /**
   * Runtime pass: reconcile one pack by id AND re-hydrate the affected live
   * singletons (the `pack sync` verb) so file edits go live with no restart.
   * `packRoot` overrides discovery with an explicit pack-root dir, and
   * `packRoots` the install set the flat-key check runs against (tests).
   */
  public static async sync(
    packId: string,
    packRoot?: string,
    packRoots?: string[],
  ): Promise<PackReconcileResult> {
    return logic().sync(packId, packRoot, packRoots);
  }

  /** Read + order the shipped pack manifests (`dependsOn` honored). */
  public static async discoverPacks(): Promise<PackManifest[]> {
    return logic().discoverPacks();
  }

  /**
   * The id of the shipped pack whose root (`manifest.root`, longest prefix)
   * holds `path` when THIS world did not install it (`SAXONBERG_PACKS` left
   * it out), else `null` — a path under an installed root, or under no
   * pack's root at all. A restore asks it before setting a missing row's
   * goods aside: a row missing because its pack was left out of the deploy
   * is not stale, and the restore fails loudly instead of purging them.
   * Sync (a disk read of the manifests).
   */
  @CallSecurity(SecurityPolicies.Public)
  public static uninstalledPackOf(path: string): string | null {
    return logic().uninstalledPackOf(path);
  }

  /**
   * Discovery's registration half, with no install: publish every
   * capability pack's `source/` to the class-namespace table
   * (`ModuleApi.registerPackSource`) so `StuffApi.resolveClassFile` can
   * serve `/<root>/…` class paths. `install` does this itself first
   * thing; this is for `test-bootstrap` and any caller that needs pack
   * classes resolvable without a database. Idempotent, sync (a disk
   * read of the manifests). `packRoots` overrides discovery (tests).
   */
  public static registerSources(packRoots?: string[]): void {
    logic().registerSources(packRoots);
  }

  /**
   * Every document of one kind the discoverable packs ship, and the file it is
   * in — off disk, with no database: the command views a stripped boot or a
   * unit test reads before any store exists.
   */
  public static shippedDocuments(kind: string): Array<{ path: string; file: string }> {
    return logic().shippedDocuments(kind);
  }

  /**
   * Join the discovered manifests with the `pack_installs` records:
   * status, version, principal, open conflicts, pins, failure. Reports
   * undiscovered-but-recorded and discovered-but-unrecorded packs too.
   * `packRoots` overrides discovery with explicit pack-root dirs (tests).
   */
  public static async status(packId?: string, packRoots?: string[]): Promise<PackStatusReport[]> {
    return logic().status(packId, packRoots);
  }

  /**
   * The exact change set a `sync` would apply to one pack — computed
   * from the same planner `sync` applies, with the apply half never
   * called. Zero writes by construction.
   */
  public static async dryRun(
    packId: string,
    packRoot?: string,
  ): Promise<PackDryRunReport> {
    return logic().dryRun(packId, packRoot);
  }

  /**
   * The three bodies (baseline / yours / theirs) for one record key, or
   * for every open conflict when `path` is omitted. Presentation is the
   * verb's job; this returns bodies and hashes.
   */
  public static async diff(
    packId: string,
    path?: string,
    packRoot?: string,
  ): Promise<PackDiffReport> {
    return logic().diff(packId, path, packRoot);
  }

  /**
   * Settle a conflict: `take-pack` writes the file's row and rebaselines;
   * `keep-pin` claims the DB row (a pin — pinned rows never compare
   * again); `export` writes the DB row back to the pack's workspace
   * source file and leaves the conflict open for the next `sync` to
   * observe file == DB and clear it.
   */
  public static async resolve(
    packId: string,
    path: string,
    mode: PackResolveMode,
    packRoot?: string,
  ): Promise<PackReconcileResult | null> {
    return logic().resolve(packId, path, mode, packRoot);
  }

  /** Claim a row: it is skipped before any comparison until unpinned. */
  public static async pin(packId: string, path: string): Promise<string[]> {
    return logic().pin(packId, path);
  }

  /**
   * The boot union (wave 3, D5): every applied pack's `boot:` entries as
   * `BootstrapManager` entries, in install order. A template listed by two
   * packs is an error naming both — dedupe would hide a real disagreement.
   * `packRoots` overrides discovery with explicit pack-root dirs (tests).
   */
  public static async bootManifest(packRoots?: string[]): Promise<PackBootManifestEntry[]> {
    return logic().bootManifest(packRoots);
  }

  /** `pack provision <id>` — read-only: the pack's groups, staffing and titles now. */
  public static async provision(packId: string): Promise<PackProvisionReport> {
    return logic().provision(packId);
  }

  /**
   * Staff a pack's maintainers group with `memberPath` (an identity path).
   * An organization-maintained pack is refused — staffing an organization
   * is `appoint`, not a pack verb.
   */
  public static async staff(packId: string, memberPath: string): Promise<boolean> {
    return logic().staff(packId, memberPath);
  }

  /**
   * Re-grant every applied pack's `requires` from its install record as
   * principal `bootstrap` (the nightly reset wipes `parcels` and `groups`;
   * with no state default a world with no titles refuses every `can`).
   * Idempotent. Returns one line per pack.
   */
  public static async reprovision(): Promise<string[]> {
    return logic().reprovision();
  }

  /**
   * Template rows under no pack: `content` rows with no `sourcePack` stamp
   * (D9 — the seed inventory nobody claims; listed, never deleted).
   * Templates only: an author-minted document is an ordinary row, not
   * seed inventory.
   */
  public static async orphans(): Promise<string[]> {
    return logic().orphans();
  }

  /** Who maintains `packId`, whether anyone does, and the ops fallback. */
  public static async maintainersOf(packId: string): Promise<PackMaintainersInfo | null> {
    return logic().maintainersOf(packId);
  }

  /** Release a pin; the next reconcile compares the row again. */
  public static async unpin(packId: string, path: string): Promise<string[]> {
    return logic().unpin(packId, path);
  }
}

SecurityApi.decorateApiClass(PackApi);
