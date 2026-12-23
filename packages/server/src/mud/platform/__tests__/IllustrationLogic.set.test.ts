/**
 * #365 — `illustrate --set` has a floor: a set reads at most one row past
 * its most, and a path with more rows under it is refused before any row's
 * class is loaded. `--set /` never walks the world.
 */

import '../../../test-bootstrap';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { IllustrationApi } from '../../api/illustration';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { Template } from '../../lib/stuff/Template';
import { Refusal } from '../../lib/errors';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('⭐ the set has a floor (#365)', () => {
  it('a path with more rows under it than one set reads is refused', async () => {
    const asked: Array<{ limit?: number } | undefined> = [];
    vi.spyOn(Template, 'findDescendants').mockImplementation(async (_base, opts) => {
      asked.push(opts);
      return Array.from({ length: opts?.limit ?? 10_000 }, () => ({}) as Template);
    });
    vi.spyOn(PersistenceManager.get(), 'find').mockResolvedValue([]);

    const refused = await IllustrationApi.setUnder('/').catch((e: unknown) => e);

    expect(refused).toBeInstanceOf(Refusal);
    expect((refused as Refusal).reason).toBe('set-too-large');
    expect((refused as Refusal).facts).toEqual({ path: '/', most: 500 });
    // One row past the most is read — never the world.
    expect(asked).toEqual([{ limit: 501 }]);
  });

  it('a family under the most is read whole', async () => {
    vi.spyOn(Template, 'findDescendants').mockResolvedValue([]);
    vi.spyOn(PersistenceManager.get(), 'find').mockResolvedValue([]);
    const set = await IllustrationApi.setUnder('/test/species');
    expect(set.path).toBe('/test/species');
    expect(set.entries).toEqual([]);
  });
});
