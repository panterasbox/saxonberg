// PackLogic — the hot-reloadable logic singleton behind PackApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import {
  readFileSync,
  readdirSync,
  statSync,
  existsSync,
  writeFileSync,
  mkdirSync,
} from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { basename, dirname, join, relative, resolve } from 'path';
import YAML from 'yaml';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Collections } from '../../../lib/persistence/Collections';
import { DocumentKind, type DocumentVanishPolicy } from '../../../lib/document/DocumentKind';
import type { PointedAt } from '../../../lib/document/DocumentCatalogue';
import type DocumentKindCatalogue from '../catalogue/DocumentKindCatalogue';
import { StoredDocument } from '../../../lib/document/StoredDocument';
import { TOPIC_ROOTS } from '@saxonberg/types';
import { PersistApi } from '../../../api/persist';
import { SecurityApi } from '../../../api/security';
import { StuffApi, type ClassResolution } from '../../../api/stuff';
import { ModuleApi } from '../../../api/module';
import { HotReloadApi } from '../../../api/hot-reload';
import { QuantityApi } from '../../../api/quantity';
import { TemplateApi } from '../../../api/template';
import { ExecutionContextApi } from '../../../api/execution-context';
import { DiagnosticApi } from '../../../api/diagnostics';
import { SoulApi } from '../../../api/soul';
import { CommandApi } from '../../../api/command';
import { NON_TEMPLATE_DIRS, TemplatePaths } from '../../../lib/paths';
import { Emote } from '../../../lib/social/Emote';
import { Recipe } from '../../../lib/craft/Recipe';
import { StandbyReason } from '../../../lib/livestream/StandbyReason';
import { LowerThirdPanel } from '../../../lib/livestream/LowerThirdPanel';
import { AppSettings } from '../../../lib/config/AppSettings';
import { GroupApi } from '../../../api/group';
import { ParcelApi } from '../../../api/parcel';
import { AccessApi } from '../../../api/access';
import { EmploymentApi } from '../../../api/employment';
import { MixinApi } from '../../../api/mixin';
import { PersistableApi } from '../../../api/persistable';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { LandUses } from '../../../lib/parcel/LandUse';
import { POWER_BANDS } from '../../../lib/parcel/PowerBand';
import { Amenities, type AmenityRecord } from '../../../lib/parcel/Amenity';
import type { ParcelOwner, TitleClaim } from '../../../lib/parcel/ParcelRecord';
import type RecipeCatalogue from '../catalogue/RecipeCatalogue';
import type ArchetypeCatalogue from '../catalogue/ArchetypeCatalogue';
import { Archetype } from '../../../lib/archetype/Archetype';
import type BlueprintCatalogue from '../catalogue/BlueprintCatalogue';
import WikiRegistry, { WikiConflict } from '../registry/WikiRegistry';
import { SUBJECT_KINDS, type WikiPage, type WikiSubject } from '../../../lib/wiki/WikiPage';
import type SubjectCatalogue from '../catalogue/SubjectCatalogue';
import type LawCatalogue from '../catalogue/LawCatalogue';
import type {
  PackManifest,
  PackReconcileResult,
  PackFailure,
  PackInstallRecord,
  PackConflict,
  PackStatusReport,
  PackDryRunReport,
  PackPlannedAction,
  PackDiffReport,
  PackDiffEntry,
  PackDiffBody,
  PackResolveMode,
  PackRequires,
  PackRequiresResult,
  RequiredGroup,
  RequiredTitle,
  PackBootEntry,
  PackMaintainers,
  PackBootManifestEntry,
  PackProvisionReport,
  PackMaintainersInfo,
} from '../../../api/pack';
import { CraftingApi } from '../../../api/crafting';
import { DocumentApi } from '../../../api/document';
import { TrackedApi } from '../../../api/tracked';
import { BulkableApi } from '../../../api/bulk';
import { ConditionApi } from '../../../api/condition';
import { PartyApi } from '../../../api/party';
import { MaterialApi } from '../../../api/material';
import { ContainmentApi } from '../../../api/containment';
import { MessageApi } from '../../../api/message';

const PackApiCallers = SecurityPolicies.FromModule('/api/pack#PackApi');

/** A pack resolved to its on-disk root + parsed manifest. */
interface ResolvedPack {
  manifest: PackManifest;
  /** Absolute pack root (the dir holding `pack.yaml`). */
  root: string;
  /** Absolute `content/` root (the namespace-mirror). */
  contentRoot: string;
  /**
   * Absolute `src/` root when the pack ships classes (the capability
   * rung — `null` for a data pack). Its files back `<root>/<rel>` and
   * `<claim>/<rel>` for every namespace the pack holds.
   */
  srcRoot: string | null;
}

/** A parsed `domain`-kind content file. */
interface DomainFile {
  /** Derived template path (`/trade/distilling/idea/material/spirit/gin`). */
  path: string;
  /**
   * Backing class path — ABSENT on a child row, which takes its parent's.
   * A file states a class or an `extends`; neither is a throw.
   */
  class?: string;
  /** The parent row's path, when this row states only what differs. */
  extends?: string;
  /** ⭐ A kind: inherited, never cloned (top-level `abstract: true`). */
  abstract?: true;
  data: Record<string, unknown>;
  /** Pack-relative file path, for diagnostics. */
  relFile: string;
}

/**
 * A parsed document-kind content file (one `documents` row). The same
 * shape for every declared kind: a yaml file's object is `data`; an
 * `.msh` file is `data: { source }` verbatim.
 */
interface DocumentFile {
  /** Record key: `/<contentDir>/<rel-no-ext>` (`/emotes/grin`, `/msh/daiquiri`). */
  key: string;
  /** The row path: the pack `root` + key (command-view: the view key's doc path). */
  path: string;
  data: Record<string, unknown>;
  /** Pack-relative file path, for diagnostics. */
  relFile: string;
}


/**
 * Is this path (as `content/`-relative segments) a command VIEW? A file
 * under a `cmd` dir is — unless that `cmd` sits directly under `idea`,
 * which is the controller-template mirror (`<root>/idea/cmd/<Name>Controller`,
 * a template row, not a view).
 */
function isInTreePath(parts: readonly string[], dirName: string): boolean {
  const dirs = parts.slice(0, -1);
  const at = dirs.lastIndexOf(dirName);
  return at >= 0 && dirs[at - 1] !== 'idea';
}

/**
 * ⭐ The kinds the installer reads by — every SHIPPED declaration: the
 * bootstrap `kind`, every discoverable pack's `content/kinds/`, the packs a
 * run names from outside the shipped tree, and any kind declared at runtime
 * (the resident kind catalogue). Kinds are free text; this is read, never
 * listed. First declaration of a leaf wins here — a second claimant fails
 * its pack at the flat-key check (`kind` is unique).
 */
function activeDocumentKinds(): DocumentKind[] {
  return declaredKinds().kinds;
}

/** The declarations and the dir names they reserve, read once per installer run. */
function declaredKinds(): DeclaredKinds {
  if (declaredKindsCache) return declaredKindsCache;
  const byName = new Map<string, DocumentKind>([[DocumentKind.BOOTSTRAP_NAME, DocumentKind.BOOTSTRAP]]);
  const fromPack = (pack: ResolvedPack): void => {
    const dir = join(pack.contentRoot, 'kinds');
    if (!existsSync(dir)) return;
    for (const file of walkFiles(dir, 'yaml')) {
      const name = basename(file).replace(/\.yaml$/, '');
      if (byName.has(name)) continue;
      try {
        byName.set(name, new DocumentKind(name, readYamlObject(pack, file, 'kind declaration')));
        kindDeclarers.set(name, pack.manifest.id);
      } catch (err) {
        throw new PackStepError('read', `pack '${pack.manifest.id}': ${(err as Error).message}`);
      }
    }
  };
  for (const pack of [...extraKindPacks, ...discoverUnfiltered()]) fromPack(pack);
  const resident = StuffApi.findByTemplatePath<DocumentKindCatalogue>(KIND_CATALOGUE);
  for (const k of resident?.declared() ?? []) if (!byName.has(k.getName())) byName.set(k.getName(), k);
  const kinds = [...byName.values()].filter((k) => k.shipped() !== null);
  const nonTemplate = new Set(NON_TEMPLATE_DIRS);
  const shipped = new Set<string>();
  for (const k of kinds) {
    const decl = k.shipped();
    // An in-tree kind's dir (`cmd`) at the top of a tree is views too.
    const dir = decl?.dir ?? decl?.inTree;
    if (dir) nonTemplate.add(dir);
    if (decl?.dir) shipped.add(decl.dir);
  }
  declaredKindsCache = { kinds, nonTemplate, shipped };
  return declaredKindsCache;
}

/**
 * Any declared kind by name, shipped or not (the `subject` kind, which packs
 * ship by its own strategy) — read off disk like `activeDocumentKinds`.
 */
function declaredKindNamed(name: string): DocumentKind | null {
  for (const pack of [...extraKindPacks, ...discoverUnfiltered()]) {
    const dir = join(pack.contentRoot, 'kinds');
    if (!existsSync(dir)) continue;
    for (const file of walkFiles(dir, 'yaml')) {
      if (basename(file).replace(/\.yaml$/, '') !== name) continue;
      return new DocumentKind(name, readYamlObject(pack, file, 'kind declaration'));
    }
  }
  const resident = StuffApi.findByTemplatePath<DocumentKindCatalogue>(KIND_CATALOGUE);
  return resident?.declared().find((k) => k.getName() === name) ?? null;
}

/** Where the kind declarations are served. */
const KIND_CATALOGUE = '/platform/idea/catalogue/DocumentKindCatalogue';

/** ⭐ The shipped declarations and both dir sets they make: an install asks the sets per record key (P36). */
interface DeclaredKinds {
  kinds: DocumentKind[];
  nonTemplate: ReadonlySet<string>;
  shipped: ReadonlySet<string>;
}

/** Read once per installer run (`beginKindRun`). */
let declaredKindsCache: DeclaredKinds | null = null;

/** Which pack declared each shipped kind (filled beside `declaredKindsCache`). */
const kindDeclarers = new Map<string, string>();

/** Packs a run names from outside the shipped tree, whose `kinds/` also count. */
let extraKindPacks: ResolvedPack[] = [];

/** Start an installer run: re-read the declarations (with `packs`' own). */
function beginKindRun(packs: readonly ResolvedPack[] = []): void {
  kindDeclarers.clear();
  extraKindPacks = [...packs];
  declaredKindsCache = null;
}

/** The dir names in-tree kinds ship under (`cmd`, `ops`, `offices`), from the active declarations. */
function inTreeDirNames(): ReadonlySet<string> {
  const out = new Set<string>();
  for (const k of activeDocumentKinds()) {
    const name = k.shipped()?.inTree;
    if (name) out.add(name);
  }
  return out;
}

/**
 * The dirs that are not template rows: the three non-document dirs, and
 * every shipped kind's dir (`lib/paths.ts` `NON_TEMPLATE_DIRS` + the
 * declarations — a runtime-only kind reserves nothing).
 */
function nonTemplateDirs(): ReadonlySet<string> {
  return declaredKinds().nonTemplate;
}

/**
 * ⭐ The dirs shipped document kinds live in (`recipes`, `cultures`,
 * `languages`), from the active declarations. A dir of one of these names
 * holds that kind's documents at a pack's content root
 * (`content/recipes/…` → `<root>/recipes/…`) AND one folder down
 * (`content/ninefold-hold/languages/hold-tongue.yaml` →
 * `<root>/ninefold-hold/languages/hold-tongue` — one folder per culture,
 * culture-slate ruling 30). Its whole subtree is that kind's: the template
 * walk never enters it. ⚠ No deeper: template trees already hold folders
 * named like kind dirs (`world/terminus/ships/`, a verb's
 * `idea/cmd/system/conduct/`), and those stay template rows. `lint:folders`
 * refuses a template row in a kind-named folder one level down.
 */
function shippedKindDirNames(): ReadonlySet<string> {
  return declaredKinds().shipped;
}

/**
 * Every dir named `dirName` ONE folder below a pack's content root
 * (`content/<folder>/<dirName>/`; the root's own is read by the caller),
 * skipping the root's non-template dirs and dot and test dirs.
 */
function* nestedKindDirs(contentRoot: string, dirName: string): Generator<string> {
  const topSkip = nonTemplateDirs();
  // No catch: every dir walked here was just listed as a directory, so an
  // unreadable one is a broken install and must say so.
  const dirs = (dir: string): string[] =>
    readdirSync(dir).filter(
      (e) => !e.startsWith('.') && e !== '__tests__' && e !== 'node_modules' && statSync(join(dir, e)).isDirectory(),
    );
  for (const top of dirs(contentRoot)) {
    if (topSkip.has(top)) continue;
    if (dirs(join(contentRoot, top)).includes(dirName)) yield join(contentRoot, top, dirName);
  }
}

/**
 * The shipped kind dir a record key sits under — its first segment
 * (`/recipes/…`) or, one folder down, its second (`/ninefold-hold/languages/…`)
 * — or null for a template row's key.
 */
function kindDirOfKey(key: string): string | null {
  const kindDirs = shippedKindDirNames();
  const segments = key.split('/').filter((x) => x !== '');
  if (segments.length > 1 && kindDirs.has(segments[0]!)) return segments[0]!;
  if (segments.length > 2 && !nonTemplateDirs().has(segments[0]!) && kindDirs.has(segments[1]!)) return segments[1]!;
  return null;
}

/**
 * One `content/settings/<section>.yaml` — the `app-settings.yaml` shape
 * verbatim (`{ settings: [{key, value}] }`), the merge-missing kind.
 */
interface SettingsFile {
  /** Record key: `/settings/<basename>`. */
  key: string;
  entries: Array<{ key: string; value: string }>;
  relFile: string;
}

/**
 * One `content/subjects/<name>.yaml` — a subject the pack ships (the floor
 * build, D20): where it lives (`path:`), its title (`name:`), an optional
 * description, and which surfaces to light (`board: true` an open forum,
 * `ordered: true` an ordered one, `channel: true` an open chat — with
 * `posting: holder`, one only its holder posts on).
 */
interface SubjectFile {
  /** Record key: `/subjects/<basename>`. */
  key: string;
  /** The document path the subject lives at. */
  path: string;
  /** The subject document's data. */
  data: Record<string, unknown>;
  relFile: string;
}

/** A wiki page's frontmatter (the pack file's `---` block). */
interface WikiFront extends Record<string, unknown> {
  title: string;
  subject?: WikiSubject | null;
  tags?: string[];
  related?: string[];
  spoilerLevel?: 0 | 1 | 2 | 3;
}

/**
 * One `content/wiki/<namespace>/<slug>.md` — YAML frontmatter + a
 * markdown body (the article dialect, what `wiki edit` takes), the
 * CAS-submitted `wiki` kind (requirements D9).
 */
interface WikiFile {
  /** Record key: `/wiki/<namespace>/<slug>`. */
  key: string;
  namespace: string;
  slug: string;
  front: WikiFront;
  body: string;
  relFile: string;
}

/** The classified content of a pack's `content/` tree. */
interface PackContent {
  /** The manifest `root` — document paths and owners derive from it. */
  root: string;
  domain: DomainFile[];
  /** Parsed `content/settings/*.yaml` (the merge-missing kind). */
  settings: SettingsFile[];
  /** Parsed `content/subjects/*.yaml` (the archive-never-reap kind). */
  subjects: SubjectFile[];
  /** Parsed `content/wiki/<ns>/<slug>.md` (the CAS kind). */
  wiki: WikiFile[];
  /** Parsed document-kind files, by kind (absent kinds are absent keys). */
  documents: Map<string, DocumentFile[]>;
  /** Absolute path to `content/quantity/quantity-tags.yaml`, or null. */
  quantityYaml: string | null;
}

// --- discovery -------------------------------------------------------------

/** The `@saxonberg/content-*` package-name prefix every pack carries. */
const PACK_PKG_PREFIX = '@saxonberg/content-';

/** The `@saxonberg/content-*` names among a `package.json`'s `dependencies`. */
function contentDepsOf(packageJson: string): string[] {
  const raw = readFileSync(packageJson, 'utf-8');
  const pkg = JSON.parse(raw) as { dependencies?: Record<string, string> };
  return Object.keys(pkg.dependencies ?? {})
    .filter((n) => n.startsWith(PACK_PKG_PREFIX))
    .sort();
}

/**
 * The DEPLOYMENT's root — the directory whose `package.json` lists the
 * packs this deployment ships (the workspace root here; the deployment
 * manifest wherever the packs are their own repos). The server never
 * depends on a pack: `SAXONBERG_DEPLOYMENT_ROOT` names it, else it is
 * the nearest ancestor of the server package whose `package.json`
 * carries a `@saxonberg/content-*` dependency.
 */
function deploymentRootDir(): string {
  const env = process.env.SAXONBERG_DEPLOYMENT_ROOT;
  if (env && env.trim().length > 0) return resolve(env.trim());
  // `src/mud/platform/idea/api/PackLogic.ts` → `packages/server`.
  let dir = join(dirname(fileURLToPath(import.meta.url)), '../../../../..');
  for (;;) {
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
    const pj = join(dir, 'package.json');
    if (existsSync(pj) && contentDepsOf(pj).length > 0) return dir;
  }
  throw new Error(
    'PackApi: no deployment manifest — no ancestor package.json above the ' +
      'server declares a @saxonberg/content-* dependency (set ' +
      'SAXONBERG_DEPLOYMENT_ROOT to the directory whose package.json lists the packs)',
  );
}

/** Pack package names = the deployment manifest's `@saxonberg/content-*` dependencies. */
function packNamesFromDeployment(deploymentRoot: string): string[] {
  return contentDepsOf(join(deploymentRoot, 'package.json'));
}

/** Resolve a pack package name to its on-disk root, from the deployment's `node_modules`. */
function resolvePackRootByName(pkgName: string, deploymentRoot: string): string {
  const req = createRequire(join(deploymentRoot, 'package.json'));
  return dirname(req.resolve(`${pkgName}/package.json`));
}

/**
 * A pack's `dependsOn`, DERIVED from its `package.json` dependencies:
 * every `@saxonberg/content-<id>` line is a pack id (the `@saxonberg/server`
 * and `@saxonberg/types` lines are the kernel, not packs). One graph —
 * the same line that lets a pack's code import another pack's classes
 * orders its install. A pack with no `package.json` depends on nothing.
 */
function dependsOnOf(root: string): string[] {
  const pj = join(root, 'package.json');
  if (!existsSync(pj)) return [];
  return contentDepsOf(pj).map((n) => n.slice(PACK_PKG_PREFIX.length));
}

/** Parse + validate a pack root's `pack.yaml`. */
/** The closed manifest key set — anything else is a typo, and a typo is an error. */
const MANIFEST_KEYS: ReadonlySet<string> = new Set([
  'id', 'version', 'description', 'root', 'requires', 'boot', 'maintainers', 'testOnly',
]);
const BOOT_ROLES: ReadonlySet<string> = new Set(['sync-read', 'producer']);
const GROUP_ROLES: ReadonlySet<string> = new Set(['admin', 'member']);

/** A group's leaf — the segment a path ends in (paths D5). */
const GROUP_LEAF = /^[a-z0-9][a-z0-9-]*$/;

/** The default maintainers group for a pack that names none: `<root>/groups/maintainers` (paths D6). */
function defaultMaintainers(root: string): PackMaintainers {
  return { group: `${root}/groups/maintainers` };
}

/** Is `v` a group's absolute path? */
function isGroupPath(v: unknown): v is string {
  return isAbsolutePath(v) && GROUP_LEAF.test(v.slice(v.lastIndexOf('/') + 1));
}

function isAbsolutePath(v: unknown): v is string {
  return typeof v === 'string' && v.startsWith('/') && v.length > 1 && !v.endsWith('/');
}

