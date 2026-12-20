/**
 * `DocumentApi.delete` — the same mutation gate as `save` (self-home
 * admits; otherwise the ownership stack decides), no provenance row,
 * returns whether a row existed.
 */

import '../../../../../test-bootstrap';
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DocumentApi } from '../../../../api/document';
import { AccessApi } from '../../../../api/access';
import { ProvenanceApi } from '../../../../api/provenance';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { asModule, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { ParcelApi } from '../../../../api/parcel';
import { CraftingApi } from '../../../../api/crafting';

let rows: Record<string, unknown>[];
let actor: Stuff;
let deleted: string[];

function runAs<T>(fn: () => T | Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  }, { acting: { boundary: 'test' } }) as Promise<T>;
}

beforeEach(() => {
  rows = [
    { _id: '1', path: '/home/test/scripts/a', owner: '/home/test', kind: 'msh', data: {} },
    { _id: '2', path: '/emotes/grin', owner: '', kind: 'emote', data: {} },
  ];
  deleted = [];
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    isConnected: () => true,
    find: vi.fn(async (col: string, q: Record<string, unknown>) =>
      col === 'documents' ? rows.filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)) : [],
    ),
    save: vi.fn(),
    findById: vi.fn(),
    delete: vi.fn(async (_c: string, id: string) => {
      deleted.push(id);
      rows = rows.filter((r) => r._id !== id);
    }),
  }) as unknown as PersistenceManager);
  vi.spyOn(ProvenanceApi, 'recordAuthoring').mockResolvedValue(undefined as never);
  // A player's identity: its home is /home/test (paths D1).
  actor = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/test') as unknown as Stuff;
});
afterEach(() => vi.restoreAllMocks());

describe('DocumentApi.delete', () => {
  it('is admitted under the actor’s own /home/<self>/ branch without consulting the wider gate', async () => {
    const can = vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    expect(await runAs(() => DocumentApi.delete('/home/test/scripts/a'))).toBe(true);
    expect(deleted).toEqual(['1']);
    expect(can).not.toHaveBeenCalled();
    expect(ProvenanceApi.recordAuthoring).not.toHaveBeenCalled();
  });

  it('is refused for a stranger outside their home', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    await expect(runAs(() => DocumentApi.delete('/emotes/grin'))).rejects.toThrow(/permission/);
    expect(deleted).toEqual([]);
  });

  it('is admitted when the ownership stack says so, and reports a missing row as false', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    expect(await runAs(() => DocumentApi.delete('/emotes/grin'))).toBe(true);
    expect(await runAs(() => DocumentApi.delete('/emotes/grin'))).toBe(false);
  });
});

// ⭐ paths W3b: a kept record goes only by its keeper — the pen at the path is not enough.
describe('a kept record refuses the plain delete', () => {
  it("a hire under the actor's own home is refused, and nothing is deleted", async () => {
    rows.push({ _id: '4', path: '/home/test/hires/1', owner: '/home/test', kind: 'hire', data: { n: 1 } });
    await expect(runAs(() => DocumentApi.delete('/home/test/hires/1'))).rejects.toMatchObject({ reason: 'document-kept' });
    expect(deleted).toEqual([]);
  });

  it('the kept door admits only the kind\'s keeper', async () => {
    rows.push({ _id: '4', path: '/home/test/hires/1', owner: '/home/test', kind: 'hire', data: { n: 1 } });
    await expect(runAs(async () => DocumentApi.deleteKept('hire', '/home/test/hires/1'))).rejects.toThrow(/denied/);
    expect(deleted).toEqual([]);
  });
});

// ⭐ finalize #1: a plain save over a kept record is refused — the pen at the
// path writes its own documents, never over somebody's hire.
describe('a kept record refuses a plain save over it', () => {
  it("a msh saved over a hire under the actor's own home is refused, and the hire stands", async () => {
    rows.push({ _id: '4', path: '/home/test/hires/1', owner: '/home/test', kind: 'hire', data: { n: 1 } });
    await expect(runAs(() => DocumentApi.save('/home/test/hires/1', 'msh', { source: 'say hi' }))).rejects.toMatchObject({
      reason: 'document-filed',
      facts: expect.objectContaining({ kind: 'hire', transport: 'keeper' }),
    });
    expect(rows.find((r) => r._id === '4')).toMatchObject({ kind: 'hire', data: { n: 1 } });
  });
});

// ⭐ finalize #5: a kept record's readers are filed WITH it — set in the
// filing's turn before the record is written, never a second step after.
describe("a kept record's readers are set in its filing", () => {
  it('the readers are set before the record is written, and a refused setting files nothing', async () => {
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue(null);
    const order: string[] = [];
    const pm = PersistenceManager.get() as unknown as { save: ReturnType<typeof vi.fn> };
    pm.save.mockImplementation(async (col: string, d: { path?: string }) => {
      if (col === 'documents') order.push(`write ${String(d.path)}`);
      return 'id';
    });
    const readers = vi.spyOn(AccessApi, 'setReadersFor').mockImplementation(async (path, _change, kept) => {
      order.push(`readers ${path} ${String(kept)}`);
    });
    const asKeeper = <T>(fn: () => T): T => asModule('/platform/idea/api/GroupLogic#GroupLogic', fn);
    await asKeeper(() =>
      DocumentApi.fileKept('group', '/home/test/groups', { members: [] }, { leaf: 'club', readers: { mode: 'private' } }),
    );
    expect(order).toEqual(['readers /home/test/groups/club true', 'write /home/test/groups/club']);
    order.length = 0;
    readers.mockRejectedValueOnce(new Error('title-not-held'));
    await expect(
      asKeeper(() => DocumentApi.fileKept('group', '/home/test/groups', { members: [] }, { leaf: 'book', readers: { mode: 'private' } })),
    ).rejects.toThrow(/title-not-held/);
    expect(order).toEqual([]);
  });
});

// ⭐ D16: a CMS edit reaches the cache — the value class forgets the path.
describe('the CMS edit reaches the cache', () => {
  it('a delete drops the edited path from its kind\'s cache; a save does too', async () => {
    vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    // A joint's catalogue forgets the edited path; a kind read by path alone has none.
    const joints = CraftingApi.joints();
    const forget = vi.spyOn(joints, 'forget');
    rows.push({ _id: '3', path: '/home/test/joints/pegged', owner: '/home/test', kind: 'joint', data: {} });
    await runAs(() => DocumentApi.delete('/home/test/joints/pegged'));
    expect(forget).toHaveBeenCalledWith(['/home/test/joints/pegged']);
    expect(DocumentApi.catalogueFor('msh')).toBeNull();
  });
});
