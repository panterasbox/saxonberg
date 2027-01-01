/**
 * The shared in-memory harness for the PackLogic test files: a
 * collection-aware store behind the PersistApi chokepoint (the
 * lint:pm-locked surface PackLogic writes through), stubbed class
 * resolution, and fixture-pack writers. Test-only.
 */

import { vi } from 'vitest';
import { spyPersistSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import YAML from 'yaml';
import { PersistApi } from '../../../../api/persist';
import { StuffApi } from '../../../../api/stuff';
import { GroupApi } from '../../../../api/group';
import { ParcelApi } from '../../../../api/parcel';
import type { PackInstallRecord } from '../../../../api/pack';
import type { ParcelOwner, TitleClaim } from '../../../../lib/parcel/ParcelRecord';
import { PackLayout, type PackGrounds } from '../../../../lib/pack/PackLayout';
import { matchesDocumentQuery } from '../../../../lib/document/__tests__/document-query';

export const MATERIAL = '/platform/idea/material/Residue';
export const HYDRATOR = '/platform/idea/TemplateApplier';

export interface Row extends Record<string, unknown> {
  _id?: string;
  path?: string;
  class?: string;
  data?: Record<string, unknown>;
  sourcePack?: string;
  __col?: string;
}

export const store: { rows: Row[]; nextId: number } = { rows: [], nextId: 1 };
const tmpRoots: string[] = [];

/** A dotted-key read (`'data.verb'`) over a plain row, Mongo-style. */
function getPath(row: Record<string, unknown>, key: string): unknown {
  let cur: unknown = row;
  for (const part of key.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/** The in-memory groups behind the GroupApi seams the installer uses — each kept at its path (paths D5). */
export interface FakeGroup {
  path: string;
  title?: string;
  purpose?: string;
  members: Array<{ id: string; role: string }>;
}
export const groups: FakeGroup[] = [];
/**
 * The in-memory title registry behind the ParcelApi seams the installer uses.
 * `bought` — the title's chain has a `transfer` (or `subdivide`) in it: its
 * holder acquired it, so a different claim is a sale, never drift.
 */
export const parcels: Array<{ extent: string; owner: ParcelOwner; bought?: boolean }> = [];

/** A holder as one comparable key. */
function holderKey(o: ParcelOwner): string {
  if (o.kind === 'group') return `group:${o.path}`;
  if (o.kind === 'office') return `office:${o.office}`;
  return `${o.kind}:${o.templatePath}`;
}

/**
 * The registries the requires phase (wave 3) reaches: groups through
 * `GroupApi.ensureGroup` / `ensureMember` / `rollOf`, titles through
 * `ParcelApi.grant` / `coveringParcelOf` / `ownerOf`. Every pack install
 * now ensures its maintainers group, so every pack suite needs these;
 * `stubPersist` installs them.
 */
export function stubRegistries(): void {
  groups.length = 0;
  parcels.length = 0;
  vi.spyOn(GroupApi, 'ensureGroup').mockImplementation(async (path, init = {}) => {
    const found = groups.find((g) => g.path === path);
    if (found) return { ref: path, created: false };
    groups.push({ path, ...init, members: [] });
    return { ref: path, created: true };
  });
  vi.spyOn(GroupApi, 'ensureMember').mockImplementation(async (path, id, role) => {
    const g = groups.find((x) => x.path === path);
    if (!g) return false;
    if (g.members.some((m) => m.id === id)) return false;
    g.members.push({ id, role });
    return true;
  });
  vi.spyOn(GroupApi, 'rollOf').mockImplementation(async (path) =>
    (groups.find((x) => x.path === path)?.members ?? []).map((m) => m.id),
  );
  vi.spyOn(ParcelApi, 'grant').mockImplementation(async (claim: TitleClaim) => {
    const row = parcels.find((p) => p.extent === claim.extent);
    if (!row) {
      parcels.push({ extent: claim.extent, owner: claim.holder });
      return { outcome: 'granted', holder: claim.holder };
    }
    if (holderKey(row.owner) === holderKey(claim.holder)) return { outcome: 'kept', holder: row.owner };
    // The registry's drift rule: a group that only ever held
    // it by a pack's grant is a former pack holder — the title follows.
    if (row.owner.kind === 'group' && !row.bought) {
      row.owner = claim.holder;
      return { outcome: 'regranted', holder: claim.holder };
    }
    return { outcome: 'conflict', holder: row.owner };
  });
  const covering = (path: string): { extent: string; owner: ParcelOwner } | null => {
    let best: { extent: string; owner: ParcelOwner } | null = null;
    for (const p of parcels) {
      if (
        (path === p.extent || path.startsWith(p.extent + '/')) &&
        (!best || p.extent.length > best.extent.length)
      ) {
        best = p;
      }
    }
    return best;
  };
  vi.spyOn(ParcelApi, 'coveringParcelOf').mockImplementation(async (path: string) => {
    const c = covering(path);
    return c ? ({ getExtent: () => c.extent, getOwner: () => c.owner } as never) : null;
  });
  vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(
    async (path: string) => covering(path)?.owner ?? null,
  );
}

/** An in-memory, collection-aware store behind PersistApi (dotted keys ok). */
export function stubPersist(): void {
  store.rows = [];
  store.nextId = 1;
  stubRegistries();
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(PersistApi, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) =>
      store.rows
        .filter(
          (r) =>
            (r.__col ?? 'content') === col &&
            matchesDocumentQuery(r, query),
        )
        .map((r) => structuredClone(r)) as never,
  );
  vi.spyOn(PersistApi, 'findById').mockImplementation(
    async (col: string, id: string) => {
      const r = store.rows.find((x) => (x.__col ?? 'content') === col && x._id === id);
      return r ? (structuredClone(r) as never) : null;
    },
  );
  vi.spyOn(PersistApi, 'save').mockImplementation(
    async (col: string, doc: Record<string, unknown>) => {
      const d = structuredClone(doc) as Row;
      if (d._id) {
        const i = store.rows.findIndex((r) => r._id === d._id);
        const { _id, ...rest } = d;
        store.rows[i] = { ...store.rows[i]!, ...rest, _id, __col: col };
        return String(d._id);
      }
      const id = `id-${store.nextId++}`;
      store.rows.push({ ...d, _id: id, __col: col });
      return id;
    },
  );
  spyPersistSaveMany();
  vi.spyOn(PersistApi, 'delete').mockImplementation(
    async (_col: string, id: string) => {
      const i = store.rows.findIndex((r) => r._id === id);
      if (i >= 0) store.rows.splice(i, 1);
    },
  );
}

/** Stub class-resolution: resolve anything but a `DoesNotExist` sentinel. */
export function stubClassResolution(): void {
  vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(async (p: string) => {
    if (p.includes('DoesNotExist')) throw new Error(`no blueprint at '${p}'`);
    return class {} as never;
  });
}

/** The installer is loud by design; keep the test output quiet. */
export function quietConsole(): {
  warn: ReturnType<typeof vi.spyOn>;
  error: ReturnType<typeof vi.spyOn>;
} {
  return {
    warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
    error: vi.spyOn(console, 'error').mockImplementation(() => {}),
  };
}

export function rowsIn(col: string): Row[] {
  return store.rows.filter((r) => r.__col === col);
}
export const contentRows = (): Row[] => rowsIn('content');
export const documentRows = (): Row[] => rowsIn('documents');
export const rowsOfKind = (kind: string): Row[] =>
  documentRows().filter((r) => r.kind === kind);
/** Name banks are the `name-bank` document kind: `data.{culture,given,surname,style}`, the names tiered. */
export const nameBankRows = (): Row[] => rowsOfKind('name-bank');
/** A bank's data by its name — the last segment of its path, its only identity. */
export const bankData = (key: string): { given: { common: string[] }; surname: { common: string[] }; style?: string } =>
  nameBankRows().find((r) => String(r.path).endsWith(`/name-banks/${key}`))!.data as never;
export function recordOf(packId: string): (PackInstallRecord & Row) | undefined {
  return rowsIn('pack_installs').find((r) => r.packId === packId) as
    | (PackInstallRecord & Row)
    | undefined;
}

export interface FixtureFile {
  /** The row's address, without its first slash and with `.yaml`: `nature/idea/material/gin.yaml`. */
  rel: string;
  class?: string;
  data?: Record<string, unknown>;
  /**
   * A parent row's path. When set, `class` is omitted unless stated —
   * a CHILD row states only what differs, which is the shape the
   * installer has to accept.
   */
  extends?: string;
}
export interface NameBankFixture {
  key: string;
  given: string[];
  surname: string[];
  style?: string;
  /** Folder under `name-banks/` (for the within-pack collision case). */
  dir?: string;
}

/** Write a fixture pack to a temp dir; returns its root. */
export function writePack(
  id: string,
  files: FixtureFile[],
  opts: {
    /**
     * Pack ids this pack depends on — written as `@saxonberg/content-<id>`
     * dependencies in the fixture's `package.json`, which is where the
     * installer derives `dependsOn` from (never a manifest key).
     */
    dependsOn?: string[];
    nameBanks?: NameBankFixture[];
    version?: string;
    /** The manifest `root`; omitted = `/<id>`. */
    root?: string;
    /** Extra manifest keys (`requires`, `boot`, `maintainers`, or a typo under test). */
    manifest?: Record<string, unknown>;
    /**
     * Source files to ship under `source/` (its relative path → source),
     * making the fixture a CAPABILITY pack. A fixture class needs no
     * imports: the installer resolves the file and imports it, and the
     * harness's `stubClassResolution` stands in for the import.
     */
    src?: Record<string, string>;
  } = {},
): string {
  const root = mkdtempSync(join(tmpdir(), `pack-${id}-`));
  tmpRoots.push(root);
  const manifest: Record<string, unknown> = {
    id,
    version: opts.version ?? '0.1.0',
    root: opts.root ?? `/${id}`,
  };
  Object.assign(manifest, opts.manifest ?? {});
  writeFileSync(join(root, 'pack.yaml'), YAML.stringify(manifest));
  const dependencies: Record<string, string> = { '@saxonberg/server': 'workspace:*' };
  for (const dep of opts.dependsOn ?? []) dependencies[`@saxonberg/content-${dep}`] = 'workspace:*';
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ name: `@saxonberg/content-${id}`, private: true, type: 'module', dependencies }, null, 2),
  );
  for (const f of files) writeDomainFile(root, f);
  for (const nb of opts.nameBanks ?? []) writeBankFile(root, nb);
  for (const [rel, source] of Object.entries(opts.src ?? {})) {
    const file = join(root, 'source', rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
  }
  return root;
}

