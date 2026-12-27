/**
 * Recipe schema round-trip — the crafting-branches growth acceptance:
 * old (bar-shape) rows hydrate to byte-identical field values with every
 * new field at its default; new-shape rows (item slots, heat gate,
 * output-application kinds, ladder placement) parse; the slot-kind
 * discriminator behaves.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Recipe } from '../Recipe';
import { ContentError } from '../../errors';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import Extra from '../../../platform/agent/Extra';
import Cast from '../../../platform/agent/Cast';

let store: Record<string, Record<string, unknown>[]>;
let catalogue: RecipeCatalogue;

/** The bar's martini row, exactly as it has always been stored. */
const OLD_ROW = {
  recipeId: 'martini',
  name: 'Gin Martini',
  keywords: ['martini'],
  inputSlots: [
    { slot: 'base', category: 'gin', minGrade: 'fair', measureL: 0.06 },
    { slot: 'mod', category: 'vermouth', minGrade: 'fair', measureL: 0.01 },
  ],
  toolCapabilities: ['mixing-glass'],
  outputTemplate: '/trade/hospitality/thing/serving-vessel/coupe',
  outputMaterial: '/stuff/idea/material/cocktail/martini',
  baseGradeBand: '',
};

/** A smithing row exercising every new field. */
const KNIFE_ROW = {
  recipeId: 'belt-knife',
  name: 'Belt Knife',
  keywords: ['knife', 'belt-knife'],
  inputSlots: [
    { slot: 'stock', category: 'ferrous', minGrade: 'fair', kind: 'item', count: 1 },
  ],
  toolCapabilities: ['striking', 'anvil'],
  outputTemplate: '/stuff/thing/arms/belt-knife',
  outputMaterial: '',
  baseGradeBand: '',
  requiresHeatK: 1300,
  outputApplication: 'tangible',
  difficulty: 'standard',
  discipline: 'smithing',
  // The residue output (fermentation P11) — the newest additive field.
  outputResidue: { template: '/stuff/thing/items/slag', count: 1 },
};

/** A cooking row exercising the edible output shape. */
const STEW_ROW = {
  recipeId: 'hearty-stew',
  name: 'Hearty Stew',
  keywords: ['stew'],
  inputSlots: [
    { slot: 'veg', category: 'vegetable', minGrade: 'fair', kind: 'item', count: 2 },
    { slot: 'meat', category: 'meat', minGrade: 'fair', kind: 'item', count: 1 },
  ],
  toolCapabilities: ['pot'],
  outputTemplate: '/obj/food/plated-dish',
  // The derived-blend authoring shape: no substance row; prose on the
  // recipe.
  outputMaterial: '',
  outputAppearance: 'a thick brown stew, roots and meat in a dark gravy',
  baseGradeBand: '',
  requiresHeatK: 373,
  outputApplication: 'edible',
  outputPortionL: 0.4,
  difficulty: 'standard',
  discipline: 'cooking',
};

/** A recipe is a `documents` row of kind `recipe`; the legacy row is its `data`. */
const asDocument = (data: Record<string, unknown>) => ({
  path: `/generic-objects/recipes/${String(data.recipeId)}`,
  owner: '/generic-objects',
  kind: 'recipe',
  data,
});

