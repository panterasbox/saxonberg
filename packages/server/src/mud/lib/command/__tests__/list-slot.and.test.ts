/**
 * ⭐ A list slot's *and* (food-and-drink R21): between two names it is a comma;
 * inside one it is part of the name. Through the shipped `cook` view, because
 * its list is the only one there is.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CommandApi } from '../../../api/command';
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

const HERE = dirname(fileURLToPath(import.meta.url));
const COOK = join(
  HERE, '..', '..', '..', '..', '..', '..', 'content', 'trade-cooking', 'content', 'trade', 'cooking', 'cmd', 'crafting', 'cook.yaml',
);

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
    const cmd = CommandDefinition.fromYaml(readFileSync(COOK, 'utf8'), 'cook.yaml');
    const ctx = CommandApi.createCommandContext({
      commandGiver: me as never,
      location: room as never,
      commandText: `cook pizza with ${list}`,
      executionId: 'test',
      commandId: 'test',
      verb: 'cook',
      command: cmd,
    });
    const r = await CommandApi.resolveModel({ dish: 'pizza', ingredient: list }, ctx, { ingredient: 'with' });
    if (!('resolved' in r) || r.resolved === undefined) throw new Error('did not resolve');
    return ((r.resolved.ingredient as MqlManyResult).names ?? []).map((n) => [n.word, n.stuff[0] ?? null]);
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
    expect(await named('salt and pepper mill')).toEqual([['salt and pepper mill', mill]]);
    expect(await named('olives and bread and butter')).toEqual([['olives', olives], ['bread and butter', buttered]]);
  });

  it('a name nothing answers to is said by itself', async () => {
    const olives = put('olives');
    expect(await named('olives and nonesuch')).toEqual([['olives', olives], ['nonesuch', null]]);
  });
});