function readRequires(m: Record<string, unknown>, file: string): PackRequires {
  const out: PackRequires = { groups: [], title: [] };
  if (m.requires === undefined) return out;
  const r = m.requires;
  if (!r || typeof r !== 'object' || Array.isArray(r)) {
    throw new Error(`PackApi: manifest at ${file} has a malformed 'requires' (want an object)`);
  }
  const req = r as Record<string, unknown>;
  for (const k of Object.keys(req)) {
    if (k !== 'groups' && k !== 'title') {
      throw new Error(`PackApi: manifest at ${file} has an unknown key 'requires.${k}' (known: groups, title)`);
    }
  }
  const groups = req.groups ?? [];
  if (!Array.isArray(groups)) {
    throw new Error(`PackApi: manifest at ${file} has a malformed 'requires.groups' (want a list)`);
  }
  for (const g of groups as Array<Record<string, unknown>>) {
    if (!g || !isGroupPath(g.path)) {
      throw new Error(
        `PackApi: manifest at ${file}: every requires.groups entry needs an absolute 'path' ` +
          `(paths D6: a group is named by its path — '<root>/groups/<name>')`,
      );
    }
    for (const k of Object.keys(g)) {
      if (!['path', 'purpose', 'title', 'holder', 'members'].includes(k)) {
        throw new Error(`PackApi: manifest at ${file}: group '${g.path}' has an unknown key '${k}' (known: path, purpose, title, holder, members)`);
      }
    }
    if (typeof g.purpose !== 'string' || g.purpose.trim().length === 0) {
      throw new Error(`PackApi: manifest at ${file}: group '${g.path}' needs a 'purpose'`);
    }
    const entry: RequiredGroup = { path: g.path, purpose: g.purpose.trim() };
    if (g.title !== undefined) {
      if (typeof g.title !== 'string' || g.title.trim() === '') {
        throw new Error(`PackApi: manifest at ${file}: group '${g.path}' title must be text`);
      }
      entry.title = g.title.trim();
    }
    if (g.holder !== undefined) {
      const h = g.holder as Record<string, unknown> | null;
      if (h && typeof h === 'object' && Object.keys(h).length === 1 && typeof h.office === 'string' && h.office.length > 0) {
        entry.holder = { kind: 'office', office: h.office };
      } else if (h && typeof h === 'object' && Object.keys(h).length === 1 && isAbsolutePath(h.organization)) {
        entry.holder = { kind: 'organization', templatePath: h.organization };
      } else if (h && typeof h === 'object' && Object.keys(h).length === 1 && isGroupPath(h.group)) {
        entry.holder = { kind: 'group', path: h.group };
      } else {
        throw new Error(
          `PackApi: manifest at ${file}: group '${g.path}' holder must be { office: <key> }, { organization: </path> } or { group: </path> }`,
        );
      }
    }
    if (g.members !== undefined) {
      if (!Array.isArray(g.members)) {
        throw new Error(`PackApi: manifest at ${file}: group '${g.path}' members must be a list`);
      }
      entry.members = (g.members as Array<Record<string, unknown>>).map((mm) => {
        if (!mm || typeof mm.id !== 'string' || mm.id.length === 0) {
          throw new Error(`PackApi: manifest at ${file}: group '${g.path}' has a member without an 'id'`);
        }
        if (mm.role !== undefined && !(typeof mm.role === 'string' && GROUP_ROLES.has(mm.role))) {
          throw new Error(`PackApi: manifest at ${file}: member '${mm.id}' of '${g.path}' has an unknown role (admin or member)`);
        }
        const member: { id: string; role?: 'admin' | 'member' } = { id: mm.id };
        if (mm.role !== undefined) member.role = mm.role as 'admin' | 'member';
        return member;
      });
    }
    out.groups.push(entry);
  }
  const title = req.title ?? [];
  if (!Array.isArray(title)) {
    throw new Error(`PackApi: manifest at ${file} has a malformed 'requires.title' (want a list)`);
  }
  for (const t of title as Array<Record<string, unknown>>) {
    if (!t || !isAbsolutePath(t.extent)) {
      throw new Error(`PackApi: manifest at ${file}: every requires.title entry needs an absolute 'extent'`);
    }
    const entry: RequiredTitle = { extent: t.extent };
    if (t.holder !== undefined) {
      const h = t.holder as Record<string, unknown> | null;
      if (h && typeof h === 'object' && isGroupPath(h.group)) {
        entry.holder = { kind: 'group', path: h.group };
      } else if (h && typeof h === 'object' && isAbsolutePath(h.organization)) {
        entry.holder = { kind: 'organization', templatePath: h.organization };
      } else if (h && typeof h === 'object' && Object.keys(h).length === 1 && typeof h.office === 'string' && h.office.length > 0) {
        entry.holder = { kind: 'office', office: h.office };
      } else {
        throw new Error(
          `PackApi: manifest at ${file}: title '${t.extent}' holder must be { group: </path> }, { organization: </path> } or { office: <key> }`,
        );
      }
    }
    if (t.landUse !== undefined) {
      if (typeof t.landUse !== 'string' || !LandUses.isLandUse(t.landUse)) {
        throw new Error(
          `PackApi: manifest at ${file}: title '${t.extent}' declares unknown landUse ` +
            `'${String(t.landUse)}' (expected one of ${LandUses.ALL.join(', ')})`,
        );
      }
      entry.landUse = t.landUse;
    }
    if (t.areaM2 !== undefined) {
      if (typeof t.areaM2 !== 'number' || !(t.areaM2 > 0)) {
        throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' has a non-positive areaM2`);
      }
      entry.areaM2 = t.areaM2;
    }
    if (t.readers !== undefined) {
      if (t.readers !== 'private' && t.readers !== 'public') {
        throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' readers must be private or public`);
      }
      entry.readers = t.readers;
    }
    if (t.feeder !== undefined) {
      if (typeof t.feeder !== 'string' || t.feeder.length === 0) {
        throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' has a malformed feeder`);
      }
      entry.feeder = t.feeder;
    }
    if (t.powerBand !== undefined) {
      if (
        typeof t.powerBand !== 'string' ||
        !(POWER_BANDS as readonly string[]).includes(t.powerBand)
      ) {
        throw new Error(
          `PackApi: manifest at ${file}: title '${t.extent}' declares unknown powerBand ` +
            `'${String(t.powerBand)}' (expected one of ${POWER_BANDS.join(', ')})`,
        );
      }
      entry.powerBand = t.powerBand;
    }
    if (t.waterSource !== undefined) {
      if (
        typeof t.waterSource !== 'string' ||
        (t.waterSource !== 'none' && !isAbsolutePath(t.waterSource))
      ) {
        throw new Error(
          `PackApi: manifest at ${file}: title '${t.extent}' has a malformed waterSource ` +
            `(expected 'none' or an absolute template path)`,
        );
      }
      entry.waterSource = t.waterSource;
    }
    if (t.wasteSink !== undefined) {
      if (
        typeof t.wasteSink !== 'string' ||
        (t.wasteSink !== 'none' && !isAbsolutePath(t.wasteSink))
      ) {
        throw new Error(
          `PackApi: manifest at ${file}: title '${t.extent}' has a malformed wasteSink ` +
            `(expected 'none' or an absolute template path)`,
        );
      }
      entry.wasteSink = t.wasteSink;
    }
    if (t.amenities !== undefined) {
      try {
        entry.amenities = new Amenities(t.amenities, 'premises').toJSON();
      } catch (err) {
        throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' has malformed amenities: ${(err as Error).message}`);
      }
    }
    if (t.amenitiesAt !== undefined) {
      const at = t.amenitiesAt as Record<string, unknown> | null;
      if (at === null || typeof at !== 'object' || Array.isArray(at)) {
        throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' has a malformed amenitiesAt (want a record of place paths)`);
      }
      const places: Record<string, AmenityRecord> = {};
      for (const [place, raw] of Object.entries(at)) {
        if (place !== t.extent && !place.startsWith(`${t.extent}/`)) {
          throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' amenitiesAt names '${place}', which is not under its extent`);
        }
        try {
          places[place] = new Amenities(raw).toJSON();
        } catch (err) {
          throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' amenitiesAt '${place}': ${(err as Error).message}`);
        }
      }
      entry.amenitiesAt = places;
    }
    if (t.powerSource !== undefined) {
      if (typeof t.powerSource !== 'string' || !isAbsolutePath(t.powerSource)) {
        throw new Error(
          `PackApi: manifest at ${file}: title '${t.extent}' has a malformed powerSource ` +
            `(expected an absolute template path)`,
        );
      }
      entry.powerSource = t.powerSource;
    }
    if (t.powerOrder !== undefined) {
      if (
        !Array.isArray(t.powerOrder) ||
        t.powerOrder.some((p: unknown) => typeof p !== 'string' || !isAbsolutePath(p))
      ) {
        throw new Error(
          `PackApi: manifest at ${file}: title '${t.extent}' has a malformed powerOrder ` +
            `(expected a list of absolute template paths)`,
        );
      }
      entry.powerOrder = [...t.powerOrder];
    }
    if (t.demandResponse !== undefined) {
      if (typeof t.demandResponse !== 'boolean') {
        throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' has a malformed demandResponse`);
      }
      entry.demandResponse = t.demandResponse;
    }
    if (t.powerPayer !== undefined) {
      if (typeof t.powerPayer !== 'string' || !isAbsolutePath(t.powerPayer)) {
        throw new Error(
          `PackApi: manifest at ${file}: title '${t.extent}' has a malformed powerPayer ` +
            `(expected an absolute identity path)`,
        );
      }
      entry.powerPayer = t.powerPayer;
    }
    if (t.parentParcel !== undefined) {
      if (!isAbsolutePath(t.parentParcel)) {
        throw new Error(`PackApi: manifest at ${file}: title '${t.extent}' has a malformed parentParcel`);
      }
      entry.parentParcel = t.parentParcel;
    }
    out.title.push(entry);
  }
  return out;
}

function readBoot(m: Record<string, unknown>, file: string): PackBootEntry[] {
  if (m.boot === undefined) return [];
  if (!Array.isArray(m.boot)) {
    throw new Error(`PackApi: manifest at ${file} has a malformed 'boot' (want a list)`);
  }
  return (m.boot as Array<Record<string, unknown>>).map((b) => {
    if (!b || typeof b !== 'object') {
      throw new Error(`PackApi: manifest at ${file}: every boot entry is an object`);
    }
    for (const k of Object.keys(b)) {
      if (!['template', 'role', 'reason', 'dependsOn'].includes(k)) {
        throw new Error(
          `PackApi: manifest at ${file}: boot entry has an unknown key '${k}' (known: template, role, reason, dependsOn)`,
        );
      }
    }
    if (!isAbsolutePath(b.template)) {
      throw new Error(`PackApi: manifest at ${file}: every boot entry needs an absolute 'template'`);
    }
    if (typeof b.role !== 'string' || !BOOT_ROLES.has(b.role)) {
      throw new Error(`PackApi: manifest at ${file}: boot entry '${b.template}' role must be sync-read or producer`);
    }
    if (typeof b.reason !== 'string' || b.reason.trim().length === 0) {
      throw new Error(`PackApi: manifest at ${file}: boot entry '${b.template}' needs a 'reason'`);
    }
    const entry: PackBootEntry = { template: b.template, role: b.role as PackBootEntry['role'], reason: b.reason.trim() };
    if (b.dependsOn !== undefined) {
      if (!Array.isArray(b.dependsOn) || b.dependsOn.some((d) => typeof d !== 'string')) {
        throw new Error(`PackApi: manifest at ${file}: boot entry '${b.template}' dependsOn must be string[]`);
      }
      entry.dependsOn = b.dependsOn as string[];
    }
    return entry;
  });
}

function readMaintainers(m: Record<string, unknown>, root: string, file: string): PackMaintainers {
  if (m.maintainers === undefined) return defaultMaintainers(root);
  const v = m.maintainers;
  if (isGroupPath(v)) return { group: v };
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    if (isGroupPath(o.group) && o.organization === undefined) {
      return { group: o.group };
    }
    if (isAbsolutePath(o.organization) && o.group === undefined) {
      return { organization: o.organization };
    }
  }
  throw new Error(
    `PackApi: manifest at ${file} has a malformed 'maintainers' (want a group's path, { group: </path> } or { organization: </path> })`,
  );
}

function readManifest(root: string): PackManifest {
  const file = join(root, 'pack.yaml');
  const raw = readFileSync(file, 'utf-8');
  const parsed = YAML.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`PackApi: malformed manifest at ${file}: expected an object`);
  }
  const m = parsed as Record<string, unknown>;
  for (const k of Object.keys(m)) {
    if (!MANIFEST_KEYS.has(k)) {
      throw new Error(
        `PackApi: manifest at ${file} has an unknown key '${k}' (known: ${[...MANIFEST_KEYS].join(', ')})`,
      );
    }
  }
  if (typeof m.id !== 'string' || m.id.length === 0) {
    throw new Error(`PackApi: manifest at ${file} is missing a string 'id'`);
  }
  if (typeof m.version !== 'string') {
    throw new Error(`PackApi: manifest at ${file} is missing a string 'version'`);
  }
  const docRoot = m.root ?? `/${m.id}`;
  if (
    typeof docRoot !== 'string' ||
    !docRoot.startsWith('/') ||
    docRoot.length < 2 ||
    docRoot.endsWith('/')
  ) {
    throw new Error(
      `PackApi: manifest at ${file} has a malformed 'root' (want an absolute path like '/${m.id}')`,
    );
  }
  if (m.testOnly !== undefined && typeof m.testOnly !== 'boolean') {
    throw new Error(`PackApi: manifest at ${file} has a malformed 'testOnly' (want true or false)`);
  }
  return {
    id: m.id,
    version: m.version,
    description: typeof m.description === 'string' ? m.description : undefined,
    // Derived from `package.json` by `resolvePack` — never a manifest key.
    dependsOn: [],
    root: docRoot,
    requires: readRequires(m, file),
    boot: readBoot(m, file),
    maintainers: readMaintainers(m, docRoot, file),
    testOnly: m.testOnly === true,
  };
}

/** Resolve a pack root dir to a {@link ResolvedPack}. */
function resolvePack(root: string): ResolvedPack {
  const manifest = readManifest(root);
  manifest.dependsOn = dependsOnOf(root);
  const src = join(root, 'src');
  const srcRoot = existsSync(src) && statSync(src).isDirectory() ? src : null;
  return { manifest, root, contentRoot: join(root, 'content'), srcRoot };
}

/**
 * The namespace roots a pack's `src/` backs: its manifest root + every
 * title claim — minus any root that lies UNDER another root of the same
 * pack. A locality pack claims extents inside its own root
 * (`/world/terminus/eternal` claims `/world/terminus/eternal/duncan-hall`), and a
 * descendant root would misdirect longest-prefix class resolution into
 * the wrong `src/` subpath (`duncan-hall/DormWarren` would be looked up
 * as `DormWarren`). One `src/`, one covering root.
 */
function namespaceRootsOf(manifest: PackManifest): string[] {
  const all = new Set<string>([manifest.root]);
  for (const t of manifest.requires.title) all.add(t.extent);
  return [...all].filter(
    (r) => ![...all].some((other) => other !== r && underExtent(r, other)),
  );
}

/**
 * Publish every capability pack's `src/` to the class-namespace table
 * (`ModuleApi.registerPackSource`), which `StuffApi.resolveClassFile`
 * and the URL normaliser read. Idempotent; runs on every discovery,
 * BEFORE `requires-kernel` imports anything.
 */
function registerSources(packs: ResolvedPack[]): void {
  for (const p of packs) {
    if (!p.srcRoot) continue;
    for (const ns of namespaceRootsOf(p.manifest)) {
      ModuleApi.registerPackSource(p.srcRoot, ns);
    }
    registerPackMixins(p);
  }
}

/**
 * ⭐⭐ **The mixin-namespace federation, pack side.**
 *
 * Every `static _mixinName` a pack declares under its `src/` becomes a
 * name a `requires:` may use — which is what lets `ship.yaml` say
 * `requires: [ShipmentDeskMixin]` about a mixin the kernel's `Mixins`
 * const could never contain and a pack may not edit. The refusal
 * sentence rides along from the `static _mixinRefusal` beside it, for
 * the same reason: `MixinRefusals` is a kernel const.
 *
 * ⚠ **Here, at discovery, and not at install.** The offline command
 * preload (a unit test, a stripped boot) parses every pack's command
 * views with nothing installed; registering at install put the names in
 * after the only reader that needed them had already thrown. Discovery
 * runs first in both paths.
 *
 * ⚠ **This reads the declaration as TEXT, and so does the gate.** The
 * runtime alternative — importing each module and walking `queryMixins`
 * — sees only what an installed pack's rows compose, which is a strict
 * subset and arrives too late. The declaration site is the truth; this
 * and `scripts/pack-roots.ts § declaredMixins` are its two readers, kept
 * honest by `lint:mixin-names`, which FAILS on any declaration it cannot
 * read rather than quietly counting one fewer.
 */
function registerPackMixins(pack: ResolvedPack): void {
  const src = pack.srcRoot;
  if (!src) return;
  for (const file of tsFilesUnder(src)) {
    let source: string;
    try {
      source = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (!source.includes('_mixinName')) continue;
    // ⚠ Matched to the SAME quote character it opened with — a class
    // matching any quote cut `"{} isn't a shipping desk"` at the
    // apostrophe, which is a truncation that reads as prose.
    const refusal = /^[ \t]*static\s+(?:override\s+)?_mixinRefusal\s*(?::[^=]+)?=\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/m
      .exec(source)?.[2]
      ?.replace(/\\(.)/g, '$1');
    // ⚠ Anchored at line start (after indentation) so a TSDoc line
    // DISCUSSING the static is not read as declaring one — the gate's
    // reader is anchored the same way, and must stay so.
    for (const m of source.matchAll(
      /^[ \t]*static\s+(?:override\s+)?_mixinName\s*(?::[^=]+)?=\s*([^;\n]+)/gm,
    )) {
      const name = mixinNameOf((m[1] ?? '').trim(), source);
      if (name) MixinApi.registerPackMixin(name, refusal, pack.manifest.id);
    }
  }
}

/** A quoted literal, or the value of a same-file `const NAME = '…'`. */
function mixinNameOf(expr: string, source: string): string | null {
  const lit = /^['"`]([^'"`]+)['"`]/.exec(expr);
  if (lit) return lit[1] ?? null;
  const id = /^[A-Za-z_$][\w$]*/.exec(expr);
  if (!id) return null;
  return (
    new RegExp(
      `const\\s+${id[0]}\\s*(?::[^=]+)?=\\s*['"\`]([^'"\`]+)['"\`]`,
    ).exec(source)?.[1] ?? null
  );
}

/** Every `.ts` module under a directory, `__tests__` excluded. */
function tsFilesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
        walk(full);
      } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
        out.push(full);
      }
    }
  };
  walk(dir);
  return out;
}

/**
 * Order packs so every pack's `dependsOn` ids precede it. Stable
 * (input order breaks ties); throws on an unsatisfiable cycle. With one
 * pack this is a passthrough.
 */
function orderByDependsOn(packs: ResolvedPack[]): ResolvedPack[] {
  // Pack zero sorts first regardless (a stable tiebreak): its claims are
  // the hosts every other pack's coverage rides on.
  packs = [...packs].sort((a, b) =>
    a.manifest.id === PLATFORM_PACK ? -1 : b.manifest.id === PLATFORM_PACK ? 1 : 0,
  );
  const byId = new Map(packs.map((p) => [p.manifest.id, p]));
  const ordered: ResolvedPack[] = [];
  const done = new Set<string>();
  const visiting = new Set<string>();
  const visit = (p: ResolvedPack): void => {
    if (done.has(p.manifest.id)) return;
    if (visiting.has(p.manifest.id)) {
      throw new Error(
        `PackApi: dependency cycle through pack '${p.manifest.id}'`,
      );
    }
    visiting.add(p.manifest.id);
    for (const depId of p.manifest.dependsOn) {
      const dep = byId.get(depId);
      if (dep) visit(dep); // unknown deps: ignored in v1 (single-pack scope)
    }
    visiting.delete(p.manifest.id);
    done.add(p.manifest.id);
    ordered.push(p);
  };
  for (const p of packs) visit(p);
  return ordered;
}

const PLATFORM_PACK = 'platform';

/**
 * The D10 install filter: `SAXONBERG_PACKS=platform,expression` (comma-
 * separated ids; unset = every discovered pack). Applied AFTER ordering;
 * an id no shipped pack provides throws at boot. Read from the ambient
 * environment (obj/api is the importing tier; a global is not an import).
 */
function packFilter(): ReadonlySet<string> | null {
  const raw = process.env.SAXONBERG_PACKS;
  if (raw === undefined || raw.trim().length === 0) return null;
  return new Set(raw.split(',').map((s) => s.trim()).filter((s) => s.length > 0));
}

/**
 * ⭐ The test-only gate (test-world-lifecycle D1). A pack whose manifest says
 * `testOnly: true` is the test suite's own scaffold: it installs ONLY in a
 * test environment (`SecurityApi.isTestEnvironment()` — the wire runner's
 * world, CI's, the soak lane's, a unit test) and is refused everywhere else,
 * so the live world can never hold it. Enforced here, in the one function
 * every reader of the pack set goes through, so no caller can forget.
 *
 * - a pack that is NOT test-only and depends on one throws, in every world
 *   (a live pack can never come to need a fixture);
 * - outside a test environment a test-only pack is dropped from the set, and
 *   `SAXONBERG_PACKS` naming one throws.
 */
function testOnlyRefusals(all: ResolvedPack[]): ResolvedPack[] {
  const testOnly = new Set(all.filter((p) => p.manifest.testOnly).map((p) => p.manifest.id));
  for (const p of all) {
    if (p.manifest.testOnly) continue;
    const dep = p.manifest.dependsOn.find((d) => testOnly.has(d));
    if (dep) {
      throw new Error(
        `PackApi: '${p.manifest.id}' depends on '${dep}', a test-only pack — ` +
          `a pack a live world installs can never need a test fixture`,
      );
    }
  }
  return SecurityApi.isTestEnvironment() ? [] : all.filter((p) => p.manifest.testOnly);
}

/**
 * Say, once per boot and per pack, that a test-only pack was refused — and,
 * when an earlier test boot installed it into this database, that its rows
 * remain (nothing deletes them: no migration).
 */
async function reportTestOnlyRefusals(refused: ResolvedPack[]): Promise<void> {
  for (const p of refused) {
    const id = p.manifest.id;
    const record = await loadRecord(id);
    let tail = '';
    if (record) {
      const rows = (await PersistApi.find(Collections.Content, { sourcePack: id })).length;
      tail = `; ${rows} row(s) from an earlier test boot remain in this database`;
    }
    console.warn(
      `PackApi: '${id}' REFUSED — a test-only pack installs only in a test world ` +
        `(SAXONBERG_TEST_WORLD=1)${tail}`,
    );
  }
}

/** Every shipped pack, ordered, with no test-only gate and no filter applied. */
function discoverAll(packRoots?: string[]): ResolvedPack[] {
  let roots = packRoots;
  if (!roots) {
    const deployment = deploymentRootDir();
    roots = packNamesFromDeployment(deployment).map((n) =>
      resolvePackRootByName(n, deployment),
    );
  }
  return orderByDependsOn(roots.map(resolvePack));
}

/** Discover + order the shipped packs (or use explicit roots for tests). */
function discover(packRoots?: string[]): ResolvedPack[] {
  const all = discoverAll(packRoots);
  const refused = new Set(testOnlyRefusals(all).map((p) => p.manifest.id));
  const ordered = all.filter((p) => !refused.has(p.manifest.id));
  registerSources(ordered);
  const filter = packFilter();
  if (!filter) return ordered;
  const known = new Set(all.map((p) => p.manifest.id));
  for (const id of filter) {
    if (!known.has(id)) {
      throw new Error(`PackApi: SAXONBERG_PACKS names '${id}', which no shipped pack provides`);
    }
    if (refused.has(id)) {
      throw new Error(
        `PackApi: SAXONBERG_PACKS names '${id}', a test-only pack — this is not a test world ` +
          `(SAXONBERG_TEST_WORLD=1)`,
      );
    }
  }
  return ordered.filter((p) => filter.has(p.manifest.id));
}

/**
 * Every shipped pack, ordered, ignoring `SAXONBERG_PACKS` — the kind
 * declarations every pack ships are read whether or not this boot installs
 * the pack (a declared kind reserves its dir everywhere).
 */
function discoverUnfiltered(packRoots?: string[]): ResolvedPack[] {
  // No SAXONBERG_PACKS filter — but the test-only gate still applies: a live
  // world never reads a fixture pack's kind declarations.
  const all = discoverAll(packRoots);
  const refused = new Set(testOnlyRefusals(all).map((p) => p.manifest.id));
  const ordered = all.filter((p) => !refused.has(p.manifest.id));
  registerSources(ordered);
  return ordered;
}

// --- content walk ----------------------------------------------------------

/** Map a content file to its template path: `content/stuff/thing/x.yaml` → `/stuff/thing/x`. */
function fileToTemplatePath(contentRoot: string, file: string): string {
  const rel = relative(contentRoot, file).replace(/\.yaml$/, '');
  return '/' + rel.split(/[\\/]/).join('/');
}

/**
 * Recursively yield `.<ext>` files under `dir` (skips dotfiles). A dir
 * named in `skipDirs` is not descended — the domain walk skips `cmd`
 * (a locality's command views are the command-view kind, not templates).
 */
function* walkFiles(
  dir: string,
  ext: string,
  skipViewDirs = false,
  depth = 0,
): Generator<string> {
  const inTree = skipViewDirs ? inTreeDirNames() : null;
  // The template walk starts at a top-level folder: a kind's dir directly in
  // it is that kind's documents (`shippedKindDirNames`).
  const kindDirs = skipViewDirs && depth === 0 ? shippedKindDirNames() : null;
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.startsWith('.')) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      // An in-tree kind's dir (`cmd`, `ops`, `offices`) holds DOCUMENTS —
      // unless it sits under `idea`, where `cmd` is the controller-template
      // mirror (see `isViewPath`).
      if (inTree?.has(entry) && basename(dir) !== 'idea') continue;
      if (kindDirs?.has(entry)) continue;
      yield* walkFiles(full, ext, skipViewDirs, depth + 1);
    } else if (st.isFile() && entry.endsWith(`.${ext}`)) yield full;
  }
}

/** Recursively yield `.yaml` files under `dir` (skips dotfiles). */
function* walkYaml(dir: string): Generator<string> {
  yield* walkFiles(dir, 'yaml');
}

/** Parse one YAML file to a plain object, or throw a pack-labelled error. */
function readYamlObject(pack: ResolvedPack, file: string, what: string): Record<string, unknown> {
  const raw = readFileSync(file, 'utf-8');
  const parsed = YAML.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(
      `PackApi: pack '${pack.manifest.id}': malformed ${what} at ${file}`,
    );
  }
  return parsed as Record<string, unknown>;
}

