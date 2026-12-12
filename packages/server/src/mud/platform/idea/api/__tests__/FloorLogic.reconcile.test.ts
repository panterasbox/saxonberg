/**
 * ⭐ W7: reads queued behind one another share ONE walk of the floor.
 *
 * Every `FloorApi` read reconciles first, and the Govern screen's source
 * reads several scopes at once; a reconcile already queued and not yet
 * started is joined, so N reads cost one walk — while a reconcile that has
 * started is never joined (it may have read the clock before the caller).
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { FloorLogic } from '../FloorLogic';
import { makeStuff } from '../../../../lib/security/__tests__/test-setup';

/** The logic's private walk, reached through its prototype as the test's observation seam. */
interface Walk {
  reconcile(): Promise<void>;
}

function logic(): { walk: Walk; bills: ReturnType<typeof vi.fn> } {
  const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
  const bills = vi.fn(async () => []);
  vi.spyOn(proto as never, 'allBills' as never).mockImplementation(bills as never);
  vi.spyOn(proto as never, 'reconcileElection' as never).mockImplementation((async () => null) as never);
  vi.spyOn(proto as never, 'windows' as never).mockImplementation((() => ({})) as never);
  vi.spyOn(proto as never, 'arm' as never).mockImplementation((() => {}) as never);
  const walk = makeStuff(() => new FloorLogic()) as unknown as Walk;
  return { walk, bills };
}

afterEach(() => vi.restoreAllMocks());

describe('FloorLogic — one reconcile for the reads queued behind it (W7)', () => {
  it('three reads asked at once walk the floor once', async () => {
    const { walk, bills } = logic();
    await Promise.all([walk.reconcile(), walk.reconcile(), walk.reconcile()]);
    expect(bills).toHaveBeenCalledTimes(1);
  });

  it('a read asked once a walk has started gets its own', async () => {
    const { walk, bills } = logic();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    bills.mockImplementationOnce(async () => {
      await gate;
      return [];
    });
    const first = walk.reconcile();
    await vi.waitFor(() => expect(bills).toHaveBeenCalledTimes(1));
    const second = walk.reconcile();
    release();
    await Promise.all([first, second]);
    expect(bills).toHaveBeenCalledTimes(2);
  });
});
