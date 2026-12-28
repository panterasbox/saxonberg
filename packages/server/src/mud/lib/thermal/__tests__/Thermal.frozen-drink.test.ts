/**
 * ⭐ Any drinkable food freezes, and thaws as it was (food-and-drink, review
 * ruling 2). Milk and juice set as the one generic frozen thing, called by what
 * they are made of, and melt back with their whole record. Wine sets below milk.
 * What a block could not stand in, or would be the end of, keeps what it holds.
 */

import '../../../../test-bootstrap';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import Place from '../../stuff/Place';
import type Material from '../../material/Material';
import LiquidFood from '../../../platform/idea/material/LiquidFood';
import SolidFood from '../../../platform/idea/material/SolidFood';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import CraftVessel from '../../../platform/thing/CraftVessel';
import Receptacle from '../../../platform/thing/Receptacle';
import FrozenFood from '../../../platform/thing/FrozenFood';
import Vat from '../../../platform/thing/Vat';
import type { Stuff } from '../../stuff/Stuff';
import type { Bulkable, BulkPayload } from '../../bulk/Bulkable';
import type { Thermal } from '../Thermal';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';

const M = '/stuff/idea/material/_test/frozen/';
const GENERIC = '/stuff/thing/items/frozen-food';
const COOK = '/platform/agent/Avatar/cook';
const DAY = 86_400;
let clockS = 0;
let shed: Place;
/** What `StuffApi.clone` stands up, by its row. */
let rows: Record<string, () => FrozenFood>;
let set: FrozenFood[];

/** A material as its row says it, through the applier: no code but the shipped class. */
async function matter(leaf: string, data: Record<string, unknown>, make: () => Material = () => new LiquidFood()): Promise<Material> {
  const m = makeStuffAtPath(make, M + leaf);
  await makeStuff(() => new TemplateApplier()).apply(m as never, {
    name: leaf.replace('-', ' '), density: 1000, specificHeat: 3900, thermalConductivity: 0.5,
    ...data,
  }, { mode: 'mint' });
  return m;
}
const frozen = (over: Record<string, unknown>) => ({ meltingPoint: 273, latentHeatOfFusion: 290_000, castTemplate: GENERIC, ...over });

type Pail = Stuff & Bulkable & Thermal;
function filled<T extends Pail>(v: T, leaf: string, litres: number, airK: number, payload: BulkPayload = {}): T {
  (v as unknown as { interiorBulk: boolean }).interiorBulk = true;
  v.setInteriorCapacity(Quantity.of(20, 'L'));
  ContainmentApi.move(v as never, shed);
  v.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(M + leaf)!);
  v.setBulkAmount('interior', Quantity.of(litres, 'L'));
  if (Object.keys(payload).length > 0) v.setBulkPayload('interior', payload);
  v.setLastAmbientK(airK);
  v.setStampedTemperatureK(airK);
  return v;
}
const pail = (): CraftVessel => makeStuff(() => new CraftVessel());
/** Everything the freeze still wants, already given up. */
const nearly = (litres: number, latent = 290_000): BulkPayload => ({ latentRemovedJ: litres * latent * 0.9999999 });
const amount = (v: Pail): number => v.getBulkAmount('interior').rawValue();
async function sets(v: Pail): Promise<FrozenFood> {
  const before = set.length;
  v.reconcilePhase();
  await vi.waitFor(() => expect(set[before]?.getContainer() ?? null).not.toBeNull());
  return set[before]!;
}
function thaw(block: FrozenFood): void {
  block.setStampedTemperatureK(400);
  block.setLastAmbientK(400);
  block.reconcilePhase();
}

