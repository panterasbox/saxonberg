/**
 * The `document` contribution kind (content-packs wave 2): a declared
 * document kind's files land in `documents` at `root + key`, owned by
 * the pack `root`, stamped, and ride the same three-way machine as the
 * domain kind. Proven here over `msh` (path-keyed) with the full !198
 * matrix, plus the manifest `root` rules, `--export` for a text kind,
 * and the load-bearing `stampedQuery` (a pack shipping two document
 * kinds must never see one kind's rows as the other's vanished files).
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from 'vitest';
import { readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import YAML from 'yaml';
import { PackApi } from '../../../../api/pack';
import { DiagnosticApi } from '../../../../api/diagnostics';
import {
  store,
  stubPersist,
  stubClassResolution,
  quietConsole,
  documentRows,
  rowsOfKind,
  recordOf,
  writePack,
  writeScriptFile,
  writeDocumentFile,
  writeBankFile,
  cleanupPacks,
  packFile,
} from './pack-harness';

let diag: MockInstance<typeof DiagnosticApi.record>;

beforeEach(() => {
  vi.restoreAllMocks();
  stubPersist();
  stubClassResolution();
  quietConsole();
  diag = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanupPacks();
});

const KEY = '/msh/a';
const src = (v: number): string => `# v${v}\nping\n`;

async function installMsh(root = '/x'): Promise<string> {
  const packRoot = writePack('p', [], { root });
  writeScriptFile(packRoot, 'a', src(0));
  await PackApi.install([packRoot]);
  return packRoot;
}
const mshRow = () => rowsOfKind('msh').find((r) => r.path === '/x/msh/a');
const dbSource = () => (mshRow()?.data as { source: string } | undefined)?.source;
const editDb = (v: number): void => {
  mshRow()!.data = { source: src(v) };
};

describe('the msh document kind — install shape', () => {
  it('lands at root + key, owned by root, kind msh, data.source verbatim, stamped', async () => {
    const [r] = await (async () => {
      const packRoot = writePack('p', [], { root: '/x' });
      writeScriptFile(packRoot, 'a', src(0));
      return PackApi.install([packRoot]);
    })();
    expect(r!.inserted).toEqual([KEY]);
    expect(r!.documents).toEqual({ msh: 1 });
    expect(documentRows()).toHaveLength(1);
    expect(mshRow()).toMatchObject({
      path: '/x/msh/a',
      owner: '/x',
      kind: 'msh',
      data: { source: src(0) },
      sourcePack: 'p',
    });
    const baseline = recordOf('p')!.rows[KEY]!;
    expect(baseline.kind).toBe('document:msh');
    expect(JSON.parse(baseline.body)).toEqual({ data: { source: src(0) } });
  });

  it('root omitted defaults to /<id>', async () => {
    const packRoot = writePack('lounge', []);
    writeScriptFile(packRoot, 'a', src(0));
    await PackApi.install([packRoot]);
    expect(rowsOfKind('msh')[0]).toMatchObject({ path: '/lounge/msh/a', owner: '/lounge' });
  });

  it('a root without a leading slash is a malformed manifest (refused at discovery, like a missing id)', async () => {
    const packRoot = writePack('p', [], { root: 'x' });
    await expect(PackApi.install([packRoot])).rejects.toThrow(/malformed 'root'/);
    expect(documentRows()).toHaveLength(0);
  });

  it('second install is all-zero', async () => {
    const packRoot = await installMsh();
    const [r] = await PackApi.install([packRoot]);
    expect([...r!.inserted, ...r!.updated, ...r!.deleted, ...r!.kept, ...r!.conflicts]).toEqual([]);
    expect(r!.documents).toEqual({ msh: 0 });
  });

  it('an UNSTAMPED row at the path is refused — the packs are the only writer, nothing is adopted', async () => {
    store.rows.push({
      _id: 'stray',
      __col: 'documents',
      path: '/x/msh/a',
      owner: '/x',
      kind: 'msh',
      data: { source: 'old' },
    });
    const packRoot = writePack('p', [], { root: '/x' });
    writeScriptFile(packRoot, 'a', src(0));
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure?.step).toBe('reconcile');
    expect(r!.failure?.error).toMatch(/no sourcePack stamp/);
    expect(mshRow()).toMatchObject({ _id: 'stray', data: { source: 'old' } });
  });
});

describe('the msh document kind — three-way matrix', () => {
  it('same / same → nothing', async () => {
    const packRoot = await installMsh();
    const before = structuredClone(store.rows);
    const r = await PackApi.sync('p', packRoot);
    expect([...r.inserted, ...r.updated, ...r.deleted, ...r.kept, ...r.conflicts]).toEqual([]);
    const strip = (rows: typeof store.rows) => rows.map((x) => ({ ...x, appliedAt: undefined }));
    expect(strip(store.rows)).toEqual(strip(before));
  });

  it('file changed / DB same → update silently, baseline := file', async () => {
    const packRoot = await installMsh();
    const h0 = recordOf('p')!.rows[KEY]!.hash;
    writeScriptFile(packRoot, 'a', src(1));
    const r = await PackApi.sync('p', packRoot);
    expect(r.updated).toEqual([KEY]);
    expect(dbSource()).toBe(src(1));
    expect(recordOf('p')!.rows[KEY]!.hash).not.toBe(h0);
    expect(diag).not.toHaveBeenCalled();
  });

  it('file same / DB changed → kept', async () => {
    const packRoot = await installMsh();
    const h0 = recordOf('p')!.rows[KEY]!.hash;
    editDb(7);
    const r = await PackApi.sync('p', packRoot);
    expect(r.kept).toEqual([KEY]);
    expect(dbSource()).toBe(src(7));
    expect(recordOf('p')!.rows[KEY]!.hash).toBe(h0);
  });

  it('both changed, file ≠ DB → conflict recorded with the document kind label, one diagnostic', async () => {
    const packRoot = await installMsh();
    writeScriptFile(packRoot, 'a', src(1));
    editDb(2);
    const r = await PackApi.sync('p', packRoot);
    expect(r.conflicts).toEqual([KEY]);
    expect(dbSource()).toBe(src(2));
    expect(recordOf('p')!.conflicts[0]).toMatchObject({
      path: KEY,
      kind: 'document:msh',
      reason: 'both-changed',
    });
    expect(diag).toHaveBeenCalledTimes(1);
    await PackApi.sync('p', packRoot);
    expect(diag).toHaveBeenCalledTimes(1);
  });

  it('both changed, file == DB → converged, no write', async () => {
    const packRoot = await installMsh();
    writeScriptFile(packRoot, 'a', src(1));
    editDb(2);
    await PackApi.sync('p', packRoot);
    writeScriptFile(packRoot, 'a', src(2));
    const before = structuredClone(rowsOfKind('msh'));
    const r = await PackApi.sync('p', packRoot);
    expect(r.conflicts).toEqual([]);
    expect(r.updated).toEqual([]);
    expect(rowsOfKind('msh')).toEqual(before);
    expect(recordOf('p')!.conflicts).toEqual([]);
  });

  it('vanished file, DB clean → delete row + drop baseline', async () => {
    const packRoot = await installMsh();
    rmSync(packFile(packRoot, 'msh/a', 'msh'));
    const r = await PackApi.sync('p', packRoot);
    expect(r.deleted).toEqual([KEY]);
    expect(rowsOfKind('msh')).toHaveLength(0);
    expect(recordOf('p')!.rows[KEY]).toBeUndefined();
  });

  it('vanished file, DB edited → deleted-vs-edited, row kept', async () => {
    const packRoot = await installMsh();
    editDb(5);
    rmSync(packFile(packRoot, 'msh/a', 'msh'));
    const r = await PackApi.sync('p', packRoot);
    expect(r.deleted).toEqual([]);
    expect(r.conflicts).toEqual([KEY]);
    expect(rowsOfKind('msh')).toHaveLength(1);
  });

  it('pinned row: skipped before any comparison', async () => {
    const packRoot = await installMsh();
    recordOf('p')!.pins.push(KEY);
    writeScriptFile(packRoot, 'a', src(1));
    editDb(2);
    const r = await PackApi.sync('p', packRoot);
    expect(r.pinnedSkipped).toBe(1);
    expect(r.conflicts).toEqual([]);
    expect(dbSource()).toBe(src(2));
  });

  it('diff renders three bodies; resolve --export writes the script back', async () => {
    const packRoot = await installMsh();
    writeScriptFile(packRoot, 'a', src(1));
    editDb(2);
    await PackApi.sync('p', packRoot);
    const d = await PackApi.diff('p', KEY, packRoot);
    expect(d.entries[0]!.kind).toBe('document:msh');
    expect(d.entries[0]!.baseline!.body).toContain('v0');
    expect(d.entries[0]!.yours!.body).toContain('v2');
    expect(d.entries[0]!.theirs!.body).toContain('v1');

    await PackApi.resolve('p', KEY, 'export', packRoot);
    const file = packFile(packRoot, 'msh/a', 'msh');
    expect(existsSync(file)).toBe(true);
    expect((YAML.parse(readFileSync(file, 'utf-8')) as { source: string }).source).toBe(src(2));
    const r = await PackApi.sync('p', packRoot);
    expect(r.conflicts).toEqual([]);
  });

  it('resolve --take-pack writes the file row and rebaselines', async () => {
    const packRoot = await installMsh();
    writeScriptFile(packRoot, 'a', src(1));
    editDb(2);
    await PackApi.sync('p', packRoot);
    const r = await PackApi.resolve('p', KEY, 'take-pack', packRoot);
    expect(r!.updated).toEqual([KEY]);
    expect(dbSource()).toBe(src(1));
    expect(recordOf('p')!.conflicts).toEqual([]);
  });
});

describe('stampedQuery is load-bearing: two document kinds in one pack', () => {
  it('never sees one kind’s rows as the other’s vanished files', async () => {
    const packRoot = writePack('p', [], { root: '/x' });
    writeScriptFile(packRoot, 'a', src(0));
    writeDocumentFile(packRoot, 'emote', 'emotes/grin', {
      verb: 'grin',
      grammar: { slots: {}, template: 'grins' },
    });
    const [first] = await PackApi.install([packRoot]);
    expect(first!.inserted.sort()).toEqual(['/emotes/grin', '/msh/a']);
    expect(first!.documents).toEqual({ msh: 1, emote: 1 });
    const [again] = await PackApi.install([packRoot]);
    expect(again!.deleted).toEqual([]);
    expect(again!.conflicts).toEqual([]);
    expect(documentRows()).toHaveLength(2);
  });
});

describe('a view on other ground than the pack’s own', () => {
  it('a command view in a locality is not read as a template', async () => {
    const packRoot = writePack('p', [], { root: '/x' });
    writeDocumentFile(packRoot, 'command-view', '/world/x/y/cmd/z', { verbs: ['z'], controller: '../command/ZController', description: 'no class here' });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure).toBeNull();
    // Read as a command view (step 9), never as a template.
    expect(r!.inserted).toEqual(['/world/x/y/cmd/z']);
  });
});

/* ───────────── the typed-word exemplar: emote ───────────── */

