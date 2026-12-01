/**
 * ⭐ FeltLadder (sleep N8) — speak once per worsening, once on recovery.
 * The rule breath shipped; sleepiness speaks by it too.
 */

import { describe, it, expect } from 'vitest';
import { FeltLadder } from '../FeltLadder';

const BANDS = ['none', 'drowsy', 'weary', 'exhausted'] as const;

describe('FeltLadder', () => {
  it('seeds silently, speaks each worsening once, and recovery once', () => {
    const l = new FeltLadder(BANDS, 'drowsy');
    expect(l.note('none')).toBe('seed');
    expect(l.note('drowsy')).toBe('worse');
    expect(l.note('drowsy')).toBeNull();
    expect(l.note('weary')).toBe('worse');
    expect(l.note('exhausted')).toBe('worse');
    expect(l.note('exhausted')).toBeNull();
    expect(l.note('none')).toBe('recovered');
    expect(l.note('none')).toBeNull();
    expect(l.note('drowsy')).toBe('worse');
  });

  it('hovering on an edge is not told again until it goes deeper', () => {
    const l = new FeltLadder(BANDS, 'drowsy');
    l.note('none');
    expect(l.note('weary')).toBe('worse');
    expect(l.note('drowsy')).toBeNull();
    expect(l.note('weary')).toBeNull();
    expect(l.note('exhausted')).toBe('worse');
  });
});
