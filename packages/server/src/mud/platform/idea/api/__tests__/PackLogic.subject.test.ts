/**
 * The pack `subject` kind (the floor build, D20): each
 * `content/subjects/*.yaml` names its own `path:`, and lands as ONE
 * `subject` document there, stamped with the pack — à-la-carte surfaces
 * (channel / board / ordered / neither) as the document's `surfaces`, and
 * nothing in any other collection. A file with no `path` or with an
 * `audience` is refused (who reads a subject is its path's readers);
 * **archive-never-reap** closes a subject whose file vanished; a path
 * claimed by two packs fails the second at `flat-key`; a document at the
 * path nobody stamped is refused, never adopted.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rmSync } from 'fs';
import { join } from 'path';
import { PackApi } from '../../../../api/pack';
import { DiagnosticApi } from '../../../../api/diagnostics';
import {
  store,
  stubPersist,
  stubClassResolution,
  quietConsole,
  rowsIn,
  recordOf,
  writePack,
  writeSubjectFile,
  cleanupPacks,
  rowsOfKind,
  type Row,
} from './pack-harness';

const subjects = (): Row[] => rowsOfKind('subject');
const at = (path: string): Row | undefined => subjects().find((r) => r.path === path);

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

describe('the subject kind — a document at its path', () => {
  it('a feed: only its holder posts, and it is heard by joining', async () => {
    const root = writePack('platform', [], { root: '/platform' });
    writeSubjectFile(root, 'news', { path: '/test/news', name: 'News', channel: true, posting: 'holder', follow: 'joined' });
    expect((await PackApi.install([root]))[0]!.failure).toBeNull();
    expect(at('/test/news')).toMatchObject({ data: { surfaces: { 'open-chat': { posting: 'holder', follow: 'joined' } } } });
  });

  it('channel only: one subject document at the named path, owned by pack:<id>, chat lit', async () => {
    const root = writePack('platform', [], { root: '/platform' });
    writeSubjectFile(root, 'help', { path: '/test/help', name: 'Help', description: 'Q&A', channel: true });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(r!.inserted).toEqual(['/subjects/help']);
    expect(at('/test/help')).toMatchObject({
      kind: 'subject',
      owner: 'pack:platform',
      sourcePack: 'platform',
      data: { title: 'Help', description: 'Q&A', surfaces: { 'open-chat': {} } },
    });
    // Found by its leaf through the kind's card.
    expect((at('/test/help')!.keys as { word?: string[] }).word).toContain('help');
    // Nothing else is written: no subject, board or channel record.
    for (const gone of ['forum_subjects', 'forum_boards', 'channels']) expect(rowsIn(gone)).toHaveLength(0);
    expect(recordOf('platform')!.rows['/subjects/help']!.kind).toBe('subject');
  });

  it('board / ordered / both / neither, at any path the file names', async () => {
    const root = writePack('p', [], { root: '/p' });
    writeSubjectFile(root, 'lore', { path: '/compact/legislature/floor/lore', name: 'Lore', description: 'The bible', board: true });
    writeSubjectFile(root, 'debate', { path: '/p/debate', name: 'Debate', ordered: true, channel: true });
    writeSubjectFile(root, 'dark', { path: '/p/dark', name: 'Dark' });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(at('/compact/legislature/floor/lore')!.data).toEqual({ title: 'Lore', description: 'The bible', surfaces: { 'open-forum': {} } });
    expect(at('/p/debate')!.data).toEqual({ title: 'Debate', surfaces: { 'ordered-forum': {}, 'open-chat': {} } });
    expect(at('/p/dark')!.data).toEqual({ title: 'Dark', surfaces: {} });
    // Second boot: all-zero.
    const [again] = await PackApi.install([root]);
    expect([...again!.inserted, ...again!.updated, ...again!.archived, ...again!.conflicts]).toEqual([]);
  });

  it('refuses a file with no path, and one that names an audience (readers are the path’s)', async () => {
    const root = writePack('p', [], { root: '/p' });
    writeSubjectFile(root, 'x', { name: 'X', channel: true });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.error).toMatch(/missing a 'path'/);
    const root2 = writePack('q', [], { root: '/q' });
    writeSubjectFile(root2, 'y', { path: '/q/y', name: 'Y', audience: { group: 'staff' }, channel: true });
    const [r2] = await PackApi.install([root2]);
    expect(r2!.failure?.error).toMatch(/not an 'audience'/);
    expect(subjects()).toHaveLength(0);
  });

  it('update: the document follows the file', async () => {
    const root = writePack('p', [], { root: '/p' });
    writeSubjectFile(root, 'lore', { path: '/p/lore', name: 'Lore', description: 'v1', board: true });
    await PackApi.install([root]);
    writeSubjectFile(root, 'lore', { path: '/p/lore', name: 'Lore', description: 'v2', channel: true });
    const r = await PackApi.sync('p', root);
    expect(r.updated).toEqual(['/subjects/lore']);
    expect(at('/p/lore')!.data).toEqual({ title: 'Lore', description: 'v2', surfaces: { 'open-chat': {} } });
    const r2 = await PackApi.sync('p', root);
    expect([...r2.updated, ...r2.conflicts]).toEqual([]);
  });
});

describe('archive-never-reap', () => {
  it('a vanished file closes its subject; the document stays; reported archived', async () => {
    const root = writePack('p', [], { root: '/p' });
    writeSubjectFile(root, 'help', { path: '/p/help', name: 'Help', channel: true, board: true });
    await PackApi.install([root]);
    rmSync(join(root, 'content', 'subjects', 'help.yaml'));
    const r = await PackApi.sync('p', root);
    expect(r.archived).toEqual(['/subjects/help']);
    expect(r.deleted).toEqual([]);
    expect(subjects()).toHaveLength(1);
    expect((at('/p/help')!.data as { closed?: unknown }).closed).toEqual({});
    expect(recordOf('p')!.rows['/subjects/help']).toBeUndefined();
    // Second sync: nothing to do.
    const r2 = await PackApi.sync('p', root);
    expect(r2.archived).toEqual([]);
  });

  it('a file that returns re-opens the closed subject in place (same _id)', async () => {
    const root = writePack('p', [], { root: '/p' });
    writeSubjectFile(root, 'help', { path: '/p/help', name: 'Help', channel: true });
    await PackApi.install([root]);
    const id = at('/p/help')!._id;
    rmSync(join(root, 'content', 'subjects', 'help.yaml'));
    await PackApi.sync('p', root);
    writeSubjectFile(root, 'help', { path: '/p/help', name: 'Help', channel: true });
    const r = await PackApi.sync('p', root);
    expect(r.updated).toEqual(['/subjects/help']);
    expect(at('/p/help')).toMatchObject({ _id: id, data: { title: 'Help', surfaces: { 'open-chat': {} } } });
  });
});

describe('flat-key over subjects', () => {
  it('a path claimed by two packs fails the second claimant', async () => {
    const a = writePack('a', [], { root: '/a' });
    writeSubjectFile(a, 'help', { path: '/test/help', name: 'Help', channel: true });
    const b = writePack('b', [], { root: '/b' });
    writeSubjectFile(b, 'support', { path: '/test/help', name: 'Support', channel: true });
    const [ra, rb] = await PackApi.install([a, b]);
    expect(ra!.failure).toBeNull();
    expect(rb!.failure?.step).toBe('flat-key');
  });
});

describe('a subject document nobody stamped is refused, never adopted', () => {
  it('a document at the path with no sourcePack fails the pack at reconcile and is left alone', async () => {
    store.rows.push({
      _id: 'doc-help',
      __col: 'documents',
      path: '/test/help',
      kind: 'subject',
      owner: '/home/p1',
      data: { title: 'Mine', surfaces: {} },
    });
    const root = writePack('platform', [], { root: '/platform' });
    writeSubjectFile(root, 'help', { path: '/test/help', name: 'Help', channel: true });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.step).toBe('reconcile');
    expect(r!.failure?.error).toMatch(/no sourcePack stamp/);
    expect(subjects()).toHaveLength(1);
    expect(at('/test/help')).toMatchObject({ _id: 'doc-help', owner: '/home/p1' });
  });
});
