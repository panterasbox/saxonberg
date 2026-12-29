/**
 * What is in a vessel says how it stands (food-and-drink, drive step 7, and
 * § The screen): burnt, for a burnt dish tasted *burnt* and looked only *poor*,
 * because the doneness line is a piece's and a dish is a pool; and hot or cold, in
 * the two lines the owner approved, of a pool and of a piece alike.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Receptacle from '../../../platform/thing/Receptacle';
import SolidFood from '../../../platform/idea/material/SolidFood';
import LiquidFood from '../../../platform/idea/material/LiquidFood';
import Provision from '../../../platform/thing/Provision';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import { Recipe } from '../../craft/Recipe';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { buildAllModalities } from '../../perception/modalities/__tests__/test-helpers';
import { Quantity } from '../../quantity';
import { Mml } from '../../../api/mml';
import type { Stuff } from '../../stuff/Stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';

const LINE = 'What is in it is burnt through, black and bitter.';

function bowlOf(payload: Record<string, unknown>): { look: () => string } {
  const path = `/stuff/idea/material/_test/custard-${Math.random().toString(36).slice(2)}`;
  const custard = makeStuffAtPath(() => {
    const m = new SolidFood();
    m.setName('custard');
    m.setTastes([{ type: 'sweet', amount: 40 }]);
    m.setKinetics([
      { key: 'charring', order: 1, rate: [[480, 0], [900, 1000]], flavor: { after: 0.25, gains: [{ taste: 'burnt', amount: 45 }] } },
    ] as never);
    return m;
  }, path);
  const bowl = makeStuff(() => {
    const b = new Receptacle();
    b.setInteriorCapacity(Quantity.of(0.5, 'L'));
    return b;
  });
  bowl.setBulkMaterial('interior', custard as never);
  bowl.setBulkAmount('interior', Quantity.of(0.4, 'L'));
  bowl.getBulk('interior').setPayload({ makeup: [{ materialPath: path, fraction: 1, ...(payload.changes ? { changes: payload.changes as never } : {}) }] });
  return { look: () => Mml.augment('A bowl.', bowl as unknown as Stuff, bowl as unknown as Stuff) };
}

describe('a burnt dish says so to the eye', () => {
  it('blackened by the working, or left on the fire', () => {
    expect(bowlOf({ changes: { charring: 1 } }).look()).toContain(LINE);
  });

  it('and one that was not burnt, or is only colored, says nothing of it', () => {
    expect(bowlOf({}).look()).not.toContain('burnt');
    expect(bowlOf({ changes: { charring: 0.2 } }).look()).not.toContain('burnt');
  });
});

const HOT = 'It is too hot to eat in a hurry.';
const COLD = 'It has gone cold.';

describe('⭐ hot and cold, in words', () => {
  const recipes = new Map<string, Recipe>();
  beforeEach(() => {
    recipes.clear();
    // Nothing cools while it is looked at.
    vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(Quantity.of(5000, 's'));
    buildAllModalities();
    const catalogue = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
    vi.spyOn(catalogue, 'getRecipe').mockImplementation((id: string) => recipes.get(id) ?? null);
    const row = (id: string, data: Record<string, unknown>): void => {
      recipes.set(id, Recipe.fromData({ inputSlots: [{ category: 'x', measureL: 1 }], outputTemplate: '/x', ...data }, `/x/recipes/${id}`));
    };
    row('stew', { outputApplication: 'edible', requiresHeatK: 373 });
    row('custard', { outputApplication: 'edible', requiresHeatK: 353, servedHot: false });
    row('coffee', { outputApplication: 'bulk', servedHot: true });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  let seq = 0;
  function look(make: () => SolidFood | LiquidFood, recipeId: string, kelvin: number, piece = false): string {
    const path = `/stuff/idea/material/_test/heat-${seq++}`;
    const food = makeStuffAtPath(make as () => SolidFood, path);
    food.setName('stew');
    if (piece) {
      const pie = makeStuff(() => new Provision());
      pie.setMaterial(food);
      pie.setMass(Quantity.of(0.5, 'kg'));
      if (recipeId) pie.setRecipe(recipeId);
      pie.setContentsTemperature(kelvin);
      return Mml.augment('A pie.', pie, pie);
    }
    const bowl = makeStuff(() => new Receptacle());
    bowl.setInteriorCapacity(Quantity.of(0.5, 'L'));
    bowl.setBulkMaterial('interior', food);
    bowl.setBulkAmount('interior', Quantity.of(0.4, 'L'));
    bowl.getBulk('interior').setPayload({ makeup: [{ materialPath: path, fraction: 1 }], ...(recipeId ? { recipeId } : {}) });
    bowl.setContentsTemperature(kelvin);
    return Mml.augment('A bowl.', bowl as unknown as Stuff, bowl as unknown as Stuff);
  }
  const solid = (): SolidFood => new SolidFood();

  it.each([false, true])('a stew off the fire, one left out, and nothing between (a piece: %s)', (piece) => {
    expect(look(solid, 'stew', 350, piece)).toContain(HOT);
    for (const kelvin of [344, 310, 293]) {
      const said = look(solid, 'stew', kelvin, piece);
      expect([said.includes(HOT), said.includes(COLD)], String(kelvin)).toEqual([false, false]);
    }
    expect(look(solid, 'stew', 278, piece)).toContain(COLD);
  });

  it('⛔ what is eaten cold has never gone cold, though it burns a tongue as well as anything', () => {
    for (const id of ['custard', '']) {
      expect(look(solid, id, 278), id).not.toContain(COLD);
      expect(look(solid, id, 278, true), id).not.toContain(COLD);
      expect(look(solid, id, 350), id).toContain(HOT);
    }
  });

  it('a hot drink is nobody’s to eat, and a cold coffee has gone cold', () => {
    expect(look(() => new LiquidFood(), 'coffee', 350)).not.toContain(HOT);
    expect(look(() => new LiquidFood(), 'coffee', 278)).toContain(COLD);
  });
});
