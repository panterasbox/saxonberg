/**
 * ⭐ `get slice from pizza` and what the room sees (food-and-drink D69), with
 * `cut`'s own words: the approved lines, word for word.
 */
import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import GetController from '../GetController';
import CutController from '../../crafting/CutController';
import PortionedFood from '../../../../thing/PortionedFood';
import SolidFood from '../../../material/SolidFood';
import type Material from '../../../../../lib/material/Material';
import Location from '../../../../../lib/place/Location';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type { Portioned } from '../../../../../lib/craft/Portioned';
import { Quantity } from '../../../../../lib/quantity';
import { StuffApi } from '../../../../../api/stuff';
import { ContainmentApi } from '../../../../../api/containment';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { WorldClockApi } from '../../../../../api/worldclock';
import '../../../registry/WorldClockRegistry';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installShapes } from '../../../../../lib/spatial/__tests__/size-fixture';
import { makeBody, tool, hold, type Body } from '../../../../../lib/slot/__tests__/carrying-fixture';
import { makeTool, many, ref } from '../../crafting/__tests__/branch-fixtures';

let room: Location;
let me: Body;
let plan: string;
let self: string[];
let peers: string[];
let bread: Material;

function whole(shortDescription: string, keyword: string, portions: number, noun: string): PortionedFood {
  const p = makeStuff(() => new PortionedFood());
  p.setShortDescription(shortDescription);
  p.setKeywords([keyword]);
  p.setPortions(portions);
  p.setPortionNoun(noun);
  p.setMaterial(bread);
  p.setMass(Quantity.of(0.8, 'kg'));
  ContainmentApi.move(p, room);
  return p;
}

function context(verb: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: me as never,
    location: room as never,
    commandText: verb,
    executionId: 't',
    commandId: 't',
    verb,
    command: CommandDefinition.fromYaml(`verbs: [${verb}]\ncontroller: x\ndescription: d\n`, '<test>'),
  });
}
/** What it was refused for, if it was. */
const refused = (c: CommandContext): string | undefined =>
  (c.getNotes().find((n) => n.kind === 'refused' || n.kind === 'controller-rejected' || n.kind === 'empty-result') as
    | { reason?: string; kind: string }
    | undefined)?.reason;

async function get(word: string, from: Stuff, n?: number): Promise<CommandContext> {
  const c = context('get');
  const targets = { stuff: [], raw: word, ...(n ? { quantity: { value: { kind: 'count', n }, mode: 'lenient' } } : {}) };
  await TestHarnessApi.actAs(me, () => makeStuff(() => new GetController()).execute({ targets, source: ref(from, 'it') } as never, c));
  return c;
}
async function cut(food: Stuff, knife: boolean): Promise<CommandContext> {
  const c = context('cut');
  const tools = knife ? many(makeTool('cutting')) : many();
  await TestHarnessApi.actAs(me, () => makeStuff(() => new CutController()).execute({ target: ref(food, 'it'), tools } as never, c));
  return c;
}

describe('a portion, in words', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installShapes();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => 1000);
    bread = makeStuff(() => {
      const m = new SolidFood();
      m.setName('bread');
      m.setDensity(Quantity.of(600, 'kg/m³'));
      return m;
    }) as unknown as Material;
    vi.spyOn(StuffApi, 'clone').mockImplementation((async () => makeStuff(() => new PortionedFood())) as unknown as typeof StuffApi.clone);
    room = makeStuff(() => new Location());
    ({ me, plan } = makeBody());
    vi.spyOn(me, 'describeFor').mockReturnValue('Iffy');
    ContainmentApi.move(me, room);
    self = [];
    peers = [];
    const chain = {
      topic: () => chain,
      toSelf: (m: Mml) => (self.push(Mml.flatten(String(m))), chain),
      toPeers: (m: Mml) => (peers.push(Mml.flatten(String(m))), chain),
      send: () => undefined,
    };
    vi.spyOn(MessageApi, 'scene').mockReturnValue(chain as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('⭐⭐ the pizza: cut, cut again, a slice, and what the room sees', async () => {
    const pizza = whole('red pizza', 'pizza', 8, 'slice');
    await cut(pizza, true);
    expect(refused(await cut(pizza, true))).toBe('already-cut');
    await get('slice', pizza);
    expect(self).toEqual(['You cut the pizza into eight slices.', 'You take a slice of red pizza.']);
    expect(peers).toEqual([expect.stringMatching(/ cuts the pizza into slices\.$/), expect.stringMatching(/ takes a slice of red pizza\.$/)]);
  });

  it('⭐ no knife: pulled apart, and a roast is torn', async () => {
    await cut(whole('red pizza', 'pizza', 8, 'slice'), false);
    await cut(whole('roast', 'roast', 4, 'piece'), false);
    await cut(whole('roast', 'roast', 4, 'piece'), true);
    expect(self).toEqual([
      'You pull the pizza apart into eight ragged slices.',
      'You tear the roast into rough pieces.',
      'You cut the roast into four pieces.',
    ]);
  });

  it('⭐ one nobody has cut: pulled off, and only the first', async () => {
    const pizza = whole('red pizza', 'pizza', 8, 'slice');
    await get('slice', pizza);
    await get('slice', pizza);
    expect(self).toEqual(['You pull off a ragged slice of red pizza.', 'You take a slice of red pizza.']);
    expect(peers[0]).toMatch(/ takes a slice of red pizza\.$/);
  });

  it('several by number, until there is none left', async () => {
    const pizza = whole('red pizza', 'pizza', 2, 'slice');
    pizza.setDivision('neat');
    const c = await get('slices', pizza, 3);
    expect(self).toEqual(['You take a slice of red pizza.', 'You take a slice of red pizza.']);
    expect(c.getNotes()).toContainEqual(expect.objectContaining({ reason: 'none-left' }));
    expect(me.getContents()).toHaveLength(2);
  });

  it('⭐ hands full says the shipped line and takes nothing', async () => {
    hold(me, plan, tool('mug', 0.3), 'hand:right');
    hold(me, plan, tool('lantern', 1), 'hand:left');
    const pizza = whole('red pizza', 'pizza', 8, 'slice');
    expect(refused(await get('slice', pizza))).toBe('nowhere-to-carry');
    expect(self.join()).toMatch(/^Your hands are full — .* — and the slice of red pizza has nowhere to go/);
    expect((pizza as unknown as Portioned).getPortionsLeft()).toBe(8);
  });

  it('a word that is not one of its portions is looked for as ever', async () => {
    const pizza = whole('red pizza', 'pizza', 8, 'slice');
    await get('crust', pizza);
    expect(self).toEqual([expect.stringMatching(/^You don't find any 'crust' in/)]);
  });
});
