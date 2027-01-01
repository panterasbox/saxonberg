/**
 * ⭐ The kitchen takes dairy by CATEGORY (dairy D15). None of these
 * recipes names a dairy row: each asks for a TAG, and the dairy's
 * materials carry it — so butter fries what tallow fried, any milk mashes
 * and bakes, and any cheese toasts. These pins prove the match from the
 * shipped rows; the doneness band the custard's ten-kelvin window rides is
 * the kernel's and is tested there (`CraftingLogic.doneness.test.ts`).
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { documentFile } from '@saxonberg/server/pack-roots';
import { readRow } from './rows';

type RecipeDoc = {
  inputSlots: Array<{ category: string; kind?: string }>;
  requiresHeatK?: number;
  maxHeatK?: number;
  outputMaterial?: string;
};

function recipe(root: string, id: string): RecipeDoc {
  return YAML.parse(readFileSync(documentFile(`${root}/recipes/${id}`), 'utf8')) as RecipeDoc;
}

function tagsOf(path: string): string[] {
  return ((readRow(path).data.tags as string[] | undefined) ?? []).map(String);
}

const MILKS = [
  '/trade/ranching/idea/material/food/milk',
  '/trade/ranching/idea/material/food/ewe-milk',
  '/trade/ranching/idea/material/food/goat-milk',
];
const BUTTER = '/trade/dairying/idea/material/butter';
const CHEESES = [
  '/trade/dairying/idea/material/soft-cheese',
  '/trade/dairying/idea/material/hard-cheese',
];

describe('the kitchen takes dairy by category', () => {
  it('butter is a FAT — every `category: fat` recipe fries in it', () => {
    expect(tagsOf(BUTTER)).toContain('fat');
    const fried = recipe('/goods/cuisine', 'hearth/pan-fried-roots');
    expect(fried.inputSlots.map((s) => s.category)).toContain('fat');
  });

  it('every milk answers `category: milk`', () => {
    for (const m of MILKS) expect(tagsOf(m)).toContain('milk');
    for (const id of ['creamed-mash', 'baked-custard']) {
      expect(recipe('/goods/cuisine', `hearth/${id}`).inputSlots.map((s) => s.category)).toContain('milk');
    }
    expect(recipe('/trade/baking', 'milk-dough').inputSlots.map((s) => s.category)).toContain('milk');
  });

  it('every cheese answers `category: cheese` — toasted cheese takes a wedge of either', () => {
    for (const c of CHEESES) expect(tagsOf(c)).toContain('cheese');
    expect(recipe('/goods/cuisine', 'hearth/toasted-cheese').inputSlots.map((s) => s.category)).toContain('cheese');
  });

  it('⭐ the custard wants a range damped right down (375 K), and with the vents open (500 K) it curdles', () => {
    const c = recipe('/goods/cuisine', 'hearth/baked-custard');
    expect(c.requiresHeatK).toBeLessThan(375);
    expect(c.maxHeatK).toBeGreaterThan(375);
    expect(c.maxHeatK).toBeLessThan(500);
  });

  it('a milk dough is the same dough — it bakes into the shipped loaf', () => {
    const milk = recipe('/trade/baking', 'milk-dough');
    const plain = recipe('/trade/baking', 'dough');
    expect(milk.outputMaterial).toBe(plain.outputMaterial);
  });

  it('every heated kitchen recipe bounds its heat (lint:doneness)', () => {
    for (const [root, id] of [
      ['/goods/cuisine', 'hearth/creamed-mash'],
      ['/goods/cuisine', 'hearth/toasted-cheese'],
      ['/goods/cuisine', 'hearth/baked-custard'],
    ] as const) {
      const r = recipe(root, id);
      if ((r.requiresHeatK ?? 0) > 0) expect(r.maxHeatK).toBeGreaterThan(r.requiresHeatK!);
    }
  });
});
