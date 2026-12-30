/**
 * ⭐ A plant's own winter stores keep (food-and-drink review, 2026-12-29): a raw
 * bulb, tuber or root is alive and asleep in its skin. The row says it by the part
 * of the plant it came from; a leaf and a cooked one rot as they did.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import SolidFood from '../../../platform/idea/material/SolidFood';
import type Material from '../Material';
import { MaterialApi } from '../../../api/material';
import { Quantity } from '../../quantity';
import { StuffApi } from '../../../api/stuff';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

const DAY = 86_400;
const ROOM = 297;

function food(tissueType: string, tags: string[] = ['food', 'raw']): Material {
  return makeStuffAtPath(() => {
    const m = new SolidFood();
    m.setName(tissueType);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    m.setSpoilActivationEnergy(Quantity.of(70_000, 'J/mol'));
    m.setWaterActivity(0.97);
    m.setPh(5.8);
    m.setTags(tags);
    m.setBiologicalSource({ speciesPath: '/test/species', tissueType });
    return m;
  }, `/stuff/idea/material/_stores/${tissueType}-${tags.length}`) as unknown as Material;
}
/** Whole days before it is no longer fresh, on a shelf. */
function keeps(m: Material, tempK = ROOM): number {
  for (let d = 1; d < 2_000; d++) {
    if (MaterialApi.freshnessBandFor(MaterialApi.advanceSpoilage(MaterialApi.spoilageInoculum(), d * DAY, m, tempK)) !== 'fresh') return d - 1;
  }
  return 2_000;
}

describe("a plant's own winter stores", () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('⭐ a head of garlic keeps a season on a shelf, a potato two months, a carrot about a week, a leaf a day or two', () => {
    const [bulb, tuber, root, leaf] = ['bulb', 'tuber', 'root', 'leaf'].map((t) => keeps(food(t)));
    expect(leaf).toBeLessThanOrEqual(2);
    expect(root).toBeGreaterThanOrEqual(5);
    expect(root).toBeLessThanOrEqual(14);
    expect(tuber).toBeGreaterThanOrEqual(45);
    expect(tuber).toBeLessThanOrEqual(90);
    expect(bulb).toBeGreaterThanOrEqual(75);
    expect(bulb).toBeLessThanOrEqual(150);
  });

  it('the cold still helps, and cooked it is food like any other', () => {
    expect(keeps(food('root'), 278)).toBeGreaterThan(3 * keeps(food('root')));
    expect(keeps(food('bulb', ['food']))).toBe(keeps(food('leaf', ['food'])));
  });
});
