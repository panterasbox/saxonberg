/**
 * ⭐ A crock that makes its own acid (food-and-drink D35), off the SHIPPED
 * profile: day by day the pH falls and the sour comes, the parts stay what they
 * were, and what the culture kept while it worked the acid keeps after.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Vat from '../../../platform/thing/Vat';
import SolidFood from '../../../platform/idea/material/SolidFood';
import Food from '../../../platform/idea/material/Food';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import type Material from '../../material/Material';
import MaturationProfile from '../MaturationProfile';
import { BlendLabel } from '../../metabolism/BlendLabel';
import { Freshness } from '../../material/Freshness';
import { MaterialApi } from '../../../api/material';
import { Quantity } from '../../quantity';
import { BulkableApi } from '../../../api/bulk';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { forgetProfiles, rememberShipped } from './profiles';

const DAY = 86_400;
const BASE = 10_000_000;
const ACID = '/stuff/idea/material/food/lactic-acid';
const CABBAGE = '/stuff/idea/material/_lacto/cabbage';
const CHILI = '/stuff/idea/material/_lacto/chili';
let now = BASE;

function crock(tempK: number): Vat {
  const v = makeStuff(() => new Vat());
  v.setStampedTemperatureK(tempK);
  v.setLastAmbientK(tempK);
  v.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(CABBAGE)!);
  v.setBulkAmount('interior', Quantity.of(5, 'L'));
  v.setBulkPayload('interior', {
    makeup: [{ materialPath: CABBAGE, fraction: 0.95 }, { materialPath: CHILI, fraction: 0.05 }], maker: '/platform/agent/Avatar/x',
  });
  return v;
}
/** What a tongue and a strip of litmus say of it now. */
function read(v: Vat): { ph: number; sour: number; phase: string } {
  const phase = v.getMaturationPhase();
  const label = new BlendLabel(v.getBulkPayload('interior'), v.getBulkMaterial('interior'));
  const sour = label.notes().reduce((s, n) => s + n.fraction * (n.tastes.find((t) => t.type === 'sour')?.amount ?? 0), 0);
  return { ph: label.ph(), sour, phase };
}

describe('⭐⭐ cabbage in salt', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    forgetProfiles();
    installV1QuantityMarshallers();
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    WorldClockApi._resetForTesting();
    now = BASE;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
    for (const [path, name] of [[CABBAGE, 'salted cabbage'], [CHILI, 'chili']] as const) {
      makeStuffAtPath(() => {
        const m = new SolidFood();
        m.setName(name);
        m.setTags(['food', 'brined-vegetable']);
        m.setDensity(Quantity.of(1000, 'kg/m³'));
        m.setSpoilActivationEnergy(Quantity.of(70_000, 'J/mol'));
        m.setWaterActivity(0.97);
        m.setPh(6);
        return m;
      }, path);
    }
    makeStuffAtPath(() => {
      const m = new Food();
      m.setName('lactic acid');
      m.setPh(2.4);
      m.setTastes([{ type: 'sour', amount: 1000 }]);
      return m;
    }, ACID);
    rememberShipped('/trade/cooking/maturation-profiles/lacto');
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    forgetProfiles();
  });

  it('sharpens, then sours; it is still cabbage and chili, and whoever packed it still made it', () => {
    const v = crock(293);
    const day0 = read(v);
    expect(day0).toEqual({ ph: expect.closeTo(6, 9), sour: 0, phase: 'active' });
    const days = [1, 2, 3, 5].map((d) => {
      now = BASE + d * DAY;
      return read(v);
    });
    // Under half a gram in a kilogram nobody tastes it; ten is a crock's own.
    expect(days.map((d) => Math.round(d.sour))).toEqual([2, 4, 6, 10]);
    expect(days.map((d) => d.ph)).toEqual([...days.map((d) => d.ph)].sort((a, b) => b - a));
    expect(days[0]!.ph).toBeLessThan(6);
    expect(days[3]!.ph).toBeGreaterThan(3);
    expect(days[3]!.ph).toBeLessThan(3.8);
    expect(days[3]!.phase).toBe('finished');
    const payload = v.getBulkPayload('interior')!;
    expect(payload.maker).toBe('/platform/agent/Avatar/x');
    const share = (path: string): number => payload.makeup!.find((e) => e.materialPath === path)!.fraction;
    expect(share(ACID)).toBeCloseTo(0.01, 4);
    expect(share(CABBAGE) / share(CHILI)).toBeCloseTo(19, 6);
    expect(v.getBulkAmount('interior').rawValue()).toBe(5);
    // It makes no more once it is done.
    now += 10 * DAY;
    expect(read(v).sour).toBeCloseTo(days[3]!.sour, 6);
  });

  it('⭐ in a warm kitchen, two weeks on: sound, where the same leaves in a pail are not', () => {
    const slot = BulkableApi.slotFor(crock(293), undefined)!;
    const load = (): number => new Freshness(slot).load();
    load();
    now += 14 * DAY;
    expect(MaterialApi.freshnessBandFor(load())).toBe('fresh');
    expect(MaterialApi.advanceSpoilage(0.002, 14 * DAY, StuffApi.findByTemplatePath<Material>(CABBAGE)!, 293)).toBeGreaterThan(0.85);
  });

  it('a cold cellar holds it back, and a row that makes nonsense does not load', () => {
    const v = crock(276);
    read(v);
    now += 10 * DAY;
    expect(read(v).sour).toBe(0);
    const p = new MaturationProfile();
    expect(() => p.setMakes({ material: '', fraction: 0.01 })).toThrow(/makes|material/);
    expect(() => p.setMakes({ material: ACID, fraction: 1.2 })).toThrow(/share/);
  });
});
