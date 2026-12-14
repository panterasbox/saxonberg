/**
 * RankedCount — the rounds of a weighted ranked count (floor D30, E2):
 * a majority of the weight still standing wins; the least-weighted drop
 * together; level answers tie; an exhausted ballot stands behind no one;
 * an empty ballot box has no rounds.
 */

import { describe, it, expect } from 'vitest';
import { RankedCount } from '../RankedCount';

describe('RankedCount', () => {
  it('a first-round majority of the weight wins at once', () => {
    const c = new RankedCount(
      [
        { ranking: [1, 2], weight: 60 },
        { ranking: [2, 1], weight: 30 },
        { ranking: [3], weight: 5 },
      ],
      3,
    );
    expect(c.rounds).toHaveLength(1);
    expect(c.rounds[0]).toEqual({ totals: [60, 30, 5], exhausted: 0, dropped: [], winner: 1, tied: [] });
    expect(c.winner()).toBe(1);
  });

  it('weight, not heads: one heavy ballot beats two light ones', () => {
    const c = new RankedCount(
      [
        { ranking: [1], weight: 10 },
        { ranking: [2], weight: 3 },
        { ranking: [2], weight: 3 },
      ],
      2,
    );
    expect(c.winner()).toBe(1);
  });

  it('⭐ rounds: the least drops and its ballots move to their next choice', () => {
    const c = new RankedCount(
      [
        { ranking: [1], weight: 40 },
        { ranking: [2], weight: 35 },
        { ranking: [3, 2], weight: 25 },
      ],
      3,
    );
    expect(c.rounds.map((r) => r.totals)).toEqual([
      [40, 35, 25],
      [40, 60, 0],
    ]);
    expect(c.rounds[0]!.dropped).toEqual([3]);
    expect(c.winner()).toBe(2);
  });

  it('an exhausted ballot stands behind no one; the majority is of the weight still standing', () => {
    const c = new RankedCount(
      [
        { ranking: [1], weight: 40 },
        { ranking: [2], weight: 35 },
        { ranking: [3], weight: 25 },
      ],
      3,
    );
    // Round 2: 1 has 40 of the 75 still standing — a majority; 25 exhausted.
    expect(c.rounds[1]).toMatchObject({ totals: [40, 35, 0], exhausted: 25, winner: 1 });
  });

  it('a tie: the answers left all level', () => {
    const c = new RankedCount(
      [
        { ranking: [1], weight: 50 },
        { ranking: [2], weight: 50 },
      ],
      2,
    );
    expect(c.winner()).toBeNull();
    expect(c.tied()).toEqual([1, 2]);
  });

  it('answers tied at the bottom drop together', () => {
    const c = new RankedCount(
      [
        { ranking: [1], weight: 40 },
        { ranking: [2, 1], weight: 20 },
        { ranking: [3, 1], weight: 20 },
        { ranking: [4], weight: 30 },
      ],
      4,
    );
    expect(c.rounds[0]!.dropped).toEqual([2, 3]);
    expect(c.winner()).toBe(1);
  });

  it('an empty ballot box — or only weightless ballots — has no rounds, no winner, no tie', () => {
    for (const c of [new RankedCount([], 3), new RankedCount([{ ranking: [1], weight: 0 }], 3)]) {
      expect(c.isEmpty()).toBe(true);
      expect(c.winner()).toBeNull();
      expect(c.tied()).toEqual([]);
    }
  });

  it('the last round says the outcome — what a closed vote keeps', () => {
    const counted = new RankedCount([{ ranking: [2], weight: 1 }], 2);
    expect(counted.rounds.at(-1)).toMatchObject({ winner: 2, tied: [] });
  });
});
