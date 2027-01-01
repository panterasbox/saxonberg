/**
 * ⭐ Every rubber input is obtainable with nothing granted (rubber build,
 * AC 1) — read off the shipped rows: the caprock band wins sulfur between
 * the coal and the salt, and the dandelion chain's rows name each other
 * all the way to a lump of raw rubber.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { rowFile, documentFile } from '@saxonberg/server/pack-roots';

const row = (address: string): Record<string, unknown> =>
  parse(readFileSync(rowFile(address), 'utf8')) as Record<string, unknown>;
const data = (address: string): Record<string, unknown> =>
  row(address).data as Record<string, unknown>;

describe('sulfur is caprock', () => {
  const bands = (data('/world/terminus/hills/rejection/idea/deposit/quarry-hill')
    .stratigraphy as Array<{ toZ: number; host: string; wins?: string }>);

  it('a dig past the coal and before the salt wins a nodule of sulfur', () => {
    const at = (z: number) => bands.find((b) => z >= b.toZ)!;
    expect(at(-9.5).wins).toBe('/trade/quarrying/thing/coal');
    expect(at(-10.5).host).toBe('/nature/idea/material/mineral/sulfur');
    expect(at(-10.5).wins).toBe('/trade/quarrying/thing/sulfur');
    expect(at(-11.5).host).toBe('/nature/idea/material/mineral/halite');
  });

  it('the won nodule is sulfur, and light enough to weigh a cure by count', () => {
    const nodule = data('/trade/quarrying/thing/sulfur');
    expect(nodule._materialPath).toBe('/nature/idea/material/mineral/sulfur');
    expect(Number(nodule.mass)).toBeLessThan(0.1);
    const sulfur = data('/nature/idea/material/mineral/sulfur');
    expect(sulfur.tags).toContain('sulfur');
  });
});

describe('rubber from a field', () => {
  it('seed → plant → root → (wet-milled) latex → the pan: every row names the next', () => {
    const seed = data('/trade/farming/thing/seed/kok-saghyz');
    const plant = data(String(seed.growsIntoPath));
    const crop = data(String(plant.harvestTemplatePath));
    const root = data(String(crop._materialPath));
    expect(root.tags).toContain('rubber-root');
    // ⭐ Edible, and that is what makes a grown, marked root STOCK to a
    // craft (CraftingLogic.isItemCandidate) — the drive found it refused.
    const rootRow = row(String(crop._materialPath)) as { extends?: string };
    // Its KIND's class composes Edibility (material decomposition: the class is the fact).
    expect(row(String(rootRow.extends)).class).toMatch(/^\/platform\/idea\/material\/(Food|SolidFood|Syrup|LiquidFood|Spirit|Flesh|Muscle|Fat|EdibleHerb|EdibleSalt|Water)$/);

    const recipe = parse(readFileSync(documentFile('/trade/rubber/recipes/dandelion-latex'), 'utf8')) as Record<string, unknown>;
    const cats = (recipe.inputSlots as Array<{ category: string }>).map((sl) => sl.category);
    expect(cats).toEqual(['rubber-root', 'water']);
    expect(recipe.toolCapabilities).toEqual(['millstone']);
    // No ladder placement: rubber has no knowledge gate.
    expect(recipe.difficulty).toBeUndefined();
    expect(recipe.discipline).toBeUndefined();
    // ⭐ It runs off as the Hevea's latex, so it SETS in the same pan.
    expect(recipe.outputMaterial).toBe('/nature/idea/material/organic/latex');
    const latex = data('/nature/idea/material/organic/latex');
    expect(latex.drainSetting).toBeTruthy();
  });

  it('the seed is on the general store\'s counter, priced', () => {
    const counter = data('/world/terminus/city/general-store/counter');
    const lines = counter.stockLines as Array<{ itemTemplatePath: string }>;
    expect(lines.some((l) => l.itemTemplatePath === '/trade/farming/thing/seed/kok-saghyz')).toBe(true);
  });
});
