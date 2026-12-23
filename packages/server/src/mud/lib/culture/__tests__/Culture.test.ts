/**
 * Culture — a set of keyed claims: the parse, the claim keys, the holidays.
 */
import { describe, it, expect } from 'vitest';
import { Culture } from '../Culture';

const NINEFOLD = {
  name: 'Ninefold Hold',
  homeland: '/address/ninefold-hold',
  conditions: {
    biome: 'underground',
    scarce: ['light', 'fuel', 'food-raw', 'housing', 'wood'],
    abundant: ['stone', 'ore', 'metal'],
    above: { biome: 'alpine', anthrome: 'rangeland' },
  },
  ethos: [{ pole: 'traditional', fiercely: true }, { pole: 'proprietary' }],
  seed: [
    { disposition: 'constancy', valence: 30, expresses: 'conditions.abundant.stone' },
    { disposition: 'candor', valence: 30, expresses: 'ethos.proprietary' },
  ],
  naming: { pattern: { given: 'bank', surname: 'halls' }, halls: ['Ninthall'] },
  language: '/culture/ninefold-hold/languages/hold-tongue',
  script: '/culture/ninefold-hold/scripts/tally',
  holidays: [{ name: 'First Cut', month: 'Ingot', day: 1, expresses: 'ethos.traditional' }],
  relations: [],
};

describe('Culture', () => {
  it('reads Ninefold Hold and answers its claims by key', () => {
    const c = new Culture(NINEFOLD, '/culture/ninefold-hold/cultures/ninefold-hold');
    for (const key of [
      'conditions.biome.underground',
      'conditions.scarce.light',
      'conditions.scarce',
      'conditions.abundant.stone',
      'conditions.above.alpine',
      'conditions.above.rangeland',
      'ethos.traditional',
      'seed.candor',
      'naming.halls',
      'language',
      'script',
      'holidays.first-cut',
    ]) {
      expect(c.hasClaim(key), key).toBe(true);
    }
    for (const key of ['conditions.scarce.stone', 'ethos.open', 'seed.warmth', 'conditions.biome.meadow']) {
      expect(c.hasClaim(key), key).toBe(false);
    }
  });

  it('keeps its holidays with the culture named in the label', () => {
    const [first] = new Culture(NINEFOLD, '/c').holidays();
    expect(first?.label()).toBe('First Cut (Ninefold Hold)');
    expect(first?.month).toBe('Ingot');
    expect(first?.day).toBe(1);
  });

  it('every part is optional except a name; an empty ethos is fine', () => {
    const t = new Culture({ name: 'Terminus' }, '/culture/terminus/cultures/terminus');
    expect(t.ethos).toEqual([]);
    expect(t.holidays()).toEqual([]);
    expect(() => new Culture({}, '/c')).toThrow(/'name' is required/);
  });

  it('refuses a seed with no citation, a holiday with no day, a non-path homeland', () => {
    expect(() => new Culture({ name: 'x', seed: [{ disposition: 'candor', valence: 30 }] }, '/c')).toThrow(/cites no claim/);
    expect(() => new Culture({ name: 'x', holidays: [{ name: 'Y', month: 'Ingot' }] }, '/c')).toThrow(/'day' from 1/);
    expect(() => new Culture({ name: 'x', homeland: 'ninefold' }, '/c')).toThrow(/absolute path/);
  });
});
