/**
 * What a mouth feels (food-and-drink W5), over the SHIPPED sensation rows: the
 * ladder and the curve of each, the two worked out from alcohol and fat, a
 * dish's own temperature, a mouth that grows used to chili, and a tongue too
 * sore to read any of it. Chili ships in W10; here it is a fixture.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { soilBody } from '../../cleanliness/__tests__/soil-fixtures';
import { standShippedConditions } from '../../vitals/__tests__/conditions';
import { buildAllModalities } from '../modalities/__tests__/test-helpers';
import { installSensations, sensationPath, shippedSensation } from './sensation-fixtures';
import { installV1QuantityTagTables } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath, seedKernelContentStore } from '../../security/__tests__/test-setup';
import { Savor, type TasteNote } from '../Flavor';
import { Scent, Smell } from '../Smell';
import type { TasteModality } from '../../../platform/idea/modalities/TasteModality';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import LiquidFood from '../../../platform/idea/material/LiquidFood';
import CulinaryHerb from '../../../platform/idea/material/CulinaryHerb';
import SolidFood from '../../../platform/idea/material/SolidFood';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import type Material from '../../material/Material';
import { Recipe } from '../../craft/Recipe';
import Provision from '../../../platform/thing/Provision';
import { StuffApi } from '../../../api/stuff';
import { DocumentApi } from '../../../api/document';
import { PerceptionApi } from '../../../api/perception';
import { WorldClockApi } from '../../../api/worldclock';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { TemplatePaths } from '../../../lib/paths';
import { Quantity } from '../../quantity';

const ROOT = '/stuff/idea/material/_test/mouth';
let now = 5000;

beforeEach(() => {
  seedKernelContentStore();
  installV1QuantityTagTables();
  buildAllModalities();
  installSensations();
  now = 5000;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
});
afterEach(() => {
  vi.restoreAllMocks();
  PerceptionApi.sensations().forget();
  StuffApi.clearAll();
});

const modality = (): TasteModality => PerceptionApi.modalityByName('taste') as TasteModality;

/** A mouth whose people are all born alike, so the row's own numbers read. */
function mouth() {
  const body = soilBody();
  vi.spyOn(body, 'getIdentityPath').mockReturnValue('/x/plain');
  vi.spyOn(body, 'palateSpread').mockReturnValue(0);
  return body;
}

const of = (sensations: TasteNote[], tastes: TasteNote[] = []) => ({ tastes, sensations, aromas: Smell.ZERO });
/** So much of a sensation, g/kg, as a note. */
const felt = (word: string, amount: number): TasteNote => ({
  type: sensationPath(word),
  ou: PerceptionApi.sensations().need(sensationPath(word)).strengthOf(amount),
});
const said = (word: string, amount: number): string => mouth().tongue(of([felt(word, amount)])).tastePhrases().join();

function matter<T extends LiquidFood>(leaf: string, make: () => T, dress: (m: T) => void = () => {}): string {
  const path = `${ROOT}/${leaf}`;
  makeStuffAtPath(() => {
    const m = make();
    m.setName(leaf);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    dress(m);
    return m;
  }, path);
  return path;
}

function piece(material: string, recipeId = '', kelvin = 293): Provision {
  const p = makeStuff(() => new Provision());
  p.setMaterial(StuffApi.findByTemplatePath<Material>(material)! as unknown as Material);
  p.setMass(Quantity.of(0.4, 'kg'));
  vi.spyOn(p, 'getTemperature').mockReturnValue(Quantity.of(kelvin, 'K'));
  if (recipeId) vi.spyOn(p, 'ingestPayload').mockReturnValue({ recipeId });
  return p;
}

