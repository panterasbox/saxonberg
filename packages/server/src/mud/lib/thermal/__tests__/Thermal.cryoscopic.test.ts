/**
 * ⭐ Salt on ice, and what sets in it (food-and-drink D37): a melting point is
 * lowered by the salt and the sugar in the water, so salted ice sits colder than
 * ice while it melts and a sweetened cream sets in one and not in the other. A
 * cream worked while it sets is fine and one left alone is a band poorer; out of
 * the cold it melts, and it is the same food throughout.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import FrozenFood from '../../../platform/idea/material/FrozenFood';
import LiquidFood from '../../../platform/idea/material/LiquidFood';
import EdibleSalt from '../../../platform/idea/material/EdibleSalt';
import SolidFood from '../../../platform/idea/material/SolidFood';
import Water from '../../../platform/idea/material/Water';
import Casting from '../../../platform/thing/Casting';
import Receptacle from '../../../platform/thing/Receptacle';
import Provision from '../../../platform/thing/Provision';
import { MeltableMixin } from '../Meltable';
import type Material from '../../material/Material';
import Good from '../../stuff/Good';
import { ContainerMixin } from '../../spatial/Container';
import { Quantity } from '../../quantity';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';

class Shed extends ContainerMixin(Good) {}
class Ice extends MeltableMixin(Provision) {}

const M = '/stuff/idea/material/_cryo/';
const COOK = '/platform/agent/Avatar/the-dairymaid';
const mat = <T extends Material>(leaf: string): T => StuffApi.findByTemplatePath<T>(M + leaf)!;

function material<T extends Material>(leaf: string, make: () => T, more: (m: T) => void): void {
  makeStuffAtPath(() => {
    const m = make();
    m.setName(leaf);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    m.setSpecificHeat(Quantity.of(3300, 'J/(kg·K)'));
    more(m);
    return m;
  }, M + leaf);
}
/** Sugar is a sixth of it, the cream the rest. */
const SWEETENED = [
  { materialPath: `${M}cream`, fraction: 0.83 },
  { materialPath: `${M}sugar`, fraction: 0.17 },
];
let shed: Shed;
let cast: Ice[];

function salted(share: number): Casting {
  const c = makeStuff(() => new Casting());
  c.setMaterial(mat('ice'));
  c.setMass(Quantity.of(4, 'kg'));
  if (share > 0) c.setMakeup([{ materialPath: `${M}salt`, fraction: share }]);
  ContainmentApi.move(c, shed);
  c.setStampedTemperatureK(272.9);
  c.setLastAmbientK(293);
  return c;
}
/** A jug of sweet cream, `airK` round it and as cold as that by now. */
function jug(airK: number, more: object = {}): Receptacle {
  const j = makeStuff(() => new Receptacle());
  (j as unknown as { interiorBulk: boolean }).interiorBulk = true;
  j.setInteriorCapacity(Quantity.of(2, 'L'));
  ContainmentApi.move(j, shed);
  j.setBulkMaterial('interior', mat('sweet-cream'));
  j.setBulkAmount('interior', Quantity.of(1, 'L'));
  j.setBulkPayload('interior', { makeup: SWEETENED, maker: COOK, grade: 'fine', freshness: { load: 0.1, stamp: 1 }, ...more });
  j.setLastAmbientK(airK);
  j.setStampedTemperatureK(airK);
  return j;
}
/** Everything the freeze still wants, already given up. */
const nearlySet = { latentRemovedJ: 0.9999999 * 1 * 152_000 };
async function set(j: Receptacle): Promise<Ice> {
  j.reconcilePhase();
  await vi.waitFor(() => expect(cast[0]?.getContainer() ?? null).not.toBeNull());
  return cast[0]!;
}

