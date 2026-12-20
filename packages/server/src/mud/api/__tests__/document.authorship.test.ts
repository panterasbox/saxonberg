/**
 * #247 — authorship credit reaches the PERSON who wrote a thing (paths W0,
 * D4; G1: proved at the record, no CMS author line).
 *
 * Every player's body is cloned from one row, so a ledger keyed on lineage
 * (`getTemplatePath`) wrote ONE author for every player. Two players each
 * save a document in their own home here, both bodies carrying the same
 * lineage stamp: `authoring_events` must carry two different authors, and
 * `ProvenanceApi.authorOf` must answer each one's identity.
 *
 * Mongo is faked in memory (the documents store by its own query fake).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Avatar from '../../platform/agent/PrimaryAvatar';
import { DocumentApi } from '../document';
import { ProvenanceApi } from '../provenance';
import { ExecutionContextApi } from '../execution-context';
import { StuffApi } from '../stuff';
import { WorldClockApi } from '../worldclock';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { Document } from '../../lib/persistence/Document';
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

/** A player's body. Both carry one lineage stamp — the shape that collapsed authorship. */
function player(playerId: string): Avatar {
  const av = makeStuff(() => new Avatar());
  av.setPlayerId(playerId);
  return av;
}

/** The CMS's shape (drive step 5): a REST root acting for the session's player, tagged its author. */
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

beforeEach(() => {
  installStore();
  WorldClockApi._setNowProviderForTesting(() => 4242);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('#247 — the authorship record names the person', () => {
  it('⭐ two players saving in their own homes are two authors, each by identity', async () => {
    const alice = player('alice');
    const bob = player('bob');
    // The lineage both bodies share is NOT what the record keys on.
    expect(alice.getTemplatePath()).toBe(bob.getTemplatePath());

    await as(alice, () => DocumentApi.save(`${alice.getHomePath()}/diary`, 'msh', { source: 'say hello' }));
    await as(bob, () => DocumentApi.save(`${bob.getHomePath()}/diary`, 'msh', { source: 'say hi' }));

    const authors = col('authoring_events').map((r) => [r.path, r.author]);
    expect(authors).toEqual([
      ['/home/alice/diary', '/platform/agent/Avatar/alice'],
      ['/home/bob/diary', '/platform/agent/Avatar/bob'],
    ]);
    expect(await ProvenanceApi.authorOf('/home/alice/diary')).toBe('/platform/agent/Avatar/alice');
    expect(await ProvenanceApi.authorOf('/home/bob/diary')).toBe('/platform/agent/Avatar/bob');
  });
});
