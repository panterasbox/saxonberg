/**
 * LowerThirdPanel — a goal is a panel (broadcast D8): `when: goal` names
 * a metric and a target; nothing else carries them.
 */

import { describe, it, expect } from 'vitest';
import { LowerThirdPanel } from '../LowerThirdPanel';

const BASE = { weight: 1, seconds: 12 };

describe('LowerThirdPanel.fromData — goals', () => {
  it('reads a goal row with its metric and target', () => {
    expect(
      LowerThirdPanel.fromData('conversion', { ...BASE, when: 'goal', metric: 'stream-arrivals-month', target: 25 }),
    ).toEqual({ key: 'conversion', ...BASE, when: 'goal', metric: 'stream-arrivals-month', target: 25 });
  });

  it('refuses a goal with no known metric or no positive target', () => {
    expect(() => LowerThirdPanel.fromData('g', { ...BASE, when: 'goal', target: 25 })).toThrow(/metric/);
    expect(() => LowerThirdPanel.fromData('g', { ...BASE, when: 'goal', metric: 'views', target: 25 })).toThrow(/metric/);
    expect(() => LowerThirdPanel.fromData('g', { ...BASE, when: 'goal', metric: 'stream-arrivals-month' })).toThrow(/target/);
  });

  it('refuses a metric or target on a row that is not a goal', () => {
    expect(() => LowerThirdPanel.fromData('c', { ...BASE, when: 'community', target: 25 })).toThrow(/only a goal/);
    expect(LowerThirdPanel.fromData('c', { ...BASE, when: 'community' })).toEqual({ key: 'c', ...BASE, when: 'community' });
  });
});