beforeEach(async () => {
  store = { documents: [OLD_ROW, KNIFE_ROW, STEW_ROW].map(asDocument) };
  StuffApi.clearAll();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) =>
      (store[col] ?? []).filter((d) =>
        Object.entries(query).every(([k, v]) => (d as never)[k] === v),
      ) as never,
  );
  catalogue = makeStuffAtPath(
    () => new RecipeCatalogue(),
    '/platform/idea/catalogue/RecipeCatalogue',
  );
  await catalogue.warm();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Recipe schema round-trip', () => {
  it('hydrates an old bar row to identical values, defaults on every new field', () => {
    const r = catalogue.getRecipe('martini')!;
    expect(r).not.toBeNull();
    expect(r.getRecipeId()).toBe('martini');
    expect(r.getName()).toBe('Gin Martini');
    expect(r.getKeywords()).toEqual(['martini']);
    expect(r.getInputSlots().map((slot) => slot.toData())).toEqual(OLD_ROW.inputSlots);
    expect(r.getToolCapabilities()).toEqual(['mixing-glass']);
    expect(r.getOutputTemplate()).toBe('/trade/hospitality/thing/serving-vessel/coupe');
    expect(r.getOutputMaterial()).toBe('/stuff/idea/material/cocktail/martini');
    expect(r.getBaseGrade()).toBeNull();
    // New fields default: no heat gate, bulk application, no ladder row.
    expect(r.getRequiresHeatK()).toBe(0);
    expect(r.getOutputApplication()).toBe('bulk');
    expect(r.getOutputPortionL()).toBe(0);
    expect(r.getMassYield()).toBe(0); // unauthored ⇒ mint at template mass
    expect(r.getDifficulty()).toBe('');
    expect(r.getDiscipline()).toBe('');
    expect(r.getOutputResidue()).toBeNull();
    for (const slot of r.getInputSlots()) {
      expect(slot.isItem()).toBe(false);
    }
  });

  it('hydrates a tangible (smithing) row: item slots, heat gate, ladder', () => {
    const r = catalogue.getRecipe('belt-knife')!;
    expect(r).not.toBeNull();
    expect(r.getRequiresHeatK()).toBe(1300);
    expect(r.getOutputApplication()).toBe('tangible');
    expect(r.getDifficulty()).toBe('standard');
    expect(r.getDiscipline()).toBe('smithing');
    expect(r.getOutputResidue()).toEqual({
      template: '/stuff/thing/items/slag',
      count: 1,
    });
    const slots = r.getInputSlots();
    expect(slots).toHaveLength(1);
    expect(slots[0]!.isItem()).toBe(true);
    expect(slots[0]!.count).toBe(1);
    expect(slots[0]!.measureL).toBeUndefined();
  });

  it('hydrates an edible (cooking) row: portion + edible application', () => {
    const r = catalogue.getRecipe('hearty-stew')!;
    expect(r).not.toBeNull();
    expect(r.getOutputApplication()).toBe('edible');
    expect(r.getOutputPortionL()).toBeCloseTo(0.4, 9);
    expect(r.getOutputMaterial()).toBe(''); // derived — no substance row
    expect(r.getOutputAppearance()).toMatch(/thick brown stew/);
    expect(r.getRequiresHeatK()).toBe(373);
    const slots = r.getInputSlots();
    expect(slots.every((s) => s.isItem())).toBe(true);
  });

  it('maps an unknown stored outputApplication word to bulk (fail-safe)', () => {
    const r = new Recipe();
    r.outputApplication = 'garbage';
    expect(r.getOutputApplication()).toBe('bulk');
  });

  it('carries the document path, and toData round-trips fromData', () => {
    const r = catalogue.getRecipe('belt-knife')!;
    expect(r.path).toBe('/generic-objects/recipes/belt-knife');
    expect(Recipe.fromData(r.toData(), r.path).toData()).toEqual(r.toData());
  });

  it('refuses what the retired seeder refused: empty inputSlots, missing outputTemplate', () => {
    expect(() => Recipe.fromData({ recipeId: 'x', inputSlots: [], outputTemplate: '/t' }, '/test/recipes/x')).toThrow(/inputSlots/);
    expect(() => Recipe.fromData({ recipeId: 'x', inputSlots: [{}] }, '/test/recipes/x')).toThrow(/outputTemplate/);
  });

  it('⭐ refuses a band that is not a band as a CONTENT error, naming the row and field (failure-model D6)', () => {
    const base = { inputSlots: [{ slot: 'x', category: 'gin', minGrade: 'poor' }], outputTemplate: '/t' };
    expect(() => Recipe.fromData({ ...base, baseGradeBand: 'shoddy' }, '/test/recipes/bad')).toThrow(ContentError);
    try {
      Recipe.fromData({ inputSlots: [{ slot: 'x', category: 'gin', minGrade: 'legendary' }], outputTemplate: '/t' }, '/test/recipes/bad');
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ContentError);
      expect((err as ContentError).row).toBe('/test/recipes/bad');
      expect((err as ContentError).field).toBe('inputSlots[0].minGrade');
      expect((err as ContentError).what).toBe('the bad recipe');
    }
    expect(() => Recipe.fromData({ ...base, baseGradeBand: 'fine' }, '/test/recipes/good')).not.toThrow();
  });

  it('refuses a key it does not know, and an amount in the other shape, naming the field', () => {
    const base = { inputSlots: [{ slot: 's', category: 'barley', minGrade: 'poor', kind: 'item', count: 1 }], outputTemplate: '/t' };
    const at = (data: Record<string, unknown>): string | null => {
      try {
        Recipe.fromData(data, '/test/recipes/steep');
        return null;
      } catch (err) {
        expect(err).toBeInstanceOf(ContentError);
        return (err as ContentError).field;
      }
    };
    const slot = (over: Record<string, unknown>) => ({ ...base, inputSlots: [{ slot: 's', category: 'barley', minGrade: 'poor', ...over }] });
    expect(at(base)).toBeNull();
    expect(at({ ...base, outputMaterail: '/m' })).toBe('outputMaterail');
    expect(at(slot({ kind: 'item', cuont: 1 }))).toBe('inputSlots[0].cuont');
    expect(at(slot({ kind: 'glob' }))).toBe('inputSlots[0].kind');
    // The barley that shipped: counted, and never said to be a thing you count.
    expect(at(slot({ count: 1 }))).toBe('inputSlots[0].count');
    expect(at(slot({ kind: 'item', measureL: 2 }))).toBe('inputSlots[0].measureL');
  });

  describe('what a recipe can say (food-and-drink D20–D26)', () => {
    const base = {
      inputSlots: [{ slot: 'dough', category: 'dough', minGrade: 'poor', kind: 'item', count: 1 }],
      outputTemplate: '/t',
    };
    const read = (data: Record<string, unknown>): Recipe => Recipe.fromData({ ...base, ...data }, '/test/recipes/pizza');
    const fails = (data: Record<string, unknown>): string => {
      try {
        read(data);
      } catch (err) {
        expect(err).toBeInstanceOf(ContentError);
        return (err as ContentError).field ?? 'the row';
      }
      return 'accepted';
    };
    const slot = (over: Record<string, unknown>): Record<string, unknown> => ({
      inputSlots: [{ slot: 'topping', minGrade: 'poor', ...over }],
    });

    it('every new key round-trips', () => {
      const row = {
        ...base,
        name: 'Pizza',
        inputSlots: [
          { slot: 'dough', category: 'dough', minGrade: 'poor', kind: 'item', count: 1 },
          { slot: 'sauce', category: 'recipe:tomato-sauce', minGrade: 'poor', measureL: 0.1 },
          { slot: 'cheese', oneOf: ['hard-cheese', 'curd'], minGrade: 'poor', kind: 'item', optional: true },
          { slot: 'topping', category: 'topping', minGrade: 'poor', kind: 'item', upTo: 3 },
          { slot: 'fat', category: 'fat', minGrade: 'poor', measureL: 0.5, returns: 0.9 },
        ],
        outputApplication: 'tangible',
        stages: [
          { requiresHeatK: 460, holdS: 60, maxHeatK: 520 },
          { requiresHeatK: 360, medium: 'water' },
        ],
        portions: 8,
        portionNoun: 'slice',
      };
      const r = read(row);
      expect(r.toData()).toMatchObject({
        inputSlots: row.inputSlots,
        stages: row.stages,
        portions: 8,
        portionNoun: 'slice',
      });
      expect(Recipe.fromData(r.toData(), r.path).toData()).toEqual(r.toData());
      expect(r.getPortions()).toEqual({ count: 8, noun: 'slice' });
      // One heat asked for: the last stretch's. The fire it needs: the hottest.
      expect([r.getRequiresHeatK(), r.getMedium(), r.getMaxHeatK(), r.getPeakHeatK()]).toEqual([360, 'water', 0, 460]);
      const dish = read({ outputApplication: 'edible', portionKg: 0.1 });
      expect(Recipe.fromData(dish.toData(), dish.path).getPortionKg()).toBe(0.1);
      expect(r.getInputSlots().map((s) => [s.isOptional(), s.isChoice(), s.capacity()])).toEqual([
        [false, false, 1], [false, false, 1], [true, true, 1], [true, true, 3], [false, false, 1],
      ]);
    });

    it('refuses what cannot be meant, naming the key', () => {
      const at = 'inputSlots[0]';
      expect(fails(slot({}))).toBe(`${at}.category`);
      expect(fails(slot({ category: 'recipe:' }))).toBe(`${at}.category`);
      expect(fails(slot({ category: 'fat', oneOf: ['fat', 'suet'] }))).toBe(`${at}.category`);
      expect(fails(slot({ oneOf: ['fat'] }))).toBe(`${at}.oneOf`);
      expect(fails(slot({ category: 'fat', upTo: 0 }))).toBe(`${at}.upTo`);
      expect(fails(slot({ category: 'fat', upTo: 2, optional: true }))).toBe(`${at}.upTo`);
      expect(fails(slot({ category: 'fat', optional: 'yes' }))).toBe(`${at}.optional`);
      expect(fails(slot({ category: 'fat', returns: 1 }))).toBe(`${at}.returns`);
      expect(fails(slot({ category: 'fat', kind: 'item', returns: 0.9 }))).toBe(`${at}.returns`);
      expect(fails({ stages: [{ requiresHeatK: 400 }] })).toBe('stages');
      expect(fails({ stages: [{ requiresHeatK: 400 }, { holdS: 60 }] })).toBe('stages[1].requiresHeatK');
      expect(fails({ stages: [{ requiresHeatK: 400 }, { requiresHeatK: 360, wet: true }] })).toBe('stages[1].wet');
      expect(fails({ requiresHeatK: 400, stages: [{ requiresHeatK: 400 }, { requiresHeatK: 360 }] })).toBe('requiresHeatK');
      expect(fails({ outputApplication: 'tangible', portions: 8 })).toBe('portionNoun');
      expect(fails({ outputApplication: 'edible', portions: 8, portionNoun: 'slice' })).toBe('portions');
      expect(fails({ outputApplication: 'tangible', portionKg: 0.1 })).toBe('portionKg');
    });

    it('⭐ a flight is small pours of other drinks (D70): it round-trips, and a pour is the same drink made small', () => {
      const pour = { recipe: '/x/recipes/sour', measureL: 0.03, called: 'a sour' };
      const row = {
        name: 'Flight',
        pours: [pour, { recipe: '/x/recipes/pint', measureL: 0.03, called: 'a dark ale', of: 'ale' }],
        toolCapabilities: ['flight-board'],
        outputTemplate: '/x/thing/taster',
      };
      const flight = Recipe.fromData(row, '/x/recipes/flight');
      expect(flight.getPours()).toEqual(row.pours);
      expect(Recipe.fromData(flight.toData(), '/x/recipes/flight').toData()).toEqual(flight.toData());

      const drink = (inputSlots: unknown[], more: Record<string, unknown> = {}): Recipe =>
        Recipe.fromData({ inputSlots, outputTemplate: '/x/thing/coupe', ice: 'cubes', garnish: { category: 'lime' }, ...more }, '/x/recipes/sour');
      const whole = drink([
        { slot: 'base', category: 'rum', minGrade: 'fair', measureL: 0.06 },
        { slot: 'sour', category: 'lime-juice', minGrade: 'fair', measureL: 0.04 },
      ]);
      const small = whole.asPour(pour, '/x/thing/taster');
      expect(small.getInputSlots().map((s) => Number(s.measureL!.toFixed(6)))).toEqual([0.018, 0.012]);
      expect(small.getShare()).toBeCloseTo(0.3, 9);
      expect([small.getOutputTemplate(), small.getOutputAppearance(), small.wantsIce(), small.getGarnish()]).toEqual(['/x/thing/taster', 'a sour', false, null]);
      // Still that recipe, and the whole one is untouched.
      expect([small.getRecipeId(), small.getPath()]).toEqual(['sour', '/x/recipes/sour']);
      expect([whole.getShare(), whole.getInputSlots()[0]!.measureL, whole.wantsIce()]).toEqual([1, 0.06, true]);

      const pint = drink([{ slot: 'beer', category: 'beer', minGrade: 'fair', measureL: 0.5 }]);
      expect(pint.asPour(flight.getPours()[1]!, '/x/thing/taster').getInputSlots()[0]!.category).toBe('ale');
      expect(() => whole.asPour({ ...pour, of: 'ale' }, '/x/thing/taster')).toThrow(ContentError);
      expect(() => drink([{ slot: 'fruit', category: 'lime', minGrade: 'fair', kind: 'item' }]).asPour(pour, '/x/thing/taster')).toThrow(ContentError);

      const wrong = (over: Record<string, unknown>): string => {
        try {
          Recipe.fromData({ ...row, ...over }, '/x/recipes/flight');
        } catch (err) {
          return (err as ContentError).field ?? '';
        }
        return 'accepted';
      };
      expect(wrong({ pours: [pour] })).toBe('pours');
      expect(wrong({ inputSlots: [] })).toBe('inputSlots');
      expect(wrong({ toolCapabilities: [] })).toBe('toolCapabilities');
      expect(wrong({ pours: [pour, { ...pour, called: 'sour' }] })).toBe('pours[1].called');
      expect(wrong({ pours: [pour, { ...pour, measureL: 0 }] })).toBe('pours[1].measureL');
      expect(wrong({ pours: [pour, { ...pour, recipe: 'sour' }] })).toBe('pours[1].recipe');
      expect(wrong({ pours: [pour, { ...pour, ice: 'cubes' }] })).toBe('pours[1].ice');
    });

    it('⭐ never says what its dish tastes like', () => {
      for (const key of ['tastes', 'aromas', 'sensations', 'flavor']) expect(fails({ [key]: [] })).toBe(key);
    });
  });

  it('massYield parses in [0,1], round-trips, and refuses out of range (D6)', () => {
    const base = { recipeId: 'melt', inputSlots: [{ slot: 's', category: 'glass', minGrade: 'fair', kind: 'item' }], outputTemplate: '/t' };
    expect(Recipe.fromData({ ...base, massYield: 0.72 }, '/test/recipes/melt').getMassYield()).toBeCloseTo(0.72, 9);
    expect(Recipe.fromData({ ...base, massYield: 1 }, '/test/recipes/melt').getMassYield()).toBe(1);
    // round-trip
    const r = Recipe.fromData({ ...base, massYield: 0.72 }, '/test/recipes/melt');
    expect(Recipe.fromData(r.toData(), '/test/recipes/martini').getMassYield()).toBeCloseTo(0.72, 9);
    // out of range fails at read
    expect(() => Recipe.fromData({ ...base, massYield: 1.5 }, '/test/recipes/melt')).toThrow(/massYield/);
    expect(() => Recipe.fromData({ ...base, massYield: -0.1 }, '/test/recipes/melt')).toThrow(/massYield/);
  });
});

