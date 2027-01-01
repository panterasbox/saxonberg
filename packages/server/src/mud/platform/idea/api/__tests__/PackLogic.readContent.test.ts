/**
 * What the installer makes of a pack's files: a row, a document or code by the
 * tree a file is in, its address by the folders it is under, a document's kind
 * by its name. No folder's name means anything, and what is wrong stops the
 * pack and is named: nothing is guessed, skipped or filled in.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rmSync } from 'fs';
import { join } from 'path';
import { PackApi } from '../../../../api/pack';
import { PersistApi } from '../../../../api/persist';
import { DiagnosticApi } from '../../../../api/diagnostics';
import {
  stubPersist,
  stubClassResolution,
  quietConsole,
  contentRows,
  documentRows,
  recordOf,
  writePack,
  writeDocumentFile,
  writeSettingsFile,
  packFile,
  put,
  cleanupPacks,
} from './pack-harness';

beforeEach(() => {
  vi.restoreAllMocks();
  stubPersist();
  stubClassResolution();
  quietConsole();
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanupPacks();
});

const filed = (): string[] => documentRows().map((d) => `${String(d.kind)} ${String(d.path)}`).sort();

describe('what a file is, and where it lands', () => {
  it('a row lands at its address, on the pack\'s ground, at the ground itself and on other ground', async () => {
    const root = writePack('platform', [
      { rel: 'platform.yaml' },
      { rel: 'platform/idea/cmd/perception/LookController.yaml' },
      { rel: 'home.yaml' },
      { rel: 'corpo/x/organization.yaml' },
      { rel: 'wiki/main.yaml' },
    ], { root: '/platform' });
    writeSettingsFile(root, 's', [{ key: 'k', value: 'v' }]);
    const view = { verbs: ['look'], description: 'look', controller: '/platform/idea/cmd/perception/LookController' };
    writeDocumentFile(root, 'command-view', 'cmd/perception/look', view);
    writeDocumentFile(root, 'command-view', '/studio/eternal/cmd/provision', { ...view, verbs: ['provision'] });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error ?? '').toBe('');
    expect(contentRows().map((c) => c.path).sort()).toEqual([
      '/corpo/x/organization',
      '/home',
      '/platform',
      '/platform/idea/cmd/perception/LookController',
      '/wiki/main',
    ]);
    expect(filed()).toEqual(['command-view /platform/cmd/perception/look', 'command-view /studio/eternal/cmd/provision']);
    expect(r!.merged).toEqual(['/settings/s']);
  });

  it('⭐ a document goes in any folder its author likes, and a kind-named folder of rows is rows', async () => {
    const root = writePack('mine', [{ rel: 'mine/recipes/boat.yaml' }], { root: '/mine' });
    const emote = { grammar: { slots: {}, template: '{{ actor }} grins.' } };
    writeDocumentFile(root, 'emote', 'party/late/grin', emote);
    writeDocumentFile(root, 'emote', 'smirk', emote);
    writeDocumentFile(root, 'msh', 'recipes/last-call', { source: 'look\n' });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error ?? '').toBe('');
    expect(filed()).toEqual(['emote /mine/party/late/grin', 'emote /mine/smirk', 'msh /mine/recipes/last-call']);
    expect(contentRows().map((c) => c.path)).toEqual(['/mine/recipes/boat']);
    // And each is found again by its key when its file goes: the record says its kind, not the folder.
    const d = await PackApi.diff('mine', '/party/late/grin', root);
    expect(d.entries[0]!.kind).toBe('document:emote');
  });

  it('a class reads its own data file beside itself; that has no address', async () => {
    const root = writePack('mine', [], { root: '/mine', src: { 'thing/X.ts': 'export default class X {}\n', 'thing/x-words.yaml': 'words: [a]\n' } });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error ?? '').toBe('');
  });
});

describe('what is wrong stops the pack, by name', () => {
  const ROW = 'class: /platform/thing/Thing\ndata: {}\n';
  it.each<[string, string, RegExp]>([
    ['documents/desserts/tart.yaml', 'name: Tart\n', /desserts\/tart\.yaml does not say its kind\. Name it tart\.<kind>\.yaml\./],
    ['documents/thing/back-bar.yaml', ROW, /thing\/back-bar\.yaml does not say its kind/],
    ['tart.recipe.yaml', 'name: Tart\n', /tart\.recipe\.yaml is in no tree\. A row goes in content\/, a document in documents\//],
    ['source/tart.recipe.yaml', 'name: Tart\n', /source\/tart\.recipe\.yaml is a recipe document\. Documents go in documents\//],
    ['documents/tart.pastry.yaml', 'name: Tart\n', /says it is a 'pastry', and no pack declares that kind/],
    ['content/tart.recipe.yaml', 'name: Tart\n', /content\/tart\.recipe\.yaml is a recipe document\. Documents go in documents\//],
    ['content/notes.md', 'hello\n', /content\/notes\.md is not a row/],
    ['source/thing/back-bar.yaml', ROW, /source\/thing\/back-bar\.yaml is not code\. Rows go in content\//],
    ['src/thing/X.ts', 'export default class X {}\n', /'src\/' is not one of content\/, documents\/, source\/ or elsewhere\//],
    ['elsewhere/mine/content/thing/x.yaml', ROW, /is on this pack's own ground\. It goes in content\/thing\/x\.yaml/],
    ['content/thing/back-bar.yaml', 'class: /platform/thing/Thing\ndata: [a, b]\n', /content\/thing\/back-bar\.yaml: data is not a list of fields\./],
    ['documents/fire.settings.yaml', 'settings:\n  - key: fire.burn\n', /documents\/fire\.settings\.yaml: fire\.burn has no value\./],
    ['documents/help.subject.yaml', 'path: /other/help\nname: Help\nchannel: true\n', /says path \/other\/help and is filed at \/mine\/help\./],
  ])('%s', async (file, text, says) => {
    const root = writePack('mine', [], { root: '/mine' });
    put(join(root, file), text);
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.step).toBe('read');
    expect(r!.failure?.error).toMatch(says);
    expect(contentRows()).toHaveLength(0);
    expect(documentRows()).toHaveLength(0);
  });

  it('two files that come to one record, a manifest with no root, and a kind packs do not ship', async () => {
    const twice = writePack('twice', [], { root: '/twice' });
    put(packFile(twice, 'a/fire', 'settings'), 'settings: [{ key: a, value: 1 }]\n');
    put(packFile(twice, 'b/fire', 'settings'), 'settings: [{ key: b, value: 1 }]\n');
    expect((await PackApi.install([twice]))[0]!.failure?.error).toMatch(/are both \/settings\/fire/);

    const bare = writePack('bare', []);
    put(join(bare, 'pack.yaml'), 'id: bare\nversion: 0.1.0\n');
    await expect(PackApi.install([bare])).rejects.toThrow(/pack 'bare': pack\.yaml does not say its root\./);

    const filer = writePack('filer', [], { root: '/filer' });
    put(packFile(filer, 'mine', 'map'), 'places: []\n');
    expect((await PackApi.install([filer]))[0]!.failure?.error).toMatch(/says it is a 'map', and packs do not ship that kind/);
  });

  it('two documents at one address, whatever their kinds, in one pack or in two', async () => {
    const emote = { grammar: { slots: {}, template: '{{ actor }} grins.' } };
    const one = writePack('one', [], { root: '/one' });
    writeDocumentFile(one, 'emote', 'grin', emote);
    writeDocumentFile(one, 'msh', 'grin', { source: 'look\n' });
    expect((await PackApi.install([one]))[0]!.failure?.error).toMatch(/are both \/one\/grin/);
    expect(documentRows()).toHaveLength(0);

    const two = writePack('two', [], { root: '/two' });
    writeDocumentFile(two, 'emote', 'grin', emote);
    const three = writePack('three', [], { root: '/three' });
    writeDocumentFile(three, 'msh', '/two/grin', { source: 'look\n' });
    const [, t] = await PackApi.install([two, three]);
    expect(t!.failure?.error).toMatch(/wants msh document '\/two\/grin' but it is owned by pack 'two'/);
  });

  it('⭐ a file whose name now says another kind: the old document goes, the new one takes its address, either way round', async () => {
    const root = writePack('mine', [], { root: '/mine' });
    const emote = { grammar: { slots: {}, template: '{{ actor }} grins.' } };
    writeDocumentFile(root, 'emote', 'grin', emote);
    await PackApi.install([root]);
    for (const [was, now, body] of [['emote', 'msh', { source: 'look\n' }], ['msh', 'emote', emote]] as const) {
      const log: string[] = [];
      const save = vi.mocked(PersistApi.save).getMockImplementation()!;
      vi.mocked(PersistApi.save).mockImplementation(async (col, doc) => {
        // The store's own rule: one document at a path.
        const d = doc as { _id?: string; path?: string };
        const there = documentRows().find((r) => r.path === d.path);
        if (String(col) === 'documents' && there && there._id !== d._id) log.push(`two at ${d.path}`);
        return save(col, doc);
      });
      rmSync(packFile(root, 'grin', was));
      writeDocumentFile(root, now, 'grin', body);
      const r = await PackApi.sync('mine', root);
      expect(log).toEqual([]);
      expect([r.failure, filed()]).toEqual([null, [`${now} /mine/grin`]]);
    }
  });

  it('a kind declaration that does not read fails its own pack, and the pack beside it installs', async () => {
    const bad = writePack('bad', [], { root: '/bad' });
    put(packFile(bad, 'kinds/widget', 'kind'), 'title: Widget\ntraits:\n  shipped: { dir: [1] }\n');
    const fine = writePack('fine', [{ rel: 'fine/thing/cup.yaml' }]);
    const [b, f] = await PackApi.install([bad, fine]);
    expect(b!.failure?.error).toMatch(/pack 'bad'/);
    expect(f!.failure).toBeNull();
  });

  it('a conflict over a title is shown among the others, not thrown', async () => {
    const root = writePack('mine', [{ rel: 'mine/thing/cup.yaml' }], { root: '/mine' });
    await PackApi.install([root]);
    recordOf('mine')!.conflicts.push({ path: '/elsewhere/ground', kind: 'title', reason: 'title' } as never);
    expect((await PackApi.diff('mine', undefined, root)).entries.map((e) => e.path)).toEqual(['/elsewhere/ground']);
    await expect(PackApi.diff('mine', '/mine/nothing', root)).rejects.toThrow(/has nothing at '\/mine\/nothing'/);
  });

  it('the pack beside a broken one installs', async () => {
    const broken = writePack('broken', []);
    put(join(broken, 'content/notes.md'), 'x');
    const fine = writePack('fine', [{ rel: 'fine/thing/cup.yaml' }]);
    const [b, f] = await PackApi.install([broken, fine]);
    expect(b!.failure).not.toBeNull();
    expect(f!.failure).toBeNull();
    expect(contentRows().map((c) => c.path)).toEqual(['/fine/thing/cup']);
  });

  it('a language whose core word breaks its own sounds fails at the meaning check, naming the word', async () => {
    const root = writePack('cultures', [], { root: '/culture' });
    writeDocumentFile(root, 'language', 'ninefold-hold/languages/hold-tongue', {
      name: 'the hold tongue',
      handle: 'hold',
      sounds: { consonants: ['k', 'b'], vowels: ['a', 'o'], syllables: ['CV', 'CVC'] },
      words: [{ word: 'bek', gloss: 'x' }],
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error ?? '').toMatch(/bek breaks the sounds of the hold tongue/);
  });
});
