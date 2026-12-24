/**
 * KeptDeadlines — a heap by deadline, with removal (sweep-2 N2). The
 * invariants: `earliest` is the least deadline, `due` answers exactly the
 * members at or before now in order, and re-timing or dropping any member
 * keeps both true.
 */
import { describe, it, expect } from 'vitest';
import { KeptDeadlines } from '../KeptDeadlines';

/** A seeded shuffle, so the randomized check is the same every run. */
function lcg(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

describe('KeptDeadlines', () => {
  it('answers the earliest member and its deadline', () => {
    const d = new KeptDeadlines<string>();
    expect(d.earliest()).toBeNull();
    d.set('b', 20);
    d.set('a', 10);
    d.set('c', 30);
    expect(d.earliest()).toEqual({ member: 'a', atS: 10 });
    expect(d.size).toBe(3);
  });

  it('due is every member at or before now, earliest first, and removes nothing', () => {
    const d = new KeptDeadlines<string>();
    d.set('c', 30);
    d.set('a', 10);
    d.set('b', 20);
    expect(d.due(20)).toEqual(['a', 'b']);
    expect(d.due(5)).toEqual([]);
    expect(d.size).toBe(3);
  });

  it('re-timing a member moves it either way', () => {
    const d = new KeptDeadlines<string>();
    d.set('a', 10);
    d.set('b', 20);
    d.set('a', 25);
    expect(d.earliest()?.member).toBe('b');
    d.set('a', 1);
    expect(d.earliest()).toEqual({ member: 'a', atS: 1 });
    expect(d.atOf('a')).toBe(1);
  });

  it('dropping any member keeps the heap whole', () => {
    const d = new KeptDeadlines<number>();
    const rand = lcg(7);
    const live = new Map<number, number>();
    for (let i = 0; i < 200; i++) {
      const at = Math.floor(rand() * 1000);
      d.set(i, at);
      live.set(i, at);
    }
    for (let i = 0; i < 200; i += 3) {
      d.drop(i);
      live.delete(i);
    }
    for (let i = 1; i < 200; i += 7) {
      const at = Math.floor(rand() * 1000);
      if (live.has(i)) {
        d.set(i, at);
        live.set(i, at);
      }
    }
    const want = [...live].filter(([, at]) => at <= 500).sort((a, b) => a[1] - b[1]).map(([m]) => m);
    expect(d.due(500).map((m) => live.get(m))).toEqual(want.map((m) => live.get(m)));
    expect(new Set(d.due(500))).toEqual(new Set(want));
    const least = Math.min(...live.values());
    expect(d.earliest()?.atS).toBe(least);
    expect(d.size).toBe(live.size);
    expect(d.atOf(0)).toBeNull();
  });

  it('replaceWith swaps the whole schedule', () => {
    const d = new KeptDeadlines<string>();
    d.set('a', 1);
    d.replaceWith([
      ['b', 5],
      ['c', 3],
    ]);
    expect(d.atOf('a')).toBeNull();
    expect(d.earliest()).toEqual({ member: 'c', atS: 3 });
    d.clear();
    expect(d.size).toBe(0);
  });
});
