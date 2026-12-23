/**
 * ⭐ The document store's version compare lives in its write funnel (cms
 * D6, D7): a save that names the version its writer READ is compared
 * against the document as stored, inside the path's write section — so
 * two writers naming one version through different doors (a plain save, a
 * script save) cannot both land, and a blind save between a read and a
 * versioned one makes the versioned one stale. A save that names none
 * lands exactly as before (every other caller).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Avatar from '../../platform/agent/PrimaryAvatar';
import { DocumentApi } from '../document';
import { ScriptApi } from '../script';
import { ExecutionContextApi } from '../execution-context';
import { StuffApi } from '../stuff';
import { WorldClockApi } from '../worldclock';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { Document } from '../../lib/persistence/Document';
import { ContentVersion } from '../../lib/persistence/ContentVersion';
import { findDocuments, applyFindOptions } from '../../lib/document/__tests__/document-query';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../lib/stuff/Stuff';

type Doc = Record<string, unknown> & { _id?: string };
let store: Map<string, Doc[]>;
let ids = 0;

function col(name: string): Doc[] {
  let arr = store.get(name);
  if (!arr) {
    arr = [];
    store.set(name, arr);
  }
  return arr;
}

function installStore(): void {
  store = new Map();
  ids = 0;
  const save = vi.fn(async (collection: string, doc: Doc) => {
    const arr = col(collection);
    const id = doc._id ?? String(++ids);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr[idx] = { ...doc, _id: id };
    else arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1> }) =>
      collection === 'documents'
        ? findDocuments(col(collection), query, options)
        : applyFindOptions(
            col(collection)
              .filter((d) => Object.entries(query).every(([k, v]) => d[k] === v))
              .map((r) => ({ ...r })),
            options,
          ),
  );
  const findById = vi.fn(async (collection: string, id: string) => col(collection).find((d) => d._id === id) ?? null);
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find, findById, delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
  );
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

function player(playerId: string): Avatar {
  const av = makeStuff(() => new Avatar());
  av.setPlayerId(playerId);
  return av;
}

/** A root acting for `actor`, tagged its author — the CMS bridge's shape. */
function as<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(
    actor,
    'cms.write',
    () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return fn();
    },
    { acting: { actor } },
  );
}

const sourceOf = (path: string): unknown =>
  (col('documents').find((d) => d.path === path)?.data as { source?: unknown } | undefined)?.source;

beforeEach(() => {
  installStore();
  WorldClockApi._setNowProviderForTesting(() => 4242);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('the document store compares a named version (cms D6)', () => {
  it('a save answers the version now stored — the document\'s own', async () => {
    const alice = player('alice');
    const at = `${alice.getHomePath()}/diary`;
    const v = await as(alice, () => DocumentApi.save(at, 'msh', { source: 'say one' }));
    const read = await as(alice, () => DocumentApi.read(at));
    expect(v).toBe(read?.getVersion().toString());
    expect(v).toMatch(/^[0-9a-f]{12}$/);
  });

  it('⭐ two writers naming one version through different doors — exactly one lands', async () => {
    const alice = player('alice');
    const at = `${alice.getHomePath()}/diary`;
    const v1 = await as(alice, () => DocumentApi.save(at, 'msh', { source: 'say one' }));
    const settled = await Promise.allSettled([
      as(alice, () => DocumentApi.save(at, 'msh', { source: 'say left' }, v1)),
      as(alice, () => ScriptApi.saveScript(at, 'say right', v1)),
    ]);
    expect(settled.filter((s) => s.status === 'fulfilled')).toHaveLength(1);
    expect((settled.find((s) => s.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({
      reason: 'stale-version',
    });
    expect(['say left', 'say right']).toContain(sourceOf(at));
  });

  it('a blind save between a read and a versioned save makes the versioned one stale', async () => {
    const alice = player('alice');
    const at = `${alice.getHomePath()}/diary`;
    const v1 = await as(alice, () => DocumentApi.save(at, 'msh', { source: 'say one' }));
    const v2 = await as(alice, () => DocumentApi.save(at, 'msh', { source: 'say two' }));
    await expect(as(alice, () => DocumentApi.save(at, 'msh', { source: 'say three' }, v1))).rejects.toMatchObject({
      reason: 'stale-version',
      facts: { version: v2 },
    });
    expect(sourceOf(at)).toBe('say two');
  });

  it('`new` creates, and is stale once something is there', async () => {
    const alice = player('alice');
    const at = `${alice.getHomePath()}/fresh`;
    await as(alice, () => DocumentApi.save(at, 'msh', { source: 'say new' }, ContentVersion.ABSENT));
    await expect(
      as(alice, () => DocumentApi.save(at, 'msh', { source: 'say again' }, ContentVersion.ABSENT)),
    ).rejects.toMatchObject({ reason: 'stale-version' });
  });

  it('a save that names no version lands as before, in turn', async () => {
    const alice = player('alice');
    const at = `${alice.getHomePath()}/diary`;
    await Promise.all([
      as(alice, () => DocumentApi.save(at, 'msh', { source: 'say a' })),
      as(alice, () => DocumentApi.save(at, 'msh', { source: 'say b' })),
    ]);
    expect(sourceOf(at)).toBe('say b');
  });
});

describe('the planned stop drains the write queues (P32)', () => {
  it('settleWrites resolves only after a write in its section has landed', async () => {
    const alice = player('alice');
    const at = `${alice.getHomePath()}/diary`;
    // Hold the store's write, so the save sits inside its section.
    const pm = PersistenceManager.get() as unknown as { save: (c: string, d: Doc) => Promise<unknown> };
    const real = pm.save;
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let entered = false;
    vi.spyOn(pm, 'save').mockImplementation(async (c, d) => {
      if (c === 'documents') {
        entered = true;
        await held;
      }
      return real(c, d);
    });
    const writing = as(alice, () => DocumentApi.save(at, 'msh', { source: 'say last' }));
    await vi.waitFor(() => expect(entered).toBe(true));
    let settled = false;
    const draining = ExecutionContextApi.runRoot(null, 'system:stop', () => DocumentApi.settleWrites(), {
      acting: { system: 'stop' },
    }).then(() => {
      settled = true;
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(settled).toBe(false);
    release();
    await draining;
    expect(sourceOf(at)).toBe('say last');
    await writing;
  });

  it('is the stop\'s alone: world code is refused', async () => {
    const alice = player('alice');
    expect(() => as(alice, () => DocumentApi.settleWrites())).toThrow(/Policy SystemRoot denied _?DocumentApi\.settleWrites/);
  });
});
