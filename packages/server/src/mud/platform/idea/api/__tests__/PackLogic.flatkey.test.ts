/**
 * The install-set flat-key uniqueness check (pack-installer W1.5, slate
 * A17.2): a natural key claimed twice across the install set — or twice in
 * one pack — fails the CLAIMING pack before any of its writes, naming
 * the kind, the key, and both claimants; the innocent pack applies. A
 * path-keyed kind (name-bank, since 2026-11-08) is no such namespace.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PackApi } from '../../../../api/pack';
import {
  stubPersist,
  stubClassResolution,
  quietConsole,
  contentRows,
  nameBankRows,
  recordOf,
  writePack,
  writeDocumentFile,
  rowsOfKind,
  cleanupPacks,
} from './pack-harness';

beforeEach(() => {
  vi.restoreAllMocks();
  stubPersist();
  stubClassResolution();
  quietConsole();
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanupPacks();
});

describe('a path-keyed document kind is not a flat namespace (name-bank)', () => {
  it('two packs each shipping `common` install two banks, each at its own root', async () => {
    const a = writePack('alpha', [{ rel: 'nature/idea/material/a.yaml' }], {
      nameBanks: [{ key: 'common', given: ['A'], surname: ['A'] }],
    });
    const b = writePack('beta', [{ rel: 'nature/idea/material/b.yaml' }], {
      nameBanks: [{ key: 'common', given: ['B'], surname: ['B'] }],
    });
    const results = await PackApi.install([a, b]);
    expect(results.every((r) => r.failure === null)).toBe(true);
    expect(nameBankRows().map((r) => r.path).sort()).toEqual([
      '/alpha/name-banks/common',
      '/beta/name-banks/common',
    ]);
  });

  it('within one pack, a directory is part of the path: two `common` files are two banks', async () => {
    const root = writePack('p', [], {
      nameBanks: [
        { key: 'common', given: ['A'], surname: ['A'] },
        { key: 'common', given: ['B'], surname: ['B'], dir: 'extra' },
      ],
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(nameBankRows().map((row) => row.path).sort()).toEqual([
      '/p/name-banks/common',
      '/p/name-banks/extra/common',
    ]);
  });
});

describe('a typed word over a document kind (emote)', () => {
  it('two packs shipping the same verb: the second claimant fails pre-write, the first applies', async () => {
    const grin = { verb: 'grin', grammar: { slots: {}, template: 'grins' } };
    const a = writePack('a', [], { root: '/a' });
    writeDocumentFile(a, 'emote', 'emotes/grin', grin);
    const b = writePack('b', [], { root: '/b' });
    writeDocumentFile(b, 'emote', 'emotes/grin', grin);
    const [ra, rb] = await PackApi.install([a, b]);
    expect(ra!.failure).toBeNull();
    expect(ra!.inserted).toEqual(['/emotes/grin']);
    expect(rb!.failure?.step).toBe('flat-key');
    expect(rb!.failure?.error).toMatch(/^b: emote "grin" is already shipped by a — refused\./);
    expect(rowsOfKind('emote')).toHaveLength(1);
    expect(recordOf('b')!.status).toBe('failed');
  });

  it('within one pack: two files claiming one verb abort that pack', async () => {
    const grin = { verb: 'grin', grammar: { slots: {}, template: 'grins' } };
    const p = writePack('p', [{ rel: 'nature/idea/material/a.yaml' }], { root: '/p' });
    writeDocumentFile(p, 'emote', 'emotes/grin', grin);
    writeDocumentFile(p, 'emote', 'emotes/extra/grin', grin);
    const [r] = await PackApi.install([p]);
    expect(r!.failure?.step).toBe('flat-key');
    expect(r!.failure?.error).toContain('emotes/grin.emote.yaml');
    expect(r!.failure?.error).toContain('emotes/extra/grin.emote.yaml');
    expect(contentRows()).toHaveLength(0);
    expect(rowsOfKind('emote')).toHaveLength(0);
  });

  it('sync of a pack whose verb collides with a sibling refuses', async () => {
    const grin = { verb: 'grin', grammar: { slots: {}, template: 'grins' } };
    const a = writePack('alpha', [], { root: '/alpha' });
    writeDocumentFile(a, 'emote', 'emotes/grin', grin);
    const b = writePack('beta', [], { root: '/beta' });
    writeDocumentFile(b, 'emote', 'emotes/grin', grin);
    await PackApi.install([a]);
    await expect(PackApi.sync('beta', b, [a, b])).rejects.toThrow(/"grin" is already shipped by alpha/);
    expect(rowsOfKind('emote').map((r) => r.sourcePack)).toEqual(['alpha']);
  });

  it('⭐ a pack synced live from a directory (no siblings) is checked against the STORE, naming both claimants', async () => {
    const grin = { grammar: { slots: {}, template: 'grins' } };
    const a = writePack('alpha', [], { root: '/alpha' });
    writeDocumentFile(a, 'emote', 'emotes/grin', grin);
    await PackApi.install([a]);
    expect(rowsOfKind('emote')[0]!.keys).toEqual({ word: 'grin' });
    const b = writePack('beta', [], { root: '/beta' });
    writeDocumentFile(b, 'emote', 'emotes/grin', grin);
    await expect(PackApi.sync('beta', b)).rejects.toThrow(
      /beta: emote "grin" is already shipped by alpha — refused\. .*\/alpha\/emotes\/grin/,
    );
    expect(rowsOfKind('emote').map((r) => r.sourcePack)).toEqual(['alpha']);
  });

  it('a different word under another root installs beside it — only a typed WORD is unique', async () => {
    const grin = { grammar: { slots: {}, template: 'grins' } };
    const a = writePack('alpha', [], { root: '/alpha' });
    writeDocumentFile(a, 'emote', 'emotes/grin', grin);
    await PackApi.install([a]);
    const b = writePack('beta', [], { root: '/beta' });
    writeDocumentFile(b, 'emote', 'emotes/smirk', grin);
    const r = await PackApi.sync('beta', b);
    expect(r.inserted).toEqual(['/emotes/smirk']);
  });
});

describe('a word a pack ships is no longer unique — app listings, formations, tropes (paths W4)', () => {
  it('two packs each listing a `clock` app install both, each at its own path', async () => {
    const a = writePack('alpha', [], { root: '/platform-x' });
    writeDocumentFile(a, 'app-listing', 'apps/clock', { app: '/platform-x/idea/app/clock' });
    const b = writePack('ice', [], { root: '/trade/ice' });
    writeDocumentFile(b, 'app-listing', 'apps/clock', { app: '/trade/ice/idea/app/clock' });
    const results = await PackApi.install([a, b]);
    expect(results.map((r) => r.failure)).toEqual([null, null]);
    expect(rowsOfKind('app-listing').map((r) => r.path).sort()).toEqual([
      '/platform-x/apps/clock',
      '/trade/ice/apps/clock',
    ]);
  });

  it('two packs each shipping a `wedge` formation install both', async () => {
    const a = writePack('alpha', [], { root: '/alpha' });
    writeDocumentFile(a, 'formation', 'formations/wedge', { roles: ['point', 'flank'] });
    const b = writePack('beta', [], { root: '/beta' });
    writeDocumentFile(b, 'formation', 'formations/wedge', { roles: ['tip'] });
    const results = await PackApi.install([a, b]);
    expect(results.map((r) => r.failure)).toEqual([null, null]);
    expect(rowsOfKind('formation')).toHaveLength(2);
  });
});