describe('RecipeCatalogue.invalidateCache + warm', () => {
  it('picks up a row added after the first warm', async () => {
    expect(catalogue.knows('new-thing')).toBe(false);
    store.documents!.push(asDocument({ ...OLD_ROW, recipeId: 'new-thing', name: 'New', keywords: ['new'] }));
    catalogue.invalidateCache();
    // ⭐ A dropped dictionary is never read as empty: a cold sync read throws.
    expect(() => catalogue.allRecipes()).toThrow(/not resident/);
    await catalogue.warm();
    expect(catalogue.knows('new-thing')).toBe(true);
    expect(catalogue.findByKeyword('new')?.getRecipeId()).toBe('new-thing');
  });

  it('⭐ a recipe filed in a family folder is named by its leaf, and found at its path (row-folders D2)', async () => {
    store.documents!.push({
      ...asDocument({ ...OLD_ROW, recipeId: 'filed-thing', name: 'Filed', keywords: ['filed'] }),
      path: '/generic-objects/recipes/part/filed-thing',
    });
    catalogue.invalidateCache();
    await catalogue.warm();
    expect(catalogue.getRecipe('filed-thing')?.getName()).toBe('Filed');
    expect(catalogue.getRecipeAt('/generic-objects/recipes/part/filed-thing')?.getRecipeId()).toBe('filed-thing');
  });
});