beforeEach(async () => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  WorldClockApi._resetForTesting();
  clockS = 10 * DAY;
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
  await matter('milk', frozen({ nutrientAmounts: { water: 870_000, sugar: 48_000 } }));
  await matter('orange-juice', frozen({ nutrientAmounts: { water: 880_000, sugar: 84_000 } }));
  await matter('wine', frozen({ nutrientAmounts: { water: 870_000 }, servingKg: 0.15, toxicity: [{ type: 'alcohol', amount: 14 }] }));
  await matter('sugar', { nutrientAmounts: { sugar: 999_000 } }, () => new SolidFood() as never);
  set = [];
  rows = { [GENERIC]: () => makeStuff(() => new FrozenFood()) };
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const it = rows[path]!();
    set.push(it);
    return it;
  }) as never);
  shed = makeStuff(() => new Place());
});
afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('a drink sets, and runs back', () => {
  it('⭐ each by what it is made of, in the pail it stood in, and all of it', async () => {
    for (const [leaf, name] of [['milk', 'block of frozen milk'], ['orange-juice', 'block of frozen orange juice']] as const) {
      const v = filled(pail(), leaf, 4, 262, nearly(4));
      const block = await sets(v);
      expect(block.getShortDescription()).toBe(name);
      expect(block.getKeywords()).toEqual(expect.arrayContaining(['block', 'frozen', ...leaf.split('-')]));
      expect(block.getMass().rawValue()).toBeCloseTo(4, 9);
      expect(block.getContainer()).toBe(v);
      expect(amount(v)).toBe(0);
      thaw(block);
      expect([v.getBulkMaterialPath('interior'), amount(v)]).toEqual([M + leaf, expect.closeTo(4, 9)]);
    }
  });

  it('⭐ left out for a day and looked at once, it has run back; after ten minutes it has not', async () => {
    // The drift reads the world's clock itself.
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    const v = filled(pail(), 'milk', 0.3, 262, nearly(0.3));
    const block = await sets(v);
    // The room it is carried into, and the pail with it.
    for (const x of [v, block]) {
      x.setLastAmbientK(295);
      x.setStampedTemperatureK(x === v ? 295 : 262);
    }
    block.getTemperature();
    clockS += 600;
    block.getTemperature();
    expect(block.isDestroyed()).toBe(false);
    clockS += DAY;
    // Nobody looks at the block, only at the pail.
    expect(v.getLong()).not.toContain('frozen');
    expect(block.isDestroyed()).toBe(true);
    expect(amount(v)).toBeCloseTo(0.3, 9);
  });

  it('⭐⭐ with its whole record, both ways: a freezer launders nothing', async () => {
    const record: BulkPayload = {
      maker: COOK, grade: 'fine', recipeId: 'press-milk', craftedAt: 4_000,
      makeup: [{ materialPath: `${M}milk`, fraction: 0.99 }, { materialPath: `${M}sugar`, fraction: 0.01 }],
      freshness: { load: 0.12, stamp: clockS }, pathogens: { 'staph-aureus': 0.2 },
      dissolvedToxins: [{ type: 'arsenic', amount: 5 }], cookedAtK: 340, choices: ['honey'],
      contentsOwner: { kind: 'player', templatePath: COOK },
    } as BulkPayload;
    const v = filled(pail(), 'milk', 2, 262, { ...record, ...nearly(2) });
    const block = await sets(v);
    // ⚠ No grain to it: milk that froze in its pail is only milk that froze.
    expect(block.getGradeBand()).toBe('fine');
    expect([block.getMaker(), block.getRecipe()]).toEqual([COOK, 'press-milk']);
    expect(block.getPathogenLoads()).toEqual({ 'staph-aureus': 0.2 });
    expect(block.getMicrobialLoad()).toBeCloseTo(0.12, 6);
    expect(block.getMadeFromOwner()).toEqual(record.contentsOwner);
    thaw(block);
    const { freshness, pathogens, contentsOwner: _owner, ...whole } = v.getBulkPayload('interior')!;
    const { freshness: _f, pathogens: _p, contentsOwner: _o, ...asItWas } = record;
    expect(whole).toMatchObject(asItWas as object);
    expect(whole).not.toHaveProperty('latentRemovedJ');
    expect(freshness!.load).toBeCloseTo(0.12, 3);
    expect(pathogens!['staph-aureus']).toBeCloseTo(0.2, 3);
  });

  it('⭐ wine sets some four kelvin below milk, and neither at 273', () => {
    const at = (leaf: string): number => {
      const m = StuffApi.findByTemplatePath<Material>(M + leaf)!;
      return MixinApi.hasFusion(m) ? m.meltsAtK([]) : 0;
    };
    expect(at('milk')).toBeGreaterThan(272.5);
    expect(at('milk')).toBeLessThan(273);
    expect(at('wine')).toBeGreaterThan(268);
    expect(at('wine')).toBeLessThan(269);
  });

  it('⭐⭐ a sorbet is two rows and no code: fruit syrup that sets as itself, and the thing it sets as', async () => {
    const SORBET = '/test/thing/sorbet';
    await matter('lemon-ice', { meltingPoint: 273, latentHeatOfFusion: 230_000, castTemplate: SORBET, nutrientAmounts: { water: 690_000, sugar: 250_000 }, tastes: [{ type: 'sweet', amount: 250 }] });
    rows[SORBET] = () => {
      const s = makeStuff(() => new FrozenFood());
      s.setShortDescription('scoop of lemon sorbet');
      s.setMaterial(StuffApi.findByTemplatePath<Material>(`${M}lemon-ice`)!);
      return s;
    };
    const v = filled(pail(), 'lemon-ice', 1, 262, { grade: 'fine', ...nearly(1, 230_000) });
    const sorbet = await sets(v);
    expect(sorbet.getShortDescription()).toBe('scoop of lemon sorbet');
    // Eaten set, so its grain is the hand's, as ice cream's is.
    expect(sorbet.getGradeBand()).toBe('fair');
    thaw(sorbet);
    expect(v.getBulkMaterialPath('interior')).toBe(`${M}lemon-ice`);
  });
});

