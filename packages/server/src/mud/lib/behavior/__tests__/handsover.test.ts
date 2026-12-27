/**
 * ⭐ What was made for you is put in your hands: a real rack, a piece kept on
 * it to order, and whoever stands at the post. Nothing leaves before it is
 * finished, its owner is the only one it goes to, and it goes once.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { brain as handsover } from '../handsover';
import type { BrainContext } from '../brain';
import type Fauna from '../../species/Fauna';
import { Character } from '../../character/Character';
import Place from '../../stuff/Place';
import type { Stuff } from '../../stuff/Stuff';
import Locker from '../../../platform/thing/Locker';
import ChattelRegistry from '../../../platform/idea/registry/ChattelRegistry';
import { ContainmentApi } from '../../../api/containment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MessageApi } from '../../../api/message';
import { Quantity } from '../../quantity';
import { WorldClockApi } from '../../../api/worldclock';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, makeStuffAtPath, withRootContext } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { installBankingHarness, teardownBankingHarness } from '../../banking/__tests__/banking-test-harness';
import { forgetFabrics } from '../../material/__tests__/fabrics';
import { shoes, standPeoples, type People, type Piece } from '../../slot/__tests__/sized-people';

class Shopper extends Character {}

const RACK = '/test/shop/rack';
let peoples: Record<People, Fauna>;
let room: Place;
let rack: Locker;
let maker: Shopper;
let nowS: number;
let handed: string[];
let spoken: string[];

function person(name: string, foot = 1): Shopper {
  const c = makeStuffAtPath(() => new Shopper(), `/test/people/${name}`);
  c.setSpecies(peoples.human);
  c.setBornFoot(peoples.human.getFootMean() * foot);
  ContainmentApi.move(c, room);
  return c;
}
/** A pair made to `owner`'s foot, theirs, finished a day from now. */
async function ordered(owner: Shopper): Promise<Piece> {
  const pair = shoes();
  expect(pair.cutToBody(owner)).toBe(true);
  await withRootContext(null, 'handsover.test', async () => {
    ExecutionContextApi.tagActingAuthor(owner);
    await pair.stampChattel(owner);
    rack.keepForOwner(pair, owner, nowS + 86_400);
  });
  return pair;
}
function ctx(config: Record<string, unknown> = {}, subject?: Stuff, host: Shopper = maker): BrainContext {
  return {
    host,
    config: { from: RACK, ...config },
    state: {},
    ...(subject ? { perceived: { frame: {} as never, subject } } : {}),
    trigger: { source: subject ? 'witness' : 'candidate', raw: subject ? 'arrival' : 'candidate' },
    say: (text: string) => void spoken.push(text),
    emote: async () => {},
    emoteFree: () => {},
    go: async () => false,
    goTo: async () => false,
    knows: () => false,
  };
}

beforeEach(async () => {
  installBankingHarness();
  installV1QuantityMarshallers();
  nowS = 1_000_000;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(nowS, 's'));
  peoples = standPeoples();
  const reg = makeStuffAtPath(() => new ChattelRegistry(), '/platform/idea/registry/ChattelRegistry');
  await reg.onCreate();
  room = makeStuff(() => new Place());
  rack = makeStuffAtPath(() => new Locker(), RACK);
  ContainmentApi.move(rack, room);
  maker = person('maker');
  handed = [];
  spoken = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    for (const k of ['topic', 'toSelf', 'toPeers']) b[k] = () => b;
    b.toTarget = (_who: unknown, m: unknown) => (handed.push(String(m).replace(/<[^>]+>/g, '')), b);
    b.send = () => {};
    return b as never;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  forgetFabrics();
  teardownBankingHarness();
  StuffApi.clearAll();
});