const GRIN = { grammar: { slots: {}, template: '{{ actor }} grins.' }, tags: [] as string[] };
const grinRow = () => rowsOfKind('emote').find((r) => String(r.path).endsWith('/emotes/grin'));

async function installEmote(): Promise<string> {
  const packRoot = writePack('p', [], { root: '/expression' });
  writeDocumentFile(packRoot, 'emote', 'emotes/grin', { ...GRIN, valence: 0 });
  await PackApi.install([packRoot]);
  return packRoot;
}

describe('the emote document kind (a typed word, named by its path) — matrix', () => {
  it('installs at /expression/emotes/grin; its word is the leaf, on the card', async () => {
    await installEmote();
    expect(grinRow()).toMatchObject({
      path: '/expression/emotes/grin',
      owner: '/expression',
      kind: 'emote',
      sourcePack: 'p',
      data: { valence: 0 },
      keys: { word: 'grin' },
    });
    expect((grinRow()!.data as { verb?: string }).verb).toBeUndefined();
    expect(recordOf('p')!.rows['/emotes/grin']!.kind).toBe('document:emote');
  });

  it('file changed / DB same → update; file same / DB changed → kept', async () => {
    const packRoot = await installEmote();
    writeDocumentFile(packRoot, 'emote', 'emotes/grin', { ...GRIN, valence: 1 });
    let r = await PackApi.sync('p', packRoot);
    expect(r.updated).toEqual(['/emotes/grin']);
    expect((grinRow()!.data as { valence: number }).valence).toBe(1);

    grinRow()!.data = { ...GRIN, valence: 7 };
    r = await PackApi.sync('p', packRoot);
    expect(r.kept).toEqual(['/emotes/grin']);
    expect((grinRow()!.data as { valence: number }).valence).toBe(7);
  });

  it('both changed, file ≠ DB → conflict; file == DB → converged', async () => {
    const packRoot = await installEmote();
    writeDocumentFile(packRoot, 'emote', 'emotes/grin', { ...GRIN, valence: 1 });
    grinRow()!.data = { ...GRIN, valence: 2 };
    let r = await PackApi.sync('p', packRoot);
    expect(r.conflicts).toEqual(['/emotes/grin']);
    expect(recordOf('p')!.conflicts[0]!.kind).toBe('document:emote');
    writeDocumentFile(packRoot, 'emote', 'emotes/grin', { ...GRIN, valence: 2 });
    r = await PackApi.sync('p', packRoot);
    expect(r.conflicts).toEqual([]);
    expect(r.updated).toEqual([]);
  });

  it('vanished file, DB clean → deleted', async () => {
    const packRoot = await installEmote();
    rmSync(packFile(packRoot, 'emotes/grin', 'emote'));
    const r = await PackApi.sync('p', packRoot);
    expect(r.deleted).toEqual(['/emotes/grin']);
    expect(rowsOfKind('emote')).toHaveLength(0);
  });
});

