/**
 * SignalWatch — a rate against its running rate (broadcast D5): 3× with
 * a floor, and no baseline means no signal.
 */

import { describe, it, expect } from 'vitest';
import { SignalWatch } from '../SignalWatch';

const T0 = 1_000_000;
const MIN = 60_000;
const TUNING = { factor: 3, floor: 5, windowMs: MIN };

/** Note `perMin` lines spread over each minute from `from` to `to` (ms after T0). */
function steady(w: SignalWatch, perMin: number, from: number, to: number): void {
  for (let m = from; m < to; m += MIN) {
    for (let i = 0; i < perMin; i++) w.note(T0 + m + (i * MIN) / perMin);
  }
}

describe('SignalWatch', () => {
  it('fires at 3× the running rate', () => {
    const w = new SignalWatch('chat', T0, TUNING);
    steady(w, 4, 0, 10 * MIN); // four a minute for ten minutes, then a quiet minute
    let fired = null;
    for (let i = 0; i < 12; i++) fired = w.note(T0 + 11 * MIN + i * 1000) ?? fired;
    expect(fired).toMatchObject({ source: 'chat', count: 12 });
    expect(fired!.ratio).toBeGreaterThanOrEqual(3);
  });

  it('does not fire under 3×', () => {
    const w = new SignalWatch('chat', T0, TUNING);
    steady(w, 4, 0, 10 * MIN);
    let fired = null;
    for (let i = 0; i < 10; i++) fired = w.note(T0 + 11 * MIN + i * 1000) ?? fired;
    expect(fired).toBeNull();
  });

  it('holds a floor: a quiet chat tripling is not a signal', () => {
    const w = new SignalWatch('chat', T0, TUNING);
    steady(w, 1, 0, 10 * MIN);
    let fired = null;
    for (let i = 0; i < 4; i++) fired = w.note(T0 + 11 * MIN + i * 1000) ?? fired;
    expect(fired).toBeNull();
    fired = w.note(T0 + 11 * MIN + 5000);
    expect(fired).toMatchObject({ count: 5 });
  });

  it('has no baseline, and no signal, before a full window of history', () => {
    const w = new SignalWatch('chat', T0, TUNING);
    let fired = null;
    for (let i = 0; i < 50; i++) fired = w.note(T0 + 90_000 + i * 100) ?? fired;
    expect(fired).toBeNull();
  });

  it('names the label that rose most, and a zero running rate has no ratio', () => {
    const w = new SignalWatch('reactions', T0, TUNING);
    w.note(T0 + 3 * MIN, 30, 'laugh');
    const fired = w.note(T0 + 3 * MIN + 1000, 11, 'clap');
    expect(fired).toEqual({ source: 'reactions', count: 41, ratio: null, top: { label: 'laugh', count: 30 } });
  });
});
