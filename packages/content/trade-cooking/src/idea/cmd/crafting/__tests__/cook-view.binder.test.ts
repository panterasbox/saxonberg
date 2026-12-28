/**
 * `cook <dish> [with <ingredient>, <ingredient>…]` through the REAL binder and
 * the shipped view: a list of names, and the four refusals in their rows' own
 * words (food-and-drink D21).
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import YAML from 'yaml';
import { CommandApi } from '@saxonberg/server/mud/api/command';
import { CommandLineApi } from '@saxonberg/server/mud/api/command-line';
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import { ProseApi } from '@saxonberg/server/mud/api/prose';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type Place from '@saxonberg/server/mud/lib/stuff/Place';
import type { CommandGiver } from '@saxonberg/server/mud/lib/command/CommandGiver';

const CONTENT = join(__dirname, '../../../../../../');
const COOK = CommandDefinition.fromYaml(
  readFileSync(join(CONTENT, 'trade-cooking/content/trade/cooking/cmd/crafting/cook.yaml'), 'utf8'),
  'cook.yaml',
);
const bind = (line: string): unknown => {
  const r = CommandApi.assemble(CommandLineApi.parsePipeline(line).commands[0]!, COOK, {
    commandGiver: {} as Stuff & CommandGiver,
    location: {} as Place,
  });
  return 'model' in r ? { dish: r.model.dish, ingredient: r.model.ingredient } : r;
};

describe('cook takes a list', () => {
  it('binds every name after `with`, however the commas fall', () => {
    const both = { dish: 'pizza', ingredient: ['olives', 'mushrooms'] };
    expect(bind('cook pizza')).toEqual({ dish: 'pizza', ingredient: undefined });
    expect(bind('cook pizza with olives')).toEqual({ dish: 'pizza', ingredient: ['olives'] });
    expect(bind('cook pizza with olives, mushrooms')).toEqual(both);
    expect(bind('cook pizza with the olives, mushrooms')).toEqual(both);
    expect(bind('cook pizza with olives,mushrooms')).toMatchObject({ ingredient: ['olives,mushrooms'] });
    expect(bind('cook pizza with "black olives", ham')).toMatchObject({ ingredient: ['black olives', 'ham'] });
  });

  it('*and* goes on with the list as a comma does', () => {
    const list = (line: string): unknown => (bind(line) as { ingredient?: unknown }).ingredient;
    expect(list('cook pizza with olives and mushrooms')).toEqual([['olives', 'mushrooms']]);
    expect(list('cook pizza with olives, mushrooms, and basil')).toEqual(['olives', 'mushrooms', 'basil']);
    expect(list('cook pizza with olives, mushrooms and basil')).toEqual(['olives', ['mushrooms', 'basil']]);
    expect(bind('cook pizza with olives and')).toMatchObject({ error: 'shape' });
    expect(bind('cook pizza with olives and black mushrooms')).toMatchObject({
      quoteLine: 'cook pizza with olives and "black mushrooms"',
    });
  });

  it('an unquoted two-word name is offered back quoted, the comma outside it', () => {
    expect(bind('cook pizza with black olives, ham')).toMatchObject({
      error: 'shape',
      quoteLine: 'cook pizza with "black olives", ham',
    });
  });

  it('help shows the list', () => {
    expect(COOK.getHelpText()).toContain('cook <dish> [with <ingredient>, <ingredient>…]');
  });

  it('⭐⭐ with, on and using, in whatever order they are said (R24)', () => {
    const parts = ['with olives, ham and basil', 'on range', 'using skillet, "wooden spoon"'];
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const order of orders) {
      const line = `cook pizza ${order.map((i) => parts[i]).join(' ')}`;
      const r = CommandApi.assemble(CommandLineApi.parsePipeline(line).commands[0]!, COOK, {
        commandGiver: {} as Stuff & CommandGiver, location: {} as Place,
      });
      expect(r, line).toMatchObject({
        model: { dish: 'pizza', ingredient: ['olives', ['ham', 'basil']], fire: 'range', cookware: ['skillet', 'wooden spoon'] },
      });
    }
    const bound = (line: string): unknown =>
      CommandApi.assemble(CommandLineApi.parsePipeline(line).commands[0]!, COOK, { commandGiver: {} as Stuff & CommandGiver, location: {} as Place });
    expect(bound('cook egg using me:i:skillet on second range')).toMatchObject({ model: { cookware: ['me:i:skillet'], fire: 'second range' } });
    expect(bound('cook egg on #abc using second skillet')).toMatchObject({ model: { cookware: ['second skillet'], fire: '#abc' } });
    expect(bound('cook egg on range on hob')).toMatchObject({ error: 'shape' });
  });
});

describe('the four refusals', () => {
  const say = (code: string, facts: Record<string, string>): string => {
    const row = YAML.parse(
      readFileSync(join(CONTENT, `platform/content/reasons/craft/${code}.yaml`), 'utf8'),
    ) as { facts: Record<string, string>; says: string };
    expect(Object.keys(facts).sort()).toEqual(Object.keys(row.facts).sort());
    return String(ProseApi.format(row.says, facts));
  };
  it('read as they were approved', () => {
    expect(say('none-in-reach', { what: 'olives', are: 'are' })).toBe('There are no olives in reach.');
    expect(say('not-taken', { dish: 'a pizza', does: "doesn't", what: 'cobblestones' })).toBe("A pizza doesn't take cobblestones.");
    expect(say('not-taken', { dish: 'fried potatoes', does: "don't", what: 'an oil bottle' })).toBe("Fried potatoes don't take an oil bottle.");
    expect(say('takes-fewer', { dish: 'a pizza', takes: 'takes', most: 'three', what: 'toppings' }))
      .toBe('A pizza takes up to three toppings.');
    expect(say('nothing-to-choose', { dish: 'a baked custard' })).toBe("There's nothing to choose in a baked custard.");
  });
});
