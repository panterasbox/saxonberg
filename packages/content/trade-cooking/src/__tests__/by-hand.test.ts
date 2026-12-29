/**
 * ⭐ Every dish in the recipe book can be worked out by hand (food-and-drink R14): put in the
 * pot what its row asks for, take it to the heat, and it is THAT dish. Read off
 * every shipped recipe and the shipped matter, so a new recipe that asks for the
 * same things says so here rather than at somebody's hearth.
 */
import '@saxonberg/server/test-bootstrap';
import { readdirSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { Recipe } from '@saxonberg/server/mud/lib/craft/Recipe';
import type { BuildContribution } from '@saxonberg/server/mud/lib/craft/ManualBuild';

const CONTENT = fileURLToPath(new URL('../../../', import.meta.url));
type Doc = Record<string, unknown>;

function yamls(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.yaml'));
}
const packs = readdirSync(CONTENT).filter((p) => existsSync(join(CONTENT, p, 'pack.yaml')));
const read = (file: string): Doc => (YAML.parse(readFileSync(file, 'utf8')) ?? {}) as Doc;

const recipes = packs.flatMap((pack) => {
  const dir = join(CONTENT, pack, 'content/recipes');
  return yamls(dir).map((f) => Recipe.fromData(read(join(dir, f)), `/${pack}/recipes/${f.replace(/\.yaml$/, '')}`));
});
/** Every shipped material's tags, food first, as its own row states them. */
const matter = packs.flatMap((pack) =>
  yamls(join(CONTENT, pack, 'content'))
    .filter((f) => f.includes('idea/material/'))
    .map((f) => (read(join(CONTENT, pack, 'content', f)).data ?? {}) as { tags?: string[]; density?: number }),
).filter((m) => m.tags !== undefined)
  .sort((a, b) => Number(b.tags!.includes('food')) - Number(a.tags!.includes('food')));

/** What a cook puts in for one slot, exactly as much as the row asks. */
function put(recipe: Recipe): BuildContribution[] {
  return recipe.getInputSlots().filter((s) => !s.isOptional()).map((s) => {
    const makes = s.category.startsWith('recipe:') ? [s.category.slice('recipe:'.length)] : [];
    const m = matter.find((x) => x.tags!.includes(s.category));
    if (makes.length === 0) expect(m, `${recipe.getRecipeId()}: nothing shipped is '${s.category}'`).toBeDefined();
    return {
      kind: s.isItem() ? 'item' : 'bulk',
      tags: makes.length > 0 ? [] : [...m!.tags!],
      madeBy: makes,
      gradeBand: 'fair',
      measureL: s.measureL ?? 0,
      ...(s.isItem() ? { count: s.count ?? 1, massKg: s.massKg ?? 0.1 } : {}),
    } as BuildContribution;
  });
}

/** Of everything shipped, what this build comes to: the hottest that fits, as a hand build is matched. */
function comesTo(recipe: Recipe): string[] {
  // What a dish of two stretches simmers in goes in for the second, after the first has had its heat.
  const stages = recipe.getStages();
  const later = stages.length > 1 ? stages.at(-1)!.medium : '';
  const wet = (c: BuildContribution): boolean => later !== '' && c.tags!.includes(later);
  const build = put(recipe).sort((a, b) => Number(wet(a)) - Number(wet(b)));
  const dry = build.filter((c) => !wet(c)).length;
  const heats = stages.map((s, i) => ({ heatK: s.requiresHeatK, after: i < stages.length - 1 ? dry : build.length }));
  // A broth boils as the water it was made with.
  const holds = (c: BuildContribution, medium: string): boolean =>
    c.tags!.includes(medium) || (c.madeBy ?? []).some((by) => recipes.find((r) => r.getRecipeId() === by)?.getMedium() === medium);
  const carried = (medium: string, after: number): number | undefined =>
    build.slice(0, after).some((c) => holds(c, medium)) ? (medium === 'water' ? 373 : 0) : undefined;
  const fits = recipes.filter((r) =>
    r.getOutputApplication() !== 'tangible' || r.getOutputMaterial() !== '' || r === recipe)
    .filter((r) => r.workedBy(heats, build.length, carried) !== null && r.fit(build, new Map(), { tolerance: 0.12, minScale: 0.5 }) !== null);
  const peak = Math.max(...fits.map((r) => r.getPeakHeatK()));
  return fits.filter((r) => r.getPeakHeatK() === peak).map((r) => r.getRecipeId());
}

describe('the recipe book, by hand', () => {
  it.each([
    'tomato-sauce', 'pizza', 'toasted-cheese', 'onion-soup', 'cooked-rice', 'curry-powder', 'chicken-curry',
    'salted-cabbage', 'kimchi', 'sponge-layer', 'birthday-cake', 'lentil-stew', 'shared-platter',
    'hardtack', 'salt-cure', 'salt-beef-and-hardtack',
    'white-pizza', 'apple-pie', 'honey-cake', 'oat-cookies', 'fried-eggs', 'omelette', 'oat-porridge',
    'potato-dumplings', 'clear-broth', 'noodles', 'noodle-soup', 'ham', 'ham-sandwich', 'tomato-salad',
    'braised-pork-shoulder', 'roast-loin', 'fried-potatoes', 'grilled-skewers', 'stir-fried-cabbage',
    'raw-fish-on-rice', 'smoked-fish', 'berry-jam', 'pickled-cucumbers', 'sauerkraut', 'cocoa', 'baked-custard',
    'sausage', 'dog-loaf', 'sweet-cream', 'flatbread', 'hearty-stew',
  ])('%s is what its own ingredients come to', (id) => {
    expect(comesTo(recipes.find((r) => r.getRecipeId() === id)!)).toEqual([id]);
  });
});

describe('a dish as a sentence\'s subject', () => {
  it('fried potatoes take and a pizza takes: the verb follows the dish', () => {
    const several = recipes.filter((r) => r.isSeveral()).map((r) => r.getRecipeId());
    expect(several).toEqual(expect.arrayContaining(['fried-potatoes', 'fried-eggs', 'pickled-cucumbers', 'noodle-soup']));
    for (const one of ['pizza', 'hearty-stew', 'kimchi', 'lentil-stew', 'cooked-rice', 'berry-jam']) expect(several).not.toContain(one);
  });
});
