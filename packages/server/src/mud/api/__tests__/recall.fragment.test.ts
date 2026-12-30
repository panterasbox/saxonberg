/**
 * `recall` for a PART of a word in the wiki and the forums — what is asked
 * when the text index finds nothing (sweep-2, the capped fallback; owner,
 * 2026-12-24: *capped at 50*). It reads newest first and stops at the page it
 * needs, and what the asker may not have is dropped before the cap is
 * counted, so fifty private posts never hide a public one.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AccessApi } from '../access';
import { AppApi } from '../app';
import { ExecutionContextApi } from '../execution-context';
import { RecordApi } from '../record';
import { StuffApi } from '../stuff';
import { SubjectApi } from '../subject';
import { Collections } from '../../lib/persistence/Collections';
import { AppSettingKeys } from '../../lib/config/AppSettings';
import { applyFindOptions, matchesDocumentQuery } from '../../lib/document/__tests__/document-query';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import Player from '../../platform/agent/PrimaryAvatar';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import type { Stuff } from '../../lib/stuff/Stuff';

type Row = Record<string, unknown>;

let rows: Record<string, Row[]>;
let reads: Array<{ c: string; limit?: number; found: number }>;
let mayRead: Set<string>;
let me: Stuff;

const id = (n: number): string => n.toString(16).padStart(24, '0');
const post = (n: number, subject: string, body: string): Row => ({ _id: id(n), subject, title: '', body, parent: id(1) });
const page = (n: number, slug: string, body: string, over: Row = {}): Row => ({
  _id: id(n), namespace: 'main', slug, title: slug, body, deletedAt: null, ...over,
});

function recall(scope: 'wiki' | 'forums', words: string): Promise<string[]> {
  return ExecutionContextApi.runRoot(null, 'test.recall', async () => {
    ExecutionContextApi.tagActingAuthor(me);
    return (await RecordApi.recall(scope, words)).map((h) => h.excerpt);
  }, { acting: { actor: me } });
}

beforeEach(() => {
  StuffApi.clearAll();
  rows = { [Collections.ForumEntries]: [], [Collections.Wiki]: [] };
  reads = [];
  mayRead = new Set(['/test/square']);
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (c: string, q: Row, o?: { sort?: Record<string, 1 | -1>; limit?: number; skip?: number }) => {
    // The text index stems whole words; a part of one is nothing to it.
    if ('$text' in q) return [];
    const found = applyFindOptions((rows[c] ?? []).filter((r) => matchesDocumentQuery(r, q)), o);
    reads.push({ c, limit: o?.limit, found: found.length });
    return found as never;
  });
  vi.spyOn(AccessApi, 'mayRead').mockImplementation(async (path) => mayRead.has(path));
  vi.spyOn(SubjectApi, 'readableBy').mockImplementation(async () => [...mayRead].map((p) => ({ getPath: () => p })) as never);
  me = makeStuffAtPath(() => new Player(), '/platform/agent/PrimaryAvatar', '/platform/agent/Avatar/me');
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('recall for a part of a word', () => {
  it('finds it in a post, newest first; every word is needed', async () => {
    rows[Collections.ForumEntries] = [
      post(10, '/test/square', 'the old Lantern'),
      post(11, '/test/square', 'a bell'),
      post(12, '/test/square', 'Wren took the lantern'),
    ];
    expect(await recall('forums', 'lant')).toEqual(['Wren took the lantern', 'the old Lantern']);
    expect(await recall('forums', 'wren lant')).toEqual(['Wren took the lantern']);
    expect(await recall('forums', 'lanterns')).toEqual([]);
    expect(await recall('forums', 'l.nt'), 'a word is itself, never a pattern').toEqual([]);
  });

  it('⭐ fifty private posts newer than a public one never hide it — and none of them is answered', async () => {
    rows[Collections.ForumEntries] = [
      post(10, '/test/square', 'the public lantern'),
      ...Array.from({ length: 60 }, (_, i) => post(100 + i, '/home/other/diary', `a private lantern ${i}`)),
    ];
    expect(await recall('forums', 'lant')).toEqual(['the public lantern']);
  });

  it('never more than fifty, whatever the setting says; the setting where it says less', async () => {
    rows[Collections.ForumEntries] = Array.from({ length: 80 }, (_, i) => post(100 + i, '/test/square', `lantern ${i}`));
    const setting = vi.spyOn(AppApi, 'setting').mockImplementation((k: string) => (k === AppSettingKeys.recordRecallLimit ? '200' : ''));
    const most = await recall('forums', 'lant');
    expect(most).toHaveLength(50);
    expect(most[0]).toBe('lantern 79');
    setting.mockImplementation((k: string) => (k === AppSettingKeys.recordRecallLimit ? '3' : ''));
    expect(await recall('forums', 'lant')).toEqual(['lantern 79', 'lantern 78', 'lantern 77']);
  });

  it('⭐ the wiki the same: a struck page is dropped before the cap, and every read is a page', async () => {
    rows[Collections.Wiki] = [
      page(10, 'lamps', 'about lanterns'),
      page(11, 'bells', 'about bells'),
      ...Array.from({ length: 120 }, (_, i) => page(100 + i, `gone-${i}`, 'lanterns once', { deletedAt: 5 })),
    ];
    expect(await recall('wiki', 'lant')).toEqual(['about lanterns']);
    expect(reads.every((r) => r.limit === 50 && r.found <= 50)).toBe(true);
  });
});
