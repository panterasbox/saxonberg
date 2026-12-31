/**
 * ⭐ Food held out to a person (food-and-drink G8, drive 29): they are asked, an
 * NPC answers for itself, and a yes is one mouthful. Asleep or full, nobody is
 * asked at all; a made body has no use for it; and an animal is offered food
 * exactly as it always was.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import OfferController from '../../../platform/idea/cmd/inventory/OfferController';
import { Character } from '../../character/Character';
import { NPC } from '../../npc/NPC';
import PrimaryAvatar from '../../../platform/agent/PrimaryAvatar';
import SolidFood from '../../../platform/idea/material/SolidFood';
import Provision from '../../../platform/thing/Provision';
import Location from '../../place/Location';
import type Material from '../../material/Material';
import type { Stuff } from '../../stuff/Stuff';
import { Quantity } from '../../quantity';
import { CommandDefinition } from '../../command/CommandDefinition';
import { CommandApi } from '../../../api/command';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { ContainmentApi } from '../../../api/containment';
import { WorldClockApi } from '../../../api/worldclock';
import { MessageApi } from '../../../api/message';
import { NarrativeApi } from '../../../api/narrative';
import { SpeciesApi } from '../../../api/species';
import { TestHarnessApi } from '../../../api/test-harness';
import { PromptCancelledError } from '../../../api/prompt';
import { ScheduleApi } from '../../../api/schedule';
import type { Contacts } from '../../social/Contacts';
import type { Mml } from '../../../api/mml';
import type { BeatOccurrence } from '../../narrative/Beat';
import { CarriedLoads } from '../../cleanliness/CarriedLoads';
import '../../../platform/idea/registry/WorldClockRegistry';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { METABOLIC_DEFAULTS } from '../Metabolic';

class Person extends Character {}

let seq = 0;
let room: Location;
let self: string[];
let target: string[];
let peers: string[];
let refused: string[];
let beats: BeatOccurrence[];

/** Names out of the markup: `<person …>Iffy</person>` reads as what it wraps. */
const plain = (m: Mml): string => m.toString().replace(/<[^>]*>/g, '');

function person(cls: typeof Person | typeof NPC | typeof PrimaryAvatar = Person): Character {
  seq += 1;
  const p = makeStuffAtPath(() => new (cls as typeof Person)(), `/test/offer/agent/p-${seq}`) as Character;
  p.setMass(Quantity.of(70, 'kg'));
  ContainmentApi.move(p as never, room as never);
  return p;
}

function loaf(): Provision {
  seq += 1;
  const bread = makeStuffAtPath(() => {
    const m = new SolidFood();
    m.setName('bread');
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    m.setNutrients(['carb']);
    m.setNutrientAmounts({ carb: 90_000 });
    return m;
  }, `/test/offer/idea/material/bread-${seq}`) as unknown as Material;
  const l = makeStuff(() => new Provision());
  l.setShortDescription('bun');
  l.setMaterial(bread);
  l.setMass(Quantity.of(0.4, 'kg'));
  ContainmentApi.move(l as never, room as never);
  return l;
}

async function offer(from: Character, food: Stuff, to: Stuff): Promise<void> {
  const ctx = CommandApi.createCommandContext({
    commandGiver: from as never,
    location: room as never,
    commandText: 'offer',
    executionId: 't',
    commandId: 't',
    verb: 'offer',
    command: CommandDefinition.fromYaml('verbs: [offer]\ncontroller: Noop\ndescription: stub\n', '<test>'),
  });
  vi.spyOn(ctx, 'refuse').mockImplementation((r) => void refused.push(r.reason));
  await TestHarnessApi.actAs(from, () =>
    makeStuff(() => new OfferController()).execute(
      { food: { stuff: food, raw: 'bun' }, recipient: { stuff: to, raw: 'them' } } as never,
      ctx,
    ),
  );
}