/**
 * Read one shipped kind's files: every `<dir>/` for a kind shipped by dir —
 * `content/<dir>/` and one folder down (`content/<culture>/<dir>/`,
 * `nestedKindDirs`) — or every `<inTree>/` dir anywhere in a tree (command
 * views' `cmd`); either way keyed by the content-relative path. A `.yaml`
 * file's object becomes `data` (the file's place under the kind's dir IS its name —
 * `aromas/works/smoke/peat-smoke.yaml` is stored at `<root>/aromas/works/smoke/peat-smoke`;
 * nothing in the file names it); an `.msh` file becomes `data: { source }`.
 * The shape is checked here against the declaration's `fields:`; the
 * meaning is the kind's service's (`meaningFailures`, before any write).
 */
function readDocumentKind(pack: ResolvedPack, kind: DocumentKind): DocumentFile[] {
  const shipped = kind.shipped();
  if (shipped === null) return [];
  const out: DocumentFile[] = [];
  const root = pack.manifest.root;
  const files: Array<{ file: string; relKey: string }> = [];
  if (shipped.dir !== undefined) {
    // The kind's dir at the content root, and one folder down
    // (`shippedKindDirNames`): a file's key is its content-relative path.
    const dirs = [join(pack.contentRoot, shipped.dir), ...nestedKindDirs(pack.contentRoot, shipped.dir)];
    for (const dir of dirs) {
      for (const file of walkFiles(dir, shipped.ext)) {
        const rel = relative(pack.contentRoot, file).replace(new RegExp(`\\.${shipped.ext}$`), '');
        files.push({ file, relKey: rel.split(/[\\/]/).join('/') });
      }
    }
  } else if (shipped.inTree !== undefined) {
    // Every tree's own `<inTree>/` dirs (`platform/cmd/<category>/`, a
    // locality's `world/<…>/cmd/`, an industry's `trade/<…>/cmd/`) — the
    // same rule for every tree (the template walk skips these dirs).
    for (const e of readdirSync(pack.contentRoot, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      if (e.name !== shipped.inTree && nonTemplateDirs().has(e.name)) continue;
      for (const file of walkFiles(join(pack.contentRoot, e.name), shipped.ext)) {
        const rel = relative(pack.contentRoot, file).split(/[\\/]/).join('/');
        if (!isInTreePath(rel.split('/'), shipped.inTree)) continue;
        if (rel.split('/').includes('__tests__')) continue;
        files.push({ file, relKey: rel.replace(new RegExp(`\\.${shipped.ext}$`), '') });
      }
    }
  }
  for (const { file, relKey } of files) {
    // A kind shipped by dir lives under the pack root; an in-tree kind's
    // path is its content-relative key (the dispatcher's key).
    let key = `/${relKey}`;
    let path = shipped.dir !== undefined ? root + key : key;
    let data: Record<string, unknown>;
    if (shipped.ext === 'yaml') {
      data = readYamlObject(pack, file, `${kind.getName()} document`);
      if (shipped.at === 'path') {
        // ⭐ Each file names its own path (bodies B4 — the subject files'
        // rule, D20, as a trait); its name is that path's leaf, so a row
        // finds its record key again by its path alone.
        const named = atPathOf(pack, kind, file, data);
        data = { ...data };
        delete data.path;
        path = named;
        key = `/${shipped.dir}/${named.slice(named.lastIndexOf('/') + 1)}`;
      }
      const shape = kind.fieldFailures(data);
      if (shape.length > 0) {
        throw new Error(
          `PackApi: pack '${pack.manifest.id}': ${kind.getName()} document at ${file}: ${shape.join('; ')}`,
        );
      }
    } else {
      data = { source: readFileSync(file, 'utf-8') };
    }
    out.push({ key, path, data, relFile: relative(pack.root, file) });
  }
  return out;
}

/**
 * The path a `shipped … at: path` file names (`path:`), checked: absolute,
 * no trailing slash, and its leaf the file's own name.
 */
function atPathOf(pack: ResolvedPack, kind: DocumentKind, file: string, data: Record<string, unknown>): string {
  const where = `pack '${pack.manifest.id}': ${kind.getName()} document at ${file}`;
  const named = data.path;
  if (typeof named !== 'string' || !/^\/[^\s]+[^/]$/.test(named)) {
    throw new Error(`PackApi: ${where} is missing a 'path' (where the ${kind.getName()} lives)`);
  }
  const leaf = basename(file).replace(/\.yaml$/, '');
  if (named.slice(named.lastIndexOf('/') + 1) !== leaf) {
    throw new Error(`PackApi: ${where}: its file is named for its path's leaf ('${named}' wants ${named.slice(named.lastIndexOf('/') + 1)}.yaml)`);
  }
  return named;
}

/**
 * ⭐ The meaning check, before any write: every shipped document of a
 * catalogued kind goes through its service's `parse` (`DocumentApi.checkMeaning`
 * — the store's own check) — shape is the declaration's `fields:`, meaning
 * is the catalogue's. What it points at is looked for among `installed`, the
 * packs this one is installed beside, and then in the store. A failure fails the
 * shipping pack.
 */
async function meaningFailures(packs: ReadPack[], installed: ReadPack[] = packs): Promise<Map<string, PackFailure>> {
  const failures = new Map<string, PackFailure>();
  const shipped = new Map<string, PointedAt>();
  for (const rp of installed) {
    for (const [kind, files] of rp.content.documents) for (const f of files) shipped.set(f.path, { kind, data: f.data });
  }
  const beside = (path: string): PointedAt | null => shipped.get(path) ?? null;
  for (const kind of activeDocumentKinds()) {
    if (kind.servedBy() === null) continue;
    for (const rp of packs) {
      const id = rp.pack.manifest.id;
      if (failures.has(id)) continue;
      for (const f of (rp.content.documents.get(kind.getName()) ?? []) as DocumentFile[]) {
        try {
          await DocumentApi.checkMeaning(kind, f.data, f.path, beside);
        } catch (err) {
          // @quiet not silent: the error becomes the pack's recorded `read` failure (named, with the file).
          failures.set(id, {
            step: 'read',
            error: `PackApi: pack '${id}': ${kind.getName()} document at ${f.relFile}: ${(err as Error).message}`,
            file: f.relFile,
          });
          break;
        }
      }
    }
  }
  return failures;
}

/** Classify a pack's `content/` tree by subdir convention. */

function readContent(pack: ResolvedPack): PackContent {
  const domain: DomainFile[] = [];
  // The template kind is EVERY `.yaml` under `content/` outside the
  // declared non-template kind dirs (wave 3): a pack ships a row at the
  // path its file mirrors, wherever in the tree that path lives —
  // `content/corpo/aevex/organization.yaml` → `/corpo/aevex/organization`, `content/home.yaml` →
  // `/home`, `content/wiki/main.yaml` → `/wiki/main` (the namespace ZONE
  // rows; the wiki PAGES beside them are `.md`, a different extension,
  // read by the wiki kind below). `cmd/` is skipped at ANY depth — a
  // command view has no `class:` and is the command-view document kind —
  // and so is a shipped kind's dir one folder down (`shippedKindDirNames`).
  const kindDirs = nonTemplateDirs();
  const topLevel = readdirSync(pack.contentRoot, { withFileTypes: true }).filter(
    (e) => !e.name.startsWith('.'),
  );
  const templateFiles: string[] = [];
  for (const e of topLevel) {
    const full = join(pack.contentRoot, e.name);
    if (e.isDirectory()) {
      if (kindDirs.has(e.name)) continue;
      templateFiles.push(...walkFiles(full, 'yaml', true));
    } else if (e.isFile() && e.name.endsWith('.yaml')) {
      templateFiles.push(full);
    }
  }
  for (const file of templateFiles) {
    const raw = readFileSync(file, 'utf-8');
    const parsed = YAML.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(
        `PackApi: pack '${pack.manifest.id}': malformed content at ${file}`,
      );
    }
    const doc = parsed as Record<string, unknown>;
    // ⭐ A row states a `class` OR names a parent with `extends:` — a
    // child states only what differs, and that is exactly the row a
    // protowizard may author. Neither is still a throw.
    if (typeof doc.class !== 'string' && typeof doc.extends !== 'string') {
      throw new Error(
        `PackApi: pack '${pack.manifest.id}': content at ${file} is missing ` +
          `a string 'class' (or an 'extends' naming a parent row)`,
      );
    }
    domain.push({
      path: fileToTemplatePath(pack.contentRoot, file),
      class: typeof doc.class === 'string' ? doc.class : undefined,
      extends: typeof doc.extends === 'string' ? doc.extends : undefined,
      ...(doc.abstract === true ? { abstract: true as const } : {}),
      data:
        doc.data && typeof doc.data === 'object' && !Array.isArray(doc.data)
          ? (doc.data as Record<string, unknown>)
          : {},
      relFile: relative(pack.root, file),
    });
  }
  // Settings — `{ settings: [{key, value}] }` per section file.
  const settings: SettingsFile[] = [];
  for (const file of walkYaml(join(pack.contentRoot, 'settings'))) {
    const doc = readYamlObject(pack, file, 'settings file');
    const raw = Array.isArray(doc.settings) ? (doc.settings as unknown[]) : null;
    if (!raw) {
      throw new Error(
        `PackApi: pack '${pack.manifest.id}': settings file at ${file} needs a 'settings' list`,
      );
    }
    const entries: Array<{ key: string; value: string }> = [];
    for (const e of raw) {
      const entry = e as Record<string, unknown> | null;
      if (!entry || typeof entry.key !== 'string' || entry.key.length === 0) {
        throw new Error(
          `PackApi: pack '${pack.manifest.id}': malformed entry in ${file}: missing 'key'`,
        );
      }
      entries.push({ key: entry.key, value: String(entry.value ?? '') });
    }
    settings.push({
      key: `/settings/${basename(file).replace(/\.yaml$/, '')}`,
      entries,
      relFile: relative(pack.root, file),
    });
  }

  // Subjects — each file names its own path (the floor build, D20).
  const subjects: SubjectFile[] = [];
  for (const file of walkYaml(join(pack.contentRoot, 'subjects'))) {
    const doc = readYamlObject(pack, file, 'subject');
    const where = `pack '${pack.manifest.id}': subject at ${file}`;
    if (typeof doc.name !== 'string' || doc.name.trim().length === 0) {
      throw new Error(`PackApi: ${where} is missing a string 'name'`);
    }
    if (typeof doc.path !== 'string' || !/^\/[^\s]+[^/]$/.test(doc.path)) {
      throw new Error(`PackApi: ${where} is missing a 'path' (where the subject lives)`);
    }
    if (doc.audience !== undefined) {
      throw new Error(`PackApi: ${where}: a subject's readers are its path's (\`title readers\`), not an 'audience'`);
    }
    const surfaces: Record<string, Record<string, unknown>> = {};
    if (doc.board === true) surfaces['open-forum'] = {};
    if (doc.ordered === true) surfaces['ordered-forum'] = {};
    if (doc.channel === true) surfaces['open-chat'] = {};
    // ⭐ A feed (the inbox build, D19): a channel only its holder posts on.
    if (doc.posting !== undefined) {
      if (doc.channel !== true || (doc.posting !== 'open' && doc.posting !== 'holder')) {
        throw new Error(`PackApi: ${where}: 'posting' is a channel's, open or holder`);
      }
      surfaces['open-chat'] = { posting: doc.posting };
    }
    // …and one a reader hears only by joining it (D21).
    if (doc.follow !== undefined) {
      if (doc.channel !== true || (doc.follow !== 'everyone' && doc.follow !== 'joined')) {
        throw new Error(`PackApi: ${where}: 'follow' is a channel's, everyone or joined`);
      }
      surfaces['open-chat'] = { ...surfaces['open-chat'], follow: doc.follow };
    }
    const description = typeof doc.description === 'string' ? doc.description.trim() : '';
    // ⭐ A commons (`children: grant`) and a board's flairs (forums D16, D21).
    if (doc.children !== undefined && doc.children !== 'holder' && doc.children !== 'grant') {
      throw new Error(`PackApi: ${where}: 'children' is holder or grant`);
    }
    if (doc.flairs !== undefined && (!Array.isArray(doc.flairs) || doc.flairs.some((f) => typeof f !== 'string'))) {
      throw new Error(`PackApi: ${where}: 'flairs' is a list of words`);
    }
    const children = doc.children as 'holder' | 'grant' | undefined;
    const flairs = doc.flairs as string[] | undefined;
    subjects.push({
      key: `/subjects/${basename(file).replace(/\.yaml$/, '')}`,
      path: doc.path,
      data: {
        title: doc.name.trim(),
        ...(description ? { description } : {}),
        surfaces,
        ...(children !== undefined ? { children } : {}),
        ...(flairs !== undefined && flairs.length > 0 ? { flairs } : {}),
      },
      relFile: relative(pack.root, file),
    });
  }

  // Wiki pages — frontmatter + markdown body, one per `<ns>/<slug>.md`.
  const wiki: WikiFile[] = [];
  const wikiRoot = join(pack.contentRoot, 'wiki');
  for (const file of walkFiles(wikiRoot, 'md')) {
    const rel = relative(wikiRoot, file).replace(/\.md$/, '').split(/[\\/]/);
    if (rel.length !== 2) {
      throw new Error(
        `PackApi: pack '${pack.manifest.id}': wiki page at ${file} must be content/wiki/<namespace>/<slug>.md`,
      );
    }
    const [namespace, slug] = rel as [string, string];
    const { front, body } = splitFrontmatter(readFileSync(file, 'utf-8'), pack.manifest.id, file);
    wiki.push({ key: `/wiki/${namespace}/${slug}`, namespace, slug, front, body, relFile: relative(pack.root, file) });
  }

  // Document kinds — one enumerated reader per declared, un-gated kind.
  const documents = new Map<string, DocumentFile[]>();
  for (const kind of activeDocumentKinds()) {
    const files = readDocumentKind(pack, kind);
    if (files.length > 0) documents.set(kind.getName(), files);
  }

  const quantityYaml = join(pack.contentRoot, 'quantity', 'quantity-tags.yaml');
  return {
    root: pack.manifest.root,
    domain,
    settings,
    subjects,
    wiki,
    documents,
    quantityYaml: existsSync(quantityYaml) ? quantityYaml : null,
  };
}

/** Split `---\n<yaml>\n---\n<body>` into a validated frontmatter + the body verbatim. */
function splitFrontmatter(
  text: string,
  packId: string,
  file: string,
): { front: WikiFront; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) {
    throw new Error(`PackApi: pack '${packId}': wiki page at ${file} has no frontmatter block`);
  }
  const parsed = YAML.parse(m[1]!) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`PackApi: pack '${packId}': malformed frontmatter at ${file}`);
  }
  const raw = parsed as Record<string, unknown>;
  if (typeof raw.title !== 'string' || raw.title.trim().length === 0) {
    throw new Error(`PackApi: pack '${packId}': wiki page at ${file} needs a string 'title'`);
  }
  const front: WikiFront = { title: raw.title.trim() };
  if (raw.subject !== undefined) front.subject = subjectOf(raw.subject, packId, file);
  if (Array.isArray(raw.tags)) front.tags = stringArray(raw.tags);
  if (Array.isArray(raw.related)) front.related = stringArray(raw.related);
  if (typeof raw.spoilerLevel === 'number' && [0, 1, 2, 3].includes(raw.spoilerLevel)) {
    front.spoilerLevel = raw.spoilerLevel as 0 | 1 | 2 | 3;
  }
  return { front, body: m[2] ?? '' };
}

/**
 * A page's `subject:` checked at install (cms P3 — it was cast): a known
 * kind with its one `ref`, or a `composition` with a list of `refs`. An
 * unknown kind or a missing reference refuses the pack, naming the file.
 */
function subjectOf(raw: unknown, packId: string, file: string): WikiSubject | null {
  if (raw === null) return null;
  const refuse = (why: string): never => {
    throw new Error(`PackApi: pack '${packId}': wiki page at ${file}: ${why}`);
  };
  if (typeof raw !== 'object' || Array.isArray(raw)) return refuse('subject must be a map of kind and ref');
  const r = raw as Record<string, unknown>;
  const kind = r.kind;
  if (kind === 'composition') {
    const refs = Array.isArray(r.refs) ? r.refs.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [];
    if (refs.length < 2 || refs.length !== (r.refs as unknown[]).length) {
      return refuse('a composition subject needs refs: a list of two or more mixin names');
    }
    return { kind, refs: refs.map((x) => x.trim()) };
  }
  if (kind === 'template' || kind === 'mixin' || kind === 'command') {
    if (typeof r.ref !== 'string' || r.ref.trim() === '') return refuse(`a ${kind} subject needs a ref`);
    return { kind, ref: r.ref.trim() };
  }
  return refuse(`unknown subject kind '${String(kind)}' (one of ${SUBJECT_KINDS.join(', ')})`);
}

/** The inverse of {@link splitFrontmatter} — what `--export` writes. */
function renderFrontmatter(front: WikiFront, body: string): string {
  const out: Record<string, unknown> = { title: front.title };
  if (front.subject) out.subject = front.subject;
  if (front.tags && front.tags.length > 0) out.tags = front.tags;
  if (front.related && front.related.length > 0) out.related = front.related;
  if (front.spoilerLevel) out.spoilerLevel = front.spoilerLevel;
  return `---\n${YAML.stringify(out)}---\n${body}`;
}

/** Coerce a parsed YAML value to a string[] (non-strings dropped). */
function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === 'string');
}

// --- requires-kernel -------------------------------------------------------

/** Does `classPath` lie under one of the pack's own namespace roots? */
function inOwnNamespace(classPath: string, pack: ResolvedPack): boolean {
  return namespaceRootsOf(pack.manifest).some((ns) => underExtent(classPath, ns));
}

/**
 * Resolve every distinct backing class the pack's content names, before
 * any write, and record WHERE each resolved — the rung check. Aborts the
 * install when:
 *
 *   - a class does not resolve at all (the content-pack ↔ mod boundary:
 *     a pack assumes its classes exist);
 *   - a class in the pack's OWN namespace resolves nowhere and the pack
 *     ships no `src/` — it *claims data but ships code* (the mis-rung
 *     pack). Keyed on resolution origin, not path prefix: a pack whose
 *     rows name parked KERNEL classes under its own `/world/<x>` claim
 *     is a data pack and passes;
 *   - a class resolves into another pack's `src/` that this pack does
 *     not depend on (the one graph: the `package.json` line that lets
 *     the code import it is the line that orders the install).
 *
 * Returns the origin of every class, for the record and the boot line.
 */
async function assertClassesResolve(
  rp: ReadPack,
  set: InstallSet,
): Promise<Map<string, ClassResolution>> {
  const { pack } = rp;
  const packId = pack.manifest.id;
  const classes = new Map<string, string>(); // classPath -> first relFile
  for (const f of rp.content.domain) {
    if (f.class && !classes.has(f.class)) classes.set(f.class, f.relFile);
  }
  const origins = new Map<string, ClassResolution>();
  for (const [classPath, relFile] of classes) {
    let res: ClassResolution;
    try {
      res = StuffApi.resolveClassFile(classPath);
    } catch (cause) {
      throw unresolvedClass(packId, classPath, relFile, cause);
    }
    // The mis-rung pack: a class in the pack's OWN namespace that the
    // kernel tree does not hold, from a pack shipping no src/. Keyed on
    // what is on disk, never on a namespace list — a pack whose rows name
    // parked kernel classes under its own claim resolves and passes.
    if (
      res.origin === 'kernel' &&
      !existsSync(res.file) &&
      !pack.srcRoot &&
      inOwnNamespace(classPath, pack)
    ) {
      throw new Error(
        `PackApi: pack '${packId}' claims data but ships code: ` +
          `'${classPath}' lies in its own namespace ` +
          `'${namespaceRootsOf(pack.manifest).find((ns) => underExtent(classPath, ns))}' ` +
          `and the pack has no src/ (content file: ${relFile}). A pack ` +
          `whose classes are its own is a capability pack — ship them ` +
          `under src/ (see content-packs.md § The capability rung).`,
      );
    }
    if (res.origin !== 'kernel') {
      const owner = set.packOfSrcRoot.get(res.origin.srcRoot);
      if (owner !== undefined && owner !== packId && !pack.manifest.dependsOn.includes(owner)) {
        throw new Error(
          `PackApi: pack '${packId}' names class '${classPath}', which pack ` +
            `'${owner}' ships (content file: ${relFile}), but does not depend ` +
            `on it — add "@saxonberg/content-${owner}" to ${packId}'s ` +
            `package.json dependencies.`,
        );
      }
    }
    try {
      await StuffApi.loadClassByPath(classPath);
    } catch (cause) {
      throw unresolvedClass(packId, classPath, relFile, cause);
    }
    origins.set(classPath, res);
  }
  return origins;
}

/**
 * ⭐ Every `extends:` names a row this pack ships, or a row shipped by a
 * pack it **`dependsOn`** — the same rule classes obey, for the same
 * reason: the `package.json` line that lets you reach it is the line
 * that orders the install.
 *
 * ⚠ So a parent in a pack filtered out by `SAXONBERG_PACKS` is a THROWN
 * ERROR naming it, not a dangling link that resolves to nothing at the
 * first clone. Packs reconcile in topological order, so by the time a
 * child's rows are written its parent is already in the DB.
 */
function assertParentsResolve(rp: ReadPack, set: InstallSet): void {
  const { pack } = rp;
  const packId = pack.manifest.id;
  const own = new Set(rp.content.domain.map((f) => f.path));
  for (const f of rp.content.domain) {
    if (!f.extends) continue;
    if (f.extends === f.path) {
      throw new Error(
        `PackApi: pack '${packId}': ${f.relFile} extends itself.`,
      );
    }
    if (own.has(f.extends)) continue;
    let owner: string | undefined;
    for (const [id, paths] of set.shipped) {
      if (id !== packId && paths.has(f.extends)) {
        owner = id;
        break;
      }
    }
    if (owner === undefined) {
      throw new Error(
        `PackApi: pack '${packId}': ${f.relFile} extends '${f.extends}', ` +
          `which no pack in this install set ships. A parent row must be ` +
          `installed before its children — check the path, or check that ` +
          `the pack that ships it is installed (SAXONBERG_PACKS).`,
      );
    }
    if (!pack.manifest.dependsOn.includes(owner)) {
      throw new Error(
        `PackApi: pack '${packId}': ${f.relFile} extends '${f.extends}', ` +
          `which pack '${owner}' ships, but '${packId}' does not depend on ` +
          `it — add "@saxonberg/content-${owner}" to ${packId}'s ` +
          `package.json dependencies.`,
      );
    }
  }
}

function unresolvedClass(packId: string, classPath: string, relFile: string, cause: unknown): Error {
  return new Error(
    `PackApi: pack '${packId}' requires class '${classPath}' which does ` +
      `not resolve (content file: ${relFile}). Install aborted — a ` +
      `content pack assumes its classes exist (see content-packs.md). ` +
      `[${cause instanceof Error ? cause.message : String(cause)}]`,
  );
}

/** The rung a pack sits at — a fact about its `src/`, never a claim. */
function rungOf(pack: ResolvedPack): 'capability' | 'data' {
  return pack.srcRoot ? 'capability' : 'data';
}

/** Every module file under a pack's `src/` (tests excluded), `src/`-relative with forward slashes. */
function* srcFilesOf(srcRoot: string): Generator<string> {
  for (const file of walkFiles(srcRoot, 'ts')) {
    const rel = relative(srcRoot, file).split(/[\\/]/).join('/');
    if (rel.split('/').includes('__tests__')) continue;
    if (rel.endsWith('.d.ts')) continue;
    yield rel;
  }
}