describe('a recipe\'s serving words (alpha-places, owner ruling 2026-12-12)', () => {
  const coffee = { ...OLD_ROW, recipeId: 'coffee', name: 'Coffee', keywords: ['coffee'] };

  it('a role at its post is THE barista: the words, then the price', () => {
    const barista = makeStuff(() => new Extra());
    barista.setShortDescription('barista');
    const r = Recipe.fromData({ ...coffee, served: 'pours you a coffee' }, '/test/recipes/coffee');
    expect(r.getServed()).toBe('pours you a coffee');
    expect(r.getServedLine(barista, '⊙2')).toBe("The barista pours you a coffee. That's ⊙2.");
    // Served on the house: no money moved, no price said.
    expect(r.getServedLine(barista, null)).toBe('The barista pours you a coffee.');
    // and the words survive the round trip
    expect(Recipe.fromData(r.toData(), '/test/recipes/coffee').getServed()).toBe('pours you a coffee');
  });

  it('a named hand is its name', () => {
    const tolla = makeStuff(() => new Cast());
    if (!MixinApi.isNamed(tolla)) throw new Error('a Cast is Named');
    tolla.setName('Tolla');
    const r = Recipe.fromData({ ...coffee, served: 'pours you a coffee' }, '/test/recipes/coffee');
    expect(r.getServedLine(tolla, '⊙2')).toBe("Tolla pours you a coffee. That's ⊙2.");
  });

  it('no words ⇒ no line: the order keeps its shipped wording', () => {
    const barista = makeStuff(() => new Extra());
    barista.setShortDescription('barista');
    const r = Recipe.fromData(coffee, '/test/recipes/coffee');
    expect(r.getServed()).toBe('');
    expect(r.getServedLine(barista, '⊙2')).toBeNull();
  });

  it('words that would misprint are refused at read', () => {
    for (const bad of ['Pours you a coffee', 'pours you a coffee.', 'pours  you', 7, ['pours']]) {
      expect(() => Recipe.fromData({ ...coffee, served: bad }, '/test/recipes/coffee')).toThrow(ContentError);
    }
  });
});
