/** SPIKE (spike/hut): stands one world up and leaves it. Never merges. */
import { it, expect } from 'vitest';
import { SERVER_URL } from '../src/harness';
export const DIRTY_REASON = 'a spike';
it('the world is up', async () => {
  expect((await fetch(`${SERVER_URL()}/healthz`)).ok).toBe(true);
});
