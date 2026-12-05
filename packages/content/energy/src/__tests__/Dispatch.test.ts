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
 *  - a posture-capped premises asks only its posture (the caller's cap);
 *  - ⭐ (W3, D10) shedding: enrolled premises' posted loads round by round,
 *    then whole premises in the utility's order, the biggest draw first in
 *    a class, a named premises at its named place; everything at zero
 *    supply; restoration is the same computation with more supply.
 */

import { describe, it, expect } from 'vitest';
import { Dispatch, type DispatchPremises } from '../lib/Dispatch';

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
    // (W3) What is short is shed: the commercial store goes, and the
    // sources carry what is left.
    const short = new Dispatch(
      [
        { path: DAM, outputW: 30_000, rate: 0.03 },
        { path: TIE, outputW: 10_000, rate: 0.08 },
      ],
      [
        { extent: '/world/t/city', loadW: 35_000, band: 'domestic' },
        { extent: '/world/t/store', loadW: 6_000, band: 'commercial' },
      ],
      ['commercial', 'domestic'],
    );
    expect(short.shortW).toBe(1_000);
    expect(short.shedPremises).toEqual(['/world/t/store']);
    expect(short.servedW).toBe(35_000);
    expect(short.carrying(DAM)).toBe(30_000);
    expect(short.carrying(TIE)).toBe(5_000);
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

/** The general store, enrolled, with its three lines. */
const store = (order: string[] = [], enrolled = true): DispatchPremises => ({
  extent: '/world/t/store',
  loadW: 0,
  lines: [
    { line: '/l/cold-room', drawW: 1_500 },
    { line: '/l/lights', drawW: 180 },
    { line: '/l/charger', drawW: 10 },
  ],
  ceilingW: 12_000,
  band: 'commercial',
  enrolled,
  order,
});

/** A second enrolled shop. */
const bakery = (order: string[]): DispatchPremises => ({
  extent: '/world/t/bakery',
  loadW: 0,
  lines: [
    { line: '/l/oven', drawW: 3_000 },
    { line: '/l/lamp', drawW: 60 },
  ],
  ceilingW: 12_000,
  band: 'commercial',
  enrolled: true,
  order,
});

const DEFAULT = ['arrears', 'commercial', 'domestic', 'streets', 'industrial'];
const source = (w: number) => [{ path: DAM, outputW: w, rate: 0.03 }];

describe('⭐ Dispatch — shedding (D10)', () => {
  it('nothing is shed while supply covers load', () => {
    const d = new Dispatch(source(100_000), [store(['/l/lights'])], DEFAULT);
    expect(d.shedLines).toEqual([]);
    expect(d.shedPremises).toEqual([]);
    expect(d.servedW).toBe(1_690);
  });

  it('⭐ rung 1: an enrolled premises’ first choice goes first, and only what must', () => {
    // 1 690 asked of 1 600: the lights' 180 W is enough.
    const d = new Dispatch(source(1_600), [store(['/l/lights', '/l/charger'])], DEFAULT);
    expect(d.shedLines).toEqual([{ extent: '/world/t/store', line: '/l/lights' }]);
    expect(d.shedPremises).toEqual([]);
    expect(d.servedW).toBe(1_510);
  });

  it('⭐ round by round: every enrolled premises’ first choice before any second', () => {
    const d = new Dispatch(
      source(1_690 + 3_060 - 3_100),
      [store(['/l/lights', '/l/cold-room']), bakery(['/l/oven', '/l/lamp'])],
      DEFAULT,
    );
    // Round one: the oven (3 000, the bigger) then the lights (180) — enough.
    expect(d.shedLines).toEqual([
      { extent: '/world/t/bakery', line: '/l/oven' },
      { extent: '/world/t/store', line: '/l/lights' },
    ]);
    expect(d.shedPremises).toEqual([]);
  });

  it('a second choice goes only once every first choice is gone', () => {
    const d = new Dispatch(
      source(1_690 + 3_060 - 3_300),
      [store(['/l/lights', '/l/cold-room']), bakery(['/l/oven', '/l/lamp'])],
      DEFAULT,
    );
    expect(d.shedLines).toEqual([
      { extent: '/world/t/bakery', line: '/l/oven' },
      { extent: '/world/t/store', line: '/l/lights' },
      { extent: '/world/t/store', line: '/l/cold-room' },
    ]);
  });

  it('⚠ a line out of the order is never shed alone, and an unenrolled order is not read', () => {
    const d = new Dispatch(source(1_600), [store(['/l/lights'], false)], DEFAULT);
    expect(d.shedLines).toEqual([]);
    expect(d.shedPremises).toEqual(['/world/t/store']); // shed whole instead
  });

  it('⭐ rung 2: whole premises in the utility’s order — arrears, then commercial, then domestic', () => {
    const d = new Dispatch(
      source(20_000),
      [
        { extent: '/world/t/flat', loadW: 8_000, band: 'domestic' },
        { extent: '/world/t/shop', loadW: 4_000, band: 'commercial' },
        { extent: '/world/t/owes', loadW: 3_000, band: 'domestic', arrears: true },
        { extent: '/world/t/mill', loadW: 9_000, band: 'industrial' },
      ],
      DEFAULT,
    );
    // 24 000 asked of 20 000: the premises in arrears (3 000), then the shop.
    expect(d.shedPremises).toEqual(['/world/t/owes', '/world/t/shop']);
    expect(d.servedW).toBe(17_000);
  });

  it('⭐ within a class, the biggest draw first — the fewest go dark', () => {
    const d = new Dispatch(
      source(10_000),
      [
        { extent: '/world/t/small', loadW: 2_000, band: 'commercial' },
        { extent: '/world/t/big', loadW: 7_000, band: 'commercial' },
        { extent: '/world/t/mid', loadW: 4_000, band: 'commercial' },
      ],
      DEFAULT,
    );
    expect(d.shedPremises).toEqual(['/world/t/big']);
  });

  it('⭐ streets (S14): the junior street goes first, after the domestic class', () => {
    const d = new Dispatch(
      source(5_000),
      [
        { extent: '/world/t/flat', loadW: 4_800, band: 'domestic' },
        { extent: '/world/t/high', loadW: 100, band: 'streets', seniority: 1 },
        { extent: '/world/t/lane', loadW: 100, band: 'streets', seniority: 3 },
        { extent: '/world/t/cut', loadW: 100, band: 'streets', seniority: 2 },
        { extent: '/world/t/mill', loadW: 100, band: 'industrial' },
      ],
      DEFAULT,
    );
    // 5 200 asked of 5 000: the flat (domestic sheds before streets) is enough.
    expect(d.shedPremises).toEqual(['/world/t/flat']);
    const tight = new Dispatch(
      source(220),
      [
        { extent: '/world/t/high', loadW: 100, band: 'streets', seniority: 1 },
        { extent: '/world/t/lane', loadW: 100, band: 'streets', seniority: 3 },
        { extent: '/world/t/cut', loadW: 100, band: 'streets', seniority: 2 },
      ],
      DEFAULT,
    );
    // 300 asked of 220: the most junior street alone is enough.
    expect(tight.shedPremises).toEqual(['/world/t/lane']);
  });

  it('⭐ a named premises leaves its class and sheds at its named place — last', () => {
    const order = [...DEFAULT, '/world/t/infirmary'];
    const premises: DispatchPremises[] = [
      { extent: '/world/t/infirmary', loadW: 5_000, band: 'commercial' },
      { extent: '/world/t/shop', loadW: 4_000, band: 'commercial' },
      { extent: '/world/t/mill', loadW: 6_000, band: 'industrial' },
    ];
    // 15 000 of 6 000: the shop, then the mill — the infirmary, though
    // commercial and the biggest commercial draw, holds.
    expect(new Dispatch(source(6_000), premises, order).shedPremises).toEqual([
      '/world/t/shop',
      '/world/t/mill',
    ]);
    // 15 000 of 4 000: it goes too, last.
    expect(new Dispatch(source(4_000), premises, order).shedPremises).toEqual([
      '/world/t/shop',
      '/world/t/mill',
      '/world/t/infirmary',
    ]);
  });

  it('nothing is immune: a premises in no class the order names still sheds, after the rest', () => {
    const d = new Dispatch(
      source(1_000),
      [
        { extent: '/world/t/odd', loadW: 3_000, band: 'civic' },
        { extent: '/world/t/shop', loadW: 1_000, band: 'commercial' },
      ],
      ['commercial'],
    );
    expect(d.shedPremises).toEqual(['/world/t/shop', '/world/t/odd']);
  });

  it('⭐ posted loads go first, then whole premises', () => {
    const d = new Dispatch(
      source(5_000),
      [store(['/l/lights']), { extent: '/world/t/flat', loadW: 4_000, band: 'domestic' }],
      DEFAULT,
    );
    // 5 690 of 5 000: the lights (180) are not enough; the store (commercial,
    // 1 510 left) goes whole, and its line shed is subsumed.
    expect(d.shedPremises).toEqual(['/world/t/store']);
    expect(d.shedLines).toEqual([]);
    expect(d.isShedWhole('/world/t/store')).toBe(true);
    expect(d.shedLinesOf('/world/t/store')).toEqual([]);
  });

  it('⭐ at zero supply everything is dark — the named-last premises included', () => {
    const d = new Dispatch(
      source(0),
      [
        store(['/l/lights']),
        { extent: '/world/t/infirmary', loadW: 5_000, band: 'commercial' },
        { extent: '/world/t/idle', loadW: 0, band: 'domestic' },
      ],
      [...DEFAULT, '/world/t/infirmary'],
    );
    expect(new Set(d.shedPremises)).toEqual(
      new Set(['/world/t/store', '/world/t/infirmary', '/world/t/idle']),
    );
    expect(d.servedW).toBe(0);
  });

  it('⭐ restoration is the same computation with more supply', () => {
    const premises = [store(['/l/lights']), { extent: '/world/t/flat', loadW: 4_000, band: 'domestic' }];
    expect(new Dispatch(source(5_000), premises, DEFAULT).shedPremises).toEqual(['/world/t/store']);
    expect(new Dispatch(source(5_600), premises, DEFAULT).shedLinesOf('/world/t/store')).toEqual([
      '/l/lights',
    ]);
    const full = new Dispatch(source(6_000), premises, DEFAULT);
    expect(full.shedPremises).toEqual([]);
    expect(full.shedLines).toEqual([]);
  });
});
