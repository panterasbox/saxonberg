/**
 * ⭐ A ladder built `everyStep` (mind D16) speaks each step back up as
 * `better` and the top as `recovered`; a plain ladder is unchanged.
 */

import { describe, it, expect } from 'vitest';
import { FeltLadder } from '../FeltLadder';

const BANDS = ['steady', 'unsettled', 'frayed', 'ragged'] as const;

describe('FeltLadder — every step', () => {
  it('speaks each worsening, each step back, and the top', () => {
    const l = new FeltLadder(BANDS, 'unsettled', { everyStep: true });
    expect(l.note('steady')).toBe('seed');
    expect(l.note('frayed')).toBe('worse');
    expect(l.note('ragged')).toBe('worse');
    expect(l.note('frayed')).toBe('better');
    expect(l.note('ragged')).toBe('worse');
    expect(l.note('frayed')).toBe('better');
    expect(l.note('unsettled')).toBe('better');
    expect(l.note('steady')).toBe('recovered');
    expect(l.note('steady')).toBeNull();
  });

  it('a plain ladder says nothing on the way up but the recovery', () => {
    const l = new FeltLadder(BANDS, 'unsettled');
    l.note('steady');
    expect(l.note('ragged')).toBe('worse');
    expect(l.note('frayed')).toBeNull();
    expect(l.note('steady')).toBe('recovered');
  });
});
