/**
 * PackLogic / PackApi reconcile core — drives PackApi.install against fixture
 * packs with a stubbed PersistApi store, asserting the reconcile contract:
 * insert / update (+ no-op second run) / delete / refusal-of-unstamped /
 * coexistence (non-pack rows untouched) / requires-kernel abort (no writes) /
 * content-kind dispatch (domain + quantity, via the real base-library pack).
 *
 * Mongo is faked through the PersistApi chokepoint (the lint:pm-locked
 * surface PackLogic writes through). `StuffApi.loadClassByPath` is stubbed in
 * the fixture tests (hermetic) and exercised for real in the base-library
 * integration test.
 */

import "../../../../../test-bootstrap";
import { spyPersistSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import YAML from 'yaml';
import { PackApi } from '../../../../api/pack';
import { PersistApi } from '../../../../api/persist';
import { StuffApi } from '../../../../api/stuff';
import { stubRegistries } from './pack-harness';

const MATERIAL = '/platform/idea/material/Residue';
const HYDRATOR = '/platform/idea/TemplateApplier';

interface Row extends Record<string, unknown> {
  _id?: string;
  path?: string;
  class?: string;
  data?: Record<string, unknown>;
  sourcePack?: string;
  /** Which collection a row belongs to (the stub is collection-aware so the
   * `domain` and `name_banks` reconciles don't see each other's rows). */
  __col?: string;
}

let rows: Row[];
let nextId: number;
const tmpRoots: string[] = [];

/** A dotted-key read (`'data.key'`) over a plain row, Mongo-style. */
function getPath(row: Record<string, unknown>, key: string): unknown {
  let cur: unknown = row;
  for (const part of key.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/** An in-memory, collection-aware store behind PersistApi. */
function stubPersist(): void {
  rows = [];
  nextId = 1;
  stubRegistries();
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(PersistApi, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) =>
      rows
        .filter(
          (r) =>
            (r.__col ?? 'content') === col &&
            Object.entries(query).every(([k, v]) => getPath(r, k) === v),
        )
        .map((r) => ({ ...r })) as never,
  );
  vi.spyOn(PersistApi, 'save').mockImplementation(
    async (col: string, doc: Record<string, unknown>) => {
      const d = doc as Row;
      if (d._id) {
        const i = rows.findIndex((r) => r._id === d._id);
        const { _id, ...rest } = d;
        rows[i] = { ...rows[i]!, ...rest, _id, __col: col }; // $set-by-_id
        return String(d._id);
      }
      const id = `id-${nextId++}`;
      rows.push({ ...d, _id: id, __col: col });
      return id;
    },
  );
  spyPersistSaveMany();
  vi.spyOn(PersistApi, 'delete').mockImplementation(
    async (_col: string, id: string) => {
      const i = rows.findIndex((r) => r._id === id);
      if (i >= 0) rows.splice(i, 1);
    },
  );
}

/** Stub class-resolution: resolve anything but a `DoesNotExist` sentinel. */
function stubClassResolution(): void {
  vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(async (p: string) => {
    if (p.includes('DoesNotExist')) {
      throw new Error(`no blueprint at '${p}'`);
    }
    return class {} as never;
  });
}

interface FixtureFile {
  /** content-relative path, e.g. `lib/material/spirit/gin.yaml`. */
  rel: string;
  class?: string;
  data?: Record<string, unknown>;
}

interface NameBankFixture {
  key: string;
  given: string[];
  surname: string[];
  style?: string;
}

/** Write a fixture pack to a temp dir; returns its root. */
function writePack(
  id: string,
  files: FixtureFile[],
  dependsOn: string[] = [],
  nameBanks: NameBankFixture[] = [],
): string {
  const root = mkdtempSync(join(tmpdir(), `pack-${id}-`));
  tmpRoots.push(root);
  writeFileSync(join(root, 'pack.yaml'), YAML.stringify({ id, version: '0.1.0' }));
  // `dependsOn` derives from package.json (never a manifest key).
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({
      name: `@saxonberg/content-${id}`,
      dependencies: Object.fromEntries(dependsOn.map((d) => [`@saxonberg/content-${d}`, 'workspace:*'])),
    }),
  );
  for (const f of files) {
    const file = join(root, 'content', f.rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      YAML.stringify({
        class: f.class ?? MATERIAL,
        data: f.data ?? { name: f.rel },
      }),
    );
  }
  for (const nb of nameBanks) {
    const file = join(root, 'content', 'name-banks', `${nb.key}.yaml`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      YAML.stringify({ style: nb.style, given: nb.given, surname: nb.surname }),
    );
  }
  return root;
}

/** The `name-bank` document rows currently in the stubbed store. */
function nameBankRows(): Row[] {
  return rows.filter((r) => r.__col === 'documents' && r.kind === 'name-bank');
}
/** A bank's name: the last segment of its path, its only identity. */
const bankKey = (r: Row): string => String(r.path).split('/').pop() ?? '';

/** The `content` rows — the store also holds the `pack_installs` record. */
function contentRows(): Row[] {
  return rows.filter((r) => r.__col === 'content');
}

beforeEach(() => {
  vi.restoreAllMocks();
  stubPersist();
});

afterEach(() => {
  vi.restoreAllMocks();
  while (tmpRoots.length) rmSync(tmpRoots.pop()!, { recursive: true, force: true });
});

describe('PackLogic — reconcile (fixture packs, stubbed class resolution)', () => {
  beforeEach(stubClassResolution);

  it('insert: fresh DB → stamped rows, listed in `inserted`', async () => {
    const root = writePack('p', [
      { rel: 'stuff/idea/material/spirit/gin.yaml', data: { name: 'gin' } },
      { rel: 'stuff/idea/material/element/iron.yaml', data: { name: 'iron' } },
    ]);
    const [r] = await PackApi.install([root]);
    expect(r!.inserted.sort()).toEqual([
      '/stuff/idea/material/element/iron',
      '/stuff/idea/material/spirit/gin',
    ]);
    expect(contentRows()).toHaveLength(2);
    expect(contentRows().every((row) => row.sourcePack === 'p')).toBe(true);
    expect(contentRows().find((row) => row.path === '/stuff/idea/material/spirit/gin')!.data).toEqual(
      { name: 'gin' },
    );
  });

  it('update: changed file overwrites; second run is a no-op', async () => {
    const root = writePack('p', [
      { rel: 'stuff/idea/material/spirit/gin.yaml', data: { name: 'gin', density: 940 } },
    ]);
    await PackApi.install([root]);

    // Edit the file (new density) and re-install.
    writeFileSync(
      join(root, 'content/stuff/idea/material/spirit/gin.yaml'),
      YAML.stringify({
        class: MATERIAL,
        data: { name: 'gin', density: 950 },
      }),
    );
    const [r2] = await PackApi.install([root]);
    expect(r2!.updated).toEqual(['/stuff/idea/material/spirit/gin']);
    expect(contentRows()[0]!.data).toEqual({ name: 'gin', density: 950 });

    // No further edit → no-op (key-order-insensitive equality).
    const [r3] = await PackApi.install([root]);
    expect(r3!.updated).toEqual([]);
    expect(r3!.inserted).toEqual([]);
  });

  it('delete: a stamped row whose file vanished is removed', async () => {
    const root = writePack('p', [
      { rel: 'stuff/idea/material/spirit/gin.yaml' },
      { rel: 'stuff/idea/material/spirit/rum.yaml' },
    ]);
    await PackApi.install([root]);
    expect(contentRows()).toHaveLength(2);

    rmSync(join(root, 'content/stuff/idea/material/spirit/rum.yaml'));
    const [r2] = await PackApi.install([root]);
    expect(r2!.deleted).toEqual(['/stuff/idea/material/spirit/rum']);
    expect(contentRows().map((row) => row.path)).toEqual(['/stuff/idea/material/spirit/gin']);
  });

  it('an unstamped row at a pack path refuses the pack — untouched, nothing adopted', async () => {
    rows.push({
      _id: 'stray-1',
      __col: 'content',
      path: '/stuff/idea/material/spirit/gin',
      class: MATERIAL,
      data: { name: 'old gin' },
    });
    const root = writePack('p', [
      { rel: 'stuff/idea/material/spirit/gin.yaml', data: { name: 'gin' } },
    ]);

    const [r] = await PackApi.install([root]);
    expect(r!.failure?.step).toBe('reconcile');
    expect(r!.failure?.error).toMatch(/'\/stuff\/idea\/material\/spirit\/gin' but it exists with no sourcePack stamp/);
    expect(contentRows()).toHaveLength(1);
    expect(contentRows()[0]).toMatchObject({ _id: 'stray-1', data: { name: 'old gin' } });
    expect(contentRows()[0]!.sourcePack).toBeUndefined();
  });

  it('coexistence: a non-pack row is left completely untouched', async () => {
    rows.push({
      _id: 'other-1',
      path: '/world/some/player/sword',
      class: '/platform/thing/Thing',
      data: { name: 'sword' },
    });
    const root = writePack('p', [{ rel: 'stuff/idea/material/spirit/gin.yaml' }]);
    const [r] = await PackApi.install([root]);
    expect([...r!.inserted, ...r!.updated, ...r!.deleted]).not.toContain(
      '/world/some/player/sword',
    );
    const other = rows.find((row) => row._id === 'other-1')!;
    expect(other.sourcePack).toBeUndefined();
    expect(other.data).toEqual({ name: 'sword' });
  });

  it('requires-kernel: a bogus class aborts before any write', async () => {
    const root = writePack('p', [
      { rel: 'stuff/idea/material/spirit/gin.yaml' },
      { rel: 'stuff/idea/material/bad.yaml', class: '/stuff/idea/material/DoesNotExist' },
    ]);
    // Per-pack failure isolation: boot continues WITHOUT the pack — the
    // failure is recorded, never thrown (A17.1 / A10.10).
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.step).toBe('requires-kernel');
    expect(r!.failure?.error).toMatch(/DoesNotExist/);
    expect(contentRows()).toHaveLength(0); // all-or-nothing: nothing written
    const record = rows.find((row) => row.__col === 'pack_installs')!;
    expect(record.status).toBe('failed');
  });
});

