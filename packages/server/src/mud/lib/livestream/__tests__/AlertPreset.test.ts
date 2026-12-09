/**
 * AlertPreset — the row's validation (broadcast D9) and the alert it
 * hands the overlay.
 */

import { describe, it, expect } from 'vitest';
import { AlertPreset } from '../AlertPreset';

const SUB = {
  brand: 'panteras-box',
  animation: 'seal',
  seconds: 7,
  linked: { words: 'The Capital House records that {{ name }} is entered among the show\'s subscribers.', sound: 'sound/stamp.ogg' },
  unlinked: { words: '{{ name }} is entered among the show\'s subscribers. Link your {{ platform }} at panterasbox.com and the realm will know your name.', sound: 'sound/stamp-first.ogg' },
};

describe('AlertPreset.fromData', () => {
  it('reads both forms of a platform kind', () => {
    const p = AlertPreset.fromData('sub', SUB);
    expect(p.getKind()).toBe('sub');
    expect(p.getBrand()).toBe('panteras-box');
    expect(p.hasUnlinked()).toBe(true);
    expect(p.form(false)?.sound).toBe('sound/stamp-first.ogg');
  });

  it('refuses an unknown kind, brand or animation, and a bad duration', () => {
    expect(() => AlertPreset.fromData('hug', SUB)).toThrow(/'hug'.*not an alert kind/);
    expect(() => AlertPreset.fromData('sub', { ...SUB, brand: 'acme' })).toThrow(/brand/);
    expect(() => AlertPreset.fromData('sub', { ...SUB, animation: 'confetti' })).toThrow(/animation/);
    expect(() => AlertPreset.fromData('sub', { ...SUB, seconds: 0 })).toThrow(/seconds/);
  });

  it('requires an unlinked form on a platform kind, and forbids one on a character\'s act', () => {
    const { unlinked: _u, ...linkedOnly } = SUB;
    expect(() => AlertPreset.fromData('sub', linkedOnly)).toThrow(/'unlinked'/);
    expect(() => AlertPreset.fromData('tip', { ...SUB, brand: 'saxonberg' })).toThrow(/no 'unlinked' form/);
    const tip = AlertPreset.fromData('tip', { ...linkedOnly, brand: 'saxonberg', animation: 'seal-coin' });
    expect(tip.hasUnlinked()).toBe(false);
    expect(tip.form(false)).toBeNull();
  });

  it('refuses a form with no words or sound, or a bad per-gift sound', () => {
    expect(() => AlertPreset.fromData('sub', { ...SUB, linked: { words: ' ', sound: 's.ogg' } })).toThrow(/linked\.words/);
    expect(() => AlertPreset.fromData('sub', { ...SUB, linked: { words: 'w' } })).toThrow(/linked\.sound/);
    expect(() => AlertPreset.fromData('gift', { ...SUB, linked: { words: 'w', sound: 's', each: 3 } })).toThrow(/linked\.each/);
  });
});

describe('AlertPreset.toAlert', () => {
  it('carries the brand, animation, form sound and the caller\'s words', () => {
    const gift = AlertPreset.fromData('gift', {
      ...SUB,
      linked: { words: 'w', sound: 'sound/flourish.ogg', each: 'sound/stamp.ogg' },
    });
    expect(gift.toAlert({ id: 'a1', linked: true, words: 'BlueHeron has entered 8 names', count: 8, rehearsal: false })).toEqual({
      id: 'a1',
      alert: 'gift',
      brand: 'panteras-box',
      animation: 'seal',
      linked: true,
      words: 'BlueHeron has entered 8 names',
      sound: 'sound/flourish.ogg',
      each: 'sound/stamp.ogg',
      count: 8,
      seconds: 7,
      rehearsal: false,
    });
  });

  it('throws for an unlinked alert of a kind with no unlinked form', () => {
    const { unlinked: _u, ...linkedOnly } = SUB;
    const arrival = AlertPreset.fromData('arrival', { ...linkedOnly, brand: 'saxonberg' });
    expect(() => arrival.toAlert({ id: 'x', linked: false, words: 'w', rehearsal: true })).toThrow(/no unlinked form/);
  });
});
