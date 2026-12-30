/**
 * DerivedStandingCache across a circle's edge (sweep-2 review): the rows a
 * circle writes are discarded with it, so a figure folded inside may answer
 * nobody outside — and a figure folded outside is not the circle's either.
 */
import '../../../../test-bootstrap';
import { afterEach, describe, expect, it } from 'vitest';
import { ExecutionContextApi, OMNI_SCOPE } from '../../../api/execution-context';
import { DerivedStandingCache } from '../DerivedStandingCache';

const WHO = '/platform/agent/Avatar/p1';
const SCOPE = '/home/p1';
const at = <T>(circleScope: string, fn: () => T): T =>
  ExecutionContextApi.runRoot(null, 'test', fn, { acting: { boundary: 'test' }, circleScope });

/** A ledger as a circle and the field each read it: the circle's rows are read only inside. */
const make = (): DerivedStandingCache<string> =>
  new DerivedStandingCache(
    async () => (ExecutionContextApi.getCircleScope() === SCOPE ? 'novice' : 'untrained'),
    () => undefined,
  );

afterEach(() => ExecutionContextApi._clearForTesting());

describe('DerivedStandingCache and a circle', () => {
  it('⭐ what is learned inside is known inside, and never outside', async () => {
    const cache = make();
    await cache.refresh(WHO);
    await at(SCOPE, () => cache.refresh(WHO));
    expect(at(SCOPE, () => cache.get(WHO))).toBe('novice');
    expect(cache.get(WHO)).toBe('untrained');
    // The system reads across as the field does (a projection from inside).
    expect(at(OMNI_SCOPE, () => cache.get(WHO))).toBe('untrained');
  });

  it('a circle that ended leaves nothing for the next', async () => {
    const cache = make();
    await at(SCOPE, () => cache.refresh(WHO));
    cache.forget(WHO, SCOPE);
    expect(at(SCOPE, () => cache.has(WHO))).toBe(false);
  });
});