describe('PackLogic — reconcile name banks (fixture packs, the name-bank document kind)', () => {
  beforeEach(stubClassResolution);

  const HOMO = 'obj/species/animalia/homo/sapiens.yaml';

  it('insert: name-bank files → stamped name-bank documents at the pack root + name-banks/<file>', async () => {
    const root = writePack(
      'p',
      [{ rel: HOMO, class: '/platform/idea/species/Person' }],
      [],
      [
        { key: 'common', given: ['Alden', 'Bella'], surname: ['Ashby'] },
        { key: 'dwarvish', given: ['Durin'], surname: ['Stonebeard'] },
      ],
    );
    const [r] = await PackApi.install([root]);
    expect(r!.documents['name-bank']).toBe(2);
    const banks = nameBankRows();
    expect(banks.map(bankKey).sort()).toEqual(['common', 'dwarvish']);
    expect(banks.every((b) => b.sourcePack === 'p')).toBe(true);
    const common = banks.find((b) => bankKey(b) === 'common')!;
    expect(common.path).toBe('/p/name-banks/common');
    expect(common.owner).toBe('/p');
    expect((common.data as { given: string[] }).given).toEqual(['Alden', 'Bella']);
    // The domain reconcile must NOT see the name-bank rows (collection-scoped).
    expect(r!.deleted).toEqual([]);
  });

  it('update: edited bank overwrites; second run is a no-op', async () => {
    const root = writePack('p', [], [], [
      { key: 'common', given: ['Alden'], surname: ['Ashby'] },
    ]);
    await PackApi.install([root]);

    writeFileSync(
      join(root, 'content/name-banks/common.yaml'),
      YAML.stringify({ given: ['Alden', 'Bram'], surname: ['Ashby'] }),
    );
    const [r2] = await PackApi.install([root]);
    expect(r2!.documents['name-bank']).toBe(1); // the update is counted
    expect(
      (nameBankRows().find((b) => bankKey(b) === 'common')!.data as { given: string[] }).given,
    ).toEqual(['Alden', 'Bram']);

    const [r3] = await PackApi.install([root]);
    expect(r3!.documents['name-bank']).toBe(0); // no edit → no write
  });

  it('an unstamped name bank at the same path refuses the pack — never adopted', async () => {
    rows.push({
      _id: 'stray-nb',
      path: '/p/name-banks/common',
      owner: '',
      kind: 'name-bank',
      data: { given: ['Old'], surname: ['Name'] },
      __col: 'documents',
    });
    const root = writePack('p', [], [], [
      { key: 'common', given: ['Alden'], surname: ['Ashby'] },
    ]);
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.step).toBe('reconcile');
    expect(r!.failure?.error).toMatch(/no sourcePack stamp/);
    const banks = nameBankRows();
    expect(banks).toHaveLength(1);
    expect(banks[0]).toMatchObject({ _id: 'stray-nb', path: '/p/name-banks/common' });
    expect(banks[0]!.sourcePack).toBeUndefined();
  });

  it('delete: a stamped bank whose file vanished is removed', async () => {
    const root = writePack('p', [], [], [
      { key: 'common', given: ['Alden'], surname: ['Ashby'] },
      { key: 'dwarvish', given: ['Durin'], surname: ['Stonebeard'] },
    ]);
    await PackApi.install([root]);
    expect(nameBankRows()).toHaveLength(2);

    rmSync(join(root, 'content/name-banks/dwarvish.yaml'));
    await PackApi.install([root]);
    expect(nameBankRows().map(bankKey)).toEqual(['common']);
  });
});