/** `src/`-relative file → sha256 of its source: what the record remembers as the code it installed against. */
function codeVersionsOf(pack: ResolvedPack): Record<string, string> {
  const out: Record<string, string> = {};
  if (!pack.srcRoot) return out;
  for (const rel of [...srcFilesOf(pack.srcRoot)].sort()) {
    out[rel] = hashOf(readFileSync(join(pack.srcRoot, rel), 'utf-8'));
  }
  return out;
}

/** The `src/`-relative files whose on-disk hash differs from `recorded` (new files included). */
function staleCodeOf(pack: ResolvedPack, recorded: Record<string, string> | undefined): string[] {
  const now = codeVersionsOf(pack);
  const was = recorded ?? {};
  return Object.keys(now).filter((rel) => was[rel] !== now[rel]).sort();
}

/**
 * Every brain path a row's `data` names. A brain is code the way a
 * `class:` is, but it is named from inside the `behaviors[]` list, so
 * the dead-code report has to look there too.
 *
 * ⚠ Other executable paths are still named in ways this does not read —
 * the door/exit classes an institution mints, for one, which is why the
 * residence and test-fixtures packs still report four each. That
 * is a wider fix and a slate line, not a silent widening here.
 */
function brainsNamedBy(data: Record<string, unknown>): string[] {
  const behaviors = data.behaviors;
  if (!Array.isArray(behaviors)) return [];
  const out: string[] = [];
  for (const entry of behaviors) {
    if (typeof entry !== 'object' || entry === null) continue;
    const brain = (entry as { brain?: unknown }).brain;
    if (typeof brain === 'string' && brain.length > 0) out.push(brain);
  }
  return out;
}

/** The class path a pack `src/` file backs: `<root>/<rel-without-ext>`. */
function classPathOfSrcFile(root: string, rel: string): string {
  return `${root}/${rel.replace(/\.ts$/, '')}`;
}

/**
 * The capability rung's third rule, after install: every class a pack's
 * `src/` exports that no row of any pack in the install set names is
 * REPORTED — console + a diagnostic — never a failure. Dead code in a
 * pack is a review finding.
 */
async function reportUnreferencedClasses(read: ReadPack[]): Promise<void> {
  const named = new Set<string>();
  for (const rp of read) {
    for (const f of rp.content.domain) {
      if (f.class) named.add(f.class);
      // ⚠ A BRAIN is named in `data.behaviors[].brain`, not in `class:`,
      // so a pack that ships one read as dead code until this line
      // existed. Found when the world-scan build moved the `maintains`
      // brain into the residence pack and the installer immediately
      // reported it unreferenced — while `katie.yaml` and `walter.yaml`
      // both name it.
      for (const brain of brainsNamedBy(f.data)) named.add(brain);
    }
  }
  for (const rp of read) {
    const { pack } = rp;
    if (!pack.srcRoot) continue;
    const unreferenced: string[] = [];
    for (const rel of srcFilesOf(pack.srcRoot)) {
      const candidates = namespaceRootsOf(pack.manifest).map((ns) => classPathOfSrcFile(ns, rel));
      if (!candidates.some((c) => named.has(c))) {
        unreferenced.push(classPathOfSrcFile(pack.manifest.root, rel));
      }
    }
    if (unreferenced.length === 0) continue;
    const message =
      `pack '${pack.manifest.id}' ships ${unreferenced.length} class(es) no row of any ` +
      `installed pack names: ${unreferenced.join(', ')} — dead code in a pack is a review finding`;
    console.warn(`PackApi: ${message}`);
    await DiagnosticApi.record({
      path: null,
      severity: 'warning',
      channel: `pack.${pack.manifest.id}`,
      message,
    });
  }
}

// --- reconcile -------------------------------------------------------------

/** Order-insensitive deep equality for stored vs file `data`. */
function canonical(value: unknown): string {
  const seen = new WeakSet<object>();
  const norm = (v: unknown): unknown => {
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v as object)) return null;
    seen.add(v as object);
    if (Array.isArray(v)) return v.map(norm);
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      out[k] = norm((v as Record<string, unknown>)[k]);
    }
    return out;
  };
  return JSON.stringify(norm(value));
}

/**
 * ⚠ **Gate pack-declared topics before anything is written.**
 *
 * The topic vocabulary is deliberately **open** — a pack adds a topic
 * by shipping a `topic` document (`content/topics/<dotted.key>.yaml`), and no
 * mechanism was needed to allow it. Two things are *not* open:
 *
 *  - **Roots are closed.** A pack-minted root would mean a player's
 *    mute of `sense` stops catching everything sense-shaped, and
 *    subtree-mute integrity is the whole reason topics form a tree
 *    rather than a flat tag set. Content maps onto an existing leaf and
 *    distinguishes itself with facets; it adds a leaf only when the
 *    *subject* genuinely differs.
 * Key *ownership* needs nothing here: {@link reconcileDomain} already
 * refuses to let one pack clobber a path another pack owns, for every
 * path. Re-checking it for topics would be a second implementation of
 * a rule the first already enforces.
 *
 * Throws rather than warns: a reconcile that half-applied a pack with
 * an illegal topic would leave the vocabulary in a state the build-time
 * gate cannot see and the runtime diagnostic can only report after the
 * fact.
 */
async function validatePackTopics(
  packId: string,
  topicFiles: readonly DocumentFile[],
): Promise<void> {
  if (topicFiles.length === 0) return;

  const roots = new Set<string>(TOPIC_ROOTS);
  for (const f of topicFiles) {
    // A topic document's dotted key is its path's leaf.
    const key = f.path.slice(f.path.lastIndexOf('/') + 1);
    const root = key.split('.')[0] ?? key;
    if (!roots.has(root)) {
      throw new Error(
        `pack '${packId}' declares topic '${key}', whose root '${root}' ` +
          `is not one of the ${TOPIC_ROOTS.length} core roots ` +
          `(${TOPIC_ROOTS.join(', ')}). Content packs may add topic ` +
          `LEAVES under a core root, never a new root — a pack-minted ` +
          `root breaks subtree muting for every player.`,
      );
    }
    // Pack zero SHIPS the seven root descriptors (content-packs wave 3):
    // the closed root set is `TOPIC_ROOTS` in code, and the platform's
    // rows are its descriptors, not new roots. Every other pack adds
    // leaves only.
    if (!key.includes('.') && packId !== PLATFORM_PACK) {
      throw new Error(
        `pack '${packId}' declares topic '${key}', which is a root. ` +
          `Packs may add leaves only.`,
      );
    }
  }
}


// --- the per-kind strategy -------------------------------------------------

/** The DB collections a shipped content kind lands in. */
type KindName = 'domain' | 'document' | 'settings' | 'subject' | 'wiki';

/** The reconcile policy a kind runs under (requirements D5). */
type KindPolicy = 'three-way' | 'merge-missing' | 'cas';

/**
 * The per-kind reconcile strategy — the content-pack-units Part C
 * interface, kept module-private. Every shipped kind is the same
 * ownership-scoped insert/update/delete loop; what differs is the
 * TARGET collection, the KEY a row is found by, the rendered ROW, the
 * hash preimage, and the go-live side effect. One `reconcileKind`
 * drives all of them, so the reconcile policy is written once.
 */
interface KindStrategy<F> {
  kind: KindName;
  /**
   * For the `document` kind: WHICH document kind. Record baselines,
   * conflicts and dry-run actions carry `document:<documentKind>` as
   * their kind label so `pack diff` output names it.
   */
  documentKind?: string;
  /** TARGET collection. */
  collection: Collections;
  /** Reconcile policy (D5). Default 'three-way'. */
  policy?: KindPolicy;
  /** What a vanished file does to its row. Default 'delete'. */
  onVanish?: DocumentVanishPolicy;
  /**
   * Extra terms on the "rows stamped by this pack" query. ⚠ Load-bearing
   * for the `documents` collection: `{ sourcePack }` alone returns EVERY
   * kind the pack ships, and each kind would see the others' rows as its
   * own vanished files.
   */
  stampedQuery?(): Record<string, unknown>;
  /** The source-file extension `--export` writes (default `yaml`). */
  ext?: string;
  /**
   * KEY + COLLISION CLASS for a file that claims SEVERAL flat keys (a
   * settings file claims every key it carries; a subject claims its
   * path).
   */
  flatKeysOf?(f: F): string[];
  /** A pre-write gate over the kind's files (run at `gatePack`). */
  gate?(packId: string, files: F[]): Promise<void>;
  /**
   * The install-record key — the file's content-root-relative path with
   * a leading slash and no `.yaml`. For the domain kind this IS the
   * template path; for a setting it is `/settings/<section>`. One uniform
   * address for every kind (`pack diff <id> <path>`).
   */
  recordKeyOf(f: F): string;
  /** The record key of a stored row (the inverse of `recordKeyOf`). */
  recordKeyOfRow(row: Record<string, unknown>): string;
  /** The query that finds a row at this file's key. */
  dbKeyQuery(f: F): Record<string, unknown>;
  /** The full row to write (stamp included). */
  rowOf(f: F, packId: string): Record<string, unknown>;
  /** The hash preimage — rendered content only; never `_id`, stamps, keys. */
  canonicalBody(rowOrFile: Record<string, unknown>): string;
  /** The human label for the refusal message. */
  noun: string;
  /** The YAML body `--export` writes back to the workspace file. */
  exportBody(row: Record<string, unknown>): Record<string, unknown>;
  /** Archive a row (archive-never-reap kinds only). */
  archive?(id: string): Promise<void>;
  /** Whether a stamped row is already archived (default: its `archived` flag). */
  isArchived?(row: Record<string, unknown>): boolean;
}

/** The row shape PackLogic writes (a `content` template row + the stamp). */
interface DomainRow extends Record<string, unknown> {
  _id?: string;
  path: string;
  class?: string;
  extends?: string;
  abstract?: true;
  data: Record<string, unknown>;
  sourcePack: string;
}

/**
 * The domain-kind preimage: `{class, extends, abstract, data}` only. Adding a
 * field to the row shape means deciding here whether it is content (in)
 * or bookkeeping (out) — `_id`, `path`, `sourcePack`, timestamps are out.
 * `JSON.stringify` drops `undefined`, so absent-vs-undefined normalizes
 * identically on the file side and the BSON round-trip side.
 *
 * ⚠⚠ **Dropping `hydratorClass` from the preimage re-hashes EVERY row
 * once** (2026-10-01). The first boot after that change reconciles ~1,970
 * rows as changed and re-applies each one's data to its live singletons
 * through go-live; the second boot reports zero. On a dev DB that is a
 * drop-and-reboot, never a migration. ⭐ It is also the first event the
 * `birthOnly` flag has to survive in anger — without it that boot would
 * reset every live coin stack to its authored `quantity`.
 */
const domainStrategy: KindStrategy<DomainFile> = {
  kind: 'domain',
  collection: Collections.Content,
  noun: 'path',
  recordKeyOf: (f) => f.path,
  recordKeyOfRow: (r) => String(r.path),
  dbKeyQuery: (f) => ({ path: f.path }),
  rowOf: (f, packId) => {
    const row: DomainRow = {
      path: f.path,
      data: f.data,
      sourcePack: packId,
    };
    if (f.class) row.class = f.class;
    if (f.extends) row.extends = f.extends;
    if (f.abstract) row.abstract = true;
    return row;
  },
  // `JSON.stringify` drops `undefined`, so adding `extends` changed no
  // existing row's hash: an absent key hashes exactly as it did before.
  canonicalBody: (r) =>
    canonical({
      class: r.class ?? undefined,
      extends: r.extends ?? undefined,
      // ⭐ Same trick: a row without `abstract` hashes as before, and a
      // stored `null` (a save writes one) normalizes to absent.
      abstract: r.abstract === true ? true : undefined,
      data: r.data ?? {},
    }),
  exportBody: (r) => {
    const out: Record<string, unknown> = {};
    if (r.class) out.class = r.class;
    if (r.extends) out.extends = r.extends;
    if (r.abstract === true) out.abstract = true;
    out.data = r.data ?? {};
    return out;
  },
};

/** The record key of a document row: its path with the pack root stripped (command views: identity). */
function rowKeyOf(kind: DocumentKind, root: string, r: Record<string, unknown>): string {
  const path = String(r.path ?? '');
  const shipped = kind.shipped();
  if (shipped?.dir === undefined) return path;
  // A kind whose files name their paths: the key is the dir and the leaf (`atPathOf`).
  if (shipped.at === 'path') return `/${shipped.dir}/${path.slice(path.lastIndexOf('/') + 1)}`;
  return path.startsWith(`${root}/`) ? path.slice(root.length) : path;
}

/**
 * The document-kind strategy, one per declared kind per pack: rows in
 * `documents` at `root + key`, owned by `root`, stamped, keyed by path.
 * The preimage is
 * `{ data }` only — `owner`/`path`/`kind`/`sourcePack` are bookkeeping.
 */
function documentStrategy(kind: DocumentKind, root: string): KindStrategy<DocumentFile> {
  const name = kind.getName();
  const shipped = kind.shipped()!;
  return {
    kind: 'document',
    documentKind: name,
    collection: Collections.Documents,
    noun: `${name} document`,
    policy: 'three-way',
    onVanish: shipped.vanish,
    ext: shipped.ext,
    recordKeyOf: (f) => f.key,
    recordKeyOfRow: (r) => rowKeyOf(kind, root, r),
    // ⭐ A document's identity is its PATH — for every kind (the unique
    // path index says so). Nothing adopts a row at another path.
    dbKeyQuery: (f) => ({ kind: name, path: f.path }),
    stampedQuery: () => ({ kind: name }),
    rowOf: (f, packId) => ({
      path: f.path,
      owner: root,
      kind: name,
      data: f.data,
      // The catalogue card, derived from the declaration as the store's
      // write funnel derives it: the installer writes rows directly.
      keys: kind.cardOf(f.path, f.data),
      sourcePack: packId,
    }),
    // A kind whose files name their paths carries the path in its body: a
    // file that moves its document is a change, and an export writes it back.
    canonicalBody: (r) => canonical(shipped.at === 'path' ? { path: r.path, data: r.data ?? {} } : { data: r.data ?? {} }),
    // ⭐ A `unique` kind's word means one thing across the install set (an
    // emote, a formation, a kind's own name); any other kind's words may be
    // shared and prompt on a tie instead.
    flatKeysOf: kind.isUnique() ? (f) => kind.keywordsOf(f.path, f.data) : undefined,
    exportBody: (r) =>
      shipped.at === 'path'
        ? { path: r.path, ...((r.data ?? {}) as Record<string, unknown>) }
        : ((r.data ?? {}) as Record<string, unknown>),
  };
}

// --- the settings kind (merge-missing, requirements D5/D7) ------------------

/**
 * Settings — the `app_settings` singleton's defaults, split by section
 * file. Policy `merge-missing`: a key the singleton lacks is merged in;
 * a key the operator has tuned is never touched and never a conflict
 * (`kept`); a vanished file drops its baseline and keeps every value.
 * The baseline is the file body, so `pack diff` shows the pack default
 * against the operator's value.
 */
const settingsStrategy: KindStrategy<SettingsFile> = {
  kind: 'settings',
  collection: Collections.AppSettings,
  noun: 'settings',
  policy: 'merge-missing',
  onVanish: 'keep',
  recordKeyOf: (f) => f.key,
  recordKeyOfRow: () => '',
  dbKeyQuery: () => ({}),
  rowOf: (f) => ({ settings: f.entries }),
  canonicalBody: (r) => canonical({ settings: r.settings ?? [] }),
  flatKeysOf: (f) => f.entries.map((e) => e.key),
  exportBody: (r) => ({ settings: r.settings ?? [] }),
};

/** The `app_settings` singleton row, or null. */
async function loadSettingsSingleton(): Promise<(StampedRow & { values?: Record<string, string> }) | null> {
  const rows = (await PersistApi.find(Collections.AppSettings, {})) as Array<
    StampedRow & { values?: Record<string, string> }
  >;
  return rows[0] ?? null;
}

// --- the wiki kind (CAS submit, requirements D9) -----------------------------

/** The live page rendered to the preimage shape: `{ front, body }`. */
function wikiPageBody(page: WikiPage): { front: WikiFront; body: string } {
  const front: WikiFront = { title: page.getTitle() };
  const subject = page.getSubject();
  if (subject) front.subject = subject;
  const tags = [...page.getTags()];
  if (tags.length > 0) front.tags = tags;
  const related = [...page.getRelated()];
  if (related.length > 0) front.related = related;
  const spoiler = page.getSpoilerLevel();
  if (spoiler) front.spoilerLevel = spoiler;
  return { front, body: page.getBody() };
}

/** The file rendered to the same preimage shape. */
function wikiFileBody(f: WikiFile): { front: WikiFront; body: string } {
  const front: WikiFront = { title: f.front.title };
  if (f.front.subject) front.subject = f.front.subject;
  if (f.front.tags && f.front.tags.length > 0) front.tags = [...f.front.tags];
  if (f.front.related && f.front.related.length > 0) front.related = [...f.front.related];
  if (f.front.spoilerLevel) front.spoilerLevel = f.front.spoilerLevel;
  return { front, body: f.body };
}

/** The wiki registry (a lazy singleton — resident or minted on first use). */
async function wikiRegistry(): Promise<WikiRegistry> {
  return StuffApi.singleton<WikiRegistry>(TemplatePaths.wikiRegistry);
}

/**
 * Wiki pages — submitted through the registry's own create/edit path
 * AS the pack (`asInstaller`), never written as rows: a page has a
 * revision log and a compare-and-swap edit, and the pack is one more
 * editor. Policy `cas`; a vanished file keeps the page (`onVanish:
 * 'keep'`) — a wiki page is community property the moment it exists.
 */
const wikiStrategy: KindStrategy<WikiFile> = {
  kind: 'wiki',
  collection: Collections.Wiki,
  noun: 'wiki page',
  policy: 'cas',
  onVanish: 'keep',
  ext: 'md',
  recordKeyOf: (f) => f.key,
  recordKeyOfRow: (r) => String(r.key ?? ''),
  dbKeyQuery: (f) => ({ namespace: f.namespace, slug: f.slug }),
  rowOf: (f) => wikiFileBody(f),
  canonicalBody: (r) => canonical({ front: r.front ?? {}, body: r.body ?? '' }),
  flatKeysOf: (f) => [`${f.namespace}:${f.slug}`],
  exportBody: (r) => ({ front: r.front ?? {}, body: r.body ?? '' }),
};

/**
 * The CAS planner (wiki): resolve each page by slug OR alias (the
 * retired seeder's rename-safe rule); absent → `submit` (create);
 * present with an unchanged file → nothing; present with a changed
 * file → `submit` (edit) carrying the baseline's `rev` as the CAS
 * token — the conflict is decided at APPLY, where the registry throws;
 * present with NO baseline (a seeder-made page) → `normalize` with the
 * live `rev` (no edit submitted). A vanished file → `keep`, baseline
 * dropped.
 */
async function planCas<F>(
  strategy: KindStrategy<F>,
  files: F[],
  record: StoredRecord | null,
  pins: Set<string>,
): Promise<KindPlan<F>> {
  const actions: PlannedAction[] = [];
  // The registry is a lazy singleton: a pack shipping no pages never
  // resolves (or mints) it.
  const registry = files.length > 0 ? await wikiRegistry() : null;
  const fileKeys = new Set<string>();
  // The one CAS kind is the wiki; its files are WikiFile (kindsOf pairs them).
  const wiki = strategy as unknown as KindStrategy<WikiFile>;
  for (const f of files as unknown as WikiFile[]) {
    const key = f.key;
    fileKeys.add(key);
    if (pins.has(key)) {
      actions.push({ op: 'pinned-skip', key });
      continue;
    }
    const body = wiki.canonicalBody(wiki.rowOf(f, ''));
    const hash = hashOf(body);
    const hit = await registry!.resolve(`${f.namespace}:${f.slug}`);
    if (!hit) {
      actions.push({ op: 'submit', key, file: f, hash, body, submit: 'create' });
      continue;
    }
    const baseline = record?.rows[key] ?? null;
    if (!baseline) {
      actions.push({ op: 'normalize', key, hash, body, rev: hit.page.getRev() });
      continue;
    }
    if (hash === baseline.hash) {
      if (baseline.rev === undefined) actions.push({ op: 'normalize', key, hash, body, rev: hit.page.getRev() });
      continue;
    }
    actions.push({ op: 'submit', key, file: f, hash, body, submit: 'edit', baseRev: baseline.rev });
  }
  const label = kindLabel(strategy as KindStrategy<unknown>);
  for (const [key, baseline] of Object.entries(record?.rows ?? {})) {
    if (baseline.kind !== label || fileKeys.has(key)) continue;
    actions.push(pins.has(key) ? { op: 'pinned-skip', key } : { op: 'keep', key, dropBaseline: true });
  }
  return { strategy, actions };
}

/** Apply one wiki `submit`: create or CAS-edit through the registry AS the pack. */
async function submitWiki(
  a: PlannedAction,
  packId: string,
  now: string,
): Promise<{ rev: number } | { conflict: PackConflict }> {
  const f = a.file as WikiFile;
  const registry = await wikiRegistry();
  if (a.submit === 'create') {
    const page = await registry.createPage({
      namespace: f.namespace,
      slug: f.slug,
      title: f.front.title,
      body: f.body,
      subject: f.front.subject ?? null,
      tags: f.front.tags ?? [],
      related: f.front.related ?? [],
      spoilerLevel: f.front.spoilerLevel ?? 0,
      summary: `installed by pack ${packId}`,
      asInstaller: packId,
    });
    return { rev: page.getRev() };
  }
  const hit = await registry.resolve(`${f.namespace}:${f.slug}`);
  if (!hit) {
    // Vanished between plan and apply: create instead.
    return submitWiki({ ...a, submit: 'create' }, packId, now);
  }
  try {
    const page = await registry.editPage(hit.page, f.body, {
      baseRev: a.baseRev,
      summary: `updated by pack ${packId}`,
      asInstaller: packId,
      fields: {
        title: f.front.title,
        subject: f.front.subject ?? null,
        tags: f.front.tags ?? [],
        related: f.front.related ?? [],
        spoilerLevel: f.front.spoilerLevel ?? 0,
      },
    });
    return { rev: page.getRev() };
  } catch (err) {
    if (!(err instanceof WikiConflict)) throw err;
    const live = canonical(wikiPageBody(hit.page));
    return {
      conflict: {
        path: a.key,
        kind: 'wiki',
        detectedAt: now,
        baselineHash: a.baselineHash ?? '',
        dbHash: hashOf(live),
        packHash: a.hash!,
        reason: 'wiki-cas',
      },
    };
  }
}

// --- the subject kind (the floor build, D20) --------------------------------

/** The `subject` declaration, read off disk like every other (it is not `shipped`). */
function subjectKind(): DocumentKind {
  const kind = declaredKindNamed('subject');
  if (kind === null) throw new Error('PackApi: no pack declares the subject kind');
  return kind;
}

/**
 * Subjects — `subject` documents at the path each file names (D20), stamped
 * with the pack, the preimage `{ data }` like every document. Why not the
 * generic `shipped` trait: it lands a file at `<root>/<dir>/<leaf>` or under
 * a directory of the kind's name, and the ruled paths
 * (`/compact/legislature/floor/<leaf>`, `/world/saxonberg/post/channels/help`) are neither.
 * `onVanish: 'archive'`: a vanished file closes its subject, never deletes it
 * (its posts are its record).
 */
