/**
 * The mana converter (power-utility S4, D16) — ⭐ **mana becomes
 * electricity at the coupling, and a converter keeps 0.40 of it.**
 *
 * `fed τ/h · 1 kJ/τ ÷ 3600 s · η`, never above the rating; the feed is a
 * figure on its row the drive stages through the setter; and it is a
 * kernel `PowerSource`, so a feeder (or a premises) carries it like any
 * other.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import ManaConverter from '../thing/ManaConverter';

function converter(fed: number): ManaConverter {
  const c = makeStuff(() => new ManaConverter()) as ManaConverter;
  c.setShortDescription('mana converter');
  c.setRegister('definite');
  c.setRatedW(400);
  c.setFedTauPerHour(fed);
  return c;
}

beforeEach(() => StuffApi.clearAll());
afterEach(() => StuffApi.clearAll());

describe('⭐ the mana converter', () => {
  it('⭐ fed τ an hour × 1 kJ/τ ÷ 3600 × 0.40', async () => {
    const c = converter(3_400);
    expect(c.getEfficiency()).toBe(0.4); // the default — rows state only their own
    expect(await c.outputW(0)).toBeCloseTo((3_400 * 1000) / 3600 * 0.4, 6); // ≈ 378 W
  });

  it('⚠ never more than its rating, and nothing unfed', async () => {
    expect(await converter(100_000).outputW(0)).toBe(400);
    expect(await converter(0).outputW(0)).toBe(0);
    expect(await converter(100_000).capacityW(0)).toBe(400);
  });

  it('⭐ the drive stages a shortfall through the setter; a bad feed throws', async () => {
    const c = converter(3_400);
    c.setFedTauPerHour(900);
    expect(await c.outputW(0)).toBeCloseTo(100, 6);
    expect(() => c.setFedTauPerHour(-1)).toThrow(/0 or more/);
  });

  it('⭐ it is a power source, and analyze power words it', async () => {
    const c = converter(3_400);
    expect(MixinApi.isPowerSource(c)).toBe(true);
    expect((await c.supplyReport(0)).lines).toEqual([
      'The mana converter: fed 3.4 kτ an hour, making 378 W of the 400 W it can.',
    ]);
    c.setFedTauPerHour(0);
    expect((await c.supplyReport(0)).lines).toEqual([
      'The mana converter: fed 0 τ an hour, making nothing.',
    ]);
  });
});