describe('salt, sugar and cold', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    installV1QuantityMarshallers();
    material('ice', () => new Water(), (m) => {
      m.setNutrientAmounts({ water: 1_000_000 });
      m.setMeltingPoint(Quantity.of(273, 'K'));
      m.setLatentHeatOfFusion(Quantity.of(334_000, 'J/kg'));
      m.setMolarMass(Quantity.of(18.02, 'g/mol'));
    });
    material('salt', () => new EdibleSalt(), (m) => m.setMolarMass(Quantity.of(58.44, 'g/mol')));
    material('sugar', () => new SolidFood(), (m) => m.setNutrientAmounts({ sugar: 999_000 }));
    material('cream', () => new LiquidFood(), (m) => m.setNutrientAmounts({ water: 545_000, sugar: 30_000, fat: 400_000 }));
    material('sweet-cream', () => new FrozenFood(), (m) => {
      m.setMeltingPoint(Quantity.of(273, 'K'));
      m.setLatentHeatOfFusion(Quantity.of(152_000, 'J/kg'));
      m.setNutrientAmounts({ water: 455_000 });
      (m as unknown as { castTemplate: string }).castTemplate = '/stuff/thing/_cryo/ice-cream';
    });
    cast = [];
    vi.spyOn(StuffApi, 'clone').mockImplementation((async () => {
      const c = makeStuff(() => new Ice());
      c.setMaterial(mat('sweet-cream'));
      cast.push(c);
      return c;
    }) as never);
    shed = makeStuff(() => new Shed());
  });
  afterEach(() => vi.restoreAllMocks());

  it('⭐⭐ salted ice sits well under 273 K while it melts, and never past what salt can do', () => {
    expect(salted(0).getMeltingPointK()).toBe(273);
    const ice = salted(0.14);
    expect(ice.getMeltingPointK()).toBeGreaterThan(260);
    expect(ice.getMeltingPointK()).toBeLessThan(265);
    // Thrown on at 273: it takes the heat out of itself, melting a little.
    ice.reconcilePhase();
    expect(ice.getTemperature().rawValue()).toBeCloseTo(ice.getMeltingPointK(), 6);
    expect(ice.getLatentAbsorbedJ()).toBeGreaterThan(0);
    expect(ice.isDestroyed()).toBe(false);
    expect(salted(0.6).getMeltingPointK()).toBe(252);
  });

  it('a record with no salt or sugar, and one with no water, change nothing', () => {
    const water = mat<Water>('ice');
    expect(water.meltsAtK([])).toBe(273);
    expect(water.meltsAtK([{ materialPath: `${M}ice`, fraction: 1 }])).toBe(273);
    // Butter holds a sixth of its weight in water and melts by its fat.
    const butter = makeStuff(() => new FrozenFood());
    butter.setMeltingPoint(Quantity.of(305, 'K'));
    expect(butter.meltsAtK([{ materialPath: `${M}cream`, fraction: 0.3 }, { materialPath: `${M}salt`, fraction: 0.02 }])).toBe(305);
    // …and salt with no water by it is dry salt.
    expect(mat<FrozenFood>('sweet-cream').meltsAtK([{ materialPath: `${M}salt`, fraction: 1 }])).toBe(273);
  });

  it('⭐⭐ sweet cream sets in salted ice and not in plain', async () => {
    const setsAt = mat<FrozenFood>('sweet-cream').meltsAtK(SWEETENED);
    expect(setsAt).toBeGreaterThan(269);
    expect(setsAt).toBeLessThan(272);
    // In plain ice it is as cold as it will ever be, and pours.
    const plain = jug(273, nearlySet);
    plain.reconcilePhase();
    expect(plain.getBulkAmount('interior').rawValue()).toBe(1);
    expect(plain.getBulkPayload('interior')).toEqual(expect.objectContaining(nearlySet));
    const ice = await set(jug(salted(0.14).getMeltingPointK(), nearlySet));
    expect(ice.getMass().rawValue()).toBeCloseTo(1, 9);
    expect(ice.getMakeup()).toHaveLength(2);
    expect(ice.getTemperature().rawValue()).toBeCloseTo(setsAt, 6);
  });

  it('⭐ worked while it set it is fine; left alone it is a band poorer; worked too early it is left alone', async () => {
    const still = await set(jug(262, nearlySet));
    expect(still.getGradeBand()).toBe('fair');
    cast = [];
    const worked = jug(262, nearlySet);
    // Still a pool, at its setting point: the dasher goes in.
    worked.setStampedTemperatureK(270.8);
    worked.setLastAmbientK(270.8);
    worked.setBulkPayload('interior', { ...worked.getBulkPayload('interior')!, latentRemovedJ: 100 });
    worked.noteAgitated();
    expect(worked.getBulkPayload('interior')!.nucleated).toBe(true);
    worked.setBulkPayload('interior', { ...worked.getBulkPayload('interior')!, ...nearlySet });
    worked.setStampedTemperatureK(262);
    worked.setLastAmbientK(262);
    expect((await set(worked)).getGradeBand()).toBe('fine');
    const warm = jug(285);
    warm.noteAgitated();
    expect(warm.getBulkPayload('interior')!.nucleated).toBeUndefined();
  });

  it('⭐⭐ it is the same food set and melted: its cook, its load, its parts', async () => {
    const bad = { ...nearlySet, dissolvedToxins: [{ type: 'arsenic', amount: 5 }], pathogens: { 'staph-aureus': 0.2 } };
    const emptied = jug(262, bad);
    const ice = await set(emptied);
    await StuffApi.destruct(emptied);
    expect(ice.getMaker()).toBe(COOK);
    expect(ice.getMicrobialLoad()).toBeCloseTo(0.1, 6);
    expect(ice.getPathogenLoads()).toEqual({ 'staph-aureus': 0.2 });
    expect(ice.ingestPayload()).toMatchObject({ maker: COOK, dissolvedToxins: [{ type: 'arsenic', amount: 5 }] });
    // Left out, in a bowl.
    const bowl = makeStuff(() => new Receptacle());
    (bowl as unknown as { interiorBulk: boolean }).interiorBulk = true;
    bowl.setInteriorCapacity(Quantity.of(2, 'L'));
    ContainmentApi.move(bowl, shed);
    ice.setStampedTemperatureK(330);
    ice.setLastAmbientK(330);
    ice.reconcilePhase();
    expect(ice.isDestroyed()).toBe(true);
    expect(bowl.getBulkMaterialPath('interior')).toBe(`${M}sweet-cream`);
    expect(bowl.getBulkPayload('interior')).toMatchObject({
      maker: COOK, pathogens: { 'staph-aureus': 0.2 }, dissolvedToxins: [{ type: 'arsenic', amount: 5 }],
    });
    expect(bowl.getBulkPayload('interior')!.freshness!.load).toBeCloseTo(0.1, 6);
    expect(bowl.getBulkPayload('interior')!.makeup).toHaveLength(2);
  });
});
