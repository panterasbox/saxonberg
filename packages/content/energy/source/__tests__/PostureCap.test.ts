/**
 * PostureCap — the one capping rule dispatch and the meter share (the
 * /finalize audit's finding 3): unshed lines draw, scaled alike under the
 * posture; a shed line relieves what the premises drew before less after.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { PostureCap } from '../lib/PostureCap';
import { PowerMeter } from '../lib/PowerMeter';
import { Dispatch } from '../lib/Dispatch';

const HOUR = 3_600;
const A = '/world/t/thing/a';
const B = '/world/t/thing/b';

describe('⭐ PostureCap — one rule', () => {
  it('ceiling 1000, A and B at 800, A shed: B draws 800, A relieved 200', () => {
    const cap = new PostureCap(new Map([[A, 800], [B, 800]]), new Set([A]), 1_000);
    expect(cap.lineW(B)).toBe(800);
    expect(cap.lineW(A)).toBe(0);
    expect(cap.servedW()).toBe(800);
    expect(cap.reliefW(A)).toBe(200);
    expect(cap.reliefW(B)).toBe(0);
  });

  it('nothing shed: scaled alike to the ceiling', () => {
    const cap = new PostureCap(new Map([[A, 800], [B, 800]]), new Set(), 1_000);
    expect(cap.lineW(A)).toBe(500);
    expect(cap.servedW()).toBe(1_000);
  });

  it('the meter bills and credits what dispatch planned', () => {
    const book = new PowerMeter({ extent: '/world/t/shop', ceilingW: 1_000, lastS: 10, enrolled: true });
    book.price(true, 0.2, 10);
    book.post('/world/t/shop/floor', [
      { line: A, label: 'a', count: 1, drawW: 800 },
      { line: B, label: 'b', count: 1, drawW: 800 },
    ], 10);
    book.applyShed([A], false, 10);
    expect(book.lineNowW(B)).toBe(800);
    book.accrue(10 + HOUR);
    expect(book.lineToday(B).kWh).toBeCloseTo(0.8, 9);
    expect(book.lineToday(A).creditKWh).toBeCloseTo(0.2, 9);
    // Dispatch's relief for the same premises is the same 200 W.
    const plan = new Dispatch(
      [{ path: '/src', outputW: 900, rate: 0.03 }],
      [{ extent: '/world/t/shop', loadW: 1_000, lines: book.lineDraws(), ceilingW: 1_000, enrolled: true, order: [A] }],
    );
    expect(plan.shedLinesOf('/world/t/shop')).toEqual([A]);
    expect(plan.servedW).toBe(800);
  });
});