function subjectStrategy(files: SubjectFile[]): KindStrategy<SubjectFile> {
  const keyByPath = new Map(files.map((f) => [f.path, f.key]));
  return {
    kind: 'subject',
    collection: Collections.Documents,
    noun: 'subject',
    policy: 'three-way',
    onVanish: 'archive',
    recordKeyOf: (f) => f.key,
    recordKeyOfRow: (r) => {
      const path = String(r.path ?? '');
      return keyByPath.get(path) ?? `/subjects/${path.slice(path.lastIndexOf('/') + 1)}`;
    },
    dbKeyQuery: (f) => ({ kind: 'subject', path: f.path }),
    stampedQuery: () => ({ kind: 'subject' }),
    rowOf: (f, packId) => ({
      path: f.path,
      owner: `pack:${packId}`,
      kind: 'subject',
      data: f.data,
      keys: subjectKind().cardOf(f.path, f.data),
      sourcePack: packId,
    }),
    canonicalBody: (r) => canonical({ data: r.data ?? {} }),
    // A path is one subject across the install set.
    flatKeysOf: (f) => [f.path],
    exportBody: (r) => {
      const data = (r.data ?? {}) as {
        title?: string;
        description?: string;
        surfaces?: Record<string, unknown>;
        children?: string;
        flairs?: string[];
      };
      const surfaces = data.surfaces ?? {};
      const out: Record<string, unknown> = { path: r.path, name: data.title ?? '' };
      if (data.description) out.description = data.description;
      if (data.children) out.children = data.children;
      if (data.flairs && data.flairs.length > 0) out.flairs = data.flairs;
      if (surfaces['open-forum'] !== undefined) out.board = true;
      if (surfaces['ordered-forum'] !== undefined) out.ordered = true;
      if (surfaces['open-chat'] !== undefined) out.channel = true;
      const { posting, follow } = (surfaces['open-chat'] ?? {}) as { posting?: string; follow?: string };
      if (posting !== undefined) out.posting = posting;
      if (follow !== undefined) out.follow = follow;
      return out;
    },
    // A closed subject is an archived one: the install read window's rows
    // say so by their data, with no read of their own.
    isArchived: (r) => ((r.data ?? {}) as { closed?: unknown }).closed !== undefined,
    archive: async (id) => {
      const row = (await PersistApi.findById(Collections.Documents, id)) as StampedRow | null;
      if (!row) return;
      const data = { ...((row.data ?? {}) as Record<string, unknown>), closed: {} };
      await PersistApi.save(Collections.Documents, { _id: id, data });
    },
  };
}

/** The kind label a baseline / conflict / dry-run action carries. */
function kindLabel(strategy: KindStrategy<unknown>): string {
  return strategy.documentKind ? `document:${strategy.documentKind}` : strategy.kind;
}

type KindChanges = Pick<
  PackReconcileResult,
  'inserted' | 'updated' | 'deleted'
>;

/** The hash of a canonical body: `sha256:<hex>`. No timestamp, no randomness. */
function hashOf(body: string): string {
  return 'sha256:' + createHash('sha256').update(body).digest('hex');
}

/** Render a canonical body (compact sorted JSON) readably, for `pack diff`. */
function renderBody(body: string): string {
  try {
    return YAML.stringify(JSON.parse(body));
  } catch {
    return body;
  }
}

// --- the install record ----------------------------------------------------

/** A stored record row (the Api type plus its `_id`). */
type StoredRecord = PackInstallRecord & { _id?: string };

async function loadRecord(packId: string): Promise<StoredRecord | null> {
  const rows = (await PersistApi.find(Collections.PackInstalls, {
    packId,
  })) as unknown as StoredRecord[];
  return rows[0] ?? null;
}

/** The one record writer — every record mutation lands through here. */
async function saveRecord(record: StoredRecord): Promise<void> {
  const id = await PersistApi.save(
    Collections.PackInstalls,
    record as unknown as Record<string, unknown>,
  );
  if (!record._id) record._id = id;
}

/** Who is applying: the context-derived author, or `bootstrap` at boot. */
function principalOf(): string {
  const author = ExecutionContextApi.getActingAuthor() as {
    getTemplatePath?(): string | null;
  } | null;
  return author?.getTemplatePath?.() ?? 'bootstrap';
}

function freshRecord(pack: ResolvedPack): StoredRecord {
  return {
    packId: pack.manifest.id,
    version: pack.manifest.version,
    appliedAt: new Date().toISOString(),
    principal: principalOf(),
    status: 'applied',
    failure: null,
    parameters: {},
    rows: {},
    pins: [],
    conflicts: [],
    sideEffects: { kinds: [] },
    requires: { groups: [], title: [] },
    boot: [],
    maintainers: defaultMaintainers(pack.manifest.root),
    rung: rungOf(pack),
    codeVersions: {},
  };
}

/** An error that knows which install step it belongs to. */
class PackStepError extends Error {
  constructor(
    public readonly step: string,
    message: string,
    public readonly file?: string,
  ) {
    super(message);
  }
}

function failureOf(err: unknown): PackFailure {
  if (err instanceof PackStepError) {
    const f: PackFailure = { step: err.step, error: err.message };
    if (err.file) f.file = err.file;
    return f;
  }
  return {
    step: 'reconcile',
    error: err instanceof Error ? err.message : String(err),
  };
}

// --- plan ------------------------------------------------------------------

type PlanOp = PackPlannedAction['op'];

interface PlannedAction {
  op: PlanOp;
  key: string;
  /** The stamped row's `_id` (update/delete/keep/conflict). */
  _id?: string;
  /** The row to write (insert/update). */
  row?: Record<string, unknown>;
  /** The hash + body the baseline becomes (insert/update/converge/normalize). */
  hash?: string;
  body?: string;
  conflict?: PackConflict;
  /** `keep` for a vanished file of an `onVanish: 'keep'` kind: drop the baseline too. */
  dropBaseline?: boolean;
  /** `skip-sold`: who holds the row's extent, in the boot report's words. */
  heldBy?: string;
  /**
   * Bookkeeping re-path (document kinds): a migrated row still at its
   * provisional path (`/emotes/grin`) moves to the pack's `root + key`
   * and owner without a content write — `path`/`owner` are not in the
   * hash preimage, so the converged / normalized / kept cell stays
   * "no content write" while the row lands where the pack says.
   */
  rekey?: { path: string; owner: string };
  /** The source file (kinds with a custom `write`). */
  file?: unknown;
  /** `merge`: the keys (and values) the singleton lacks. */
  missing?: Record<string, string>;
  /** `submit` (wiki): create, or a CAS edit over `baseRev`. */
  submit?: 'create' | 'edit';
  baseRev?: number;
  baselineHash?: string;
  /** The page revision the baseline is taken at (CAS kinds). */
  rev?: number;
}

interface KindPlan<F> {
  strategy: KindStrategy<F>;
  actions: PlannedAction[];
}

type StampedRow = Record<string, unknown> & { _id?: string; sourcePack?: string };

/**
 * The install read window.
 *
 * A pack's plan needs the rows THAT pack stamped, and the natural query
 * says exactly that — `{ sourcePack, ...stampedQuery }`, one round trip
 * per (pack, kind). Across an install that is the boot's largest
 * remaining cost: twenty-five packs times eight document kinds is two
 * hundred queries against one collection of a few hundred rows, plus a
 * per-pack read of `content`, `forum_subjects` and
 * the settings singleton.
 *
 * Inside a window, the `sourcePack` term moves from the query to a
 * filter: each `(collection, stampedQuery)` is read ONCE for every pack,
 * and each pack takes its own slice in memory. Two hundred queries
 * become eight.
 *
 * It is safe because **a row is owned by exactly one pack** — that is
 * the installer's own conflict rule — so what pack A writes can never
 * be in pack B's slice, and no pack is reconciled twice in a window.
 * Outside a window (an operator's `pack sync`, `pack diff`) nothing
 * changes: the read goes straight to Mongo.
 */
let stampedWindow: Map<string, StampedRow[]> | null = null;

/** Run `fn` with an install read window open. */
async function withStampedWindow<T>(fn: () => Promise<T>): Promise<T> {
  const outer = stampedWindow;
  stampedWindow = new Map();
  try {
    return await fn();
  } finally {
    stampedWindow = outer;
  }
}

/** The rows `packId` stamped on `collection`, through the window if open. */
async function stampedRowsOf(
  collection: Collections,
  stamped: Record<string, unknown>,
  packId: string,
): Promise<StampedRow[]> {
  if (stampedWindow === null) {
    return (await PersistApi.find(collection, {
      sourcePack: packId,
      ...stamped,
    })) as StampedRow[];
  }
  const key = `${collection}|${JSON.stringify(stamped)}`;
  let all = stampedWindow.get(key);
  if (all === undefined) {
    all = (await PersistApi.find(collection, stamped)) as StampedRow[];
    stampedWindow.set(key, all);
  }
  return all.filter((r) => r.sourcePack === packId);
}

/**
 * The pure planner: decide, for every file and every stamped row of one
 * kind, what the reconcile WOULD do — reads only. `record === null` is
 * the first install: every row is inserted and its baseline is what was
 * written. With a record, the A10.4 three-way machine runs per row:
 *
 * | file vs baseline | DB vs baseline | action |
 * |---|---|---|
 * | same | same | nothing |
 * | changed | same | update (baseline := file), silently |
 * | same | changed | keep the DB (`kept`) |
 * | changed | changed, file == DB | converge (baseline := shared), no write |
 * | changed | changed, file ≠ DB | conflict — untouched, recorded, diagnosed |
 *
 * A vanished file deletes a clean row and conflicts (`deleted-vs-edited`)
 * on an edited one. A pinned key is skipped before any comparison. A
 * stamped row with no baseline (the requires phase's own pre-written
 * registries, a partial record) is normalized from what was written.
 */
async function computeKindPlan<F>(
  packId: string,
  strategy: KindStrategy<F>,
  files: F[],
  record: StoredRecord | null,
  now: string,
  sold?: SoldTo,
): Promise<KindPlan<F>> {
  const actions: PlannedAction[] = [];
  const pins = new Set(record?.pins ?? []);

  if (strategy.policy === 'merge-missing') {
    return planMergeMissing(strategy, files, record, pins);
  }
  if (strategy.policy === 'cas') {
    const plan = await planCas(strategy, files, record, pins);
    for (const a of plan.actions) {
      if (a.op === 'submit' && a.submit === 'edit') a.baselineHash = record?.rows[a.key]?.hash;
    }
    return plan;
  }

  const stampedRows =
    (await stampedRowsOf(
      strategy.collection,
      strategy.stampedQuery?.() ?? {},
      packId,
    ));
  const stampedByKey = new Map(
    stampedRows.map((r) => [strategy.recordKeyOfRow(r), r]),
  );
  const fileKeys = new Set(files.map((f) => strategy.recordKeyOf(f)));

  for (const f of files) {
    const key = strategy.recordKeyOf(f);
    if (pins.has(key)) {
      actions.push({ op: 'pinned-skip', key });
      continue;
    }
    const soldTo = strategy.kind === 'domain' && sold ? await sold(key) : null;
    if (soldTo !== null) {
      actions.push({ op: 'skip-sold', key, heldBy: soldTo });
      continue;
    }
    const row = strategy.rowOf(f, packId);
    const fileBody = strategy.canonicalBody(row);
    const fileHash = hashOf(fileBody);

    const stamped = stampedByKey.get(key);
    if (stamped) {
      const dbBody = strategy.canonicalBody(stamped);
      const dbHash = hashOf(dbBody);
      const baseline = record?.rows[key] ?? null;
      const rekey =
        strategy.kind === 'document' && stamped.path !== row.path
          ? { path: String(row.path), owner: String(row.owner ?? '') }
          : undefined;
      if (!baseline) {
        // Adoption bridge / missing baseline: two-way, the file wins,
        // and the baseline is normalized from what is written.
        if (dbHash !== fileHash) {
          actions.push({ op: 'update', key, _id: stamped._id, row, file: f, hash: fileHash, body: fileBody });
        } else {
          actions.push({ op: 'normalize', key, _id: stamped._id, hash: fileHash, body: fileBody, rekey });
        }
        continue;
      }
      const fileChanged = fileHash !== baseline.hash;
      const dbChanged = dbHash !== baseline.hash;
      if (!fileChanged && !dbChanged) {
        if (!baseline.body || rekey) {
          actions.push({ op: 'normalize', key, _id: stamped._id, hash: fileHash, body: fileBody, rekey });
        }
      } else if (fileChanged && !dbChanged) {
        actions.push({ op: 'update', key, _id: stamped._id, row, file: f, hash: fileHash, body: fileBody });
      } else if (!fileChanged && dbChanged) {
        actions.push({ op: 'keep', key, _id: stamped._id, rekey });
      } else if (fileHash === dbHash) {
        actions.push({ op: 'converge', key, _id: stamped._id, hash: fileHash, body: fileBody, rekey });
      } else {
        actions.push({
          op: 'conflict',
          key,
          _id: stamped._id,
          conflict: {
            path: key,
            kind: kindLabel(strategy as KindStrategy<unknown>),
            detectedAt: now,
            baselineHash: baseline.hash,
            dbHash,
            packHash: fileHash,
            reason: 'both-changed',
          },
        });
      }
      continue;
    }

    const existing = (await PersistApi.find(strategy.collection, strategy.dbKeyQuery(f))) as StampedRow[];
    const prior = existing[0];
    if (prior) {
      // A row exists at this key that this pack did not stamp: another
      // pack's, or nobody's. The packs are the ONLY writer of these rows,
      // so an unstamped one is not "adopted" — it is refused, loudly.
      throw new PackStepError(
        'reconcile',
        `PackApi: pack '${packId}' wants ${strategy.noun} '${key}' but it ` +
          (prior.sourcePack ? `is owned by pack '${prior.sourcePack}'` : 'exists with no sourcePack stamp — nothing but a pack writes here'),
      );
    }
    actions.push({ op: 'insert', key, row, file: f, hash: fileHash, body: fileBody });
  }

  // Stamped rows whose file vanished.
  const vanishing: Array<{ key: string; _id: string; baselineHash: string; dbHash: string }> = [];
  for (const r of stampedRows) {
    const key = strategy.recordKeyOfRow(r);
    if (fileKeys.has(key) || !r._id) continue;
    if (pins.has(key)) {
      actions.push({ op: 'pinned-skip', key });
      continue;
    }
    const baseline = record?.rows[key] ?? null;
    const onVanish = strategy.onVanish ?? 'delete';
    if (onVanish === 'keep') {
      // The row stays; only the baseline drops (the kind is never reaped).
      actions.push({ op: 'keep', key, _id: r._id, dropBaseline: true });
      continue;
    }
    if (onVanish === 'archive') {
      // Already archived on an earlier run: nothing to do, nothing to report.
      if (!(strategy.isArchived?.(r) ?? (r as { archived?: boolean }).archived === true)) {
        actions.push({ op: 'archive', key, _id: r._id });
      }
      continue;
    }
    const dbBody = strategy.canonicalBody(r);
    const dbHash = hashOf(dbBody);
    // ⭐⭐ A row another row extends may not be reaped out from under it.
    // The delete hook refuses it at the chokepoint anyway; planning it as
    // a CONFLICT instead is the three-way model's *never block* rule —
    // the author gets a diagnostic naming the dependents, the row stays,
    // and the boot finishes.
    const extenders =
      strategy.kind === 'domain'
        ? (
            (await PersistApi.find(Collections.Content, {
              extends: key,
            })) as Record<string, unknown>[]
          )
            .map((d) => d.path)
            .filter((p): p is string => typeof p === 'string')
        : [];
    if (extenders.length > 0) {
      actions.push({
        op: 'conflict',
        key,
        _id: r._id,
        conflict: {
          path: key,
          kind: kindLabel(strategy as KindStrategy<unknown>),
          detectedAt: now,
          baselineHash: baseline?.hash ?? '',
          dbHash,
          packHash: '',
          reason: 'deleted-vs-extended',
          detail:
            `still extended by ${extenders.slice(0, 5).join(', ')}` +
            (extenders.length > 5 ? ` and ${extenders.length - 5} more` : ''),
        },
      });
      continue;
    }
    if (!baseline || dbHash === baseline.hash) {
      // A domain row is asked who keeps it first (below, in one pass).
      if (strategy.kind === 'domain') vanishing.push({ key, _id: r._id, baselineHash: baseline?.hash ?? '', dbHash });
      else actions.push({ op: 'delete', key, _id: r._id });
    } else {
      actions.push({
        op: 'conflict',
        key,
        _id: r._id,
        conflict: {
          path: key,
          kind: kindLabel(strategy as KindStrategy<unknown>),
          detectedAt: now,
          baselineHash: baseline.hash,
          dbHash,
          packHash: '',
          reason: 'deleted-vs-edited',
        },
      });
    }
  }

  // ⭐⭐ A sync never destroys what somebody keeps. A clean
  // domain row the pack dropped is deleted only when no instance of it is
  // kept: live and `isKept()`, or in the record of a host not loaded.
  // Otherwise the delete waits as a conflict with the count; the row and
  // its baseline stay, the kept instances stay, and the unkept live ones go
  // at the sync's tail as before.
  if (vanishing.length > 0) {
    const kept = await keptCounts(vanishing.map((v) => v.key));
    for (const v of vanishing) {
      const n = kept.get(v.key) ?? 0;
      if (n === 0) {
        actions.push({ op: 'delete', key: v.key, _id: v._id });
        continue;
      }
      actions.push({
        op: 'conflict',
        key: v.key,
        _id: v._id,
        conflict: {
          path: v.key,
          kind: kindLabel(strategy as KindStrategy<unknown>),
          detectedAt: now,
          baselineHash: v.baselineHash,
          dbHash: v.dbHash,
          packHash: '',
          reason: 'deleted-vs-kept',
          kept: n,
        },
      });
    }
  }

  return { strategy, actions };
}

/**
 * ⭐ Is a live instance in somebody's keeping? A container
 * answers for itself (`isKept()` walks its own chain; a body keeps itself
 * or nothing); anything else is kept when what holds it is.
 */
function isKeptLive(inst: Stuff): boolean {
  if (MixinApi.isContainer(inst)) return inst.isKept();
  if (!MixinApi.isContainable(inst)) return false;
  const up = inst.getContainer();
  return up !== null && MixinApi.isContainer(up) && up.isKept();
}

/**
 * How many instances of each row are kept: the live ones by
 * {@link isKeptLive}, plus what the records of hosts that are not loaded
 * keep (`PersistableApi.recordsCiting` — one pass, only when a plan drops
 * domain rows). A row nobody keeps is absent.
 */
async function keptCounts(paths: readonly string[]): Promise<Map<string, number>> {
  const out = await PersistableApi.recordsCiting(paths);
  for (const path of paths) {
    const live = StuffApi.findByIdentityPath(path).filter(isKeptLive).length;
    if (live > 0) out.set(path, (out.get(path) ?? 0) + live);
  }
  return out;
}

/**
 * The merge-missing planner (settings): no stamped rows — the target is
 * the one `app_settings` singleton. Per file: any key the singleton
 * lacks → `merge` (the baseline is the file body either way); none →
 * `keep`. A vanished file → `keep` and its baseline drops. No conflict
 * is ever emitted for this policy: an operator's value is theirs.
 */
async function planMergeMissing<F>(
  strategy: KindStrategy<F>,
  files: F[],
  record: StoredRecord | null,
  pins: Set<string>,
): Promise<KindPlan<F>> {
  const actions: PlannedAction[] = [];
  const singleton = await loadSettingsSingleton();
  const values = singleton?.values ?? {};
  const fileKeys = new Set<string>();
  for (const f of files) {
    const key = strategy.recordKeyOf(f);
    fileKeys.add(key);
    if (pins.has(key)) {
      actions.push({ op: 'pinned-skip', key });
      continue;
    }
    const row = strategy.rowOf(f, '');
    const body = strategy.canonicalBody(row);
    const hash = hashOf(body);
    const entries = (f as unknown as SettingsFile).entries;
    const missing: Record<string, string> = {};
    for (const e of entries) if (values[e.key] === undefined) missing[e.key] = e.value;
    if (Object.keys(missing).length > 0) {
      actions.push({ op: 'merge', key, hash, body, missing });
    } else {
      actions.push({ op: 'keep', key, hash, body });
    }
  }
  const label = kindLabel(strategy as KindStrategy<unknown>);
  for (const [key, baseline] of Object.entries(record?.rows ?? {})) {
    if (baseline.kind !== label || fileKeys.has(key)) continue;
    actions.push(pins.has(key) ? { op: 'pinned-skip', key } : { op: 'keep', key, dropBaseline: true });
  }
  return { strategy, actions };
}

interface AppliedKind {
  changes: KindChanges;
  kept: string[];
  /** merge-missing kinds: files whose missing keys were merged. */
  merged: string[];
  /** archive-never-reap kinds: rows archived because their file vanished. */
  archived: string[];
  conflicts: PackConflict[];
  pinnedSkipped: number;
  normalized: number;
}

/** The bookkeeping `$set` of `path`/`owner` a `rekey` action carries. */
async function rekeyRow<F>(strategy: KindStrategy<F>, a: PlannedAction): Promise<void> {
  if (!a.rekey || !a._id) return;
  await PersistApi.save(strategy.collection, { _id: a._id, ...a.rekey });
}

/**
 * The write half: perform a plan's writes through the PersistApi
 * chokepoint and mutate `record.rows` to match. Never called by a dry
 * run — that is what makes dry-run's zero-write promise structural.
 */
async function applyKindPlan<F>(
  plan: KindPlan<F>,
  record: StoredRecord,
): Promise<AppliedKind> {
  const { strategy } = plan;
  const packId = record.packId;
  const out: AppliedKind = {
    changes: { inserted: [], updated: [], deleted: [] },
    kept: [],
    merged: [],
    archived: [],
    conflicts: [],
    pinnedSkipped: 0,
    normalized: 0,
  };
  const baseline = (a: PlannedAction): void => {
    record.rows[a.key] = {
      kind: kindLabel(strategy as KindStrategy<unknown>),
      hash: a.hash!,
      body: a.body!,
      ...(a.rev !== undefined ? { rev: a.rev } : {}),
    };
  };
  for (const a of plan.actions) {
    switch (a.op) {
      case 'insert':
        await PersistApi.save(strategy.collection, a.row!);
        baseline(a);
        out.changes.inserted.push(a.key);
        break;
      case 'update':
        await PersistApi.save(strategy.collection, { ...a.row!, _id: a._id });
        baseline(a);
        out.changes.updated.push(a.key);
        break;
      case 'merge': {
        // Re-read at apply: an earlier file of this run may have merged.
        const singleton = await loadSettingsSingleton();
        const values = { ...(singleton?.values ?? {}) };
        for (const [k, v] of Object.entries(a.missing ?? {})) {
          if (values[k] === undefined) values[k] = v;
        }
        await PersistApi.save(Collections.AppSettings, {
          ...(singleton?._id ? { _id: singleton._id } : {}),
          values,
        });
        baseline(a);
        out.merged.push(a.key);
        break;
      }
      case 'delete':
        await PersistApi.delete(strategy.collection, a._id!);
        delete record.rows[a.key];
        out.changes.deleted.push(a.key);
        break;
      case 'keep':
        if (a.dropBaseline) delete record.rows[a.key];
        else if (a.hash !== undefined) baseline(a); // merge-missing: the file is the baseline
        await rekeyRow(strategy, a);
        out.kept.push(a.key);
        break;
      case 'archive':
        // Defined by the archive-never-reap kinds (subjects, step 4); a
        // strategy that plans it must supply `archive`.
        await strategy.archive!(a._id!);
        delete record.rows[a.key];
        out.archived.push(a.key);
        break;
      case 'submit': {
        const r = await submitWiki(a, packId, new Date().toISOString());
        if ('conflict' in r) {
          out.conflicts.push(r.conflict);
          break;
        }
        a.rev = r.rev;
        baseline(a);
        if (a.submit === 'create') out.changes.inserted.push(a.key);
        else out.changes.updated.push(a.key);
        break;
      }
      case 'converge':
        await rekeyRow(strategy, a);
        baseline(a);
        break;
      case 'normalize':
        await rekeyRow(strategy, a);
        baseline(a);
        // A pure re-path over an intact baseline is bookkeeping, not a
        // normalization the operator needs to hear about.
        if (!a.rekey || !record.rows[a.key]?.body) out.normalized++;
        break;
      case 'conflict':
        out.conflicts.push(a.conflict!);
        break;
      case 'pinned-skip':
        out.pinnedSkipped++;
        break;
    }
  }
  return out;
}

