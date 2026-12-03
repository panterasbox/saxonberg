/**
 * PowerMeter (power-utility S7, D9) — ⭐ **the meter integrates what held.**
 *
 * The claims:
 *  - a book accrues kWh and cost per line over `[lastS, now]` at the draws
 *    and rate that held — a rate change prices the hours before it at the
 *    old rate;
 *  - a post replaces one place's entries and accrues first;
 *  - load is the posted draws capped by the posture;
 *  - a dead line accrues nothing;
 *  - the book round-trips its document.
 */

import { describe, it, expect } from 'vitest';
import { PowerMeter } from '../lib/PowerMeter';

const SHOP = '/world/t/store/shop';
const BACK = '/world/t/store/back';
const LAMP = '/stuff/thing/electric-light';
const COLD = '/world/t/store/cold-room';
const HOUR = 3600;

function shopBook(): PowerMeter {
  const book = new PowerMeter({
    extent: '/world/t/store',
    feeder: 'main:avenue',
    ceilingW: 12_000,
    lastS: 1_000,
  });
  book.price(true, 0.15, 1_000);
  book.post(SHOP, [{ line: LAMP, label: 'an electric light', count: 3, drawW: 180 }], 1_000);
  book.post(BACK, [{ line: COLD, label: 'the cold room', count: 1, drawW: 1_500 }], 1_000);
  return book;
}

describe('PowerMeter — accrue across a rate change', () => {
  it('⭐ the hours before a rate change are priced at the old rate', () => {
    const book = shopBook();
    // Two hours at 0.15, then the rate moves to 0.20, then one hour at it.
    book.price(true, 0.2, 1_000 + 2 * HOUR);
    book.accrue(1_000 + 3 * HOUR);

    const lamps = book.lineToday(LAMP);
    expect(lamps.kWh).toBeCloseTo(0.18 * 3, 6); // 180 W × 3 h
    expect(lamps.cost).toBeCloseTo(0.18 * 2 * 0.15 + 0.18 * 1 * 0.2, 6);
    const cold = book.lineToday(COLD);
    expect(cold.kWh).toBeCloseTo(1.5 * 3, 6);
    expect(cold.cost).toBeCloseTo(1.5 * 2 * 0.15 + 1.5 * 0.2, 6);
    expect(book.lastS()).toBe(1_000 + 3 * HOUR);
  });

  it('a post replaces one place, after accruing what held', () => {
    const book = shopBook();
    // An hour, then the lamps go off.
    book.post(SHOP, [], 1_000 + HOUR);
    book.accrue(1_000 + 2 * HOUR);
    expect(book.lineToday(LAMP).kWh).toBeCloseTo(0.18, 6); // one hour only
    expect(book.lineToday(COLD).kWh).toBeCloseTo(3.0, 6); // two hours
    expect(book.places()).toEqual([BACK]);
    expect(book.loadW()).toBe(1_500);
  });

  it('load is the posted draws capped by the posture', () => {
    const book = new PowerMeter({ extent: '/world/t/flat', ceilingW: 3_000, lastS: 10 });
    book.price(true, 0.15, 10);
    book.post('/world/t/flat/kitchen', [{ line: COLD, label: 'x', count: 1, drawW: 2_500 }], 10);
    book.post('/world/t/flat/hall', [{ line: LAMP, label: 'y', count: 1, drawW: 1_500 }], 10);
    expect(book.loadW()).toBe(3_000);
    book.accrue(10 + HOUR);
    // Each line scaled alike: 3 kW across 4 kW asked.
    expect(book.lineToday(COLD).kWh).toBeCloseTo(2.5 * 0.75, 6);
    expect(book.lineToday(LAMP).kWh).toBeCloseTo(1.5 * 0.75, 6);
  });

  it('⚠ a dead line accrues nothing, and the clock never runs a book backward', () => {
    const book = shopBook();
    book.price(false, null, 1_000);
    book.accrue(1_000 + HOUR);
    expect(book.lineToday(LAMP).kWh).toBe(0);
    book.accrue(500);
    expect(book.lastS()).toBe(1_000 + HOUR);
  });
});

describe('PowerMeter — the book round-trips its document', () => {
  it('⭐ toData → new PowerMeter reads back the same book', () => {
    const book = shopBook();
    book.accrue(1_000 + HOUR);
    book.noteShed({ fromS: 1_000, toS: 1_500, line: null });
    const data = JSON.parse(JSON.stringify(book.toData()));
    const back = new PowerMeter(data);
    expect(back.toData()).toEqual(book.toData());
    expect(back.loadW()).toBe(book.loadW());
    expect(back.lineToday(COLD)).toEqual(book.lineToday(COLD));
    expect(back.shedIntervals()).toEqual([{ fromS: 1_000, toS: 1_500, line: null }]);
  });
});