describe('a document is keyed by its PATH — for every kind', () => {
  it('an unstamped row at the same path is refused, never adopted', async () => {
    store.rows.push({
      _id: 'stray-grin',
      __col: 'documents',
      path: '/expression/emotes/grin',
      owner: '',
      kind: 'emote',
      data: { ...GRIN, valence: 0 },
    });
    const packRoot = writePack('p', [], { root: '/expression' });
    writeDocumentFile(packRoot, 'emote', 'emotes/grin', { ...GRIN, valence: 0 });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure?.step).toBe('reconcile');
    expect(r!.failure?.error).toMatch(/no sourcePack stamp/);
    expect(rowsOfKind('emote')).toHaveLength(1);
    expect(grinRow()).toMatchObject({ _id: 'stray-grin', path: '/expression/emotes/grin' });
  });

  it('a row of the same kind and leaf at ANOTHER path is another document — not adopted, not touched', async () => {
    store.rows.push({
      _id: 'elsewhere',
      __col: 'documents',
      path: '/home/x/emotes/grin',
      owner: '/home/x',
      kind: 'emote',
      data: { ...GRIN },
    });
    const packRoot = writePack('p', [], { root: '/expression' });
    writeDocumentFile(packRoot, 'emote', 'emotes/stare', { ...GRIN });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure).toBeNull();
    expect(r!.inserted).toEqual(['/emotes/stare']);
    expect(rowsOfKind('emote').find((x) => x._id === 'elsewhere')).toMatchObject({
      path: '/home/x/emotes/grin',
    });
  });

  it('refuses a row another pack stamped at the same path', async () => {
    store.rows.push({
      _id: 'theirs',
      __col: 'documents',
      path: '/expression/emotes/grin',
      owner: '/expression',
      kind: 'emote',
      data: { ...GRIN },
      sourcePack: 'q',
    });
    const packRoot = writePack('p', [], { root: '/expression' });
    writeDocumentFile(packRoot, 'emote', 'emotes/grin', { ...GRIN });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure?.step).toBe('reconcile');
    expect(r!.failure?.error).toMatch(/owned by pack 'q'/);
  });
});

