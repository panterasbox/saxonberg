/**
 * ModerationRegistry — the working maps stay bounded with no sweep
 * (moderation-go-live D25): a touch moves its key to the back, and the
 * oldest-touched keys at the front are let go when idle.
 */

import '../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import ModerationRegistry from '../idea/registry/ModerationRegistry';
import { ModerationLogic } from '../idea/api/ModerationLogic';
import { TokenBucket } from '../../lib/moderation/TokenBucket';
import { ExecutionContextApi } from '../../api/execution-context';
import { makeStuff } from '../../lib/security/__tests__/test-setup';

/** As the logic singleton — the registry's only caller. */
function asLogic<T>(fn: () => T): T {
  const logic = makeStuff(() => new ModerationLogic());
  return ExecutionContextApi.runRoot(logic, 'test', fn, { acting: { system: 'test' } });
}

describe('ModerationRegistry — bounded on touch', () => {
  it('⭐ a ring with nothing in its window is let go once it is the oldest touched; one in use is kept', () => {
    const reg = makeStuff(() => new ModerationRegistry());
    asLogic(() => {
      const stale = reg.stamps('filtered|account:a', 0);
      stale.push(100);
      const live = reg.stamps('filtered|account:b', 0);
      live.push(5_000);
      // Later, with the window starting at 1000: touching another key lets the stale ring go.
      reg.stamps('filtered|account:c', 1_000);
      expect(reg.stamps('filtered|account:a', 1_000)).not.toBe(stale);
      expect(reg.stamps('filtered|account:b', 1_000)).toBe(live);
    });
  });

  it('a full bucket idle at the front is let go; a drawn one stays', () => {
    const reg = makeStuff(() => new ModerationRegistry());
    asLogic(() => {
      const full = reg.bucket('a', () => new TokenBucket(3, 0, 0), 0);
      const drawn = reg.bucket('b', () => new TokenBucket(3, 0, 0), 0);
      drawn.tryTake(0);
      reg.bucket('c', () => new TokenBucket(3, 0, 0), 10);
      expect(reg.bucket('a', () => new TokenBucket(3, 0, 10), 10)).not.toBe(full);
      expect(reg.bucket('b', () => new TokenBucket(3, 0, 10), 10)).toBe(drawn);
    });
  });
});
