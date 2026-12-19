/**
 * `recordsCiting` (what the records of unloaded hosts keep of some rows)
 * reads `holder_snapshots` in pages by `_id` — a cursor, never a `skip`.
 * The collection grows and shrinks while the pass runs (a capture, a
 * delete): a skip page then shifts, and a record is counted twice or never.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { PersistableApi } from '../../../../api/persistable';
import { PersistenceManager, type FindOptions } from '../../../../../backend/PersistenceManager';
import { Collections } from '../../../../lib/persistence/Collections';
import { asModule } from '../../../../lib/security/__tests__/test-setup';

const PAGE = 500;
const ROW = '/stuff/thing/old-tumbler';

/** A record of an unloaded host keeping one captured good of `ROW`. */
function record(n: number): Record<string, unknown> {
  return {
    _id: n.toString(16).padStart(24, '0'),
    scope: `/world/room-${n}`,
    owner: `/world/room-${n}`,
    state: { contents: [{ templatePath: ROW, state: {} }] },
  };
}

describe('PersistableLogic.recordsCiting — paged by _id', () => {
  afterEach(() => vi.restoreAllMocks());

  it('⭐ a record inserted at the front mid-pass neither shifts a page nor is counted twice', async () => {
    // 600 records, ids 1..600 — two pages.
    const rows = Array.from({ length: 600 }, (_, i) => record(i + 1));
    const asked: FindOptions[] = [];
    vi.spyOn(PersistenceManager.get(), 'find').mockImplementation(async (collection, _query, options) => {
      if (collection !== Collections.HolderSnapshots) return [];
      asked.push({ ...options });
      const after = options?.after;
      const page = rows.filter((r) => after === undefined || String(r._id) > after).slice(0, options?.limit ?? rows.length);
      // A capture lands while the pass reads: a new record sorts FIRST.
      if (asked.length === 1) rows.unshift({ ...record(0), _id: '0'.repeat(24) });
      return page;
    });
    const out = await asModule('/platform/idea/api/PackLogic#PackLogic', () => PersistableApi.recordsCiting([ROW]));
    expect(out.get(ROW)).toBe(600);
    expect(asked.map((o) => o.skip)).toEqual([undefined, undefined]);
    expect(asked[0]).toMatchObject({ sort: { _id: 1 }, limit: PAGE });
    expect(asked[1]).toMatchObject({ after: record(500)._id });
  });
});