describe('the words are the rows’, by strength', () => {
  it.each([
    ['heat', 0.002, ''],
    ['heat', 0.005, 'faintly spicy'],
    ['heat', 0.015, 'clearly spicy'],
    ['heat', 0.05, 'hot enough to make your eyes water'],
    ['cool', 0.002, 'faintly cool'],
    ['cool', 0.02, 'cool on the tongue'],
    ['dry', 2, 'faintly dry'],
    ['dry', 6, 'dry in the mouth'],
    ['fizz', 2.2, 'faintly fizzy'],
    ['fizz', 7, 'fizzy'],
    ['burn', 28, ''],
    ['burn', 94, 'warming'],
    ['burn', 334, 'burning on the way down'],
    ['rich', 35, ''],
    ['rich', 60, 'faintly rich'],
    ['rich', 150, 'rich'],
  ])('%s at %s g/kg', (word, amount, phrase) => {
    expect(said(word, amount)).toBe(phrase);
  });

  it('⭐ each has a strength it is liked best at, and too much of it is worse', () => {
    // In food with enough to it that nothing here is bland.
    const plate: TasteNote[] = [{ type: 'umami', ou: 40 }, { type: 'sweet', ou: 40 }, { type: 'sour', ou: 8 }];
    const eater = mouth();
    const liked = (word: string, amount: number): number =>
      eater.liking([...plate, felt(word, amount)]).score - eater.liking(plate).score;
    for (const [word, some, lots] of [['heat', 0.006, 0.5], ['dry', 1, 30], ['burn', 80, 800], ['cool', 0.003, 1]] as const) {
      expect(liked(word, lots), word).toBeLessThan(liked(word, some) - 0.1);
    }
    expect(liked('scalding', 35)).toBeLessThan(0);
    expect(liked('stone-cold', 35)).toBeLessThan(0);
  });

  it('a malformed row is refused where it is installed', () => {
    const bad = (data: Record<string, unknown>) => () => PerceptionApi.sensations().parse({ ...shippedSensation('fizz'), ...data }, '/x/sensations/bad');
    expect(bad({ threshold: 0 })).toThrow(/threshold/);
    expect(bad({ words: [[3, 'a'], [1, 'b']] })).toThrow(/rise/);
    expect(bad({ words: [] })).toThrow(/words/);
    expect(bad({ liking: { peak: 1 } })).toThrow(/liking/);
    expect(bad({ word: 'fizzy' })).toThrow(/has no 'word'/);
  });
});

describe('⭐ a mouth names four things, not everything', () => {
  const notes = (...ous: number[]): TasteNote[] => ['sweet', 'salty', 'sour', 'bitter', 'umami'].slice(0, ous.length).map((type, i) => ({ type, ou: ous[i]! }));
  const savor = (tastes: TasteNote[], feels: [string, number][]) =>
    new Savor(tastes, Scent.EMPTY, { score: 0, word: 'indifferent' }, undefined, feels.map(([phrase, ou]) => ({ type: phrase, ou, phrase })));

  it('keeps the strongest four, tastes first', () => {
    expect(savor(notes(12, 5, 11, 4), [['fizzy', 14], ['warming', 8]]).tastePhrases()).toEqual([
      'clearly sweet', 'clearly sour', 'fizzy', 'warming',
    ]);
  });

  it('a trace goes unsaid beside three plainer things, and is said beside two', () => {
    expect(savor(notes(12, 1.5, 11), [['fizzy', 14]]).tastePhrases()).toEqual(['clearly sweet', 'clearly sour', 'fizzy']);
    expect(savor(notes(12, 1.5), [['fizzy', 14]]).tastePhrases()).toEqual(['clearly sweet', 'barely salty', 'fizzy']);
  });

  it('what goes unsaid is still what the mouth learned from', () => {
    expect(savor(notes(12, 5, 11, 4), [['fizzy', 14], ['', 2]]).detected()).toHaveLength(6);
  });
});

describe('⭐⭐ what no row says twice', () => {
  it('alcohol burns by its dose, and fat is rich by its label', () => {
    const spirit = matter('spirit', () => new LiquidFood(), (m) => {
      m.setServingKg(0.05688);
      m.setToxicity([{ type: 'alcohol', amount: 19 }]);
    });
    const cream = matter('cream', () => new LiquidFood(), (m) => m.setNutrientAmounts({ fat: 400_000 }));
    expect(modality().flavorOf(piece(spirit)).sensations).toEqual([{ type: sensationPath('burn'), ou: expect.closeTo(10.4, 1) }]);
    expect(modality().flavorOf(piece(cream)).sensations).toEqual([{ type: sensationPath('rich'), ou: expect.closeTo(33.3, 1) }]);
  });

  it('⭐ a drop of chili goes a long way through a pot, and thins as it does', async () => {
    const chili = `${ROOT}/chili`;
    const herb = makeStuffAtPath(() => new CulinaryHerb(), chili);
    herb.setDensity(Quantity.of(1000, 'kg/m³'));
    await herb.setSensations([{ type: sensationPath('heat'), amount: 0.5 }]);
    const broth = matter('broth', () => new LiquidFood());
    const pot = piece(broth);
    pot.setMakeup([{ materialPath: chili, fraction: 0.02 }]);
    expect(modality().flavorOf(pot).sensations).toEqual([{ type: sensationPath('heat'), ou: expect.closeTo(10, 6) }]);
    await expect(herb.setSensations([{ type: 'heat', amount: 1 }])).rejects.toThrow(/not a sensation path/);
  });
});