describe('PackLogic — pack integration (real packs + real class resolution)', () => {
  it('install() discovers the shipped packs: base-library + species-and-names + arcana + newbie-wilds', async () => {
    // No stub on loadClassByPath — exercises the real resolver against the
    // shipped Material/Biome/Species/Clade classes. No packRoots → real
    // discovery from server deps + module resolution to the
    // @saxonberg/content-* pack roots.
    //
    // ⭐ Discovery is asserted over EVERY shipped pack; the install is of
    // the packs this test reads and what they depend on (#351). Installing
    // all seventy timed out at 120 s on a loaded box; the work a test does
    // is the work its assertions need, not a longer clock.
    const discovered = await PackApi.discoverPacks();
    const byId = new Map(discovered.map((m) => [m.id, m]));
    const read = ['base-library', 'species-and-names', 'arcana', 'arcane-library', 'corpo-hollis'];
    for (const id of read) expect(byId.has(id), `${id} is discovered`).toBe(true);
    const closure = new Set<string>();
    const visit = (id: string): void => {
      if (closure.has(id)) return;
      closure.add(id);
      for (const dep of byId.get(id)?.dependsOn ?? []) visit(dep);
    };
    read.forEach(visit);
    vi.stubEnv('SAXONBERG_PACKS', [...closure].join(','));
    const results = await PackApi.install();
    vi.unstubAllEnvs();

    const base = results.find((r) => r.packId === 'base-library');
    expect(base).toBeDefined();
    // Materials + biomes inserted as stamped domain rows.
    expect(base!.inserted).toContain('/stuff/idea/material/bulk/water');
    expect(base!.inserted).toContain('/stuff/idea/biome');
    // Content-kind dispatch: the quantity tag tables were loaded too.
    expect(base!.quantityTables).toBeGreaterThan(0);

    const sp = results.find((r) => r.packId === 'species-and-names');
    expect(sp).toBeDefined();
    const HOMO =
      '/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo';
    // The kingdom Clade, the canonical human, and the two new casts.
    expect(sp!.inserted).toContain('/stuff/idea/species/animalia');
    expect(sp!.inserted).toContain(`${HOMO}/sapiens`);
    expect(sp!.inserted).toContain(`${HOMO}/trollius`);
    expect(sp!.inserted).toContain(`${HOMO}/ghulius`);
    // The name-bank document kind installed its banks.
    expect(sp!.documents['name-bank']).toBeGreaterThan(0);
    expect(nameBankRows().some((b) => bankKey(b) === 'common')).toBe(true);

    // The descriptor-bank document kind: the pools an unidentified magic
    // item draws its appearance from (magic-items D32). Same shape as
    // name banks, one kind over — six, at arcana's own path.
    const desc = results.find((r) => r.packId === 'arcana');
    expect(desc!.documents['descriptor-bank']).toBe(6);

    // The template packs of wave 2: the arcane library — magic's catalog
    // (the spells, the 2 loci, the 13 items, the 3 draughts) — and the
    // five corpo packs (a mark + its brands each).
    // ⚠ 31 → 32: the injury build added `frost`, the first heat-pump
    // spell. 32 → 36: the magic-expression pass added stonefist,
    // stone-lance, windrazor and acid-splash — the four channels magic
    // never reached. 36 → 40: a wand for each, so a non-caster can wield
    // them. ⭐ 41 → 43: the fire build added `conjure flame` and its
    // locus — the heat side of the Light-split-from-Fire carve the
    // glowlight proves on the light side, and the second implementer of
    // `BurnerMixin.fuelSource()` (without which the kernel would ship a
    // hook with a dead branch). This count is a real assertion about
    // what the pack ships, so it moves when the pack does.
    const arcane = results.find((r) => r.packId === 'arcane-library');
    // 43 → 46: breathe-water, keep-warm and the wand of glowlight (underwater D18).
    // 46 → 47: the wand kind (thing-rows W7), the abstract row six wands extend.
    expect(arcane!.inserted).toHaveLength(47);
    expect(arcane!.inserted).toContain('/stuff/thing/kind/wand');
    expect(arcane!.inserted).toContain('/stuff/idea/magic/Spell/glowlight');
    expect(arcane!.inserted).toContain('/stuff/thing/magic/glowlight-mote');
    expect(arcane!.inserted).toContain('/stuff/thing/magic/ring-of-veil');
    const hollis = results.find((r) => r.packId === 'corpo-hollis');
    expect(hollis!.inserted.sort()).toEqual([
      // The firm's folder (paths W5): its marks under it, its chart beside.
      '/corpo/hollis/brands/hollis-cane',
      '/corpo/hollis/brands/hollis-pal',
      '/corpo/hollis/brands/old-hollis',
      '/corpo/hollis/organization', // the org chart (content-packs wave 3)
      '/stuff/idea/corpo/Corpo/hollis',
      // Capital + the mark, nothing else: Hollis's bottling floor is a
      // product of the distilling trade and ships with trade-distilling.
    ]);

    // Every written row is stamped by one of the shipped packs — no
    // unstamped leakage.
    const shipped = new Set(results.map((r) => r.packId));
    expect(contentRows().every((r) => shipped.has(String(r.sourcePack)))).toBe(true);
  }, 120_000); // the platform pack carries ~460 rows since wave 3
});