/**
 * The file a fixture pack keeps an address in: a row, or a document of `kind`.
 * An address with no first slash is on the pack's own ground (`emotes/grin`).
 */
export function packFile(root: string, address: string, kind?: string): string {
  const { root: ground, grounds } = YAML.parse(readFileSync(join(root, 'pack.yaml'), 'utf-8')) as { root: string; grounds?: PackGrounds };
  const full = address.startsWith('/') ? address : `${ground}/${address}`;
  return join(root, new PackLayout(ground, grounds).fileOf(kind === undefined ? 'content' : 'documents', full, kind));
}

/** Write a file and the folders above it. */
export function put(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

export function writeDomainFile(root: string, f: FixtureFile): void {
  const body: Record<string, unknown> = {};
  if (f.extends !== undefined) {
    body.extends = f.extends;
    if (f.class !== undefined) body.class = f.class;
  } else {
    body.class = f.class ?? MATERIAL;
  }
  body.data = f.data ?? { name: f.rel };
  put(packFile(root, `/${f.rel.replace(/\.yaml$/, '')}`), YAML.stringify(body));
}

export function writeBankFile(root: string, nb: NameBankFixture): void {
  put(packFile(root, ['name-banks', nb.dir, nb.key].filter(Boolean).join('/'), 'name-bank'), YAML.stringify(bankBody(nb)));
}

/** The culture every fixture bank names (a bank is one culture's names). */
export const FIXTURE_CULTURE = '/test/cultures/fixture';

/** A fixture bank's document data: its names in the common tier, its culture named. */
export function bankBody(nb: { given: string[]; surname: string[]; style?: string }): Record<string, unknown> {
  return {
    culture: FIXTURE_CULTURE,
    ...(nb.style ? { style: nb.style } : {}),
    given: { common: nb.given },
    surname: { common: nb.surname },
  };
}

/** A document fixture of `kind` at an address (`packFile`), holding `data`. */
export function writeDocumentFile(root: string, kind: string, address: string, data: Record<string, unknown>): void {
  put(packFile(root, address, kind), YAML.stringify(data));
}

/** A settings section fixture, `{ settings: [...] }`. */
export function writeSettingsFile(
  root: string,
  section: string,
  entries: Array<{ key: string; value: string }>,
): void {
  writeDocumentFile(root, 'settings', `settings/${section}`, { settings: entries });
}

/** A subject fixture, filed at its `path:` — its `name:`, and the surfaces it lights (floor D20). */
export function writeSubjectFile(root: string, name: string, body: Record<string, unknown>): void {
  writeDocumentFile(root, 'subject', typeof body.path === 'string' ? body.path : `subjects/${name}`, body);
}

/** The `app_settings` singleton (the harness store holds at most one). */
export function settingsSingleton(): (Row & { values: Record<string, string> }) | undefined {
  return rowsIn('app_settings')[0] as (Row & { values: Record<string, string> }) | undefined;
}

/** A script fixture at `msh/<name>`, holding `source` verbatim. */
export function writeScriptFile(root: string, name: string, source: string): void {
  writeDocumentFile(root, 'msh', `msh/${name}`, { source });
}

export function cleanupPacks(): void {
  while (tmpRoots.length) rmSync(tmpRoots.pop()!, { recursive: true, force: true });
}