describe('⭐⭐ any food may be felt, and any food may season', () => {
  it('a plain solid food and a plain drink say so in their rows, and no class is named for it', async () => {
    const row = async <T extends LiquidFood | SolidFood>(make: () => T, leaf: string, data: Record<string, unknown>): Promise<T> => {
      const m = makeStuffAtPath(make, `${ROOT}/${leaf}`) as unknown as T;
      await makeStuff(() => new TemplateApplier()).apply(m as never, { name: leaf, ...data }, { mode: 'mint' });
      return m;
    };
    const berry = await row(() => new SolidFood(), 'berry', {
      sensations: [{ type: sensationPath('dry'), amount: 1.5 }],
      pinch: { word: 'spoonful', grams: 15 },
    });
    const cordial = await row(() => new LiquidFood(), 'cordial', {
      sensations: [{ type: sensationPath('fizz'), amount: 6 }],
      pinch: { word: 'splash', grams: 5 },
    });
    expect(modality().flavorOf(piece(`${ROOT}/berry`)).sensations[0]).toMatchObject({ type: sensationPath('dry') });
    expect(modality().flavorOf(piece(`${ROOT}/cordial`)).sensations[0]).toMatchObject({ type: sensationPath('fizz') });
    expect(berry.getPinch()).toMatchObject({ word: 'spoonful', grams: 15 });
    expect(cordial.getPinch()).toMatchObject({ word: 'splash', grams: 5 });
    // …and one that says nothing does nothing, and nobody seasons with it.
    const plain = await row(() => new SolidFood(), 'turnip', {});
    expect([plain.getSensations(), plain.getPinch()]).toEqual([[], null]);
    expect(() => plain.setPinch({ word: 'fistful', grams: 1 })).toThrow(/a pinch is/);
  });
});

describe('⭐ hot and cold are the dish’s own', () => {
  const recipe = (id: string, data: Record<string, unknown>): void => {
    const r = Recipe.fromData({ inputSlots: [{ category: 'x', measureL: 1 }], outputTemplate: '/x', ...data }, `/x/recipes/${id}`);
    recipes.set(id, r);
  };
  const recipes = new Map<string, Recipe>();
  const phrases = (id: string, kelvin: number): string =>
    mouth().tongue(modality().flavorOf(piece(`${ROOT}/plain`, id, kelvin))).tastePhrases().join();

  beforeEach(() => {
    recipes.clear();
    const catalogue = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
    vi.spyOn(catalogue, 'getRecipe').mockImplementation((id: string) => recipes.get(id) ?? null);
    matter('plain', () => new LiquidFood());
    recipe('stew', { outputApplication: 'edible', requiresHeatK: 373 });
    recipe('coffee', { outputApplication: 'bulk', servedHot: true });
    recipe('custard', { outputApplication: 'edible', requiresHeatK: 353, servedHot: false });
    recipe('ice', { outputApplication: 'edible' });
  });

  it('a dish off the fire is scalding, and one left in the cold is stone cold', () => {
    for (const id of ['stew', 'coffee']) {
      expect(phrases(id, 350), id).toBe('scalding');
      expect(phrases(id, 345), id).toBe('scalding');
      expect(phrases(id, 344), id).toBe('');
      expect(phrases(id, 293), id).toBe('');
      expect(phrases(id, 278), id).toBe('stone cold');
    }
  });

  it('⛔ nothing that is eaten cold, or that nobody made to be eaten, says either', () => {
    for (const id of ['custard', 'ice', '']) {
      expect(phrases(id, 360), id).toBe('');
      expect(phrases(id, 260), id).toBe('');
    }
  });

  it('a pot of something that is nobody’s recipe is still a cooked dish', () => {
    makeStuffAtPath(() => new LiquidFood(), TemplatePaths.genericCooked);
    const say = (kelvin: number) => mouth().tongue(modality().flavorOf(piece(TemplatePaths.genericCooked, '', kelvin))).tastePhrases();
    expect([say(360), say(300), say(278)]).toEqual([['scalding'], [], ['stone cold']]);
  });

  it('stone cold is a worse stew than a warm one', () => {
    const liked = (kelvin: number): number =>
      mouth().tongue({ ...modality().flavorOf(piece(`${ROOT}/plain`, 'stew', kelvin)), tastes: [{ type: 'umami', ou: 20 }, { type: 'salty', ou: 6 }, { type: 'sweet', ou: 30 }, { type: 'sour', ou: 4 }] }).liking.score;
    expect(liked(278)).toBeLessThan(liked(320) - 0.1);
  });
});