/** Every kind's strategy + the files of a pack's content for it. */
function kindsOf(content: PackContent): Array<KindPlanInput<unknown>> {
  const out: Array<KindPlanInput<unknown>> = [
    { strategy: domainStrategy as KindStrategy<unknown>, files: content.domain },
    { strategy: settingsStrategy as KindStrategy<unknown>, files: content.settings },
    { strategy: subjectStrategy(content.subjects) as KindStrategy<unknown>, files: content.subjects },
    { strategy: wikiStrategy as KindStrategy<unknown>, files: content.wiki },
  ];
  // Every active document kind, files or none: a kind whose files ALL
  // vanished must still be planned so its stamped rows are reaped.
  for (const kind of activeDocumentKinds()) {
    out.push({
      strategy: documentStrategy(kind, content.root) as KindStrategy<unknown>,
      files: content.documents.get(kind.getName()) ?? [],
    });
  }
  return out;
}

/** The empty content (every strategy, no files) — the flat-key walk's kind list. */
function emptyContent(root: string): PackContent {
  return {
    root,
    domain: [],
    documents: new Map(activeDocumentKinds().map((k) => [k.getName(), []])),
    quantityYaml: null,
    settings: [],
    subjects: [],
    wiki: [],
  };
}

interface KindPlanInput<F> {
  strategy: KindStrategy<F>;
  files: F[];
}

/** The strategy a record key belongs to, by its prefix. */
function strategyForKey(key: string, content: PackContent): KindStrategy<unknown> {
  const root = content.root;
  if (key.startsWith('/settings/')) return settingsStrategy as KindStrategy<unknown>;
  if (key.startsWith('/wiki/')) return wikiStrategy as KindStrategy<unknown>;
  if (key.startsWith('/subjects/')) {
    return subjectStrategy(content.subjects) as KindStrategy<unknown>;
  }
  // A document's key sits under its kind's dir, at the root or one folder down.
  const dir = kindDirOfKey(key);
  for (const kind of activeDocumentKinds()) {
    if (dir !== null && kind.shipped()?.dir === dir) {
      return documentStrategy(kind, root) as KindStrategy<unknown>;
    }
  }
  return domainStrategy as KindStrategy<unknown>;
}

/**
 * The stamped DB row at a record key, rendered to the preimage shape —
 * for settings, the singleton's values for the file's keys (there is no
 * stamped row; `yours` is what the operator has).
 */
async function dbRowForKey(
  strategy: KindStrategy<unknown>,
  packId: string,
  key: string,
  file: unknown | null,
): Promise<StampedRow | null> {
  if (strategy.kind === 'wiki') {
    const f = file as WikiFile | null;
    const ref = f ? `${f.namespace}:${f.slug}` : key.replace(/^\/wiki\//, '').replace('/', ':');
    const hit = await (await wikiRegistry()).resolve(ref);
    return hit ? { key, ...wikiPageBody(hit.page) } : null;
  }
  if (strategy.kind === 'settings') {
    if (!file) return null;
    const singleton = await loadSettingsSingleton();
    const values = singleton?.values ?? {};
    return {
      settings: (file as SettingsFile).entries.map((e) => ({
        key: e.key,
        value: values[e.key] ?? '',
      })),
    };
  }
  const rows =
    ((await PersistApi.find(strategy.collection, {
      sourcePack: packId,
      ...(strategy.stampedQuery?.() ?? {}),
    })) as StampedRow[]);
  return rows.find((r) => strategy.recordKeyOfRow(r) === key) ?? null;
}

/** The file (of any kind) at a record key, or null. */
function fileForKey(content: PackContent, key: string): unknown | null {
  for (const k of kindsOf(content)) {
    const hit = k.files.find((f) => k.strategy.recordKeyOf(f) === key);
    if (hit) return hit;
  }
  return null;
}

// --- flat-key uniqueness ---------------------------------------------------

/** A pack whose content has been read, ready to plan. */
interface ReadPack {
  pack: ResolvedPack;
  content: PackContent;
}

/**
 * ⭐ A kind belongs to the pack that declares it (naming overhaul D-A5): a
 * pack that ships documents of a kind must declare the kind itself or
 * depend — through its `package.json`, transitively — on the pack that
 * does. Otherwise its documents would install only when the declarer
 * happens to be in the set, and go dark the day it is not. A kind declared
 * at runtime (the resident catalogue) has no declaring pack and is not
 * checked, and neither is a kind the platform declares (pack zero is always
 * installed). Returns the failures by packId; runs before any write.
 */
function kindDeclarerFailures(packs: ReadPack[]): Map<string, PackFailure> {
  const failures = new Map<string, PackFailure>();
  const depsOf = new Map<string, readonly string[]>();
  for (const p of discoverUnfiltered()) depsOf.set(p.manifest.id, p.manifest.dependsOn ?? []);
  for (const rp of packs) depsOf.set(rp.pack.manifest.id, rp.pack.manifest.dependsOn ?? []);
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set<string>();
    const stack = [from];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (id === to) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...(depsOf.get(id) ?? []));
    }
    return false;
  };
  for (const rp of packs) {
    const id = rp.pack.manifest.id;
    for (const [kind, files] of rp.content.documents) {
      if (files.length === 0) continue;
      const declarer = kindDeclarers.get(kind);
      // The platform is pack zero — always installed — so its kinds are everyone's.
      if (declarer === undefined || declarer === PLATFORM_PACK || reaches(id, declarer)) continue;
      const relFile = (files[0] as { relFile?: string }).relFile;
      failures.set(id, {
        step: 'kind-declarer',
        error:
          `PackApi: pack '${id}' ships '${kind}' documents (${relFile ?? kind}) but neither ` +
          `declares the kind nor depends on '${declarer}', which does. Add ` +
          `@saxonberg/content-${declarer} to its package.json dependencies.`,
        ...(relFile !== undefined ? { file: relFile } : {}),
      });
      break;
    }
  }
  return failures;
}

/**
 * The install-set uniqueness check (A17.2): every kind with a flat key
 * namespace (settings keys, subjects, wiki pages, unique document kinds —
 * a kind plugs in by giving its strategy `flatKeysOf`) must see each key claimed once across the whole install
 * set. A second claimant marks the CLAIMING pack failed, naming the
 * kind, the key, and both `(packId, relFile)` pairs. Never first-wins,
 * never silent. Returns the failures by packId; runs before any write.
 */
function flatKeyFailures(packs: ReadPack[]): Map<string, PackFailure> {
  const failures = new Map<string, PackFailure>();
  for (const k of kindsOf(emptyContent('/'))) {
    if (!k.strategy.flatKeysOf) continue;
    const seen = new Map<string, { packId: string; relFile: string }>();
    for (const rp of packs) {
      const files = filesOfKind(rp.content, k.strategy);
      for (const f of files) {
        const keys = k.strategy.flatKeysOf!(f);
        const relFile = (f as { relFile: string }).relFile;
        for (const key of keys) {
        const first = seen.get(key);
        if (!first) {
          seen.set(key, { packId: rp.pack.manifest.id, relFile });
          continue;
        }
        if (!failures.has(rp.pack.manifest.id)) {
          // ⭐ The author's install-log line (paths W4): the claimant, the
          // word, and who shipped it first — then the two files.
          failures.set(rp.pack.manifest.id, {
            step: 'flat-key',
            error:
              `${rp.pack.manifest.id}: ${k.strategy.documentKind ?? k.strategy.noun} "${key}" ` +
              `is already shipped by ${first.packId} — refused. ` +
              `(${relFile}; ${first.packId}: ${first.relFile})`,
            file: relFile,
          });
        }
        }
      }
    }
  }
  return failures;
}

/**
 * ⭐ The STORE half of the typed-word check (documents D3): a word one of
 * `packs` ships must not already be claimed in the store by a document no
 * pack in this install set ships — the live `sync` of a pack from a
 * directory, whose install set does not hold the packs already installed.
 * A second claimant fails the claiming pack, naming the kind, the word and
 * both claimants. Never first-wins, never silent.
 */
async function storeWordFailures(packs: ReadPack[]): Promise<Map<string, PackFailure>> {
  const failures = new Map<string, PackFailure>();
  const inSet = new Set(packs.map((rp) => rp.pack.manifest.id));
  for (const kind of activeDocumentKinds()) {
    if (!kind.isUnique()) continue;
    const spec = { kind: kind.getName() };
    const claims = new Map<string, Array<{ packId: string; file: DocumentFile }>>();
    for (const rp of packs) {
      for (const f of (rp.content.documents.get(spec.kind) ?? []) as DocumentFile[]) {
        for (const word of kind.keywordsOf(f.path, f.data)) {
          const list = claims.get(word) ?? [];
          list.push({ packId: rp.pack.manifest.id, file: f });
          claims.set(word, list);
        }
      }
    }
    if (claims.size === 0) continue;
    // One indexed read per kind: every store row claiming any shipped word.
    const rows = (await PersistApi.find(Collections.Documents, {
      kind: spec.kind,
      'keys.word': { $in: [...claims.keys()] },
    })) as Array<Record<string, unknown>>;
    for (const row of rows) {
      if (inSet.has(String(row.sourcePack ?? ''))) continue;
      const card = (row.keys ?? {}) as { word?: string | string[] };
      const rowWords = Array.isArray(card.word) ? card.word : card.word ? [card.word] : [];
      for (const word of rowWords) {
        for (const { packId, file } of claims.get(word) ?? []) {
          if (row.path === file.path || failures.has(packId)) continue;
          failures.set(packId, {
            step: 'flat-key',
            error:
              `${packId}: ${spec.kind} "${word}" is already shipped by ` +
              `${row.sourcePack ? String(row.sourcePack) : String(row.path)} — refused. ` +
              `(${file.relFile}; ${String(row.path)})`,
            file: file.relFile,
          });
        }
      }
    }
  }
  return failures;
}

function filesOfKind(content: PackContent, strategy: KindStrategy<unknown>): unknown[] {
  switch (strategy.kind) {
    case 'domain':
      return content.domain;
    case 'document':
      return content.documents.get(strategy.documentKind!) ?? [];
    case 'settings':
      return content.settings;
    case 'subject':
      return content.subjects;
    case 'wiki':
      return content.wiki;
  }
}

// --- reconcile -------------------------------------------------------------

/**
 * Re-apply the changed rows to their live singletons, and destruct the
 * ones whose row is gone, after a sync's reconcile.
 *
 * ⚠ The word is RE-APPLIED, not re-hydrated: this pushes what an AUTHOR
 * wrote onto objects already in the world (go-live mode), which is a
 * different act from filling an instance with what the world remembered
 * about it. The count `pack sync` prints is a count of hosts touched.
 */
async function rehydrate(
  changedPaths: string[],
  deletedPaths: string[],
  opts: { force?: boolean } = {},
): Promise<number> {
  let count = 0;
  // ⚠⚠ `findByIdentityPath`, BY NAME, never the row read. A row read
  // would widen go-live to every instance MINTED from this row — every
  // stall counter, every corpse — and re-hydrate each one from the seed
  // row's `data` on a pack sync, which is the "go-live hydration resets
  // live coin stacks" hazard class. A stamped clone is deliberately
  // skipped here: its state is its own record's, not the row's.
  for (const path of changedPaths) {
    for (const inst of StuffApi.findByIdentityPath(path)) {
      await TemplateApi.restoreFromTemplate(inst);
      count++;
    }
  }
  // ⭐ A deleted row's instances go — except those somebody keeps: a
  // sync never destroys a kept one. `force` is the deliberate content reset
  // (`pack resolve … --take-pack`), which takes them all.
  for (const path of deletedPaths) {
    for (const inst of StuffApi.findByIdentityPath(path)) {
      if (!opts.force && isKeptLive(inst)) continue;
      StuffApi.destruct(inst);
    }
  }
  return count;
}

/** Read a pack's content, tagging a malformed file as a `read` failure. */
function readPack(pack: ResolvedPack): ReadPack {
  try {
    return { pack, content: readContent(pack) };
  } catch (err) {
    throw new PackStepError('read', err instanceof Error ? err.message : String(err));
  }
}

/** The manifests + shipped paths of an install set, keyed by pack id. */
interface InstallSet {
  manifests: ReadonlyMap<string, PackManifest>;
  shipped: ReadonlyMap<string, ReadonlySet<string>>;
  /** Each capability pack's `src/` root → its pack id (the cross-pack class rule). */
  packOfSrcRoot: ReadonlyMap<string, string>;
}

function installSetOf(read: ReadPack[]): InstallSet {
  const packOfSrcRoot = new Map<string, string>();
  for (const r of read) {
    if (r.pack.srcRoot) {
      packOfSrcRoot.set(r.pack.srcRoot.replace(/\\/g, '/').replace(/\/?$/, '/'), r.pack.manifest.id);
    }
  }
  return {
    manifests: new Map(read.map((r) => [r.pack.manifest.id, r.pack.manifest])),
    shipped: new Map(read.map((r) => [r.pack.manifest.id, new Set(r.content.domain.map((d) => d.path))])),
    packOfSrcRoot,
  };
}

/**
 * Every pre-write gate for one pack: requires-kernel (classes + the rung
 * check + requires), then topics. Returns where each class resolved.
 */
async function gatePack(
  rp: ReadPack,
  set: InstallSet = installSetOf([rp]),
): Promise<Map<string, ClassResolution>> {
  const packId = rp.pack.manifest.id;
  let origins: Map<string, ClassResolution>;
  try {
    origins = await assertClassesResolve(rp, set);
    assertParentsResolve(rp, set);
    gateRequires(rp, set.manifests, set.shipped);
  } catch (err) {
    throw new PackStepError('requires-kernel', (err as Error).message);
  }
  try {
    await validatePackTopics(packId, (rp.content.documents.get('topic') ?? []) as DocumentFile[]);
  } catch (err) {
    throw new PackStepError('topics', (err as Error).message);
  }
  for (const k of kindsOf(rp.content)) {
    if (!k.strategy.gate || k.files.length === 0) continue;
    try {
      await k.strategy.gate(packId, k.files);
    } catch (err) {
      throw new PackStepError('reconcile', (err as Error).message);
    }
  }
  return origins;
}

/** Plan every kind of a pack against its record. Reads only. */
async function planPack(
  rp: ReadPack,
  record: StoredRecord | null,
  now: string,
  sold?: SoldTo,
): Promise<Array<KindPlan<unknown>>> {
  const plans: Array<KindPlan<unknown>> = [];
  for (const k of kindsOf(rp.content)) {
    plans.push(
      await computeKindPlan(rp.pack.manifest.id, k.strategy, k.files, record, now, sold),
    );
  }
  return plans;
}

function emptyResult(packId: string): PackReconcileResult {
  return {
    packId,
    inserted: [],
    updated: [],
    deleted: [],
    kept: [],
    merged: [],
    archived: [],
    conflicts: [],
    pinnedSkipped: 0,
    normalized: 0,
    quantityTables: 0,
    documents: {},
    reapplied: 0,
    failure: null,
    requires: emptyRequiresResult(),
    boot: { 'sync-read': 0, producer: 0 },
    staffed: false,
    rung: 'data',
    classOrigins: {},
    codeReloaded: [],
  };
}

function emptyRequiresResult(): PackRequiresResult {
  return {
    groupsCreated: [],
    groupsFound: [],
    titlesGranted: [],
    titlesKept: [],
    titlesRegranted: [],
    titleConflicts: [],
    membersAdded: [],
    skippedSold: [],
  };
}

// --- the requires phase (wave 3) -------------------------------------------

/** The office every default maintainers group is owned by. */
const PRIME_MINISTER = 'prime-minister';

/** The ops fallback for an unstaffed pack: the executive itself. */
const EXECUTIVE = '/compact/executive/organization/prime-minister';

/** A pack plus every pack in its transitive `dependsOn` (the hosts), by manifest. */
function hostChainOf(manifest: PackManifest, all: ReadonlyMap<string, PackManifest>): PackManifest[] {
  const out: PackManifest[] = [];
  const seen = new Set<string>();
  const visit = (m: PackManifest): void => {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    out.push(m);
    for (const dep of m.dependsOn) {
      const host = all.get(dep);
      if (host) visit(host);
    }
  };
  visit(manifest);
  return out;
}

/** `path` is `extent` or strictly under it. */
function underExtent(path: string, extent: string): boolean {
  return path === extent || path.startsWith(extent + '/');
}

/** The typed holder a manifest's maintainers / a title holder resolves to. */
function holderOfMaintainers(m: PackMaintainers): ParcelOwner {
  return 'group' in m
    ? { kind: 'group', path: m.group }
    : { kind: 'organization', templatePath: m.organization };
}

function holderOfTitle(t: RequiredTitle, maintainers: PackMaintainers): ParcelOwner {
  return t.holder ?? holderOfMaintainers(maintainers);
}

/**
 * Who holds the pen over a required group's OWN path (paths D6): its
 * declared holder; absent, the pack's maintainers — and the maintainers
 * group itself (or a group whose maintainers are a group, so the roll
 * would hold its own pen) the Prime Minister's office, as the maintainers
 * group always was.
 */
function holderOfGroup(g: RequiredGroup, maintainers: PackMaintainers): ParcelOwner {
  if (g.holder !== undefined) return g.holder;
  if ('organization' in maintainers) return { kind: 'organization', templatePath: maintainers.organization };
  return { kind: 'office', office: PRIME_MINISTER };
}

/** A comparable key for a holder. */
function holderKey(owner: ParcelOwner): string {
  if (owner.kind === 'group') return `group:${owner.path}`;
  if (owner.kind === 'office') return `office:${owner.office}`;
  return `${owner.kind}:${owner.templatePath}`;
}

function describeHolder(owner: ParcelOwner | null): string {
  if (owner === null) return 'nobody';
  if (owner.kind === 'group') return `group '${owner.path}'`;
  if (owner.kind === 'office') return `office '${owner.office}'`;
  return `${owner.kind} '${owner.templatePath}'`;
}

/**
 * Every holder a pack's rows may legitimately sit under: its maintainers,
 * its own claims' holders, and its hosts' (transitive `dependsOn`) — the
 * set the bounded reconcile compares a covering parcel's holder against.
 */
function holderSetOf(manifest: PackManifest, all: ReadonlyMap<string, PackManifest>): Set<string> {
  const keys = new Set<string>();
  for (const m of hostChainOf(manifest, all)) {
    keys.add(holderKey(holderOfMaintainers(m.maintainers)));
    for (const t of m.requires.title) keys.add(holderKey(holderOfTitle(t, m.maintainers)));
  }
  return keys;
}

/** Every extent the pack or a host claims. */
function claimedExtentsOf(manifest: PackManifest, all: ReadonlyMap<string, PackManifest>): string[] {
  const out: string[] = [];
  for (const m of hostChainOf(manifest, all)) for (const t of m.requires.title) out.push(t.extent);
  return out;
}

/**
 * The title-bearing namespace roots, DERIVED: the first segment of every
 * extent any pack in the install set claims. A TEMPLATE row is a place
 * by definition and is always checked for coverage; a document or a
 * wiki page is checked only under a root somebody claims — a root
 * nobody claims (`/expression`'s emotes, a pack's own document root) is
 * a place no title reaches. No list.
 */
function titleRootsOf(all: ReadonlyMap<string, PackManifest>): string[] {
  const roots = new Set<string>();
  for (const m of all.values()) {
    for (const t of m.requires.title) roots.add('/' + t.extent.split('/')[1]);
  }
  return [...roots];
}

/**
 * Every path-addressed row a pack ships under a title root: domain
 * template paths + document paths + wiki pages.
 */
function shippedPathsOf(content: PackContent, titleRoots: readonly string[]): string[] {
  const rooted = (p: string): boolean => titleRoots.some((r) => underExtent(p, r));
  const out: string[] = [];
  for (const d of content.domain) out.push(d.path);
  for (const files of content.documents.values()) {
    for (const f of files) {
      const p = f.path.startsWith('/') ? f.path : `/${f.path}`;
      if (rooted(p)) out.push(p);
    }
  }
  for (const w of content.wiki) {
    const p = `/wiki/${w.namespace}/${w.slug}`;
    if (rooted(p)) out.push(p);
  }
  return out;
}

/**
 * The static half of the requires phase, run at `gatePack` (step
 * `requires-kernel`, before any write):
 *  - a required group lies under the pack's root or a root it claims (D6),
 *    and a `{group}` holder (of a title, a group, the maintainers) is a
 *    group this pack or a host declares;
 *  - an `{organization}` holder / maintainer is a row this pack or a host
 *    ships;
 *  - the NPC-only membership fence: every `members[].id` is a template
 *    path in THIS pack's domain, under one of THIS pack's own claims, in
 *    one of THIS pack's own groups;
 *  - coverage: every shipped path lies under a claim of this pack or a
 *    host. A pack whose whole host chain claims nothing is pre-wave-3
 *    shaped and passes vacuously (`lint:untitled` is the static gate).
 */
