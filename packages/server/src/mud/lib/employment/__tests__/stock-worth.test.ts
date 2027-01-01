/**
 * ⭐ What a good somebody is selling is worth to a house as its stock
 * (alpha-money W5): what its usual supplier asks, where the house is short of it.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContainmentApi } from '../../../api/containment';
import { NavigationApi } from '../../../api/navigation';
import { ContainerMixin } from '../../spatial/Container';
import { Idea } from '../../stuff/Idea';
import Good from '../../stuff/Good';
import StockBase from '../../retail/Stock';
import { CategoryMeasure } from '../CategoryMeasure';
import BusinessEntity from '../../../platform/idea/Business';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { installBankingHarness, teardownBankingHarness } from '../../banking/__tests__/banking-test-harness';

class Stock extends StockBase {}
class Room extends ContainerMixin(Idea) {
  static _mixinName = 'StockWorthRoom';
}

const LIME = '/test/goods/lime';
const MERCHANT = '/test/merchant/idea/business';

const at = (path: string): Good => makeStuffAtPath(() => new Good(), path);

/** A merchant whose counter asks 2.00 for a lime, or has none. */
function merchant(asks: number | null): Stock {
  const shop = makeStuffAtPath(() => new Room(), '/test/merchant/place/shop');
  const counter = makeStuffAtPath(() => new Stock(), '/test/merchant/thing/counter');
  vi.spyOn(counter, 'priceFor').mockImplementation((key) => (key === LIME ? asks : null));
  ContainmentApi.move(counter as never, shop as never);
  const b = makeStuffAtPath(() => new BusinessEntity(), MERCHANT, MERCHANT);
  b.operatingLocations = ['/test/merchant/place/shop'];
  return counter;
}

function house(place: string): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), '/test/bar/idea/business', '/test/bar/idea/business');
  b.operatingLocations = [place];
  return b;
}

beforeEach(() => {
  installV1QuantityMarshallers();
  installBankingHarness();
  vi.spyOn(NavigationApi, 'node').mockResolvedValue(null as never);
});
afterEach(() => teardownBankingHarness());

describe('a counter’s own line', () => {
  const COUNTER = '/test/bar/thing/counter';
  const counter = (par: number): Stock => {
    const s = makeStuffAtPath(() => new Stock(), COUNTER);
    s.stockLines = [{ itemTemplatePath: LIME, par, from: { supplier: MERCHANT } }] as never;
    return s;
  };

  it('is worth the usual supplier’s price while it is short, and nothing once it is not', async () => {
    merchant(200);
    const bar = house(COUNTER);
    const shelf = counter(1);
    expect(await bar.stockWorth(at(LIME))).toBe(200);
    expect(await bar.stockWorth(at('/test/goods/hat'))).toBeNull();
    ContainmentApi.move(at(LIME) as never, shelf as never);
    expect(await bar.stockWorth(at(LIME))).toBeNull();
  });

  it('and nothing where the supplier has no price for it', async () => {
    merchant(null);
    counter(1);
    expect(await house(COUNTER).stockWorth(at(LIME))).toBeNull();
  });
});

describe('a line on the par sheet', () => {
  it('⭐ is priced by what it holds, and counted in the house’s own rooms', async () => {
    vi.spyOn(merchant(null), 'pieceFor').mockReturnValue({ priceMinor: 2_000, holds: 10 });
    vi.spyOn(CategoryMeasure, 'contribution').mockImplementation((item) => (item instanceof Good ? 2 : 0));
    const room = makeStuffAtPath(() => new Room(), '/test/bar/place/room');
    const bar = house('/test/bar/place/room');
    bar.setParLine({ category: 'lime', unit: 'count', level: 4, supplier: MERCHANT } as never);
    // Two limes in the bag, at 2.00 a lime.
    expect(await bar.stockWorth(at(LIME))).toBe(400);
    for (let i = 0; i < 2; i += 1) ContainmentApi.move(makeStuff(() => new Good()) as never, room as never);
    expect(await bar.stockWorth(at(LIME))).toBeNull();
  });
});
