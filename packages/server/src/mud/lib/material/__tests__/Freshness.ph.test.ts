/**
 * ⭐ Acid keeps food (food-and-drink D34). The growth term, the pH of a food made
 * of parts, and the two together: cucumbers in vinegar sound at two game weeks
 * beside fresh ones that are not. Nothing is flagged pickled.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import SolidFood from '../../../platform/idea/material/SolidFood';
import LiquidFood from '../../../platform/idea/material/LiquidFood';
import EdibleSalt from '../../../platform/idea/material/EdibleSalt';
import Water from '../../../platform/idea/material/Water';
import Provision from '../../../platform/thing/Provision';
import Receptacle from '../../../platform/thing/Receptacle';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import type Material from '../Material';
import type { CompositionEntry } from '../Mixture';
import { Freshness } from '../Freshness';
import { MaterialApi } from '../../../api/material';
import { Contamination, type PathogenBehavior } from '../Contaminable';
import { BlendLabel } from '../../metabolism/BlendLabel';
import { Quantity } from '../../quantity';
import { BulkableApi } from '../../../api/bulk';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';

const M = '/stuff/idea/material/_ph/';
const DAY = 86_400;
const BASE = 10_000_000;
let now = BASE;
const mat = (leaf: string): Material => StuffApi.findByTemplatePath<Material>(M + leaf)!;

function food(leaf: string, make: () => SolidFood | LiquidFood, ph: number, sour = 0, aw = 0.98): void {
  makeStuffAtPath(() => {
    const m = make();
    m.setName(leaf);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    m.setSpoilActivationEnergy(Quantity.of(70_000, 'J/mol'));
    m.setWaterActivity(aw);
    m.setPh(ph);
    if (sour > 0) m.setTastes([{ type: 'sour', amount: sour }]);
    return m;
  }, M + leaf);
}
const of = (parts: Record<string, number>): CompositionEntry[] =>
  Object.entries(parts).map(([leaf, fraction]) => ({ materialPath: M + leaf, fraction }));
const phOf = (parts: Record<string, number>): number => new BlendLabel({ makeup: of(parts) }, mat('cucumber')).ph();
function jar(parts: Record<string, number>, payload: object = {}): Receptacle {
  const j = makeStuff(() => new Receptacle());
  (j as unknown as { interiorBulk: boolean }).interiorBulk = true;
  j.setInteriorCapacity(Quantity.of(2, 'L'));
  j.setStampedTemperatureK(293);
  j.setLastAmbientK(293);
  j.setBulkMaterial('interior', mat('cucumber'));
  j.setBulkAmount('interior', Quantity.of(1, 'L'));
  j.setBulkPayload('interior', { makeup: of(parts), ...payload });
  return j;
}

describe('acid', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    installV1QuantityMarshallers();
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    WorldClockApi._resetForTesting();
    now = BASE;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
    food('cucumber', () => new SolidFood(), 6);
    food('beef', () => new SolidFood(), 7);
    food('lemon', () => new SolidFood(), 2.3, 55);
    food('bread', () => new SolidFood(), 5.4, 0, 0.95);
    food('vinegar', () => new LiquidFood(), 2.5, 50, 0.97);
    makeStuffAtPath(() => { const m = new Water(); m.setName('water'); return m; }, `${M}water`);
    makeStuffAtPath(() => { const m = new EdibleSalt(); m.setName('salt'); return m; }, `${M}salt`);
  });
  afterEach(() => WorldClockApi._resetForTesting());

  it('slows nothing at pH 6 and leaves only the molds at 4.2, in a straight line', () => {
    expect([7, 6, 5.1, 4.2, 2].map((ph) => MaterialApi.acidTerm(ph))).toEqual([1, 1, expect.closeTo(0.5, 9), 0, 0]);
    const at = (ph: number): number => MaterialApi.spoilageGrowthRate(mat('cucumber'), 293, null, ph);
    expect(at(5.1) / at(7)).toBeCloseTo(0.5, 9);
    expect(at(3) / at(7)).toBeCloseTo(0.05, 9);
    // Heat still kills however sour it is, and nothing said is the material's own.
    expect(MaterialApi.spoilageGrowthRate(mat('cucumber'), 340, null, 3)).toBe(MaterialApi.spoilageGrowthRate(mat('cucumber'), 340));
    expect(MaterialApi.spoilageGrowthRate(mat('lemon'), 293)).toBeCloseTo(at(2.3), 9);
  });

  it('⭐⭐ the pH of a mixture: a strong acid counts for much, water for almost nothing, a splash in a stew for little', () => {
    // A pickler's jar: a quarter vinegar, and the figure on the label.
    expect(phOf({ cucumber: 0.5, vinegar: 0.25, water: 0.25 })).toBeCloseTo(3.1, 1);
    // Water dilutes an acid and hardly moves its pH.
    expect(phOf({ vinegar: 0.5, water: 0.5 })).toBeLessThan(2.6);
    // ⚠ The plain hydrogen-ion mean says 4.2 here, and a teaspoon would pickle a pot.
    const splash = phOf({ beef: 0.5, water: 0.488, vinegar: 0.012 });
    expect(splash).toBeGreaterThan(5.5);
    expect(splash).toBeLessThan(6.6);
    expect(phOf({ beef: 0.5, water: 0.49, salt: 0.01 })).toBeCloseTo(7, 1);
    // What a source says of its own water stands.
    expect(new BlendLabel({ pH: 6.3 }, mat('water')).ph()).toBe(6.3);
  });

  it('⭐⭐ a jar of pickles is sound at two weeks beside a jar in water that is not', () => {
    const pickled = new Freshness(BulkableApi.slotFor(jar({ cucumber: 0.5, vinegar: 0.25, water: 0.25 }), undefined)!);
    const fresh = new Freshness(BulkableApi.slotFor(jar({ cucumber: 0.5, water: 0.5 }), undefined)!);
    pickled.load();
    fresh.load();
    now += 14 * DAY;
    expect(MaterialApi.freshnessBandFor(pickled.load())).toBe('fresh');
    expect(MaterialApi.freshnessBandFor(fresh.load())).toBe('rotten');
    // …and in the end they go too: molds do not mind it.
    now += 60 * DAY;
    expect(MaterialApi.freshnessBandFor(pickled.load())).not.toBe('fresh');
  });

  it('a thing you hold: a cut steeped in vinegar, a lemon, and bread that is a little sour', () => {
    const piece = (leaf: string, parts: Record<string, number> = {}): Provision => {
      const p = makeStuff(() => new Provision());
      p.setMaterial(mat(leaf));
      p.setMass(Quantity.of(0.3, 'kg'));
      p.setMakeup(of(parts));
      p.setStampedTemperatureK(293);
      p.setLastAmbientK(293);
      p.setMicrobialLoad(0.002);
      return p;
    };
    const plain = piece('beef');
    const soused = piece('beef', { vinegar: 0.25 });
    const lemon = piece('lemon');
    const loaf = piece('bread');
    expect(plain.getPh()).toBeCloseTo(7, 9);
    expect(soused.getPh()).toBeLessThan(4);
    now += 5 * DAY;
    expect(plain.getFreshnessBand()).toBe('rotten');
    expect([soused.getFreshnessBand(), lemon.getFreshnessBand()]).toEqual(['fresh', 'fresh']);
    // Bread at 5.4 keeps two thirds of its pace, so it still goes.
    expect(loaf.getFreshnessBand()).not.toBe('fresh');
  });

  it('⭐ the silent ones stop at the floor altogether, and are not killed by it', () => {
    const bug: PathogenBehavior = {
      reach: 'infect', muMaxPerHour: 1, activationEnergy: 60_000, referenceK: 310, minGrowthK: 278, killK: 333,
      killRatePerHour: 6, killActivationEnergy: 200_000, awFloor: 0.9, inoculum: 0.05, infectiousDose: 0.2, channels: [],
    };
    expect(Contamination.growthRate(bug, 303, 0.98, 7)).toBe(Contamination.growthRate(bug, 303, 0.98));
    expect(Contamination.growthRate(bug, 303, 0.98, 5.1)).toBeCloseTo(Contamination.growthRate(bug, 303, 0.98) / 2, 9);
    expect(Contamination.advance(0.05, 14 * DAY, bug, 303, 0.98, 3.3)).toBe(0.05);
  });
});
