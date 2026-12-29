/**
 * What a board says a person could eat or drink off it: a menu's priced dishes,
 * a counter's food. A tariff of services, a work board and a flight are none.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Menu from '../../../platform/thing/Menu';
import Tariff from '../../../platform/thing/Tariff';
import Provision from '../../../platform/thing/Provision';
import Good from '../../stuff/Good';
import Stock from '../../retail/Stock';
import SolidFood from '../../../platform/idea/material/SolidFood';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import { Recipe } from '../../craft/Recipe';
import { BankingApi } from '../../../api/banking';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';

const recipe = (path: string, data: Record<string, unknown> = {}): Recipe =>
  Recipe.fromData({ inputSlots: [{ category: 'x', measureL: 1 }], outputTemplate: '/x', ...data }, path);

beforeEach(() => {
  installV1QuantityMarshallers();
  const known = new Map<string, Recipe>();
  known.set('/x/recipes/negroni', recipe('/x/recipes/negroni', { outputApplication: 'bulk' }));
  known.set('/x/recipes/stew', recipe('/x/recipes/stew', { outputApplication: 'edible', requiresHeatK: 373 }));
  known.set('/x/recipes/mash', recipe('/x/recipes/mash', { outputApplication: 'bulk' }));
  known.set('/x/recipes/flight', recipe('/x/recipes/flight', {
    inputSlots: undefined,
    toolCapabilities: ['tasting-board'],
    pours: ['a negroni', 'a small negroni'].map((called) => ({ recipe: '/x/recipes/negroni', measureL: 0.03, called })),
  }));
  const catalogue = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
  vi.spyOn(catalogue, 'getRecipeAt').mockImplementation((path: string) => known.get(path) ?? null);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('fare', () => {
  it('a menu’s priced lines, saying which is eaten; no work board’s and no flight', () => {
    const menu = makeStuff(() => new Menu());
    menu.setOfferedRecipes(['/x/recipes/negroni', '/x/recipes/stew', '/x/recipes/mash', '/x/recipes/flight', '/x/recipes/gone']);
    menu.prices = { negroni: 3, stew: 5, flight: 3 };
    const z = (n: number) => BankingApi.money(n).minor;
    expect(menu.fare()).toEqual([
      { kind: 'dish', recipeId: 'negroni', price: z(3), eaten: false },
      { kind: 'dish', recipeId: 'stew', price: z(5), eaten: true },
    ]);
  });

  it('a counter’s food, one of each line, and none of its hardware', () => {
    const counter = makeStuff(() => new Stock());
    counter.prices = { '/x/thing/loaf': 2, '/x/thing/rope': 4 };
    const bread = makeStuffAtPath(() => new SolidFood(), '/x/idea/material/bread');
    const put = <T extends Provision | Good>(make: () => T, path: string): T => {
      const thing = makeStuff(make);
      stampTemplatePathForTest(thing, path);
      ContainmentApi.move(thing as never, counter as never);
      return thing;
    };
    const loaves = [0, 1].map(() => put(() => new Provision(), '/x/thing/loaf'));
    for (const l of loaves) l.setMaterial(bread);
    put(() => new Provision(), '/x/thing/unpriced').setMaterial(bread);
    put(() => new Good(), '/x/thing/rope');
    expect(counter.fare()).toEqual([{ kind: 'good', good: loaves[0], price: BankingApi.money(2).minor }]);
  });

  it('a tariff sells nothing to eat', () => {
    expect(makeStuff(() => new Tariff()).fare()).toEqual([]);
  });
});
