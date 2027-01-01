/**
 * ⭐ A template row and a document at ONE path (bodies plan D148, W12 step
 * 1): the Moderators' Guild's organization row and its body document both
 * live at `/guild/moderators`. The two are different trees — `content`
 * and `documents` — so neither shadows the other: the content tree lists
 * the row as a leaf, the document tree lists the document, and each read
 * answers its own. Proven here on an empty pair before the guild moves.
 */

import '../../../../../test-bootstrap';
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CmsApi } from '../../../../api/cms';
import { CMS_ABSENT_VERSION } from '@saxonberg/types';
import { AccessApi } from '../../../../api/access';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { WorldClockApi } from '../../../../api/worldclock';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { matchesDocumentQuery } from '../../../../lib/document/__tests__/document-query';

const PAIR = '/guild/probe';
const OWNER = '/platform/agent/Avatar/test';

let documents: Record<string, unknown>[];
let templates: Record<string, unknown>[];
let actor: Stuff;

function runAs<T>(fn: () => T | Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  }, { acting: { boundary: 'test' } }) as Promise<T>;
}

/** The one regex query the content tree asks of `templates`: `{ path: { $regex } }` or `{ path }`. */
function matchesTemplate(row: Record<string, unknown>, query: Record<string, unknown>): boolean {
  const path = row.path as string;
  const q = query.path;
  if (typeof q === 'string') return path === q;
  if (q && typeof q === 'object' && '$regex' in q) return new RegExp((q as { $regex: string }).$regex).test(path);
  if (q && typeof q === 'object' && '$in' in q) return ((q as { $in: string[] }).$in).includes(path);
  return false;
}

beforeEach(() => {
  WorldClockApi._setNowProviderForTesting(() => 1000);
  templates = [{ _id: 't1', path: PAIR, class: '/platform/idea/Organization', data: { name: 'the Probe Guild' } }];
  documents = [];
  const find = vi.fn(async (col: string, query: Record<string, unknown>) => {
    if (col === 'documents') return documents.filter((d) => matchesDocumentQuery(d, query));
    if (col === 'content') return templates.filter((t) => matchesTemplate(t, query));
    return [];
  });
  const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
    if (col === 'documents') {
      const i = documents.findIndex((d) => d.path === doc.path);
      if (i >= 0) documents[i] = { ...doc };
      else documents.push({ ...doc, _id: String(documents.length + 1) });
    }
    return (doc._id as string) ?? 'id';
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    isConnected: () => true,
    save,
    find,
    findById: vi.fn(),
    delete: vi.fn(),
  }) as unknown as PersistenceManager);
  vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
  vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
  actor = makeStuffAtPath(() => new Idea(), OWNER) as unknown as Stuff;
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('⭐ a row and a document at one path (D148)', () => {
  it('each tree lists its own at the shared path, and each read answers its own', async () => {
    await runAs(() => CmsApi.write('document', PAIR, 'ping', CMS_ABSENT_VERSION, 'json', 'msh'));
    expect(documents.map((d) => d.path)).toEqual([PAIR]);
    // The row is still there, untouched by the document's write.
    expect(templates.map((t) => t.path)).toEqual([PAIR]);

    const content = await runAs(() => CmsApi.listTree('content', '/guild'));
    expect(content.entries).toEqual([{ backend: 'content', path: PAIR, name: 'probe', kind: 'leaf', version: expect.any(String) }]);
    const docs = await runAs(() => CmsApi.listTree('document', '/guild'));
    expect(docs.entries).toEqual([{ backend: 'document', path: PAIR, name: 'probe', kind: 'leaf', version: expect.any(String) }]);

    const row = await runAs(() => CmsApi.read('content', PAIR));
    expect(JSON.parse(row.body)).toEqual({ name: 'the Probe Guild' });
    expect(row.templateMeta?.class).toBe('/platform/idea/Organization');
    const doc = await runAs(() => CmsApi.read('document', PAIR));
    expect(doc.body).toBe('ping');

    await expect(runAs(() => CmsApi.stat('content', PAIR))).resolves.toMatchObject({ exists: true, kind: 'leaf' });
    await expect(runAs(() => CmsApi.stat('document', PAIR))).resolves.toMatchObject({ exists: true, kind: 'leaf' });
  });
});
