/**
 * ConsumerStanding — the materialized aggregate Document + its warmed
 * read cache. Covers: a cold cache reads the neutral 0 (never throws);
 * `warm` loads saved rows keyed by `{subject, scope}`; round-trip.
 */

import "../../../../test-bootstrap";
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ConsumerStanding, { CONSUMER_WIDE } from '../ConsumerStanding';
import { PersistenceManager } from '../../../../backend/PersistenceManager';

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;

beforeEach(() => {
  store = new Map();
  idCounter = 0;
  ConsumerStanding._resetForTesting();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (_col: string, query: Record<string, unknown>) =>
      [...store.values()].filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v)
      ) as never
  );
  vi.spyOn(pm, 'save').mockImplementation(
    async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    }
  );
  spySaveMany(pm);
});

afterEach(() => {
  vi.restoreAllMocks();
  ConsumerStanding._resetForTesting();
});

describe('ConsumerStanding', () => {
  it('reads the neutral 0 from a cold cache (never throws)', () => {
    expect(
      ConsumerStanding.cached().get(
        ConsumerStanding.key('/p', CONSUMER_WIDE)
      )
    ).toBeUndefined();
  });

  it('warm loads saved rows into the cache, keyed by {subject, scope}', async () => {
    const a = new ConsumerStanding();
    a.subject = '/p1';
    a.value = 3.5;
    a.recomputedAt = 100;
    a.recomputedRealAt = 1_700_000_000_000;
    await a.save();

    await ConsumerStanding.warm();
    expect(
      ConsumerStanding.cached().get(
        ConsumerStanding.key('/p1', CONSUMER_WIDE)
      )
    ).toEqual({ value: 3.5, at: 1_700_000_000_000 });
  });
});