describe('a piece made to order', () => {
  it('waits until it is finished, and nobody has it off the rack before then: not a passer-by, not its owner', async () => {
    const owner = person('owner');
    const pair = await ordered(owner);
    expect(rack.unfinishedFor(owner)).toEqual([pair]);
    expect(rack.finishedFor(owner)).toEqual([]);
    expect(rack.releases(pair)).toEqual({ ok: false, reason: 'commission-not-ready' });
    expect(rack.canRemoveContainable(pair, owner)).toEqual({ ok: false, reason: 'commission-not-ready' });
    expect(rack.handToOwner(owner)).toEqual([]);
    expect(pair.getContainer()).toBe(rack);

    nowS += 86_400;
    expect(rack.unfinishedFor(owner)).toEqual([]);
    expect(rack.releases(pair)).toBeNull();
    expect(rack.canRemoveContainable(pair, owner)).toEqual({ ok: true });
    expect(rack.canRemoveContainable(pair, person('thief')).ok).toBe(false);
  });

  it('a thing LEFT here is nobody\'s order: it is given back at any time and never handed out', async () => {
    const owner = person('owner');
    const pair = shoes();
    await pair.stampChattel(owner);
    ContainmentApi.move(pair, rack);
    rack.recordHolding(pair.getChattelId(), owner.getIdentityPath()!);
    expect(rack.releases(pair)).toBeNull();
    expect(rack.finishedFor(owner)).toEqual([]);
    expect(rack.handToOwner(owner)).toEqual([]);
  });
});

describe('the hand at the post', () => {
  it('hands it to its owner when they come back, once, and to nobody else — months late as well as a day', async () => {
    const owner = person('owner', 1.03);
    const other = person('other');
    const pair = await ordered(owner);
    nowS += 86_400 * 90;
    expect(handsover.urgency(ctx()).band).toBe('pressing');
    handsover.act(ctx({}, other));
    expect(pair.getContainer()).toBe(rack);
    handsover.act(ctx({}, owner));
    expect(pair.getContainer()).toBe(owner);
    expect(handed).toHaveLength(1);
    expect(handed[0]).toMatch(/hands you .* made to your foot\.$/);
    expect(await pair.chattelOwner()).toMatchObject({ templatePath: owner.getIdentityPath() });
    // Both triggers ask; there is nothing left to give.
    handsover.act(ctx({}, owner));
    handsover.act(ctx());
    expect(handed).toHaveLength(1);
    expect(rack.heldGoods).toEqual([]);
    expect(handsover.urgency(ctx()).band).toBe('idle');
  });

  it('two hands on shift see one customer in: one hands it over, the other has nothing to give', async () => {
    const owner = person('owner');
    const second = person('second');
    const pair = await ordered(owner);
    nowS += 86_400;
    const holding = rack.holdingFor(pair.getChattelId());
    expect(holding).not.toBeNull();
    const early = { early: 'Not yet. Tomorrow.' };
    for (const hand of [maker, second]) handsover.act(ctx(early, owner, hand));
    for (const hand of [second, maker]) handsover.act(ctx({}, undefined, hand));
    expect(handed).toHaveLength(1);
    expect(spoken).toEqual([]);
    expect(owner.getContents().filter((t) => t === pair)).toHaveLength(1);
    expect(rack.holdingFor(pair.getChattelId())).toBeNull();
    expect(rack.getContents()).not.toContain(pair);
  });

  it('out of the door and in again in the same moment, it is given once; a second order is its own pair', async () => {
    const owner = person('owner');
    const street = makeStuff(() => new Place());
    const first = await ordered(owner);
    nowS += 86_400;
    const next = await ordered(owner);
    for (let i = 0; i < 3; i++) {
      handsover.act(ctx({}, owner));
      ContainmentApi.move(owner, street);
      // Gone again before the hand has turned round: nothing is given to an empty doorway.
      handsover.act(ctx({}, owner));
      ContainmentApi.move(owner, room);
    }
    expect(handed).toHaveLength(1);
    expect(first.getContainer()).toBe(owner);
    expect(next.getContainer()).toBe(rack);
    expect(rack.heldGoods.map((h) => h.itemChattelId)).toEqual([next.getChattelId()]);
    nowS += 86_400;
    handsover.act(ctx({}, owner));
    expect(handed).toHaveLength(2);
    expect(rack.heldGoods).toEqual([]);
  });

  it('come back too soon, you are told so; with nothing on order, nothing is said', async () => {
    const owner = person('owner');
    const early = { early: 'Not yet. Tomorrow.' };
    handsover.act(ctx(early, owner));
    expect(spoken).toEqual([]);
    await ordered(owner);
    handsover.act(ctx(early, owner));
    expect(spoken).toEqual(['Not yet. Tomorrow.']);
    // The beat that looks for a finished piece says nothing.
    handsover.act(ctx(early));
    expect(spoken).toHaveLength(1);
    expect(handed).toEqual([]);
  });
});
