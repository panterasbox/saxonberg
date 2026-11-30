/** TokenBucket — the refill bucket the automod and the stream relay share. */
import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { TokenBucket } from '../TokenBucket';

describe('TokenBucket', () => {
  it('lets a burst through, then refuses until it refills', () => {
    const b = new TokenBucket(3, 1, 0);
    expect([b.tryTake(0), b.tryTake(0), b.tryTake(0), b.tryTake(0)]).toEqual([true, true, true, false]);
    expect(b.waitMs(0)).toBe(1000);
    expect(b.tryTake(500)).toBe(false);
    expect(b.tryTake(1000)).toBe(true);
  });

  it('never fills past its burst', () => {
    const b = new TokenBucket(2, 10, 0);
    expect(b.tokensAt(60_000)).toBe(2);
  });

  it('a clock that runs backwards refills nothing', () => {
    const b = new TokenBucket(1, 1, 10_000);
    expect(b.tryTake(10_000)).toBe(true);
    expect(b.tryTake(5_000)).toBe(false);
    // …and refills again from where the clock now reads, not from its old reading.
    expect(b.tryTake(6_000)).toBe(true);
  });

  it('a bucket that can let nothing through is a misconfiguration', () => {
    expect(() => new TokenBucket(0, 1, 0)).toThrow();
    expect(() => new TokenBucket(1, -1, 0)).toThrow();
  });
});
