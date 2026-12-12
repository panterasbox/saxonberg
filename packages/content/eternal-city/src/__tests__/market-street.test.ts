/**
 * ⭐ **Market Street supplies the bar** (alpha-places W5): every category on
 * Dave's Bar's par sheet has exactly ONE Market Street line that answers it
 * — no gap the runner cannot fill, and no category two shops both claim.
 *
 * Read from the shipped rows, through the par sheet's own rule
 * (`CategoryMeasure`): a litre or kilo line is answered by a good whose
 * INTERIOR material carries the category tag; a count line by a good that
 * names the category (`category:`) or whose own material carries it — or
 * by what it holds (a bag of limes answers `lime` with the limes inside).
 * A row's `extends:` chain is merged, child over parent, as the installer
 * merges it.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';

type Row = { class?: string; extends?: string; abstract?: boolean; data?: Record<string, unknown> };

const CONTENT = fileURLToPath(new URL('../../../', import.meta.url));
const PACKS = readdirSync(CONTENT).filter((p) => existsSync(join(CONTENT, p, 'pack.yaml')));
const MS = '/world/eternal-city/market-street';
const COUNTERS = ['greengrocer', 'grocer', 'wine-merchant', 'restaurant-supply'].map(
  (s) => `${MS}/thing/${s}-counter`,
);

function rowAt(path: string): Row {
  for (const pack of PACKS) {
    const file = join(CONTENT, pack, 'content', `${path}.yaml`);
    if (existsSync(file)) return (parseYaml(readFileSync(file, 'utf8')) ?? {}) as Row;
  }
  throw new Error(`no pack ships a row at ${path}`);
}

/** The row's data with its `extends:` chain merged, child over parent. */
function dataOf(path: string): Record<string, unknown> {
  const row = rowAt(path);
  const parent = row.extends ? dataOf(row.extends) : {};
  return { ...parent, ...(row.data ?? {}) };
}

function tagsOf(materialPath: unknown): string[] {
  if (typeof materialPath !== 'string' || materialPath === '') return [];
  const tags = dataOf(materialPath).tags;
  return Array.isArray(tags) ? (tags as string[]) : [];
}

/** Does the good at `path` answer `category` in `unit` (the par sheet's rule)? */
function answers(path: string, category: string, unit: string): boolean {
  const data = dataOf(path);
  if (unit !== 'count') return tagsOf(data.interiorMaterial).includes(category);
  if (data.category === category || tagsOf(data._materialPath).includes(category)) return true;
  const props = Array.isArray(data.props) ? (data.props as Array<{ template?: string } | string>) : [];
  return props.some((p) => {
    const inner = typeof p === 'string' ? p : p.template;
    return typeof inner === 'string' && answers(inner, category, unit);
  });
}

type ParLine = { category: string; unit: string };
type StockLine = { itemTemplatePath: string; par: number; from?: unknown };

const parLines = (dataOf('/world/lounge/idea/business').parLines as ParLine[]) ?? [];
const counterLines = COUNTERS.map((c) => ({ counter: c, data: dataOf(c) }));
const lines: Array<{ counter: string; item: string }> = counterLines.flatMap(({ counter, data }) =>
  (data.stockLines as StockLine[]).map((l) => ({ counter, item: l.itemTemplatePath })),
);

describe("Market Street's four shops supply Dave's Bar (alpha-places W5)", () => {
  it('the bar still has its par sheet (37 supplied categories, nine glasses)', () => {
    expect(parLines.length).toBe(46);
  });

  it.each(parLines.map((l) => [l.category, l.unit] as const))(
    "⭐ the bar's %s (%s) is answered by exactly one Market Street line",
    (category, unit) => {
      const answering = lines.filter((l) => answers(l.item, category, unit));
      expect(answering.map((l) => l.item)).toHaveLength(1);
    },
  );

  it('every line is an import (no `from:`), priced on its own counter in whole zorkmids', () => {
    for (const { data } of counterLines) {
      const prices = data.prices as Record<string, number>;
      for (const line of data.stockLines as StockLine[]) {
        expect(line.from, line.itemTemplatePath).toBeUndefined();
        expect(line.par, line.itemTemplatePath).toBeGreaterThan(0);
        const price = prices[line.itemTemplatePath];
        expect(Number.isInteger(price) && price! > 0, `${line.itemTemplatePath} costs ${price}`).toBe(true);
      }
      expect(Object.keys(prices).sort()).toEqual((data.stockLines as StockLine[]).map((l) => l.itemTemplatePath).sort());
    }
  });

  it('every shop counter is trade-only and self-service, and its house operates it', () => {
    for (const { counter, data } of counterLines) {
      expect(data.tradeOnly, counter).toBe(true);
      expect(rowAt(`${MS}/thing/trade-counter`).class).toBe('/trade/shopkeeping/thing/Stock');
      const house = dataOf(data.businessPath as string);
      expect(house.operatingLocations as string[]).toContain(counter);
      expect(house.positions ?? [], `${counter}: no clerk seat (eternal-city-slate § 6j)`).toEqual([]);
    }
  });

  it("the prices are eternal-city-slate § 6d's", () => {
    const priceOf = (shop: string, leaf: string): number => {
      const prices = dataOf(`${MS}/thing/${shop}-counter`).prices as Record<string, number>;
      const key = Object.keys(prices).find((k) => k.endsWith(`/${leaf}`));
      return prices[key ?? '']!;
    };
    expect(priceOf('wine-merchant', 'gin')).toBe(10);
    expect(priceOf('wine-merchant', 'orange-liqueur')).toBe(14);
    expect(priceOf('wine-merchant', 'dry-vermouth')).toBe(7);
    expect(priceOf('wine-merchant', 'bitters')).toBe(8);
    expect(priceOf('wine-merchant', 'red-wine')).toBe(5);
    expect(priceOf('wine-merchant', 'ale')).toBe(30);
    expect(priceOf('greengrocer', 'limes')).toBe(2);
    expect(priceOf('greengrocer', 'mint')).toBe(1);
    expect(priceOf('greengrocer', 'olives')).toBe(3);
    expect(priceOf('grocer', 'tonic')).toBe(2);
    expect(priceOf('grocer', 'sugar')).toBe(1);
    expect(priceOf('grocer', 'coffee')).toBe(6);
    expect(priceOf('grocer', 'syrup')).toBe(3);
    expect(priceOf('grocer', 'vinegar')).toBe(1);
    expect(priceOf('restaurant-supply', 'tumbler')).toBe(2);
    expect(priceOf('restaurant-supply', 'coupe')).toBe(3);
  });
});