describe('what a block could not stand in, or would be the end of', () => {
  it('⭐ a bottle that holds no things is as full in the morning', () => {
    const bottle = filled(makeStuff(() => new Receptacle()), 'milk', 1, 262, { grade: 'fine', maker: COOK, ...nearly(1) });
    bottle.reconcilePhase();
    expect(set).toEqual([]);
    expect(amount(bottle)).toBe(1);
    expect(bottle.getTemperature().rawValue()).toBeGreaterThan(272.5);
    expect(bottle.getBulkPayload('interior')).toMatchObject({ grade: 'fine', maker: COOK });
  });

  it('⭐⭐ a vat at work through a freezing night has its batch, and its batch has its progress', () => {
    const vat = filled(makeStuff(() => new Vat()), 'orange-juice', 10, 285);
    vat.maturationPhase = 'active';
    vat.fractionConverted = 0.4;
    vat.batchMaterialPath = `${M}orange-juice`;
    vat.setLastAmbientK(265);
    vat.setStampedTemperatureK(265);
    vat.reconcilePhase();
    expect(set).toEqual([]);
    expect([vat.getBulkMaterialPath('interior'), amount(vat)]).toEqual([`${M}orange-juice`, 10]);
    expect(vat.fractionConverted).toBeCloseTo(0.4, 6);
    expect(vat.maturationPhase).toBe('active');
  });

  it('⚠ the cold dawn of an ordinary Terminus winter (268.5 K) takes days over a milk pail, and an hour or two over a cup', () => {
    // The plateau's own arithmetic: C·(mp − air)/τ a second, against the latent heat of all of it.
    const hours = (litres: number): number => {
      const v = filled(pail(), 'milk', litres, 268.5);
      const tau = v.getTau().rawValue();
      const wattsPerK = v.thermalCapacityJPerK() / tau;
      return (litres * 290_000) / (wattsPerK * (272.7 - 268.5)) / 3600;
    };
    const read = { cup: hours(0.25), jug: hours(1), pail: hours(10) };
    expect(read.pail).toBeGreaterThan(48);
    expect(read.jug).toBeGreaterThan(5);
    expect(read.cup).toBeLessThan(2);
  });
});