/* ───────────── the name-bank re-point (step 3) ───────────── */

/* ───────────── the recipe kind: one cell + the read gate ───────────── */

describe('the recipe document kind', () => {
  const MARTINI = {
    name: 'Gin Martini',
    keywords: ['martini'],
    inputSlots: [{ slot: 'base', category: 'gin', minGrade: 'fair', measureL: 0.06 }],
    outputTemplate: '/trade/hospitality/thing/serving-vessel/coupe',
  };

  it('installs at /goods/test/recipes/<word> with its word and output on the card, and updates on a file change', async () => {
    const packRoot = writePack('g', [], { root: '/generic-objects' });
    writeDocumentFile(packRoot, 'recipe', 'recipes/martini', MARTINI);
    const [r] = await PackApi.install([packRoot]);
    expect(r!.inserted).toEqual(['/recipes/martini']);
    expect(rowsOfKind('recipe')[0]).toMatchObject({
      path: '/goods/test/recipes/martini',
      data: { name: 'Gin Martini' },
      // The leaf and the title both answer (the recipe kind is keyworded + titled).
      keys: { word: ['martini', 'gin martini'], output: '/trade/hospitality/thing/serving-vessel/coupe' },
    });
    writeDocumentFile(packRoot, 'recipe', 'recipes/martini', { ...MARTINI, name: 'Dry Martini' });
    const s = await PackApi.sync('g', packRoot);
    expect(s.updated).toEqual(['/recipes/martini']);
  });

  it('a recipe file with empty inputSlots fails the pack at read', async () => {
    const packRoot = writePack('g', [], { root: '/generic-objects' });
    writeDocumentFile(packRoot, 'recipe', 'recipes/martini', { ...MARTINI, inputSlots: [] });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure?.step).toBe('read');
    expect(r!.failure?.error).toMatch(/inputSlots/);
    expect(documentRows()).toHaveLength(0);
  });
});

