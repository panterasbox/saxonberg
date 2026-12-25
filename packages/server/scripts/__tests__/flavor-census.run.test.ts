/**
 * The door to `flavor-census` (food-and-drink D9) — a tool shaped like a
 * test, because only a test may say who a craft's author is.
 *
 *     FLAVOR_CENSUS=<stage> pnpm -C packages/server flavor-census
 *
 * Skipped without a stage, so `pnpm test` never takes one: it stands every
 * shipped food and asserts only that the page was written.
 */

import '../../src/test-bootstrap';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'fs';
import { CraftingApi } from '../../src/mud/api/crafting';
import { ExecutionContextApi } from '../../src/mud/api/execution-context';
import type { CraftAs } from '../flavor-census';

const stage = process.env.FLAVOR_CENSUS;

const craftAs: CraftAs = (maker, request) =>
  ExecutionContextApi.runRoot(null, 'flavor-census', () => {
    ExecutionContextApi.tagActingAuthor(maker);
    return CraftingApi.craft(request);
  }, { acting: { boundary: 'test' } }) as ReturnType<typeof CraftingApi.craft>;

describe.runIf(stage)('flavor-census', () => {
  // The world clock counts from the host's: held still, nothing ages.
  beforeAll(() => void vi.spyOn(Date, 'now').mockReturnValue(1_000_000_000_000));
  afterAll(() => void vi.restoreAllMocks());

  it('tastes every shipped food', async () => {
    const { takeFlavorCensus } = await import('../flavor-census');
    const file = await takeFlavorCensus(stage!, craftAs);
    expect(existsSync(file)).toBe(true);
    console.log(file);
  }, 900_000);
});
