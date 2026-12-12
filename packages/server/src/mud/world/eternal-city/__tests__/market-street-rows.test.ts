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

const THING = '../../../../../../content/eternal-city/content/world/eternal-city/thing/';
const ROOT = '/world/eternal-city/thing/';
const KIND = `${ROOT}kind/trade-counter`;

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
  return YAML.parse(readFileSync(fileURLToPath(new URL(THING + rel, import.meta.url)), 'utf-8')) as Row;
}

/** § 6d, one entry per good, in whole zorkmids. */
const PRICE_LIST: Record<string, Record<string, number>> = {
  merchant: {
    gin: 10, vodka: 10, whiskey: 10, 'light-rum': 10, 'dark-rum': 10, tequila: 10,
    'premium-gin': 18, 'premium-vodka': 18, 'premium-whiskey': 18, 'premium-rum': 18, 'premium-tequila': 18,
    'orange-liqueur': 14, 'bitter-liqueur': 14, aperitivo: 14,
    'dry-vermouth': 7, 'sweet-vermouth': 7, bitters: 8,
    'red-wine': 5, 'white-wine': 5, 'sparkling-wine': 5,
    'premium-red-wine': 8, 'premium-white-wine': 8,
    'ale-keg': 30, 'lager-keg': 30,
  },
  greengrocer: {
    limes: 2, lemons: 2, oranges: 2, grapefruit: 2, mint: 1, cranberries: 2, olives: 3, cherries: 3,
  },
  grocer: {
    tonic: 2, 'soda-water': 2, 'ginger-beer': 2, cola: 2, 'grapefruit-soda': 2,
    'orange-juice': 2, 'cranberry-juice': 2, sugar: 1, coffee: 6, syrup: 3, vinegar: 1, ice: 2,
  },
  'restaurant-supply': {
    rocks: 2, highball: 2, pint: 2, collins: 2, coupe: 3, wine: 3, flute: 3, 'copper-mug': 3, mug: 3,
  },
};

describe('Market Street sells § 6d at § 6d prices, to the trade only', () => {
  it('the trade counter kind is a trade-only Stock', () => {
    const kind = row('kind/trade-counter.yaml');
    expect(kind.class).toBe('/trade/shopkeeping/thing/Stock');
    expect(kind.data?.tradeOnly).toBe(true);
  });

  for (const [shop, list] of Object.entries(PRICE_LIST)) {
    describe(shop, () => {
      const counter = row(`${shop}-counter.yaml`);

      it('is a trade counter that writes its refusal', () => {
        expect(counter.extends).toBe(KIND);
        expect(counter.data?.skin?.tradeOnly ?? '').toMatch(/TRADE ONLY/);
      });

      it('stocks every line of the list at its price, and nothing unpriced', () => {
        const stocked = (counter.data?.stockLines ?? []).map((l) => l.itemTemplatePath).sort();
        const expected = Object.keys(list).map((g) => `${ROOT}${shop}/${g}`).sort();
        expect(stocked).toEqual(expected);
        for (const [good, price] of Object.entries(list)) {
          expect(counter.data?.prices?.[`${ROOT}${shop}/${good}`], good).toBe(price);
        }
      });
    });
  }
});