/* ───────────── the blueprint kind: one cell ───────────── */

describe('the blueprint document kind', () => {
  it('installs a curated blueprint at /platform/blueprints/<id>; a player-minted blueprint at the same path is refused, not clobbered', async () => {
    const packRoot = writePack('platform', [], { root: '/platform' });
    writeDocumentFile(packRoot, 'blueprint', 'blueprints/coin', { name: 'Coin', kind: 'concrete', baseClass: 'Thing', classPath: '/platform/thing/issued/Coin' });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.inserted).toEqual(['/blueprints/coin']);
    expect(rowsOfKind('blueprint')[0]).toMatchObject({
      path: '/platform/blueprints/coin',
      owner: '/platform',
      sourcePack: 'platform',
      data: { classPath: '/platform/thing/issued/Coin' },
    });
    // A blueprint minted by a player at the same PATH: the unique path
    // index says one row per path, and the pack does not take it over.
    store.rows = store.rows.filter((x) => x.kind !== 'blueprint');
    store.rows.push({
      _id: 'minted',
      __col: 'documents',
      path: '/platform/blueprints/coin',
      owner: '/platform/agent/Avatar/x',
      kind: 'blueprint',
      data: { name: 'Coin', baseClass: 'Thing' },
    });
    const [r2] = await PackApi.install([packRoot]);
    expect(r2!.failure?.step).toBe('reconcile');
    expect(rowsOfKind('blueprint')[0]).toMatchObject({ _id: 'minted', owner: '/platform/agent/Avatar/x' });
  });
});

/* ───────────── the command-view kind (step 9) ───────────── */