beforeEach(() => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  WorldClockApi._resetForTesting();
  self = [];
  target = [];
  peers = [];
  refused = [];
  beats = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const chain = {
      topic: () => chain,
      toSelf: (m: Mml) => (self.push(plain(m)), chain),
      toPeers: (m: Mml) => (peers.push(plain(m)), chain),
      toTarget: (_t: Stuff, m: Mml) => (target.push(plain(m)), chain),
      send: () => undefined,
    };
    return chain as never;
  });
  vi.spyOn(NarrativeApi, 'occurred').mockImplementation(async (...all: BeatOccurrence[]) => void beats.push(...all));
  room = makeStuffAtPath(() => new Location(), '/test/offer/place/hall');
});
afterEach(() => {
  WorldClockApi._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('food held out to a person', () => {
  /** A person at a keyboard who answers `say`. */
  function answering(say: () => Promise<boolean>): { p: Character; asked: ReturnType<typeof vi.fn> } {
    const p = person(PrimaryAvatar);
    const asked = vi.fn(say);
    (p as unknown as { getInteractives(): unknown }).getInteractives = () => new Set([{ promptConfirm: asked }]);
    return { p, asked };
  }

  it('⭐ a yes is one mouthful, theirs to swallow and yours to have fed them', async () => {
    const [from, food] = [person(), loaf()];
    const { p, asked } = answering(async () => true);
    await offer(from, food, p);
    expect(asked.mock.calls[0]![0]).toMatch(/holds out a bun to you\. Eat it\?$/);
    expect(asked.mock.calls[0]![2]).toEqual({ lapsesInMs: 30_000 });
    expect(self[0]).toMatch(/^You hold out the bun to /);
    expect(peers[0]).toMatch(/ holds out the bun to /);
    expect(self[1]).toMatch(/ takes a mouthful\.$/);
    expect(target[0]).toMatch(/ holds out a bun to you\.$/);
    expect(target[1]).toBe('You take a mouthful of the bun.');
    expect(peers[1]).toMatch(/ takes a mouthful\.$/);
    expect(food.getMass().rawValue()).toBeCloseTo(0.36, 9);
    expect(p.solidVolume).toBeCloseTo(0.04, 9);
    expect(from.solidVolume).toBe(0);
    expect(beats).toMatchObject([
      { beat: 'provide', roles: { provider: from.getIdentityPath(), provided: p.getIdentityPath() }, params: { needy: false } },
    ]);
  });

  it('a no, and no answer: nothing goes down', async () => {
    const [from, food] = [person(), loaf()];
    await offer(from, food, answering(async () => false).p);
    expect(self[1]).toMatch(/ shakes their head\.$/);
    expect(peers[1]).toMatch(/ shakes their head\.$/);
    expect(target.pop()).toBe('You shake your head.');
    self = [];
    await offer(from, food, answering(async () => Promise.reject(new PromptCancelledError('cancelled'))).p);
    expect(self[1]).toMatch(/ doesn't take it\.$/);
    self = [];
    // Nobody at the keyboard is no answer either.
    await offer(from, food, person());
    expect(self[1]).toMatch(/ doesn't take it\.$/);
    expect(food.getMass().rawValue()).toBe(0.4);
    expect(beats).toEqual([]);
  });

  it('⛔ from somebody they block they are never asked, and it goes unanswered no sooner than any other', async () => {
    const [from, food] = [person(), loaf()];
    const { p, asked } = answering(async () => true);
    vi.spyOn(p as unknown as Contacts, 'blocks').mockImplementation((who) => who === from);
    let lapse = (): void => undefined;
    const waits = vi.spyOn(ScheduleApi, 'schedule').mockImplementation((_ms, fn) => ((lapse = fn), {} as never));
    const offered = offer(from, food, p);
    await vi.waitFor(() => expect(waits).toHaveBeenCalledWith(30_000, expect.any(Function)));
    // Held out, and so far nothing: what anybody sees who is not answered.
    expect(self).toHaveLength(1);
    lapse();
    await offered;
    expect(self[1]).toMatch(/ doesn't take it\.$/);
    expect(asked).not.toHaveBeenCalled();
    expect(food.getMass().rawValue()).toBe(0.4);
    waits.mockRestore();
    await offer(person(), food, p);
    expect(asked).toHaveBeenCalledOnce();
  });

  it('⭐ whoever took their time finds it gone, or you gone: no mouthful', async () => {
    const [from, food] = [person(), loaf()];
    const yard = makeStuffAtPath(() => new Location(), '/test/offer/place/yard');
    const { p } = answering(async () => {
      ContainmentApi.move(from as never, yard as never);
      return true;
    });
    await offer(from, food, p);
    expect(self[1]).toMatch(/ doesn't take it\.$/);
    expect(p.solidVolume).toBe(0);
  });

  it('asleep or full, they are not asked', async () => {
    const [from, food] = [person(), loaf()];
    const { p, asked } = answering(async () => true);
    vi.spyOn(p, 'getConsciousness').mockReturnValue('asleep');
    await offer(from, food, p);
    vi.mocked(p.getConsciousness).mockReturnValue('conscious');
    p.setSolidVolume(METABOLIC_DEFAULTS.SOLID_CAP_LITRES);
    await offer(from, food, p);
    expect(refused).toEqual(['offer-cannot-eat', 'offer-full']);
    // ⭐ In the offerer's words for them: a stranger's name is not given away.
    vi.spyOn(p, 'describeFor').mockReturnValue('a tall woman');
    expect(p.offerTerms(food, from)).toMatchObject({ facts: { who: 'a tall woman' } });
    expect(asked).not.toHaveBeenCalled();
    expect(self).toEqual([]);
  });

  it('⭐ a made body has no use for it, and cannot eat for itself either', async () => {
    const [from, food] = [person(), loaf()];
    const made = person(NPC);
    vi.spyOn(made, 'isMadeBody').mockReturnValue(true);
    await offer(from, food, made);
    expect(refused).toEqual(['offer-no-use']);
    expect(await TestHarnessApi.actAs(made, () => made.eat(food))).toEqual({ ok: false, reason: 'not-an-eater' });
    expect(food.getMass().rawValue()).toBe(0.4);
  });

  it('an NPC says at once: yes when it is hungry, else by what it expects to like', async () => {
    const [from, food] = [person(), loaf()];
    const npc = person(NPC);
    const likes = vi.spyOn(npc, 'expectedLiking').mockReturnValue(-0.2);
    npc.settleMouthful = async () => undefined;
    const { PerceptionApi } = await import('../../../api/perception');
    vi.spyOn(PerceptionApi, 'modalityByName').mockReturnValue({ flavorOf: () => undefined } as never);
    await offer(from, food, npc);
    expect(self[1]).toMatch(/ shakes their head\.$/);
    likes.mockReturnValue(0.6);
    await offer(from, food, npc);
    expect(self[3]).toMatch(/ takes a mouthful\.$/);
    likes.mockReturnValue(-0.2);
    npc.adjustReserve('satiation', Quantity.of(-70, '%'));
    await offer(from, food, npc);
    expect(self[5]).toMatch(/ takes a mouthful\.$/);
  });

  it('⭐ dirty hands carry what they carry, into it and into them', async () => {
    const [from, food] = [person(), loaf()];
    const { p } = answering(async () => true);
    vi.spyOn(from, 'handInoculum').mockReturnValue(new CarriedLoads({ dysentery: { load: 0.4, from: '/x', actId: null } }));
    const swallowed = vi.spyOn(p, 'ingest');
    await offer(from, food, p);
    expect(food.getPathogenLoads().dysentery).toBeCloseTo(0.4, 9);
    expect(swallowed.mock.calls[0]![3]?.pathogens?.dysentery).toBeCloseTo(0.4, 9);
  });
});

describe('an animal, as it always was', () => {
  beforeEach(() => vi.spyOn(SpeciesApi, 'preloadAnatomy').mockResolvedValue(undefined as never));

  function cat(over: Record<string, unknown>): Stuff {
    const c = person();
    const real = MixinApi.isBonded.bind(MixinApi);
    vi.spyOn(MixinApi, 'isBonded').mockImplementation(((o: Stuff) => o.stuffId === c.stuffId || real(o)) as never);
    const dining = MixinApi.isDining.bind(MixinApi);
    vi.spyOn(MixinApi, 'isDining').mockImplementation(((o: Stuff) => o.stuffId !== c.stuffId && dining(o)) as never);
    Object.assign(c, { canEat: () => true, offerRung: () => 'hand', wouldEat: () => true, takesFromHand: () => true, ...over });
    return c;
  }

  it('takes it, turns away, or waits until you step back', async () => {
    const [from, food] = [person(), loaf()];
    await offer(from, food, cat({ eatFood: async () => true }));
    expect(self.pop()).toMatch(/ takes it from your hand\.$/);
    expect(peers.pop()).toMatch(/ takes food from .*'s hand\.$/);
    await offer(from, food, cat({ wouldEat: () => false }));
    expect(self.pop()).toMatch(/ sniffs at it and turns away\.$/);
    await offer(from, food, cat({ offerRung: () => 'after-you-go' }));
    expect(self.pop()).toBe('You set a bun down. It waits until you step back.');
    await offer(from, food, cat({ canEat: () => false }));
    expect(self.pop()).toBe("It won't eat that.");
  });

  it('a stool is no more an animal than it was', async () => {
    const from = person();
    const stool = loaf();
    await offer(from, loaf(), stool);
    expect(self).toEqual(["That isn't an animal you can offer food to."]);
  });
});
