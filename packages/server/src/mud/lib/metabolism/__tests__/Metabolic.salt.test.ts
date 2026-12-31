/**
 * ⭐ Salt (food-and-drink D63, drive 31): sweat takes it, what tastes salty puts
 * it back, and a body short of it keeps less of the water it drinks. Nobody is
 * told, and ordinary hours cost none.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Creature } from '../../creature/Creature';
import LiquidFood from '../../../platform/idea/material/LiquidFood';
import Dish from '../../../platform/thing/Dish';
import SolidFood from '../../../platform/idea/material/SolidFood';
import Good from '../../stuff/Good';
import type Material from '../../material/Material';
import type { Stuff } from '../../stuff/Stuff';
import { Contamination } from '../../material/Contaminable';
import { Quantity } from '../../quantity';
import { MaterialApi } from '../../../api/material';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { standShippedConditions } from '../../vitals/__tests__/conditions';

let clockS = 0;
let seq = 0;

function advance(gameSec: number, ...bodies: Creature[]): void {
  for (let left = gameSec; left > 0; left -= 600) {
    clockS += Math.min(600, left);
    for (const c of bodies) c.getReserve('endurance');
  }
}

function matter(name: string, waterMg: number, saltG: number, liquid = true): Material {
  seq += 1;
  return makeStuffAtPath(() => {
    const m = liquid ? new LiquidFood() : new SolidFood();
    m.setName(name);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    m.setNutrientAmounts({ water: waterMg });
    m.setNutrients(['water']);
    if (saltG > 0) m.setTastes([{ type: 'salty', amount: saltG }]);
    return m;
  }, `/test/salt/idea/material/${name}-${seq}`) as unknown as Material;
}

function body(salt: number, hydration = 20): Creature {
  const c = makeStuff(() => new Creature());
  c.setMass(Quantity.of(70, 'kg'));
  c.getReserve('endurance');
  c.adjustReserve('salt', Quantity.of(salt - 100, '%'));
  c.adjustReserve('hydration', Quantity.of(hydration - 100, '%'));
  return c;
}

const level = (c: Creature, key: string): number => c.getReserve(key)!.current.rawValue();

describe('salt', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    clockS = 1_200;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
  });

  it('⭐ the same water does half as much for a body with no salt', () => {
    const water = matter('water', 1_000_000, 0);
    const gains = [100, 50, 0].map((salt) => {
      const c = body(salt);
      c.ingest(water, Quantity.of(0.3, 'L'), 'liquid');
      const before = level(c, 'hydration');
      advance(1200, c);
      return level(c, 'hydration') - before + 20 * 0.15;
    });
    expect(gains[0]).toBeCloseTo(36, 0);
    expect(gains[1]).toBeCloseTo(27, 0);
    expect(gains[2]).toBeCloseTo(18, 0);
  });

  it('⭐ salted broth puts it back, and is kept better for it', () => {
    const [plain, salted] = [body(0), body(0)];
    plain.ingest(matter('water', 990_000, 0), Quantity.of(0.4, 'L'), 'liquid');
    salted.ingest(matter('broth', 990_000, 8), Quantity.of(0.4, 'L'), 'liquid');
    advance(3600, plain, salted);
    expect(level(salted, 'salt')).toBeGreaterThan(60);
    expect(level(plain, 'salt')).toBe(0);
    expect(level(salted, 'hydration')).toBeGreaterThan(level(plain, 'hydration') + 4);
  });

  it('⭐ sweat takes it, from a person and nobody else', () => {
    const lost = [true, false].map((person) => {
      const c = body(100, 100);
      vi.spyOn(c, 'isPerson').mockReturnValue(person);
      // 4.86 MJ over the afternoon is two liters of sweat.
      c.absorbHeatLoad(4_860_000, 4 * 3600);
      return 100 - level(c, 'salt');
    });
    expect(lost[0]).toBeCloseTo(24, 6);
    expect(lost[1]).toBe(0);
  });

  it('ordinary hours cost none, and salt fills no stomach', () => {
    const c = body(100, 100);
    advance(8 * 3600, c);
    expect(level(c, 'salt')).toBe(100);
    expect(level(c, 'hydration')).toBeLessThan(50);
    // The same bowl, salted and not, is digested at the same pace.
    const [a, b] = [body(100), body(100)];
    a.ingest(matter('broth', 900_000, 0), Quantity.of(0.4, 'L'), 'liquid');
    b.ingest(matter('broth', 900_000, 10), Quantity.of(0.4, 'L'), 'liquid');
    advance(900, a, b);
    expect(b.liquidVolume).toBeCloseTo(a.liquidVolume, 9);
  });

  it('⭐ a label warns of sea water, and never of a well-salted plate', async () => {
    await standShippedConditions();
    const viewer = makeStuff(() => new Good()) as unknown as Stuff;
    const plate = (type: string, amount: number): string => {
      const dish = makeStuff(() => new Dish());
      (dish as unknown as { interiorBulk: boolean }).interiorBulk = true;
      dish.setInteriorCapacity(Quantity.of(1, 'L'));
      const roots = matter('roots', 500_000, 10, false);
      (dish as unknown as { interiorMaterial: string }).interiorMaterial = roots.getTemplatePath()!;
      dish.getBulk('interior').setAmount(Quantity.of(0.4, 'L'));
      vi.spyOn(MaterialApi, 'blendToxicity').mockReturnValue([{ type, amount }]);
      return dish.getMarkupLong(viewer);
    };
    expect(plate('salt-poisoning', 13.9)).not.toContain('Contains:');
    expect(plate('salt-poisoning', 35)).toContain('Contains: salt-poisoning 35mg');
    expect(plate('ptomaine', 1)).toContain('Contains: ptomaine 1mg');
  });

  it('⛔⛔ and never of a poison a germ made: no sense reports it, and the dose at the mouth is the same', () => {
    vi.spyOn(Contamination, 'behaviorOf').mockReturnValue({
      reach: 'intoxicate', infectiousDose: 0.1, toxin: { type: 'staph-toxin', scaleMg: 600 },
    } as unknown as ReturnType<typeof Contamination.behaviorOf>);
    const viewer = makeStuff(() => new Good()) as unknown as Stuff;
    const dish = makeStuff(() => new Dish());
    (dish as unknown as { interiorBulk: boolean }).interiorBulk = true;
    dish.setInteriorCapacity(Quantity.of(1, 'L'));
    (dish as unknown as { interiorMaterial: string }).interiorMaterial = matter('stew', 500_000, 10, false).getTemplatePath()!;
    const slot = dish.getBulk('interior');
    slot.setAmount(Quantity.of(0.4, 'L'));
    slot.setPayload({ formedToxins: [...Contamination.formedToxins({ staph: 0.8 }), { type: 'ptomaine', amount: 40 }] });
    const label = dish.getMarkupLong(viewer);
    expect(label).toContain('ptomaine');
    expect(label).not.toContain('staph');
    const swallowed = MaterialApi.blendToxicity(slot.getPayload(), slot.getMaterial(), slot.getMassKg());
    expect(swallowed.find((t) => t.type === 'staph-toxin')?.amount).toBeGreaterThan(0);
  });
});