describe('the command-view document kind', () => {
  const LOOK = {
    verbs: ['look'],
    controller: '/platform/idea/cmd/perception/LookController',
    description: 'look around',
  };

  it('a fixture platform/cmd/perception/look.yaml lands at /platform/cmd/perception/look (no root join) with the view as data', async () => {
    const packRoot = writePack('platform', [], { root: '/platform' });
    writeDocumentFile(packRoot, 'command-view', '/platform/cmd/perception/look', LOOK);
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure).toBeNull();
    expect(r!.inserted).toEqual(['/platform/cmd/perception/look']);
    expect(rowsOfKind('command-view')[0]).toMatchObject({
      path: '/platform/cmd/perception/look',
      owner: '/platform',
      kind: 'command-view',
      data: LOOK,
    });
    const [again] = await PackApi.install([packRoot]);
    expect([...again!.inserted, ...again!.updated, ...again!.deleted]).toEqual([]);
  });

  it('a malformed view fails the pack at read', async () => {
    const packRoot = writePack('platform', [], { root: '/platform' });
    writeDocumentFile(packRoot, 'command-view', 'cmd/perception/look', { description: 'no verbs' });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure?.step).toBe('read');
    expect(r!.failure?.error).toMatch(/command schema/);
    expect(documentRows()).toHaveLength(0);
  });

  it('a locality view (domain/x/y/cmd/z.yaml) is a command-view keyed by its domain path, never a template', async () => {
    const packRoot = writePack('p', [], { root: '/p' });
    writeDocumentFile(packRoot, 'command-view', '/world/x/y/cmd/z', { verbs: ['z'], controller: '../command/ZController', description: 'z' });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure).toBeNull();
    expect(r!.inserted).toEqual(['/world/x/y/cmd/z']);
    expect(rowsOfKind('command-view')[0]!.path).toBe('/world/x/y/cmd/z');
    expect(contentRowsCount()).toBe(0);
  });
});

/* ───────────── the pen kind (archive W4) ───────────── */

describe('the pen document kind', () => {
  it('share-archivist.pen.yaml lands at /ops/archive/share-archivist, a pen and never a template', async () => {
    const packRoot = writePack('platform', [], { root: '/platform' });
    const PEN = { what: "The Archivist's half of the archive key.", unlocks: 'opening any copy', kept: 'by the holder' };
    writeDocumentFile(packRoot, 'pen', '/ops/archive/share-archivist', PEN);
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure).toBeNull();
    expect(r!.inserted).toEqual(['/ops/archive/share-archivist']);
    expect(rowsOfKind('pen')[0]).toMatchObject({ path: '/ops/archive/share-archivist', kind: 'pen', data: PEN });
    expect(contentRowsCount()).toBe(0);
  });
});

describe('the office document kind', () => {
  it('x.office.yaml lands at /compact/offices/x, an office and never a template', async () => {
    const packRoot = writePack('platform', [], { root: '/platform' });
    const OFFICE = { name: 'Clerk of the Courts', branch: 'executive', origin: 'constituted', appointedBy: 'prime-minister', createdBy: 'constitution/V.5' };
    writeDocumentFile(packRoot, 'office', '/compact/offices/clerk-of-the-courts', OFFICE);
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure).toBeNull();
    expect(r!.inserted).toEqual(['/compact/offices/clerk-of-the-courts']);
    expect(rowsOfKind('office')[0]).toMatchObject({ path: '/compact/offices/clerk-of-the-courts', kind: 'office', data: OFFICE });
    expect(contentRowsCount()).toBe(0);
  });
});

function contentRowsCount(): number {
  return store.rows.filter((r) => (r.__col ?? 'content') === 'content').length;
}

describe('a runtime-only kind reserves no dir (naming overhaul A1, defect 3)', () => {
  it('a pack with a `maps/` template folder installs its templates — `map` is not shipped', async () => {
    const packRoot = writePack('m', [{ rel: 'maps/old-town.yaml' }], { root: '/m' });
    const [r] = await PackApi.install([packRoot]);
    expect(r!.failure).toBeNull();
    expect(r!.inserted).toContain('/maps/old-town');
    expect(documentRows()).toHaveLength(0);
  });
});