function gateRequires(
  rp: ReadPack,
  installSet: ReadonlyMap<string, PackManifest>,
  shippedByPack: ReadonlyMap<string, ReadonlySet<string>>,
): void {
  const manifest = rp.pack.manifest;
  const hosts = hostChainOf(manifest, installSet);
  const declaredGroups = new Set<string>();
  for (const m of hosts) for (const g of m.requires.groups) declaredGroups.add(g.path);
  // Every pack's own maintainers group is filed by its install (the default included).
  for (const m of hosts) if ('group' in m.maintainers) declaredGroups.add(m.maintainers.group);
  const shippedRows = new Set<string>();
  for (const m of hosts) for (const path of shippedByPack.get(m.id) ?? []) shippedRows.add(path);

  const requireShippedOrganization = (path: string, what: string): void => {
    if (!shippedRows.has(path)) {
      throw new Error(
        `PackApi: pack '${manifest.id}' names organization '${path}' as ${what}, ` +
          `but neither it nor a dependsOn pack ships that row`,
      );
    }
  };
  if ('organization' in manifest.maintainers) {
    requireShippedOrganization(manifest.maintainers.organization, 'its maintainers');
  }
  // ⭐ P29 (paths D6): a group lies under the pack's root or a root it
  // claims — a pack cannot file a roll inside somebody else's namespace.
  const roots = [manifest.root, ...manifest.requires.title.map((t) => t.extent)];
  for (const g of manifest.requires.groups) {
    if (!roots.some((r) => underExtent(g.path, r))) {
      throw new Error(
        `PackApi: pack '${manifest.id}' requires the group '${g.path}', which is under neither its root ` +
          `(${manifest.root}) nor a root it claims`,
      );
    }
    if (g.holder?.kind === 'group' && !declaredGroups.has(g.holder.path)) {
      throw new Error(
        `PackApi: pack '${manifest.id}' gives the group '${g.path}' to the group '${g.holder.path}', ` +
          `which neither it nor a dependsOn pack declares under requires.groups`,
      );
    }
    if (g.holder?.kind === 'organization') {
      requireShippedOrganization(g.holder.templatePath, `the holder of the group '${g.path}'`);
    }
  }
  for (const t of manifest.requires.title) {
    if (!t.holder) continue;
    if (t.holder.kind === 'group' && !declaredGroups.has(t.holder.path)) {
      throw new Error(
        `PackApi: pack '${manifest.id}' claims '${t.extent}' for group '${t.holder.path}', ` +
          `which neither it nor a dependsOn pack declares under requires.groups`,
      );
    }
    if (t.holder.kind === 'organization') {
      requireShippedOrganization(t.holder.templatePath, `the holder of '${t.extent}'`);
    }
  }

  // The NPC-only membership fence.
  const ownExtents = manifest.requires.title.map((t) => t.extent);
  const ownRows = new Set(rp.content.domain.map((d) => d.path));
  for (const g of manifest.requires.groups) {
    for (const m of g.members ?? []) {
      if (!ownRows.has(m.id)) {
        throw new Error(
          `PackApi: pack '${manifest.id}' authors member '${m.id}' of group '${g.path}', ` +
            `but a pack may only enrol NPC rows it ships (the id is not a template in this pack)`,
        );
      }
      if (!ownExtents.some((e) => underExtent(m.id, e))) {
        throw new Error(
          `PackApi: pack '${manifest.id}' authors member '${m.id}' of group '${g.path}', ` +
            `but the row is outside every extent the pack itself claims`,
        );
      }
    }
  }

  // Coverage.
  const claims = claimedExtentsOf(manifest, installSet);
  if (claims.length === 0) return;
  for (const path of shippedPathsOf(rp.content, titleRootsOf(installSet))) {
    if (!claims.some((e) => underExtent(path, e))) {
      throw new Error(
        `PackApi: pack '${manifest.id}': row ${path} is outside every extent ` +
          `'${manifest.id}' or its hosts claim (${claims.join(', ')})`,
      );
    }
  }
}

/** Who is applying, as a principal Stuff (null at boot / outside a command). */
function actingPrincipal(): { getIdentityPath(): string | null } | null {
  return ExecutionContextApi.getActingAuthor() as { getIdentityPath(): string | null } | null;
}

/**
 * The registry-at-boot rule applied to the requires phase's OWN
 * registries. `applyRequires` runs before the planner writes a single
 * row, and its first act — `GroupApi.ensureGroup` — clones
 * `/platform/idea/registry/GroupRegistry` (then `ParcelApi.grant` clones
 * `/platform/idea/registry/ParcelRegistry`). On an EMPTY store (the first boot ever; every
 * boot after a drop-not-migrate rename — content-packs wave 4a) those
 * template rows do not exist yet: the pack that ships them is the one
 * whose requires phase needs them. So, for each registry the phase
 * clones: live already → nothing; a row in the store → nothing; else,
 * if THIS pack ships the row, write it now, stamped, through the domain
 * strategy — the planner then finds a same-pack stamped row identical
 * to its file with no baseline and NORMALIZES it (writes the baseline,
 * no second write; the first boot's platform line counts it under
 * `normalized`, never `inserted`).
 */
async function ensureRequiresRegistriesResident(rp: ReadPack): Promise<void> {
  for (const path of [TemplatePaths.groupRegistry, TemplatePaths.parcelRegistry]) {
    if (StuffApi.findByTemplatePath(path)) continue;
    const rows = await PersistApi.find(Collections.Content, { path });
    if (rows.length > 0) continue;
    const file = rp.content.domain.find((d) => d.path === path);
    if (!file) continue;
    await PersistApi.save(Collections.Content, domainStrategy.rowOf(file, rp.pack.manifest.id));
  }
  // ⭐ The kinds this pack declares stand BEFORE its requires phase (paths
  // drive): a group is a kept document now, and the requires phase files the
  // pack's groups before its own plan writes the `group` declaration — so on
  // a fresh store every pack failed `readKept: group is not a kept kind`. A
  // declaration the store already holds wins; the plan's write re-reads it.
  const catalogue = DocumentApi.kinds();
  for (const f of (rp.content.documents.get(DocumentKind.BOOTSTRAP_NAME) ?? []) as DocumentFile[]) {
    const name = f.path.slice(f.path.lastIndexOf('/') + 1);
    if (catalogue.byName(name) === null) catalogue.remember(f.path, catalogue.parse(f.data, f.path));
  }
}

/**
 * Stand the organizations a manifest names up BEFORE holders resolve —
 * the registry-at-boot rule applied to organizations: the requires phase
 * runs after the pack's rows are written and before `BootstrapManager`
 * clones the manifest, so `/compact/executive/organization/prime-minister` is a row but not yet a
 * resident Stuff. `StuffApi.singleton` mints-if-absent; the manager
 * reuses the resident one.
 */
async function ensureOrganizationsResident(manifest: PackManifest): Promise<void> {
  const paths = new Set<string>();
  if ('organization' in manifest.maintainers) paths.add(manifest.maintainers.organization);
  for (const t of manifest.requires.title) {
    if (t.holder?.kind === 'organization') paths.add(t.holder.templatePath);
  }
  for (const g of manifest.requires.groups) {
    if (g.holder?.kind === 'organization') paths.add(g.holder.templatePath);
  }
  for (const path of paths) {
    if (StuffApi.findAllByTemplatePath(path).length > 0) continue;
    await StuffApi.singleton(path);
  }
}

/** Is anyone actually holding this maintainer? */
async function isStaffed(m: PackMaintainers): Promise<boolean> {
  if ('group' in m) return (await GroupApi.rollOf(m.group)).length > 0;
  const org = StuffApi.findByTemplatePath(m.organization);
  if (!org || !MixinApi.isOrganization(org)) return false;
  // The head alone does not count — an office with no staff is unstaffed.
  return org.getPositions().some((p) => org.holdersOf(p.key).length > 0);
}

/**
 * The requires phase (D4): groups, memberships, titles — after the pack's
 * rows are written, before its record is saved. Adopt-by-name throughout:
 * an existing group is found and never re-owned; an existing title under
 * the same holder is kept. Bootstrap is exempt from the *precondition*
 * (who may claim), never from the checks `gateRequires` already ran.
 */
async function applyRequires(
  rp: ReadPack,
  record: StoredRecord,
  result: PackReconcileResult,
): Promise<void> {
  return applyRequiresFor(rp.pack.manifest, record, result);
}

/** The grants over a manifest — the install's and the nightly reprovision's one path. */
async function applyRequiresFor(
  manifest: PackManifest,
  record: StoredRecord,
  result: PackReconcileResult,
): Promise<void> {
  const packId = manifest.id;
  const out = result.requires;

  // 0. The precondition, before any write (bootstrap is exempt): a person
  // installing or syncing must hold every extent the pack claims. A group's
  // own path is not asked — it lies under the pack's root or a root it
  // claims (the gate), and its pen only ever goes to the declared holder.
  if (record.principal !== 'bootstrap') {
    const actor = actingPrincipal();
    for (const t of manifest.requires.title) {
      const admitted = actor ? await AccessApi.canAtPath(actor as never, 'write-template', t.extent) : false;
      if (!admitted) {
        throw new PackStepError(
          'requires-kernel',
          `PackApi: pack '${packId}' claims '${t.extent}', which ${record.principal} does not hold`,
        );
      }
    }
  }

  // 1. Groups — the declared ones, then the maintainers group (paths
  // D6): each filed at its path, and the pen over its OWN path granted to
  // its holder — so the roll is never changed by whoever holds the extent
  // around it (the lounge group holds `/world/lounge`, which contains it).
  const filed = new Set<string>();
  const ensure = async (path: string, init: { title?: string; purpose?: string }, holder: ParcelOwner): Promise<void> => {
    if (filed.has(path)) return;
    filed.add(path);
    const { created } = await GroupApi.ensureGroup(path, init);
    (created ? out.groupsCreated : out.groupsFound).push(path);
    await grantClaim(record, out, { extent: path, holder });
  };
  for (const g of manifest.requires.groups) {
    const init: { title?: string; purpose?: string } = { purpose: g.purpose };
    if (g.title !== undefined) init.title = g.title;
    await ensure(g.path, init, holderOfGroup(g, manifest.maintainers));
  }
  if ('group' in manifest.maintainers) {
    await ensure(manifest.maintainers.group, { purpose: `the maintainers of the ${packId} pack` }, { kind: 'office', office: PRIME_MINISTER });
  }

  // 2. Memberships — NPC rows under the pack's own claims (fenced at the gate).
  for (const g of manifest.requires.groups) {
    for (const m of g.members ?? []) {
      if (await GroupApi.ensureMember(g.path, m.id, m.role ?? 'member')) {
        out.membersAdded.push(`${g.path}:${m.id}`);
      }
    }
  }

  // 3. Titles.
  for (const t of manifest.requires.title) {
    const holder = holderOfTitle(t, manifest.maintainers);
    const claim: TitleClaim = { extent: t.extent, holder };
    if (t.parentParcel !== undefined) claim.parentParcel = t.parentParcel;
    if (t.landUse !== undefined) claim.landUse = t.landUse as TitleClaim['landUse'];
    if (t.areaM2 !== undefined) claim.areaM2 = t.areaM2;
    if (t.feeder !== undefined) claim.feeder = t.feeder;
    if (t.powerBand !== undefined) claim.powerBand = t.powerBand as TitleClaim['powerBand'];
    if (t.waterSource !== undefined) claim.waterSource = t.waterSource;
    if (t.wasteSink !== undefined) claim.wasteSink = t.wasteSink;
    if (t.amenities !== undefined) claim.amenities = t.amenities;
    if (t.amenitiesAt !== undefined) claim.amenitiesAt = t.amenitiesAt;
    if (t.powerSource !== undefined) claim.powerSource = t.powerSource;
    if (t.powerOrder !== undefined) claim.powerOrder = [...t.powerOrder];
    if (t.demandResponse !== undefined) claim.demandResponse = t.demandResponse;
    if (t.powerPayer !== undefined) claim.powerPayer = t.powerPayer;
    await grantClaim(record, out, claim);
  }

}

/**
 * Grant one claim of the requires phase — a title, or the pen over a
 * required group's own path — recording what the registry did with it.
 * (Who may claim was asked before any write.)
 */
async function grantClaim(
  record: StoredRecord,
  out: PackRequiresResult,
  claim: TitleClaim,
): Promise<void> {
  const r = await ParcelApi.grant(claim);
  switch (r.outcome) {
    case 'granted': out.titlesGranted.push(claim.extent); break;
    case 'kept': out.titlesKept.push(claim.extent); break;
    case 'regranted': out.titlesRegranted.push(claim.extent); break;
    case 'conflict':
      out.titleConflicts.push(claim.extent);
      record.conflicts.push({
        path: claim.extent,
        kind: 'title',
        detectedAt: record.appliedAt,
        baselineHash: '',
        dbHash: describeHolder(r.holder),
        packHash: describeHolder(claim.holder),
        reason: 'title',
      });
      break;
  }
}

/**
 * The requires phase's tail — after the pack's rows are written: stand
 * the organizations it names up (their rows now exist), then what the
 * record remembers and what the boot line reports.
 */
async function finishRequires(
  rp: ReadPack,
  record: StoredRecord,
  result: PackReconcileResult,
): Promise<void> {
  const manifest = rp.pack.manifest;
  await ensureOrganizationsResident(manifest);
  // ⭐ D153: a claim that states its readers sets them — once the holder
  // stands, and only where the path has no setting of its own (merge-
  // missing: a holder's later `title readers` is never overwritten).
  for (const t of manifest.requires.title) {
    if (t.readers !== undefined) await AccessApi.setReadersForClaim(t.extent, t.readers);
  }
  record.requires = manifest.requires;
  record.boot = manifest.boot;
  record.maintainers = manifest.maintainers;
  for (const b of manifest.boot) result.boot[b.role] += 1;
  result.staffed = await isStaffed(manifest.maintainers);
}

/**
 * Who a domain row's extent was sold to, or null when it was not: a row
 * whose covering parcel is held by nobody in the pack's holder set was
 * SOLD out from under the pack — skipped, never written, and named with
 * its holder in the boot report.
 */
type SoldTo = (path: string) => Promise<string | null>;

/**
 * The bounded-reconcile predicate (CPS:308) for one pack, as a
 * {@link SoldTo}. No resident registry → unbounded.
 */
function soldPredicateFor(
  manifest: PackManifest,
  installSet: ReadonlyMap<string, PackManifest>,
): SoldTo {
  const holders = holderSetOf(manifest, installSet);
  return async (path: string): Promise<string | null> => {
    const covering = await ParcelApi.coveringParcelOf(path);
    const owner = covering?.getOwner() ?? null;
    if (!owner) return null;
    if (holders.has(holderKey(owner))) return null;
    return describeHolder(owner);
  };
}

/**
 * ⭐ A row left out may not be a parent (#46): after planning,
 * a row this pack writes whose `extends:` names a row that is left out —
 * its own pack's extent sold — and that is **absent from the store** fails
 * the pack's install with both paths, here, rather than three layers away
 * at the first clone. A parent still in the store (written before the sale)
 * is no failure: the child resolves.
 */
async function assertNoSoldParent(
  rp: ReadPack,
  set: InstallSet,
  leftOut: ReadonlySet<string>,
): Promise<void> {
  const packId = rp.pack.manifest.id;
  const own = new Set(rp.content.domain.map((f) => f.path));
  for (const f of rp.content.domain) {
    if (!f.extends || leftOut.has(f.path)) continue;
    let heldBy: string | null = null;
    if (own.has(f.extends)) {
      if (!leftOut.has(f.extends)) continue;
      heldBy = await soldPredicateFor(rp.pack.manifest, set.manifests)(f.extends);
    } else {
      const owner = [...set.shipped].find(([id, paths]) => id !== packId && paths.has(f.extends!))?.[0];
      const manifest = owner === undefined ? undefined : set.manifests.get(owner);
      if (!manifest) continue;
      heldBy = await soldPredicateFor(manifest, set.manifests)(f.extends);
    }
    if (heldBy === null) continue;
    if ((await PersistApi.find(Collections.Content, { path: f.extends })).length > 0) continue;
    throw new PackStepError(
      'sold-parent',
      `PackApi: pack '${packId}': ${f.path} extends ${f.extends}, which is left out ` +
        `(its extent is held by ${heldBy}) and is not in the store`,
      f.relFile,
    );
  }
}

/**
 * ⭐ The go-live: the service that reads `kind` forgets the touched paths
 * (every path when none are named), so the edit reaches the next read
 * without a restart — its own `forget` decides how (a catalogue drops the
 * path, the recipes re-warm, the command views reload). Only a RESIDENT
 * service is told: one nothing has stood up holds nothing to forget, and at
 * boot the install runs before the manifest clones the catalogues.
 */
async function invalidateDocumentKind(
  kind: string,
  changedPaths: string[] = [],
  deletedPaths: string[] = [],
): Promise<void> {
  TrackedApi.kindWritten(kind);
  const by = activeDocumentKinds().find((k) => k.getName() === kind)?.servedBy() ?? null;
  if (by === null) return;
  const live = StuffApi.findByTemplatePath(by) as unknown as
    | { forget(paths?: readonly string[]): void | Promise<void> }
    | undefined;
  const touched = [...changedPaths, ...deletedPaths];
  await live?.forget(touched.length > 0 ? touched : undefined);
}

/**
 * The single reconcile implementation, shared by `install` (boot) and
 * `sync` (verb): gate, plan, apply, record, side effects. The only
 * difference is the `rehydrate` tail.
 */
async function reconcilePack(
  rp: ReadPack,
  opts: { rehydrate: boolean; installSet?: InstallSet },
): Promise<PackReconcileResult> {
  const { pack, content } = rp;
  const packId = pack.manifest.id;
  const set = opts.installSet ?? installSetOf([rp]);
  const origins = await gatePack(rp, set);

  const prior = await loadRecord(packId);
  const now = new Date().toISOString();

  const record: StoredRecord = prior ?? freshRecord(pack);
  record.version = pack.manifest.version;
  record.appliedAt = now;
  record.principal = principalOf();
  record.status = 'applied';
  record.failure = null;
  const priorConflicts = new Set((prior?.conflicts ?? []).map((c) => c.path));
  record.conflicts = [];

  const result = emptyResult(packId);
  result.rung = rungOf(pack);
  record.rung = result.rung;
  for (const [cls, res] of origins) {
    result.classOrigins[cls] = res.origin === 'kernel' ? 'kernel' : res.file;
  }
  // The code tail (capability packs). A live sync hot-swaps every src/
  // file whose hash differs from what the record installed against —
  // the same `HotReloadApi.reload` a `reload <path>` runs — BEFORE the
  // rows re-hydrate, so a re-hydrated clone gets the new class. At boot
  // nothing is loaded yet: the record simply remembers what is on disk.
  // ⭐ A file already current (`HotReloadApi.isCurrent`) is skipped: a set
  // reload has swapped it together with its importers, and
  // a single reload now would re-evaluate it against stale imports.
  if (pack.srcRoot && opts.rehydrate) {
    for (const rel of staleCodeOf(pack, prior?.codeVersions)) {
      const file = join(pack.srcRoot, rel);
      if (HotReloadApi.isCurrent(file)) continue;
      await HotReloadApi.reload(file);
      result.codeReloaded.push(rel);
    }
  }
  record.codeVersions = codeVersionsOf(pack);
  // The requires phase's grants come FIRST — groups, memberships, titles
  // — so a title this claim grants is in place before the bounded
  // reconcile asks who holds each row's extent. Its own registries must
  // exist first (an empty store: the pack that ships them writes them).
  await ensureRequiresRegistriesResident(rp);
  await applyRequires(rp, record, result);
  const plans = await planPack(rp, prior, now, soldPredicateFor(pack.manifest, set.manifests));
  const leftOut = new Set(
    plans.flatMap((p) => p.actions.filter((a) => a.op === 'skip-sold').map((a) => a.key)),
  );
  await assertNoSoldParent(rp, set, leftOut);
  const perKind = new Map<string, AppliedKind>();
  for (const plan of plans) {
    const applied = await applyKindPlan(plan, record);
    perKind.set(kindLabel(plan.strategy), applied);
    result.inserted.push(...applied.changes.inserted);
    result.updated.push(...applied.changes.updated);
    result.deleted.push(...applied.changes.deleted);
    result.kept.push(...applied.kept);
    result.merged.push(...applied.merged);
    result.archived.push(...applied.archived);
    result.pinnedSkipped += applied.pinnedSkipped;
    result.normalized += applied.normalized;
    record.conflicts.push(...applied.conflicts);
    for (const a of plan.actions) {
      if (a.op === 'skip-sold') result.requires.skippedSold.push({ path: a.key, heldBy: a.heldBy ?? '' });
    }
  }

  // The requires phase's tail: after the rows, before the record.
  await finishRequires(rp, record, result);
  result.conflicts = record.conflicts.map((c) => c.path);

  if (result.normalized > 0) {
    console.warn(
      `PackApi: pack '${packId}' — ${result.normalized} row(s) had no baseline; ` +
        `normalized from what was written`,
    );
  }

  // A newly-detected conflict lands one diagnostic; a persisting one does not.
  for (const c of record.conflicts) {
    if (priorConflicts.has(c.path)) continue;
    await DiagnosticApi.record({
      path: c.kind === 'domain' ? c.path : null,
      severity: 'warning',
      channel: `pack.${packId}`,
      message:
        c.reason === 'title'
          ? `pack '${packId}': title conflict at ${c.path} — the pack claims it for ` +
            `${c.packHash} but it is held by ${c.dbHash}; the title is untouched ` +
            `(transfer it, or change the pack's claim)`
          : `pack '${packId}': conflict at ${c.path} — ` +
        (c.reason === 'both-changed'
          ? 'pack and database both changed since install'
          : c.reason === 'deleted-vs-kept'
            ? `the pack dropped a row ${c.kept ?? 0} instance(s) of which are in somebody's keeping; ` +
              'they stay, and so does the row, until a migration or a content reset'
          : c.reason === 'wiki-cas'
            ? 'the pack updated a page somebody has edited since (`pack diff` shows both bodies)'
            : 'the pack dropped a row the database has edited') +
        `; run \`pack diff ${packId} ${c.path}\` / \`pack resolve ${packId} ${c.path} --take-pack|--keep --pin|--export\``,
    });
  }

  // Side effects (go-live) per document kind.
  for (const [label, applied] of perKind) {
    if (!label.startsWith('document:')) continue;
    const kind = label.slice('document:'.length);
    const c = applied.changes;
    const written = c.inserted.length + c.updated.length;
    const touched = written + c.deleted.length + applied.archived.length;
    if (touched > 0 || content.documents.has(kind)) result.documents[kind] = written;
    if (touched > 0 && opts.rehydrate) {
      // Live sync only: at boot the catalogues / the command preload run
      // after the install and read the rows themselves.
      const files = content.documents.get(kind) ?? [];
      const shipped = activeDocumentKinds().find((k) => k.getName() === kind)?.shipped();
      const pathOf = (key: string): string =>
        files.find((f) => f.key === key)?.path ?? (shipped?.dir === undefined ? key : content.root + key);
      // A deleted document of a kind whose files name their paths left no
      // file to say where it lived: its catalogue forgets the whole kind.
      if (shipped?.at === 'path' && c.deleted.some((key) => !files.some((f) => f.key === key))) {
        await invalidateDocumentKind(kind);
      } else {
        await invalidateDocumentKind(
          kind,
          [...c.inserted, ...c.updated].map(pathOf),
          c.deleted.map(pathOf),
        );
      }
    }
  }

  // Settings: the sync read cache is a full reload (AppApi unchanged).
  if (result.merged.length > 0) await AppSettings.warm();

  // Subjects: the resident catalogue forgets the touched paths (at boot it
  // is not yet stood up and reads these rows on use).
  const sub = perKind.get('subject');
  if (sub) {
    const c = sub.changes;
    if (c.inserted.length + c.updated.length + c.deleted.length + sub.archived.length > 0) {
      TrackedApi.kindWritten('subject');
      await StuffApi.findByTemplatePath<SubjectCatalogue>(TemplatePaths.subjectCatalogue)?.forget();
    }
  }

  if (content.quantityYaml) {
    const q = opts.rehydrate
      ? QuantityApi.reloadTagTables(content.quantityYaml)
      : QuantityApi.loadTagTables(content.quantityYaml);
    result.quantityTables = q.registered.length;
    if (!record.sideEffects.kinds.includes('quantity')) {
      record.sideEffects.kinds.push('quantity');
    }
  }

  await saveRecord(record);

  if (opts.rehydrate) {
    const domain = perKind.get('domain')!.changes;
    // A row whose delete waits on what is kept still loses its
    // unkept live instances, as a deleted row does.
    const waiting = record.conflicts.filter((c) => c.reason === 'deleted-vs-kept').map((c) => c.path);
    result.reapplied = await rehydrate(
      [...domain.inserted, ...domain.updated],
      [...domain.deleted, ...waiting],
    );
  }
  return result;
}