describe('⭐ a mouth grows used to chili', () => {
  it('the same bowl is milder to somebody who eats it every day, and they take to a hotter one', () => {
    const newcomer = mouth();
    const regular = mouth();
    const fierce = [felt('heat', 0.04)];
    for (let i = 0; i < 40; i++) regular.recordExposure(fierce, { at: now - (40 - i) * 12 * 3600 });
    expect(Object.keys(regular.getExposures())).toEqual(['sensation:heat']);
    expect(newcomer.tongue(of(fierce)).tastePhrases()).toEqual(['hot enough to make your eyes water']);
    expect(regular.tongue(of(fierce)).tastePhrases()).toEqual(['clearly spicy']);
    expect(regular.tongue(of(fierce)).liking.score).toBeGreaterThan(newcomer.tongue(of(fierce)).liking.score + 0.1);
    // …and a year without it, they are a newcomer to it again.
    now += 360 * 86_400;
    expect(regular.tongue(of(fierce)).tastePhrases()).toEqual(['hot enough to make your eyes water']);
  });

  it('and to nothing else: forty sodas are as fizzy as one', () => {
    const body = mouth();
    for (let i = 0; i < 40; i++) body.recordExposure([felt('fizz', 7)], { at: now - (40 - i) * 12 * 3600 });
    expect(body.tongue(of([felt('fizz', 7)])).tastePhrases()).toEqual(['fizzy']);
  });
});

describe('⭐⭐ a burnt tongue', () => {
  const SOUP: TasteNote[] = [{ type: 'umami', ou: 12 }];
  beforeEach(async () => {
    await standShippedConditions();
    makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
    matter('plain', () => new LiquidFood());
  });

  it('comes of food hurried at 345 K or over, whatever it is, and of nothing cooler', () => {
    const body = mouth();
    expect(body.scaldTongue(piece(`${ROOT}/plain`, '', 344))).toBe(false);
    expect(body.isTongueSore()).toBe(false);
    expect(body.scaldTongue(piece(`${ROOT}/plain`, '', 345))).toBe(true);
    expect(body.isTongueSore()).toBe(true);
  });

  it('reads nothing and learns nothing, then heals in thirty game minutes', () => {
    const body = mouth();
    body.scaldTongue(piece(`${ROOT}/plain`, '', 360));
    const sore = body.tongue(of([felt('fizz', 7)], SOUP));
    expect(sore.sore).toBe(true);
    expect(sore.tastePhrases()).toEqual([]);
    expect(sore.liking.word).toBe('indifferent');
    expect(sore.detected()).toEqual([]);
    now += 29 * 60;
    expect(body.isTongueSore()).toBe(true);
    now += 2 * 60;
    expect(body.isTongueSore()).toBe(false);
    expect(body.tongue(of([], SOUP)).tastePhrases()).toEqual(['clearly umami']);
  });

  it('a second scald starts the half hour again; it does not add one', () => {
    const body = mouth();
    body.scaldTongue(piece(`${ROOT}/plain`, '', 360));
    now += 20 * 60;
    body.scaldTongue(piece(`${ROOT}/plain`, '', 360));
    expect(body.getConditions()).toHaveLength(1);
    now += 29 * 60;
    expect(body.isTongueSore()).toBe(true);
    now += 2 * 60;
    expect(body.isTongueSore()).toBe(false);
  });
});

describe('⭐⭐ the first mouthful after a restart', () => {
  it('a sensation nothing has loaded still speaks', async () => {
    PerceptionApi.sensations().forget();
    const read = vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => {
      const word = path.slice(path.lastIndexOf('/') + 1);
      return { getKind: () => 'sensation', getData: () => shippedSensation(word), getPath: () => path } as never;
    });
    const wine = matter('wine', () => new LiquidFood(), (m) => {
      m.setServingKg(0.15);
      m.setToxicity([{ type: 'alcohol', amount: 14 }]);
      m.setTastes([{ type: 'sour', amount: 6 }]);
    });
    const outcome = await mouth().taste(piece(wine));
    expect(read).toHaveBeenCalledWith(sensationPath('burn'));
    expect(outcome.ok && outcome.savor.tastePhrases()).toEqual(['clearly sour', 'warming']);
  });
});
