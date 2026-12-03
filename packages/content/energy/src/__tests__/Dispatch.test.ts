/**
 * Dispatch (power-utility S6, D7) — ⭐ **cheapest first, and the marginal
 * source sets the rate.**
 *
 * The claims:
 *  - the cheapest source carries the load first, the next takes up only
 *    what the cheaper cannot make;
 *  - the marginal source is the dearest one carrying anything;
 *  - with nothing asked, the marginal source is the cheapest that can make
 *    anything (it would carry the next watt);
 *  - a load past every source's output leaves the difference short;
 *  - a posture-capped premises asks only its posture (the caller's cap).
 */

import { describe, it, expect } from 'vitest';
import { Dispatch } from '../lib/Dispatch';

const DAM = '/world/t/dam';
const TIE = '/world/t/tie';

describe('Dispatch — cheapest first', () => {
  it('⭐ the dam alone carries a load it can make; the tie carries none', () => {
    const d = new Dispatch(
      [
        { path: TIE, outputW: 250_000, rate: 0.08 },
        { path: DAM, outputW: 180_000, rate: 0.03 },
      ],
      [
        { extent: '/world/t/store', loadW: 30_000 },
        { extent: '/world/t/intake', loadW: 11_000 },
      ],
    );
    expect(d.loadW).toBe(41_000);
    expect(d.supplyW).toBe(430_000);
    expect(d.meritOrder).toEqual([DAM, TIE]); // cheapest first, whatever the feeder's order
    expect(d.carrying(DAM)).toBe(41_000);
    expect(d.carrying(TIE)).toBe(0);
    expect(d.marginal).toBe(DAM);
    expect(d.marginalRate).toBe(0.03);
    expect(d.carriers()).toEqual([DAM]);
    expect(d.shortW).toBe(0);
  });

  it('⭐ a dry week: the tie takes up what the dam cannot make, and is marginal', () => {
    const d = new Dispatch(
      [
        { path: DAM, outputW: 30_000, rate: 0.03 },
        { path: TIE, outputW: 250_000, rate: 0.08 },
      ],
      [{ extent: '/world/t/city', loadW: 41_000 }],
    );
    expect(d.carrying(DAM)).toBe(30_000);
    expect(d.carrying(TIE)).toBe(11_000);
    expect(d.marginal).toBe(TIE);
    expect(d.marginalRate).toBe(0.08);
    expect(d.carriers()).toEqual([DAM, TIE]);
  });

  it('nothing asked: the cheapest source that can make anything is marginal', () => {
    const stopped = new Dispatch(
      [
        { path: DAM, outputW: 0, rate: 0.03 },
        { path: TIE, outputW: 250_000, rate: 0.08 },
      ],
      [],
    );
    expect(stopped.loadW).toBe(0);
    expect(stopped.marginal).toBe(TIE); // the dam makes nothing
    expect(stopped.carriers()).toEqual([]);
  });

  it('⚠ a load past every source leaves the difference short; nothing can make → no marginal', () => {
    const short = new Dispatch(
      [
        { path: DAM, outputW: 30_000, rate: 0.03 },
        { path: TIE, outputW: 10_000, rate: 0.08 },
      ],
      [{ extent: '/world/t/city', loadW: 41_000 }],
    );
    expect(short.carrying(DAM)).toBe(30_000);
    expect(short.carrying(TIE)).toBe(10_000);
    expect(short.shortW).toBe(1_000);
    expect(short.marginal).toBe(TIE);

    const dark = new Dispatch([{ path: DAM, outputW: 0, rate: 0.03 }], [
      { extent: '/world/t/city', loadW: 41_000 },
    ]);
    expect(dark.marginal).toBeNull();
    expect(dark.marginalRate).toBeNull();
    expect(dark.shortW).toBe(41_000);
  });

  it('a tie on rate keeps the order the feeder names them in', () => {
    const d = new Dispatch(
      [
        { path: TIE, outputW: 5_000, rate: 0.05 },
        { path: DAM, outputW: 5_000, rate: 0.05 },
      ],
      [{ extent: '/world/t/city', loadW: 6_000 }],
    );
    expect(d.meritOrder).toEqual([TIE, DAM]);
    expect(d.carrying(TIE)).toBe(5_000);
    expect(d.carrying(DAM)).toBe(1_000);
  });
});
