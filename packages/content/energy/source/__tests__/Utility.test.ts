/**
 * Utility (power-utility S9, D13) — ⭐ **the rate follows the marginal
 * source, by default.**
 *
 * The claims: a moving utility charges the marginal source's rate plus its
 * margin (the dam alone 0.15, the intertie supplying 0.20); a flat one its
 * flat rate whatever the sources cost; a free one nothing; an unknown
 * pricing is refused loudly.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Mixins } from '@saxonberg/server/mud/lib/mixin';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import Utility from '../idea/Utility';

describe('Utility.rateFor', () => {
  beforeEach(() => StuffApi.clearAll());

  it('is a business — one object, the house that sells power', () => {
    const u = makeStuff(() => new Utility());
    expect(MixinApi.hasMixin(u, Mixins.Business)).toBe(true);
  });

  it('⭐ moving: the marginal source’s rate plus the margin', () => {
    const u = makeStuff(() => new Utility());
    u.setPricing('moving');
    u.setMargin(0.12);
    expect(u.rateFor(0.03)).toBe(0.15); // the dam alone
    expect(u.rateFor(0.08)).toBe(0.2); // the intertie supplying
    expect(u.rateFor(null)).toBeNull(); // nothing to follow
  });

  it('flat: the posted rate, whatever the sources cost', () => {
    const u = makeStuff(() => new Utility());
    u.setPricing('flat');
    u.setFlatRate(0.18);
    u.setMargin(0.12);
    expect(u.rateFor(0.03)).toBe(0.18);
    expect(u.rateFor(0.08)).toBe(0.18);
    expect(u.rateFor(null)).toBe(0.18);
  });

  it('free: nothing', () => {
    const u = makeStuff(() => new Utility());
    u.setPricing('free');
    expect(u.rateFor(0.08)).toBe(0);
  });

  it('⚠ an unknown pricing, a negative margin and a bad feeder list are refused', () => {
    const u = makeStuff(() => new Utility());
    expect(() => u.setPricing('tariff')).toThrow(/not a pricing/);
    expect(() => u.setMargin(-1)).toThrow(/0 or more/);
    expect(() => u.setFeeders(['ok', ''])).toThrow(/list of names/);
    u.setFeeders(['terminus-main']);
    expect(u.getFeeders()).toEqual(['terminus-main']);
    expect(u.getPricing()).toBe('moving'); // the default stands
  });
});

describe('⭐ Utility.shedOrder (D10)', () => {
  it('names no class: the default classes, then the premises it names, last', () => {
    const u = makeStuff(() => new Utility());
    expect(u.shedOrder()).toEqual(['arrears', 'commercial', 'domestic', 'streets', 'industrial']);
    u.setOrder(['/world/terminus/city/infirmary']);
    expect(u.shedOrder()).toEqual([
      'arrears',
      'commercial',
      'domestic',
      'streets',
      'industrial',
      '/world/terminus/city/infirmary',
    ]);
  });

  it('an order that names its classes is taken as posted', () => {
    const u = makeStuff(() => new Utility());
    u.setOrder(['industrial', 'commercial', '/world/t/infirmary']);
    expect(u.shedOrder()).toEqual(['industrial', 'commercial', '/world/t/infirmary']);
  });

  it('⚠ a word that is neither a class nor an extent is refused loudly', () => {
    const u = makeStuff(() => new Utility());
    expect(() => u.setOrder(['essential'])).toThrow(/neither a premises extent nor a class/);
  });
});
