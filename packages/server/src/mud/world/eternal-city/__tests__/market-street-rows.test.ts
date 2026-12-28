/**
 * Market Street's four shops, read as rows (eternal-city plan W3): every
 * line of the slate's price list (eternal-city-slate § 6d, with owner
 * rulings G4 and G5) is on its shop's counter at its price, every line a
 * counter stocks is priced, and every counter is a trade-only machine that
 * writes its own refusal — a trade-only row without one throws at standup.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';

const CITY = '../../../../../../content/eternal-city/content/world/eternal-city/';
const KIND = '/world/eternal-city/thing/kind/trade-counter';
/** A shop's own things — each shop is a venue folder (alpha-places, at the !861 merge). */
const root = (shop: string): string => `/world/eternal-city/${shop}/thing/`;
/** A list entry's template path: under its shop's `thing/`, or absolute (another pack's good). */
const pathOf = (shop: string, good: string): string => (good.startsWith('/') ? good : `${root(shop)}${good}`);

interface Row {
  extends?: string;
  class?: string;
  data?: {
    tradeOnly?: boolean;
    skin?: Record<string, string>;
    stockLines?: Array<{ itemTemplatePath: string; par: number }>;
    prices?: Record<string, number>;
  };
}

function row(rel: string): Row {
  return YAML.parse(readFileSync(fileURLToPath(new URL(CITY + rel, import.meta.url)), 'utf-8')) as Row;
}

/**
 * § 6d, one entry per good (its path under its shop's `thing/`, by family folder,
 * or an absolute path for a good another pack makes), in zorkmids. Restaurant
 * Supply's restroom sundries are sanitation's (plan D25/D98), not § 6d's: paper
 * by the SHEET (a stack is priced per piece, so a 200-sheet roll comes to 2z)
 * and the chandlery's soap by the bar.
 */
const PRICE_LIST: Record<string, Record<string, number>> = {
  merchant: {
    'spirit-bottle/gin': 10, 'spirit-bottle/vodka': 10, 'spirit-bottle/whiskey': 10,
    'spirit-bottle/light-rum': 10, 'spirit-bottle/dark-rum': 10, 'spirit-bottle/tequila': 10,
    'spirit-bottle/premium-gin': 18, 'spirit-bottle/premium-vodka': 18, 'spirit-bottle/premium-whiskey': 18,
    'spirit-bottle/premium-rum': 18, 'spirit-bottle/premium-tequila': 18,
    'spirit-bottle/orange-liqueur': 14, 'spirit-bottle/bitter-liqueur': 14, 'spirit-bottle/aperitivo': 14,
    'wine-bottle/dry-vermouth': 7, 'wine-bottle/sweet-vermouth': 7, 'spirit-bottle/bitters': 8,
    'wine-bottle/red-wine': 5, 'wine-bottle/white-wine': 5, 'wine-bottle/sparkling-wine': 5,
    'wine-bottle/premium-red-wine': 8, 'wine-bottle/premium-white-wine': 8,
    'keg/ale-keg': 30, 'keg/lager-keg': 30, 'keg/brakk-keg': 36,
  },
  greengrocer: {
    'produce-bag/limes': 2, 'produce-bag/lemons': 2, 'produce-bag/oranges': 2, 'produce-bag/grapefruit': 2,
    'produce-bag/mint': 1, 'produce-bag/cranberries': 2, 'jar/olives': 3, 'jar/cherries': 3,
    'produce-bag/tomatoes': 1, 'produce-bag/basil': 1, 'produce-bag/garlic': 1, 'produce-bag/oregano': 1,
  },
  grocer: {
    'mixer-bottle/tonic': 2, 'mixer-bottle/soda-water': 2, 'mixer-bottle/ginger-beer': 2, 'mixer-bottle/cola': 2,
    'mixer-bottle/grapefruit-soda': 2, 'mixer-bottle/orange-juice': 2, 'mixer-bottle/cranberry-juice': 2,
    sugar: 1, coffee: 6, syrup: 3, 'mixer-bottle/vinegar': 1, ice: 2,
    flour: 2, yeast: 1, salt: 1, 'olive-oil': 3, cheese: 3,
  },
  'restaurant-supply': {
    'serving-vessel/rocks': 2, 'serving-vessel/highball': 2, 'serving-vessel/pint': 2, 'serving-vessel/collins': 2,
    'serving-vessel/coupe': 3, 'serving-vessel/wine': 3, 'serving-vessel/flute': 3,
    'serving-vessel/copper-mug': 3, 'serving-vessel/mug': 3,
    'serving-vessel/taster': 1, 'flight-board': 4,
    'toilet-paper': 0.01, '/trade/chandlery/thing/soap-bar': 3,
  },
};

describe('Market Street sells § 6d at § 6d prices, to the trade only', () => {
  it('⭐ one thing in the street is for anybody: the waterskin on the rail by the grocer’s door', () => {
    const skin = '/world/eternal-city/grocer/thing/waterskin';
    const rail = row('grocer/thing/waterskin-rail.yaml');
    expect(rail.class).toBe('/trade/shopkeeping/thing/Stock');
    expect(rail.data?.tradeOnly).toBeUndefined();
    expect(rail.data?.stockLines).toEqual([{ itemTemplatePath: skin, par: 2 }]);
    expect(rail.data?.prices).toEqual({ [skin]: 3 });
  });

  it('the trade counter kind is a trade-only Stock', () => {
    const kind = row('thing/kind/trade-counter.yaml');
    expect(kind.class).toBe('/trade/shopkeeping/thing/Stock');
    expect(kind.data?.tradeOnly).toBe(true);
  });

  for (const [shop, list] of Object.entries(PRICE_LIST)) {
    describe(shop, () => {
      const counter = row(`${shop}/thing/${shop}-counter.yaml`);

      it('is a trade counter that writes its refusal', () => {
        expect(counter.extends).toBe(KIND);
        expect(counter.data?.skin?.tradeOnly ?? '').toMatch(/TRADE ONLY/);
      });

      it('stocks every line of the list at its price, and nothing unpriced', () => {
        const stocked = (counter.data?.stockLines ?? []).map((l) => l.itemTemplatePath).sort();
        const expected = Object.keys(list).map((g) => pathOf(shop, g)).sort();
        expect(stocked).toEqual(expected);
        for (const [good, price] of Object.entries(list)) {
          expect(counter.data?.prices?.[pathOf(shop, good)], good).toBe(price);
        }
      });
    });
  }
});
