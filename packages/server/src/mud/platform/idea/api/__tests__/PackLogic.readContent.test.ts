/**
 * The template walk (content-packs wave 3, step 4.1): every `.yaml` under
 * `content/` outside the declared non-template kind dirs is a template
 * row at the path its file mirrors — `content/corpo/x/organization.yaml`,
 * `content/home.yaml`, `content/wiki/main.yaml` included; a wiki PAGE
 * beside a zone row is `.md` and is read by the wiki kind; `cmd/` is
 * skipped at any depth; `settings/` is the settings kind.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { PackApi } from '../../../../api/pack';
import { DiagnosticApi } from '../../../../api/diagnostics';
import {
  stubPersist,
  stubClassResolution,
  quietConsole,
  contentRows,
  writePack,
  writeSettingsFile,
  cleanupPacks,
  documentRows,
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

function write(root: string, rel: string, body: string): void {
  const file = join(root, 'content', rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
}

describe('the template walk', () => {
  it('walks every content yaml outside the kind dirs, at the path the file mirrors', async () => {
    const root = writePack('platform', [
      { rel: 'corpo/x/organization.yaml', data: { name: 'x' } },
      { rel: 'home.yaml', data: { name: 'home' } },
      { rel: 'wiki/main.yaml', data: { name: 'main' } },
      { rel: 'platform/idea/cmd/perception/LookController.yaml', data: {} },
      { rel: 'studio/eternal/hall.yaml', data: {} },
    ], { root: '/platform' });
    // (A wiki PAGE beside the zone row is `.md` — the wiki kind's, tested
    // with the registry in PackLogic.wiki.test; this harness has none.)
    writeSettingsFile(root, 's', [{ key: 'k', value: 'v' }]);
    // A view under cmd/ at ANY depth is never a template.
    write(root, 'platform/cmd/perception/look.yaml', 'verbs: [look]\ndescription: look\ncontroller: /platform/idea/cmd/perception/LookController\n');
    write(root, 'studio/eternal/cmd/provision.yaml', 'verbs: [provision]\ndescription: provision\ncontroller: ../command/ProvisionController\n');
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error ?? '').toBe('');
    expect(r!.failure).toBeNull();
    expect(contentRows().map((c) => c.path).sort()).toEqual([
      '/corpo/x/organization',
      '/home',
      '/platform/idea/cmd/perception/LookController',
      '/studio/eternal/hall',
      '/wiki/main',
    ]);
    expect(r!.merged).toEqual(['/settings/s']);
    // The top-level cmd/ view is the command-view kind; the nested cmd/ is
    // skipped by the template walk and read as a content-tree view (ONE
    // rule for every template tree — wave 4a), keyed `studio/eternal/cmd/provision`.
    expect(r!.documents['command-view']).toBe(2);
  });

  it('a yaml document-kind dir (name-banks here; emotes, recipes, blueprints, releases alike) is never walked as templates', async () => {
    const root = writePack('species-and-names', [], {
      root: '/species-and-names',
      nameBanks: [{ key: 'human', given: ['Ana'], surname: ['Bell'] }],
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error ?? '').toBe('');
    expect(contentRows()).toHaveLength(0);
    expect(r!.documents['name-bank']).toBe(1);
  });

  it('⭐ a kind\'s dir one folder down holds that kind\'s documents (one folder per culture); deeper, a kind-named folder stays template rows', async () => {
    const root = writePack('cultures', [
      // A template tree's own `ships/` two folders down is still rows (the reference world's).
      { rel: 'test/x/ships/boat.yaml', data: { name: 'boat' } },
    ], { root: '/culture' });
    write(root, 'ninefold-hold/cultures/ninefold-hold.yaml', 'name: Ninefold Hold\n');
    write(root, 'ninefold-hold/scripts/tally.yaml', 'name: tally script\ndescribed: carved tally script\n');
    write(root, 'ninefold-hold/languages/hold-tongue.yaml', 'name: the hold tongue\nhandle: hold\n');
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error ?? '').toBe('');
    expect(contentRows().map((c) => c.path)).toEqual(['/test/x/ships/boat']);
    expect(documentRows().map((d) => `${String(d.kind)} ${String(d.path)}`).sort()).toEqual([
      'culture /culture/ninefold-hold/cultures/ninefold-hold',
      'language /culture/ninefold-hold/languages/hold-tongue',
      'script /culture/ninefold-hold/scripts/tally',
    ]);
  });

  it('a language whose core word breaks its own sounds fails its pack at the meaning check, naming the word', async () => {
    const root = writePack('cultures', [], { root: '/culture' });
    write(
      root,
      'ninefold-hold/languages/hold-tongue.yaml',
      'name: the hold tongue\nhandle: hold\nsounds: { consonants: [k, b], vowels: [a, o], syllables: [CV, CVC] }\nwords:\n  - { word: bek, gloss: x }\n',
    );
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error ?? '').toMatch(/bek breaks the sounds of the hold tongue/);
  });
});