/** Record a pack's failure (keeping any prior baselines) and report it. */
async function recordFailure(
  pack: ResolvedPack,
  err: unknown,
): Promise<PackReconcileResult> {
  const failure = failureOf(err);
  const record = (await loadRecord(pack.manifest.id)) ?? freshRecord(pack);
  record.status = 'failed';
  record.failure = failure;
  record.appliedAt = new Date().toISOString();
  record.principal = principalOf();
  // A failed pack contributes nothing to the boot union.
  record.boot = [];
  await saveRecord(record);
  console.error(
    `PackApi: pack '${pack.manifest.id}' FAILED at step '${failure.step}' — ` +
      `booting without it: ${failure.error}`,
  );
  const result = emptyResult(pack.manifest.id);
  result.failure = failure;
  return result;
}

/**
 * The boot union: every applied record's `boot[]`, in install order. A
 * template two packs both list is an error naming both.
 */
async function bootManifestImpl(packRoots?: string[]): Promise<PackBootManifestEntry[]> {
  const records = (await PersistApi.find(Collections.PackInstalls, {})) as unknown as StoredRecord[];
  const byId = new Map(records.map((r) => [r.packId, r]));
  // Install order where the pack is still shipped; recorded-only packs last.
  const order = discover(packRoots).map((p) => p.manifest.id);
  // Under `SAXONBERG_PACKS` the filtered-out packs are IGNORED — not
  // installed, not booted — even when an earlier unfiltered boot left
  // their records behind. Only an unfiltered boot carries recorded-only
  // (no longer shipped) packs forward.
  const ids = packFilter()
    ? order.filter((id) => byId.has(id))
    : [
        ...order.filter((id) => byId.has(id)),
        ...[...byId.keys()].filter((id) => !order.includes(id)).sort(),
      ];
  const out: PackBootManifestEntry[] = [];
  const seen = new Map<string, string>();
  for (const id of ids) {
    const r = byId.get(id)!;
    if (r.status !== 'applied') continue;
    for (const e of r.boot ?? []) {
      const prior = seen.get(e.template);
      if (prior !== undefined) {
        throw new Error(
          `PackApi: boot template '${e.template}' is listed by both pack '${prior}' and pack '${id}'`,
        );
      }
      seen.set(e.template, id);
      const entry: PackBootManifestEntry = { templatePath: e.template, packId: id, role: e.role };
      if (e.dependsOn) entry.dependsOn = e.dependsOn;
      out.push(entry);
    }
  }
  return out;
}

function requireConnection(packId: string): void {
  if (!PersistApi.isConnected()) {
    throw new Error(`PackApi: cannot install pack '${packId}' — no DB connection`);
  }
}

/** Resolve a shipped pack by id (or an explicit root, for tests). */
function resolveOne(packId: string, packRoot?: string): ResolvedPack {
  const pack = packRoot
    ? resolvePack(packRoot)
    : discover().find((p) => p.manifest.id === packId);
  if (!pack) throw new Error(`PackApi: no shipped pack with id '${packId}'`);
  return pack;
}

/** The sibling packs' contents, for the flat-key check around one pack. */
function siblingsOf(pack: ResolvedPack, packRoots?: string[]): ReadPack[] {
  const out: ReadPack[] = [];
  for (const p of discover(packRoots)) {
    if (p.manifest.id === pack.manifest.id) continue;
    try {
      out.push(readPack(p));
    } catch {
      // An unreadable sibling is its own failure; it cannot claim keys.
    }
  }
  return out;
}

/**
 * ⭐ The law goes live with its content (standing plan D2): after an install
 * or a sync, the Compact's law is projected into the settings row. A
 * projection that fails is said aloud and never bricks the boot — a failed
 * pack never does either.
 */
async function projectLaw(): Promise<void> {
  try {
    const { AppApi } = await import('../../../api/app');
    // What a pack brings may declare a word a house rule already states.
    StuffApi.findByTemplatePath<LawCatalogue>('/platform/idea/catalogue/LawCatalogue')?.forgetSubjects();
    const { projected } = await AppApi.projectLaw();
    if (projected.length > 0) console.info(`PackApi: the law set ${projected.length} setting(s): ${projected.join(', ')}`);
  } catch (err) {
    console.error('PackApi: the law could not be projected into the settings row:', err);
    await DiagnosticApi.record({
      path: '/compact/law',
      severity: 'error',
      message: `PackApi: the law could not be projected into the settings row: ${String(err)}`,
    });
  }
}

/**
 * PackLogic — the hot-reloadable logic singleton behind {@link PackApi}.
 *
 * A stateless `Stuff` singleton (no `onCreate` override) at
 * `/platform/idea/api/pack`. All real work lives in module-level functions (the
 * `CraftingLogic` precedent) so there are no intra-singleton `this.x()`
 * calls to trip the gate; each public method carries the `FromModule` gate.
 *
 * @internal
 */
@Unshadowable
export class PackLogic extends ApiLogic {
  /** See {@link PackApi.install}. */
  @CallSecurity(PackApiCallers)
  public async install(
    packRoots?: string[],
  ): Promise<PackReconcileResult[]> {
    const packs = discover(packRoots);
    if (packs.length > 0) requireConnection(packs[0]!.manifest.id);
    beginKindRun(packs);
    await reportTestOnlyRefusals(testOnlyRefusals(discoverAll(packRoots)));

    // Read every pack first: the flat-key check needs the whole install
    // set before any pack writes.
    const read: ReadPack[] = [];
    const results = new Map<string, PackReconcileResult>();
    for (const pack of packs) {
      try {
        read.push(readPack(pack));
      } catch (err) {
        results.set(pack.manifest.id, await recordFailure(pack, err));
      }
    }
    const flat = flatKeyFailures(read);
    for (const [id, f] of kindDeclarerFailures(read)) if (!flat.has(id)) flat.set(id, f);
    for (const [id, f] of await storeWordFailures(read)) if (!flat.has(id)) flat.set(id, f);
    for (const [id, f] of await meaningFailures(read)) if (!flat.has(id)) flat.set(id, f);
    const set = installSetOf(read);

    // One read window for the whole install: every pack's stamped rows
    // come out of one read per (collection, kind). See `stampedWindow`.
    await withStampedWindow(async () => {
      for (const rp of read) {
        const id = rp.pack.manifest.id;
        const flatFailure = flat.get(id);
        if (flatFailure) {
          results.set(id, await recordFailure(rp.pack, new PackStepError(flatFailure.step, flatFailure.error, flatFailure.file)));
          continue;
        }
        try {
          results.set(id, await reconcilePack(rp, { rehydrate: false, installSet: set }));
        } catch (err) {
          // A failed pack boots WITHOUT the pack; it never bricks the boot.
          results.set(id, await recordFailure(rp.pack, err));
        }
      }
    });
    await reportUnreferencedClasses(
      read.filter((rp) => results.get(rp.pack.manifest.id)?.failure === null),
    );
    await projectLaw();
    return packs.map((p) => results.get(p.manifest.id)!);
  }

  /** See {@link PackApi.registerSources}. */
  @CallSecurity(PackApiCallers)
  public registerSources(packRoots?: string[]): void {
    discover(packRoots);
  }

  /** See {@link PackApi.sync}. */
  @CallSecurity(PackApiCallers)
  public async sync(
    packId: string,
    packRoot?: string,
    packRoots?: string[],
  ): Promise<PackReconcileResult> {
    const pack = resolveOne(packId, packRoot);
    requireConnection(packId);
    beginKindRun([pack]);
    const rp = readPack(pack);
    // An explicit root overrides discovery entirely: its siblings are the
    // explicit install set, or nothing.
    const siblings = packRoot && !packRoots ? [] : siblingsOf(pack, packRoots);
    const flat = flatKeyFailures([...siblings, rp]);
    for (const [id, sf] of kindDeclarerFailures([rp])) if (!flat.has(id)) flat.set(id, sf);
    for (const [id, sf] of await storeWordFailures([...siblings, rp])) if (!flat.has(id)) flat.set(id, sf);
    for (const [id, sf] of await meaningFailures([rp], [...siblings, rp])) if (!flat.has(id)) flat.set(id, sf);
    const f = flat.get(packId);
    if (f) throw new PackStepError(f.step, f.error, f.file);
    // An operator at the keyboard: sync throws rather than recording.
    const result = await reconcilePack(rp, { rehydrate: true, installSet: installSetOf([...siblings, rp]) });
    await projectLaw();
    return result;
  }

  /** See {@link PackApi.discoverPacks}. */
  @CallSecurity(PackApiCallers)
  public async discoverPacks(): Promise<PackManifest[]> {
    return discover().map((p) => p.manifest);
  }

  /** See {@link PackApi.uninstalledPackOf}. */
  @CallSecurity(PackApiCallers)
  public uninstalledPackOf(path: string): string | null {
    const installed = new Set(discover().map((p) => p.manifest.id));
    let owner: PackManifest | null = null;
    for (const p of discoverUnfiltered()) {
      const root = p.manifest.root;
      if (path !== root && !path.startsWith(root.endsWith('/') ? root : `${root}/`)) continue;
      if (owner === null || root.length > owner.root.length) owner = p.manifest;
    }
    return owner !== null && !installed.has(owner.id) ? owner.id : null;
  }

  /** See {@link PackApi.contentRoots}. */
  @CallSecurity(PackApiCallers)
  public contentRoots(): string[] {
    return discover().map((p) => p.contentRoot);
  }

  /** See {@link PackApi.status}. */
  @CallSecurity(PackApiCallers)
  public async status(packId?: string, packRoots?: string[]): Promise<PackStatusReport[]> {
    const discovered = discover(packRoots);
    beginKindRun(discovered);
    const refused = new Set(testOnlyRefusals(discoverAll(packRoots)).map((p) => p.manifest.id));
    const manifests = new Map(discovered.map((p) => [p.manifest.id, p.manifest]));
    const resolved = new Map(discovered.map((p) => [p.manifest.id, p]));
    const records = (await PersistApi.find(
      Collections.PackInstalls,
      {},
    )) as unknown as StoredRecord[];
    const byId = new Map(records.map((r) => [r.packId, r]));
    const ids = new Set([...manifests.keys(), ...byId.keys(), ...refused]);
    const out: PackStatusReport[] = [];
    for (const id of [...ids].sort()) {
      if (packId && id !== packId) continue;
      const m = manifests.get(id);
      const r = byId.get(id);
      const p = resolved.get(id);
      const maintainers = r?.maintainers ?? m?.maintainers ?? null;
      // The rung is a fact about the shipped src/ (the record's copy is
      // what it was at install); `code` compares disk to the record —
      // an edit nobody has synced is a restart owed in prod.
      const rung = p ? rungOf(p) : (r?.rung ?? null);
      const code =
        p && r && p.srcRoot
          ? staleCodeOf(p, r.codeVersions).length === 0
            ? 'current'
            : 'stale'
          : null;
      out.push({
        packId: id,
        discovered: m !== undefined,
        refused: refused.has(id) ? 'test-only' : null,
        manifestVersion: m?.version ?? null,
        rung,
        code,
        dependsOn: m?.dependsOn ?? [],
        record: r
          ? {
              version: r.version,
              appliedAt: r.appliedAt,
              principal: r.principal,
              status: r.status,
              failure: r.failure,
              pins: r.pins,
              conflicts: r.conflicts,
            }
          : null,
        maintainers: maintainers
          ? {
              group: 'group' in maintainers ? maintainers.group : maintainers.organization,
              staffed: await isStaffed(maintainers),
            }
          : null,
        titleConflicts: (r?.conflicts ?? []).filter((c) => c.reason === 'title').map((c) => c.path),
      });
    }
    return out;
  }

  /** See {@link PackApi.dryRun}. Compute only — `applyKindPlan` is never called. */
  @CallSecurity(PackApiCallers)
  public async dryRun(packId: string, packRoot?: string): Promise<PackDryRunReport> {
    const pack = resolveOne(packId, packRoot);
    requireConnection(packId);
    const rp = readPack(pack);
    await gatePack(rp);
    const record = await loadRecord(packId);
    const plans = await planPack(rp, record, new Date().toISOString());
    const actions: PackPlannedAction[] = [];
    for (const plan of plans) {
      for (const a of plan.actions) {
        actions.push({ op: a.op, key: a.key, kind: kindLabel(plan.strategy) });
      }
    }
    return {
      packId,
      actions,
      conflicts: actions.filter((a) => a.op === 'conflict').map((a) => a.key),
      pinnedSkipped: actions.filter((a) => a.op === 'pinned-skip').length,
    };
  }

  /** See {@link PackApi.diff}. */
  @CallSecurity(PackApiCallers)
  public async diff(packId: string, path?: string, packRoot?: string): Promise<PackDiffReport> {
    const pack = resolveOne(packId, packRoot);
    requireConnection(packId);
    beginKindRun([pack]);
    const record = await loadRecord(packId);
    const content = readContent(pack);
    const keys = path ? [path] : (record?.conflicts ?? []).map((c) => c.path);
    const entries: PackDiffEntry[] = [];
    for (const key of keys) {
      const strategy = strategyForKey(key, content);
      const baseline = record?.rows[key] ?? null;
      const file = fileForKey(content, key);
      const theirsBody = file ? strategy.canonicalBody(strategy.rowOf(file, packId)) : null;
      const dbRow = await dbRowForKey(strategy, packId, key, file);
      const yoursBody = dbRow ? strategy.canonicalBody(dbRow) : null;
      const side = (body: string | null): PackDiffBody | null =>
        body === null ? null : { hash: hashOf(body), body: renderBody(body) };
      entries.push({
        path: key,
        kind: kindLabel(strategy),
        baseline: baseline ? { hash: baseline.hash, body: renderBody(baseline.body) } : null,
        yours: side(yoursBody),
        theirs: side(theirsBody),
      });
    }
    return { packId, entries };
  }

  /** See {@link PackApi.resolve}. */
  @CallSecurity(PackApiCallers)
  public async resolve(
    packId: string,
    path: string,
    mode: PackResolveMode,
    packRoot?: string,
  ): Promise<PackReconcileResult | null> {
    const pack = resolveOne(packId, packRoot);
    requireConnection(packId);
    beginKindRun([pack]);
    const record = await loadRecord(packId);
    if (!record) throw new Error(`PackApi: pack '${packId}' has no install record`);
    const content = readContent(pack);
    const strategy = strategyForKey(path, content);
    const file = fileForKey(content, path);
    const dbRow = await dbRowForKey(strategy, packId, path, file);

    if (mode === 'keep-pin') {
      if (!record.pins.includes(path)) record.pins.push(path);
      record.conflicts = record.conflicts.filter((c) => c.path !== path);
      await saveRecord(record);
      return null;
    }

    if (mode === 'take-pack') {
      if (!file) {
        // The pack dropped the row: taking the pack means deleting it.
        if (dbRow?._id) await PersistApi.delete(strategy.collection, dbRow._id);
        delete record.rows[path];
        record.conflicts = record.conflicts.filter((c) => c.path !== path);
        await saveRecord(record);
        const r = emptyResult(packId);
        r.deleted.push(path);
        // The deliberate content reset: kept instances go too.
        if (strategy.kind === 'domain') r.reapplied = await rehydrate([], [path], { force: true });
        else if (strategy.documentKind) await invalidateDocumentKind(strategy.documentKind);
        return r;
      }
      const row = strategy.rowOf(file, packId);
      const body = strategy.canonicalBody(row);
      if (strategy.kind === 'settings') {
        // Take the pack: every key of the file at the pack's value.
        const singleton = await loadSettingsSingleton();
        const values = { ...(singleton?.values ?? {}) };
        for (const e of (file as SettingsFile).entries) values[e.key] = e.value;
        await PersistApi.save(Collections.AppSettings, {
          ...(singleton?._id ? { _id: singleton._id } : {}),
          values,
        });
        await AppSettings.warm();
      } else if (strategy.kind === 'wiki') {
        // Take the pack: an edit over the CURRENT rev (the history keeps
        // both), or a create when the page is gone.
        const f = file as WikiFile;
        const registry = await wikiRegistry();
        const hit = await registry.resolve(`${f.namespace}:${f.slug}`);
        const page = hit
          ? await registry.editPage(hit.page, f.body, {
              baseRev: hit.page.getRev(),
              summary: `pack resolve --take-pack (${packId})`,
              asInstaller: packId,
              fields: {
                title: f.front.title,
                subject: f.front.subject ?? null,
                tags: f.front.tags ?? [],
                related: f.front.related ?? [],
                spoilerLevel: f.front.spoilerLevel ?? 0,
              },
            })
          : await registry.createPage({
              namespace: f.namespace,
              slug: f.slug,
              title: f.front.title,
              body: f.body,
              subject: f.front.subject ?? null,
              tags: f.front.tags ?? [],
              related: f.front.related ?? [],
              spoilerLevel: f.front.spoilerLevel ?? 0,
              summary: `pack resolve --take-pack (${packId})`,
              asInstaller: packId,
            });
        record.rows[path] = { kind: kindLabel(strategy), hash: hashOf(body), body, rev: page.getRev() };
        record.conflicts = record.conflicts.filter((c) => c.path !== path);
        await saveRecord(record);
        const r = emptyResult(packId);
        r.updated.push(path);
        return r;
      } else {
        await PersistApi.save(strategy.collection, dbRow?._id ? { ...row, _id: dbRow._id } : row);
      }
      record.rows[path] = { kind: kindLabel(strategy), hash: hashOf(body), body };
      record.conflicts = record.conflicts.filter((c) => c.path !== path);
      await saveRecord(record);
      const r = emptyResult(packId);
      r.updated.push(path);
      if (strategy.kind === 'domain') r.reapplied = await rehydrate([path], []);
      else if (strategy.documentKind) await invalidateDocumentKind(strategy.documentKind);
      return r;
    }

    // export — the DB row back to the pack's workspace source file. The
    // conflict stays open; the next sync observes file == DB (the
    // converged cell) and clears it.
    if (!dbRow) throw new Error(`PackApi: no database row at '${path}' for pack '${packId}'`);
    const ext = strategy.ext ?? 'yaml';
    const target = join(pack.contentRoot, ...path.replace(/^\//, '').split('/')) + `.${ext}`;
    mkdirSync(dirname(target), { recursive: true });
    const body = strategy.exportBody(dbRow);
    // A text kind exports its text verbatim, not YAML: `.msh` its source,
    // `.md` its frontmatter + markdown body.
    writeFileSync(
      target,
      ext === 'msh'
        ? String(body.source ?? '')
        : ext === 'md'
          ? renderFrontmatter(body.front as WikiFront, String(body.body ?? ''))
          : YAML.stringify(body),
    );
    return null;
  }

  /** See {@link PackApi.bootManifest}. */
  @CallSecurity(PackApiCallers)
  public async bootManifest(packRoots?: string[]): Promise<PackBootManifestEntry[]> {
    return bootManifestImpl(packRoots);
  }

  /** See {@link PackApi.provision}. */
  @CallSecurity(PackApiCallers)
  public async provision(packId: string): Promise<PackProvisionReport> {
    const record = await loadRecord(packId);
    if (!record) throw new Error(`PackApi: no install record for pack '${packId}'`);
    const m = record.maintainers ?? defaultMaintainers(`/${packId}`);
    const groups: PackProvisionReport['groups'] = [];
    for (const g of record.requires?.groups ?? []) {
      groups.push({ path: g.path, members: (await GroupApi.rollOf(g.path)).length });
    }
    const titles: PackProvisionReport['titles'] = [];
    for (const t of record.requires?.title ?? []) {
      const owner = await ParcelApi.ownerOf(t.extent);
      const covering = await ParcelApi.coveringParcelOf(t.extent);
      const wanted = holderOfTitle(t, m);
      const held = covering?.getExtent() === t.extent;
      const outcome = !held || owner === null ? 'unheld' : holderKey(owner) === holderKey(wanted) ? 'held' : 'conflict';
      titles.push({ extent: t.extent, holder: describeHolder(owner), outcome });
    }
    const members = 'group' in m ? await GroupApi.rollOf(m.group) : [];
    return {
      packId,
      maintainers: {
        group: 'group' in m ? m.group : m.organization,
        staffed: await isStaffed(m),
        members,
      },
      groups,
      titles,
    };
  }

  /** See {@link PackApi.staff}. */
  @CallSecurity(PackApiCallers)
  public async staff(packId: string, memberPath: string): Promise<boolean> {
    const record = await loadRecord(packId);
    if (!record) throw new Error(`PackApi: no install record for pack '${packId}'`);
    const m = record.maintainers ?? defaultMaintainers(`/${packId}`);
    if ('organization' in m) {
      throw new Error(
        `PackApi: pack '${packId}' is maintained by organization '${m.organization}' — ` +
          `house appoint through the organization, not the pack`,
      );
    }
    await GroupApi.ensureGroup(m.group, { purpose: `the maintainers of the ${packId} pack` });
    return GroupApi.ensureMember(m.group, memberPath, 'member');
  }

  /** See {@link PackApi.reprovision}. */
  @CallSecurity(PackApiCallers)
  public async reprovision(): Promise<string[]> {
    const records = (await PersistApi.find(Collections.PackInstalls, {})) as unknown as StoredRecord[];
    const lines: string[] = [];
    for (const record of records) {
      if (record.status !== 'applied') continue;
      const manifest: PackManifest = {
        id: record.packId,
        version: record.version,
        dependsOn: [],
        root: `/${record.packId}`,
        requires: record.requires ?? { groups: [], title: [] },
        boot: record.boot ?? [],
        testOnly: false,
        maintainers: record.maintainers ?? defaultMaintainers(`/${record.packId}`),
      };
      const result = emptyResult(record.packId);
      const principal = record.principal;
      record.principal = 'bootstrap';
      try {
        await applyRequiresFor(manifest, record, result);
      } finally {
        record.principal = principal;
      }
      const r = result.requires;
      const line =
        `PackApi: reprovisioned '${record.packId}' — ${r.groupsCreated.length} group(s) re-minted, ` +
        `${r.titlesGranted.length} title(s) re-granted, ${r.titlesKept.length} kept, ${r.titleConflicts.length} conflict`;
      console.info(line);
      lines.push(line);
    }
    return lines;
  }

  /** See {@link PackApi.orphans}. */
  @CallSecurity(PackApiCallers)
  public async orphans(): Promise<string[]> {
    const rows = (await PersistApi.find(Collections.Content, {})) as StampedRow[];
    return rows
      .filter((r) => !r.sourcePack)
      .map((r) => String(r.path ?? ''))
      .filter((p) => p.length > 0)
      .sort();
  }

  /** See {@link PackApi.maintainersOf}. */
  @CallSecurity(PackApiCallers)
  public async maintainersOf(packId: string): Promise<PackMaintainersInfo | null> {
    const record = await loadRecord(packId);
    const m = record?.maintainers ?? discover().find((p) => p.manifest.id === packId)?.manifest.maintainers;
    if (!m) return null;
    return { maintainers: m, staffed: await isStaffed(m), fallback: { organization: EXECUTIVE } };
  }

  /** See {@link PackApi.pin}. */
  @CallSecurity(PackApiCallers)
  public async pin(packId: string, path: string): Promise<string[]> {
    const record = await loadRecord(packId);
    if (!record) throw new Error(`PackApi: pack '${packId}' has no install record`);
    if (!record.pins.includes(path)) record.pins.push(path);
    record.conflicts = record.conflicts.filter((c) => c.path !== path);
    await saveRecord(record);
    return [...record.pins];
  }

  /** See {@link PackApi.unpin}. */
  @CallSecurity(PackApiCallers)
  public async unpin(packId: string, path: string): Promise<string[]> {
    const record = await loadRecord(packId);
    if (!record) throw new Error(`PackApi: pack '${packId}' has no install record`);
    record.pins = record.pins.filter((p) => p !== path);
    await saveRecord(record);
    return [...record.pins];
  }
}
