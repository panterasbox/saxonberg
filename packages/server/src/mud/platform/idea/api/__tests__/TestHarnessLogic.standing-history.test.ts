/**
 * `TestHarnessApi.stageStandingHistory` — the db-performance drive's
 * long-lived world (step 2): `count` past players, each with three renown
 * receptions, appended through renown's own door. (Play and Make are
 * standing-ledger lines since standing plan W1 — nothing to stage there.)
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { TestHarnessApi } from '../../../../api/test-harness';
import { RenownApi } from '../../../../api/renown';
import type RenownEvent from '../../../../lib/standing/RenownEvent';

describe('testharness standing-history', () => {
  afterEach(() => vi.restoreAllMocks());

  it('appends 3 receptions per past player', async () => {
    const ren = vi.spyOn(RenownApi, 'append').mockResolvedValue();
    vi.spyOn(RenownApi, 'eventsFor').mockResolvedValue([]);

    const r = await TestHarnessApi.stageStandingHistory(5);

    expect(r).toEqual({ subjects: 5, rows: 15 });
    expect(ren).toHaveBeenCalledTimes(15);
    const subjects = new Set(ren.mock.calls.map((c) => c[0].subject));
    expect(subjects.size).toBe(5);
    for (const s of subjects) expect(s).toMatch(/^\/platform\/agent\/Avatar\/dbp-past-\d+$/);
    expect(ren.mock.calls.every((c) => c[0].kind === 'reception')).toBe(true);
  });

  it('a subject that already has its three receptions gets no more', async () => {
    const ren = vi.spyOn(RenownApi, 'append').mockResolvedValue();
    const three = [1, 2, 3].map(() => ({ kind: 'reception' }) as RenownEvent);
    vi.spyOn(RenownApi, 'eventsFor').mockResolvedValue(three);

    const r = await TestHarnessApi.stageStandingHistory(4);

    expect(ren).not.toHaveBeenCalled();
    expect(r.rows).toBe(0);
  });

  it('a count that is not a whole number from 1 to 5000 is refused in words', async () => {
    await expect(TestHarnessApi.stageStandingHistory(Number.NaN)).rejects.toThrow(/whole number/);
    await expect(TestHarnessApi.stageStandingHistory(0)).rejects.toThrow(/whole number/);
  });
});
