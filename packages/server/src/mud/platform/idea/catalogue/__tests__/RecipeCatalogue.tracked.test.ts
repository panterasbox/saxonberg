/**
 * ⭐ The recipes by the tool they are worked with and by what they take
 * (sweep-2 K11) — tracked by the catalogue's own load, so the quern, the froe,
 * a carving, a cure and a build off the bench each read the few recipes that
 * could answer. Recounted against the catalogue after every load.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CraftingApi } from '../../../../api/crafting';
import { DocumentApi } from '../../../../api/document';
import { StuffApi } from '../../../../api/stuff';
import { recountTracked } from '../../../../api/__tests__/tracked-recount';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import Good from '../../../thing/Good';
import Material from '../../../../lib/material/Material';
import RecipeCatalogue from '../RecipeCatalogue';

const PATH = '/platform/idea/catalogue/RecipeCatalogue';
let rows: Array<{ path: string; data: Record<string, unknown> }>;
let catalogue: RecipeCatalogue;

const recipe = (id: string, tool: string, takes: string[]): { path: string; data: Record<string, unknown> } => ({
  path: `/test/recipes/${id}`,
  data: {
    name: id,
    keywords: [id],
    toolCapabilities: [tool],
    inputSlots: takes.map((category) => ({ category, kind: 'item', count: 1 })),
    outputTemplate: `/test/thing/${id}`,
    outputApplication: 'tangible',
  },
});
/** A piece of something, with these tags. */
function thingOf(...tags: string[]): Good {
  const good = makeStuff(() => new Good());
  good.setMaterial(makeStuffAtPath(() => {
    const m = new Material();
    m.setTags(tags);
    return m;
  }, `/test/material/${tags.join('-')}`));
  return good;
}
const ids = (list: readonly { getRecipeId(): string }[]): string[] => list.map((r) => r.getRecipeId());

async function recount(): Promise<void> {
  for (const decl of [RecipeCatalogue.BY_CAPABILITY, RecipeCatalogue.BY_INPUT]) {
    const a = await recountTracked(RecipeCatalogue, decl);
    expect({ name: a.name, missing: a.missing, extra: a.extra }).toEqual({ name: a.name, missing: [], extra: 0 });
  }
}

beforeEach(async () => {
  StuffApi.clearAll();
  rows = [
    recipe('zest', 'millstone', ['peel']),
    recipe('bone-meal', 'millstone', ['bone']),
    recipe('shingle', 'riving', ['wood']),
    recipe('spoon', 'cutting', ['wood']),
    recipe('stew', 'pot', ['meat', 'root']),
  ];
  vi.spyOn(DocumentApi, 'listOfKind').mockImplementation(async () =>
    rows.map((r) => ({ getPath: () => r.path, getKind: () => 'recipe', getData: () => r.data })) as never,
  );
  catalogue = makeStuffAtPath(() => new RecipeCatalogue(), PATH);
  await catalogue.warm();
  await recount(); // warm: what follows is tracked, not found
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the recipes by what they ask for', () => {
  it('⭐ by the tool, and by what they take, in the catalogue\'s order', () => {
    expect(ids(catalogue.recipesWorkedWith('millstone'))).toEqual(['zest', 'bone-meal']);
    expect(ids(catalogue.recipesTaking(['wood']))).toEqual(['shingle', 'spoon']);
    expect(ids(catalogue.recipesTaking(['root', 'meat', 'bone']))).toEqual(['bone-meal', 'stew']);
    expect(catalogue.recipesWorkedWith('anvil')).toEqual([]);
    expect(catalogue.recipesTaking([])).toEqual([]);
  });

  it('⭐ a recipe written, changed and struck is heard at the next load', async () => {
    rows.push(recipe('flour', 'millstone', ['grain']));
    await catalogue.forget(['/test/recipes/flour']);
    expect(ids(catalogue.recipesWorkedWith('millstone'))).toEqual(['zest', 'bone-meal', 'flour']);
    await recount();
    rows = rows.filter((r) => r.path !== '/test/recipes/zest');
    rows.find((r) => r.path === '/test/recipes/bone-meal')!.data.toolCapabilities = ['hammer'];
    await catalogue.forget([]);
    expect(ids(catalogue.recipesWorkedWith('millstone'))).toEqual(['flour']);
    expect(ids(catalogue.recipesTaking(['peel']))).toEqual([]);
    expect(ids(catalogue.recipesWorkedWith('hammer'))).toEqual(['bone-meal']);
    await recount();
  });

  it('⭐ a trade\'s recipes and a recipe\'s name follow the load too (sweep-2 D219)', async () => {
    rows.find((r) => r.path === '/test/recipes/stew')!.data.discipline = 'cooking';
    await catalogue.forget([]);
    expect(ids(catalogue.recipesOf('cooking'))).toEqual(['stew']);
    expect(catalogue.recipesOf('alchemy')).toEqual([]);
    const named = catalogue.recipeNamed('bone');
    expect(named.kind === 'one' && named.one.getRecipeId()).toBe('bone-meal');
    expect(catalogue.recipeNamed('anvil')).toEqual({ kind: 'none', offered: expect.arrayContaining(['spoon', 'stew']) });
    expect(catalogue.recipeNamed('bone', (r) => r.getRecipeId() === 'spoon').kind).toBe('none');
    rows = rows.filter((r) => r.path !== '/test/recipes/bone-meal');
    await catalogue.forget([]);
    expect(catalogue.recipeNamed('bone').kind).toBe('none');
  });

  it('⭐ a part that is one of several is asked for by each of them, and a made thing by its recipe', async () => {
    rows.push({
      path: '/test/recipes/pudding',
      data: {
        ...recipe('pudding', 'pot', []).data,
        inputSlots: [
          { slot: 'fat', oneOf: ['fat', 'suet'], kind: 'item', minGrade: '' },
          { slot: 'sauce', category: 'recipe:custard', minGrade: '', measureL: 0.1 },
          { slot: 'topping', category: 'nut', upTo: 3, kind: 'item', minGrade: '' },
        ],
      },
    });
    await catalogue.forget([]);
    for (const asked of ['fat', 'suet', 'recipe:custard', 'nut']) {
      expect(ids(catalogue.recipesTaking([asked]))).toEqual(['pudding']);
    }
    await recount();
  });

  it('the stones take what a recipe row says they take, and no other', async () => {
    expect((await CraftingApi.recipeTaking('millstone', thingOf('hard', 'bone')))?.recipeId).toBe('bone-meal');
    expect(await CraftingApi.recipeTaking('millstone', thingOf('wood'))).toBeNull();
  });
});
