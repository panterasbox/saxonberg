/**
 * `ParLine.piecesFor` (front-page D18) — the one rule the keeper's order and
 * the front page's words read: the pieces that cover a shortfall, to the
 * thousandth.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { ParLine } from '../ParLine';

const line = ParLine.fromData({ category: 'gin', unit: 'L', level: 6 });

describe('ParLine.piecesFor', () => {
  it('rounds up to whole pieces, to the thousandth — a 0.75 L bottle\'s 6 L is 8, never 9', () => {
    expect(line.piecesFor(6, 0.75)).toBe(8);
    expect(line.piecesFor(6.1, 0.75)).toBe(9);
    expect(line.piecesFor(18, 20)).toBe(1);
    expect(line.piecesFor(48, 10)).toBe(5);
  });

  it('a piece that holds nothing, or nothing short, is no pieces', () => {
    expect(line.piecesFor(6, 0)).toBe(0);
    expect(line.piecesFor(0, 0.75)).toBe(0);
  });
});
