/**
 * ⭐ A list slot (`multiple: true`): the command line splits it, on its own words
 * and never on its text, and each name is a value of its own. Through the shipped
 * views and the real binder. *and* between two names is a comma, and inside one
 * (food-and-drink R21) it is part of the name, which only the world can say.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { CommandApi } from '../../../api/command';
import { CommandLineApi } from '../../../api/command-line';
import { PINCH_WORDS } from '../../material/PinchMeasure';
import { namesListed, typed } from './typed-line';
import type { MqlManyResult } from '../../../api/mql';
import { CommandDefinition } from '../CommandDefinition';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { makeBody } from '../../slot/__tests__/carrying-fixture';
import { makeStuff } from '../../security/__tests__/test-setup';
import Location from '../../place/Location';
import Good from '../../stuff/Good';
import type { Stuff } from '../../stuff/Stuff';

const CONTENT = fileURLToPath(new URL('../../../../../../content/', import.meta.url));
const COOK = 'trade-cooking/content/trade/cooking/cmd/crafting/cook.yaml';
const BAKE = 'trade-baking/content/trade/baking/cmd/baking/bake.yaml';
const SEASON = 'platform/content/platform/cmd/crafting/season.yaml';
const ARRANGE = 'platform/content/platform/cmd/inventory/arrange.yaml';
const DIET = 'platform/content/platform/cmd/social/people/diet.yaml';
const viewAt = (view: string): CommandDefinition => CommandDefinition.fromYaml(readFileSync(CONTENT + view, 'utf8'), view);

class Food extends Good {}

describe('a list slot reads *and*', () => {
  let room: Location;
  let me: Stuff;
  beforeEach(() => {
    installV1QuantityMarshallers();
    room = makeStuff(() => new Location());
    me = makeBody().me as unknown as Stuff;
    ContainmentApi.move(me as never, room);
  });
  afterEach(() => StuffApi.clearAll());

  const put = (name: string): Stuff => {
    const food = makeStuff(() => new Food());
    food.setShortDescription(name);
    food.setKeywords([name]);
    ContainmentApi.move(food, room);
    return food as unknown as Stuff;
  };

  async function named(list: string): Promise<[string, Stuff | null][]> {
    const got = await typed(`cook pizza with ${list}`, COOK, me, room as unknown as Stuff);
    if (!got.ok) throw new Error(got.why);
    return namesListed(got.model.ingredient as MqlManyResult[]).map((n) => [n.word, n.stuff[0] ?? null]);
  }

  it('between two names, and after a comma, it is a comma', async () => {
    const olives = put('olives');
    const mushrooms = put('mushrooms');
    const basil = put('basil');
    expect(await named('olives and mushrooms')).toEqual([['olives', olives], ['mushrooms', mushrooms]]);
    expect(await named('olives, mushrooms, and basil')).toEqual([
      ['olives', olives], ['mushrooms', mushrooms], ['basil', basil],
    ]);
  });

  it('a thing whose own name holds one keeps it, alone or beside others', async () => {
    const olives = put('olives');
    const mill = put('salt and pepper mill');
    put('bread');
    const buttered = put('bread and butter');
    expect(await named('"salt and pepper mill"')).toEqual([['salt and pepper mill', mill]]);
    expect(await named('olives and bread and butter')).toEqual([['olives', olives], ['bread and butter', buttered]]);
  });

  it('a name nothing answers to is said by itself', async () => {
    const olives = put('olives');
    expect(await named('olives and nonesuch')).toEqual([['olives', olives], ['nonesuch', null]]);
  });

  it('a count goes with its own name, and is no part of it', async () => {
    const olives = put('olives');
    const buttered = put('bread and butter');
    expect(await named('3 olives and 2 bread and butter')).toEqual([['olives', olives], ['bread and butter', buttered]]);
    const got = await typed('cook pizza with 3 olives, ham', COOK, me, room as unknown as Stuff);
    if (!got.ok) throw new Error(got.why);
    // Each an ordinary result: what was asked, what answered, how many.
    expect(got.model.ingredient).toEqual([
      { raw: '3 olives', stuff: [olives], quantity: { value: { kind: 'count', n: 3 }, mode: 'lenient' }, prep: 'with' },
      { raw: 'ham', stuff: [], prep: 'with' },
    ]);
  });

  it('⭐ a comma that is the query’s own is a union, and every thing it finds is used', async () => {
    const [olives, ham] = [put('olives'), put('ham')];
    put('olives');
    const both = [['olives', olives], ['ham', ham]];
    // The bare name takes any one of the olives; a union means each thing.
    expect(await named('olives')).toHaveLength(1);
    const got = await named('"ham, olives"');
    expect(got).toHaveLength(3);
    expect(got).toEqual(expect.arrayContaining(both));
    // With a space or without, a comma outside quotes is the list's: one of each.
    expect(await named('ham,olives')).toHaveLength(2);
  });
});

describe('⭐⭐ what the binder makes of a list', () => {
  const bind = (line: string, view: string): { model?: Record<string, unknown>; quoteLine?: string; error?: string } =>
    CommandApi.assemble(CommandLineApi.parsePipeline(line).commands[0]!, viewAt(view), {
      commandGiver: {} as never, location: {} as never,
    }) as never;

  it.each<[string, unknown]>([
    ['olives', ['olives']],
    ['olives, ham', ['olives', 'ham']],
    ['olives ,ham', ['olives', 'ham']],
    ['olives , ham', ['olives', 'ham']],
    ['the olives, some ham', ['olives', 'ham']],
    // An *and* between bare words may be a name's own: the world is asked.
    ['olives and ham', [['olives', 'ham']]],
    ['olives, ham, and basil', ['olives', 'ham', 'basil']],
    ['olives, ham and basil', ['olives', ['ham', 'basil']]],
    // Quoted, counted or numbered, it is plainly another name.
    ['"black olives" and ham', ['black olives', 'ham']],
    ['ham and "black olives", basil', ['ham', 'black olives', 'basil']],
    ['2 onions and 3 olives', ['2 onions', '3 olives']],
    ['second olives, 2 "black olives"', ['second olives', '2 black olives']],
    // With a space or without.
    ['olives,ham', ['olives', 'ham']],
    ['olives,ham,basil', ['olives', 'ham', 'basil']],
    ['olives,2 onions and ham', ['olives', ['2 onions', 'ham']]],
    ['"black olives",ham', ['black olives', 'ham']],
    ['ham,"black olives",the basil', ['ham', 'black olives', 'basil']],
    ['me:i:[a,b],ham', ['me:i:[a,b]', 'ham']],
    // Not the list's: inside quotes, brackets, or escaped.
    ['"salt,pepper"', ['salt,pepper']],
    ['ham\\,olives', ['ham\\,olives']],
    ['"salt, pepper", ham', ['salt, pepper', 'ham']],
    ['"bread and butter"', ['bread and butter']],
    ['me:i:[a,b], ham', ['me:i:[a,b]', 'ham']],
    ['me:i:ham', ['me:i:ham']],
    ['ham\\,', ['ham\\,']],
  ])('with %s', (list, bound) => {
    expect(bind(`cook pizza with ${list}`, COOK).model?.ingredient).toEqual(bound);
  });

  it('a bracket left open is quoted, as anywhere else on the line', () => {
    expect(bind('cook pizza with me:i:[a, b]', COOK)).toMatchObject({ error: 'shape' });
  });

  it('the hand’s measures are the season view’s, and the query never sees them', () => {
    expect(viewAt(SEASON).args.find((a) => a.name === 'seasoning')!.measures).toEqual([...PINCH_WORDS]);
    const list = (words: string): unknown => bind(`season stew with ${words}`, SEASON).model?.seasoning;
    expect(list('3 pinches of salt')).toEqual(['3 salt']);
    expect(list('a pinch of salt and 2 splashes of "wine vinegar"')).toEqual(['1 salt', '2 wine vinegar']);
    expect(list('5 g of salt, pepper')).toEqual(['5 g salt', 'pepper']);
    expect(bind('cook pizza with 3 pinches of salt', COOK)).toMatchObject({ error: 'shape' });
  });

  it.each([
    [COOK, 'cook pizza with black olives, ham', 'cook pizza with "black olives", ham'],
    [COOK, 'cook pizza with ham, black olives and feta cheese', 'cook pizza with ham, "black olives" and "feta cheese"'],
    [COOK, 'cook pizza with black olives,ham', 'cook pizza with "black olives", ham'],
    [COOK, 'cook pizza with olives using copper pot', 'cook pizza with olives using "copper pot"'],
    [BAKE, 'bake flatbread using baking stone, sheet', 'bake flatbread using "baking stone", sheet'],
    [SEASON, 'season stew with 3 pinches of sea salt', 'season stew with 3 pinches of "sea salt"'],
    [ARRANGE, 'arrange table with silver forks, blue plates', 'arrange table with "silver forks", "blue plates"'],
    [DIET, 'diet add hard cheese', 'diet add "hard cheese"'],
    [DIET, 'diet add hard cheese, olives', 'diet add "hard cheese", olives'],
  ])('forgotten quotes are offered back: %s %s', (view, line, quoted) => {
    expect(bind(line, view)).toMatchObject({ error: 'shape', quoteLine: quoted });
    // …and the line offered is one that binds.
    expect(bind(quoted, view)).toHaveProperty('model');
  });

  it('the diet’s are plain words: there an *and* is always a comma', () => {
    const food = (line: string): unknown => bind(line, DIET).model?.food;
    expect(food('diet add meat')).toEqual(['meat']);
    expect(food('diet add meat, milk and eggs')).toEqual(['meat', 'milk', 'eggs']);
    expect(food('diet add meat,milk')).toEqual(['meat', 'milk']);
    expect(food('diet remove "hard cheese", olives')).toEqual(['hard cheese', 'olives']);
    expect(food('diet add "bread and butter" and an egg')).toEqual(['bread and butter', 'egg']);
    expect(bind('diet add', DIET)).toMatchObject({ error: 'shape' });
    expect(viewAt(DIET).getHelpText()).toContain('<food>, <food>…');
  });

  it('⛔ MQL finds objects: nothing in it knows a food word', () => {
    const dir = new URL('../../../api/mql/', import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    expect(files).toContain('desugar.ts');
    for (const f of files) expect(readFileSync(new URL(f, dir), 'utf8'), f).not.toMatch(/from '.*lib\/material/);
  });
});
