/**
 * How a food or a drink LOOKS never says how warm it is: that is the thing's own
 * temperature, read off it, and a jug out of the ice box held milk *faintly warm*.
 */

import { describe, it, expect } from 'vitest';
import { templateRows } from '../../../../../scripts/pack-roots';

const WARMTH = /\b(steaming|lukewarm|chilled|icy|cool|cold|hot|(still|faintly) warm)\b/;

describe('a food looks the same hot or cold', () => {
  it('no material anybody tastes states a temperature', () => {
    const tasted = [...templateRows().values()].filter((row) => row.path.includes('/idea/material/')).flatMap(({ path, raw }) => {
      const data = (raw.data ?? {}) as Record<string, unknown>;
      return data.tastes && typeof data.appearance === 'string' ? [{ path, appearance: data.appearance }] : [];
    });
    expect(tasted.length).toBeGreaterThan(50);
    expect(tasted.filter((row) => WARMTH.test(row.appearance))).toEqual([]);
  });
});
