/**
 * AlertQueue — what leaves, and when (broadcast D9): the hold, release
 * order, and the burst that collapses one gifter's gifts.
 */

import { describe, it, expect } from 'vitest';
import { AlertQueue } from '../AlertQueue';

const T0 = 9_000_000;
const BURST = 10_000;

const one = (payload: string, burstKey: string | null = null, count = 1) => ({ payload, burstKey, count });

describe('AlertQueue', () => {
  it('releases an ordinary alert at once', () => {
    const q = new AlertQueue<string>(BURST);
    expect(q.admit(one('sub'), T0)).toEqual([{ payload: 'sub', count: 1 }]);
    expect(q.waiting()).toBe(0);
  });

  it("collapses one gifter's gifts inside the burst into one alert", () => {
    const q = new AlertQueue<string>(BURST);
    for (let i = 0; i < 8; i++) expect(q.admit(one('gift:a', 'gifter-a'), T0 + i * 1000)).toEqual([]);
    expect(q.nextDueAt()).toBe(T0 + BURST);
    expect(q.due(T0 + BURST - 1)).toEqual([]);
    expect(q.due(T0 + BURST)).toEqual([{ payload: 'gift:a', count: 8 }]);
    expect(q.nextDueAt()).toBeNull();
  });

  it('keeps order: a raid after an open burst waits behind it', () => {
    const q = new AlertQueue<string>(BURST);
    q.admit(one('gift:a', 'gifter-a', 5), T0);
    expect(q.admit(one('raid'), T0 + 2000)).toEqual([]);
    expect(q.admit(one('gift:a', 'gifter-a'), T0 + 3000)).toEqual([]);
    expect(q.due(T0 + BURST)).toEqual([
      { payload: 'gift:a', count: 6 },
      { payload: 'raid', count: 1 },
    ]);
  });

  it('opens a new burst once the window has closed', () => {
    const q = new AlertQueue<string>(BURST);
    q.admit(one('gift:a', 'gifter-a'), T0);
    expect(q.admit(one('gift:a2', 'gifter-a'), T0 + BURST)).toEqual([{ payload: 'gift:a', count: 1 }]);
    expect(q.due(T0 + 2 * BURST)).toEqual([{ payload: 'gift:a2', count: 1 }]);
  });

  it('holds: nothing leaves, it waits in order, and resuming releases it all', () => {
    const q = new AlertQueue<string>(BURST);
    expect(q.setHeld(true, T0)).toEqual([]);
    expect(q.waiting()).toBe(0);
    expect(q.admit(one('sub'), T0 + 1)).toEqual([]);
    expect(q.admit(one('raid'), T0 + 2)).toEqual([]);
    q.admit(one('gift:b', 'gifter-b'), T0 + 3);
    expect(q.waiting()).toBe(3);
    expect(q.due(T0 + 3 + BURST)).toEqual([]);
    expect(q.isHeld()).toBe(true);
    expect(q.setHeld(false, T0 + 3 + BURST)).toEqual([
      { payload: 'sub', count: 1 },
      { payload: 'raid', count: 1 },
      { payload: 'gift:b', count: 1 },
    ]);
    expect(q.waiting()).toBe(0);
  });

  it('clears: what waited is dropped and the hold ends', () => {
    const q = new AlertQueue<string>(BURST);
    q.setHeld(true, T0);
    q.admit(one('sub'), T0);
    q.clear();
    expect(q.isHeld()).toBe(false);
    expect(q.waiting()).toBe(0);
    expect(q.admit(one('raid'), T0 + 1)).toEqual([{ payload: 'raid', count: 1 }]);
  });
});
