/**
 * ⭐ A meal (food-and-drink D46–D49): sitting down, it goes down a bite at a
 * time and feeds exactly what the same food feeds eaten at once; whatever ends
 * it says one line and leaves the food as eaten so far; and the room hears two
 * lines, never a bite.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Character } from '../../character/Character';
import SolidFood from '../../../platform/idea/material/SolidFood';
import Provision from '../../../platform/thing/Provision';
import PortionedFood from '../../../platform/thing/PortionedFood';
import CraftVessel from '../../../platform/thing/CraftVessel';
import Fitting from '../../../platform/thing/Fitting';
import Location from '../../place/Location';
import type Material from '../../material/Material';
import type { Stuff } from '../../stuff/Stuff';
import { Quantity } from '../../quantity';
import { Postures } from '../../slot/Postured';
import { StuffApi } from '../../../api/stuff';
import { SchedulerApi, type DurativeActivity } from '../../../api/scheduler';
import { ContainmentApi } from '../../../api/containment';
import { WorldClockApi } from '../../../api/worldclock';
import { MessageApi } from '../../../api/message';
import { NarrativeApi } from '../../../api/narrative';
import { TestHarnessApi } from '../../../api/test-harness';
import type { Mml } from '../../../api/mml';
import type { BeatOccurrence } from '../../narrative/Beat';
import '../../../platform/idea/registry/WorldClockRegistry';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest, withRootContext } from '../../security/__tests__/test-setup';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { EventApi } from '../../../api/event';
import { Stuff as StuffBase } from '../../stuff/Stuff';
import { AppLogic } from '../../../platform/idea/api/AppLogic';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { METABOLIC_DEFAULTS } from '../Metabolic';
import { MEAL_TYPE } from '../MealEngagement';
import { StackableMixin } from '../../stuff/Stackable';
import Good from '../../stuff/Good';

class Diner extends Character {}
class Heap extends StackableMixin(Good) {}

let seq = 0;
let room: Location;
let self: string[];
let peers: string[];
let beats: BeatOccurrence[];

function matter(density = 1000): Material {
  seq += 1;
  return makeStuffAtPath(() => {
    const m = new SolidFood();
    m.setName('stew');
    m.setKeywords(['stew']);
    m.setDensity(Quantity.of(density, 'kg/m³'));
    m.setNutrients(['carb']);
    m.setNutrientAmounts({ carb: 90_000 });
    return m;
  }, `/test/meal/idea/material/stew-${seq}`) as unknown as Material;
}

function diner(posture: string = Postures.Sit): Diner {
  seq += 1;
  const d = makeStuffAtPath(() => new Diner(), `/test/meal/agent/diner-${seq}`) as Diner;
  d.setMass(Quantity.of(70, 'kg'));
  ContainmentApi.move(d as never, room as never);
  d.setPosture(posture);
  return d;
}

function bowl(litres = 0.4, maker = ''): CraftVessel {
  const material = matter();
  const d = makeStuff(() => new CraftVessel());
  (d as unknown as { interiorBulk: boolean }).interiorBulk = true;
  d.setInteriorCapacity(Quantity.of(2, 'L'));
  d.setShortDescription('bowl');
  (d as unknown as { interiorMaterial: string }).interiorMaterial = material.getTemplatePath()!;
  d.getBulk('interior').setAmount(Quantity.of(litres, 'L'));
  if (maker) d.getBulk('interior').setPayload({ maker });
  ContainmentApi.move(d as never, room as never);
  return d;
}

function pizza(kg = 0.8, portions = 8): PortionedFood {
  const p = makeStuff(() => new PortionedFood());
  p.setShortDescription('red pizza');
  p.setKeywords(['pizza']);
  p.setMaterial(matter());
  p.setMass(Quantity.of(kg, 'kg'));
  p.setPortions(portions);
  p.setPortionNoun('slice');
  p.setDivision('neat');
  ContainmentApi.move(p as never, room as never);
  return p;
}

const litresIn = (d: CraftVessel): number => d.getBulk('interior').getAmount().rawValue();
const meal = (d: Diner): DurativeActivity => d.getEngagementByType(MEAL_TYPE) as DurativeActivity;
/** The rest of the promises a tick set off. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
  await new Promise((r) => setImmediate(r));
};
const passes = async (gameS: number): Promise<void> => {
  WorldClockApi._advanceForTesting(WorldClockApi.toRealSeconds(gameS) * 1000);
  await settle();
};
const as = <T,>(who: Diner, fn: () => Promise<T>): Promise<T> => TestHarnessApi.actAs(who, fn);

/** The scheduler hears of its host's end through it. */
async function standEvents(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    StuffBase._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

beforeEach(async () => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  WorldClockApi._resetForTesting();
  SchedulerApi._clearAllForTesting();
  EventApi._clearAllForTesting();
  await standEvents();
  self = [];
  peers = [];
  beats = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const chain = {
      topic: () => chain,
      toSelf: (m: Mml) => (self.push(m.toString()), chain),
      toPeers: (m: Mml) => (peers.push(m.toString()), chain),
      toTarget: () => chain,
      send: () => undefined,
    };
    return chain as never;
  });
  vi.spyOn(NarrativeApi, 'occurred').mockImplementation(async (...all: BeatOccurrence[]) => void beats.push(...all));
  room = makeStuffAtPath(() => new Location(), '/test/meal/place/cafe');
});
afterEach(() => {
  SchedulerApi._clearAllForTesting();
  EventApi._clearAllForTesting();
  WorldClockApi._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a meal', () => {
  it('⭐ sitting, a helping goes down a bite at a time and feeds what one swallow does, to the gram', async () => {
    const sitting = diner();
    const standing = diner(Postures.Stand);
    const [slow, fast] = [bowl(), bowl()];
    const out = await as(sitting, () => sitting.eat(slow));
    expect(out).toMatchObject({ ok: true, what: 'a bowl of stew' });
    expect(out.ok && out.meal).toBeTruthy();
    // The first bite is gone, and only that.
    expect(litresIn(slow)).toBeCloseTo(0.36, 9);
    // Twenty game minutes for a full one.
    expect(meal(sitting).duration / 1000).toBeCloseTo(1200, 6);
    await as(standing, () => standing.eat(fast));
    expect(litresIn(fast)).toBe(0);

    const fed = vi.spyOn(sitting, 'ingest');
    await passes(1201);
    expect(litresIn(slow)).toBe(0);
    const swallowed = 0.04 + fed.mock.calls.reduce((sum, c) => sum + c[1].rawValue(), 0);
    expect(swallowed).toBeCloseTo(0.4, 9);
    expect(sitting.getEngagements()).toEqual([]);
  });

  it('⭐ the bites come to one swallow in every pool: food, poison and germ alike', async () => {
    const [a, b] = [diner(), diner(Postures.Stand)];
    const payload = { formedToxins: [{ type: 'ptomaine', amount: 700 }], makeup: [] };
    const intake = (d: Diner): Record<string, number> => ({ ...d.digestionPools });
    const material = matter();
    for (let i = 0; i < 10; i++) a.ingest(material, Quantity.of(0.04, 'L'), 'solid', payload, 0.4, 0.1);
    b.ingest(material, Quantity.of(0.4, 'L'), 'solid', payload, 0.4);
    const [inBites, atOnce] = [intake(a), intake(b)];
    expect(Object.keys(inBites).sort()).toEqual(Object.keys(atOnce).sort());
    for (const k of Object.keys(atOnce)) expect(inBites[k]).toBeCloseTo(atOnce[k]!, 6);
    expect(atOnce.ptomaine).toBeGreaterThan(0);
  });

  it('⭐ finished: one line to them, two to the room, and never a bite', async () => {
    const d = diner();
    await as(d, () => d.eat(pizza()));
    expect(self).toEqual([]); // how it starts is the verb's to say
    await passes(400);
    expect(peers).toEqual([]);
    await passes(900);
    expect(self).toEqual(['You finish the slice.']);
    expect(peers).toHaveLength(1);
    expect(peers[0]).toContain('finishes the slice.');
  });

  it('a slice off a whole is a slice gone, with no bite out of the rest', async () => {
    const d = diner();
    const pie = pizza();
    await as(d, () => d.eat(pie));
    await passes(1201);
    expect(pie.getPortionsLeft()).toBe(7);
    expect(pie.getMass().rawValue()).toBeCloseTo(0.7, 9);
    expect(pie.getBites()).toBe(0);
  });

  it('⭐ one off a heap: left after a bite it is still there, bitten, and the heap is one fewer', async () => {
    const d = diner();
    const material = matter();
    const made = (): Heap => {
      const h = makeStuff(() => new Heap());
      h.setShortDescription('rusk');
      h.setMaterial(material);
      h.setMass(Quantity.of(0.4, 'kg'));
      return h;
    };
    const heap = made();
    stampTemplatePathForTest(heap, '/test/meal/thing/rusk');
    heap.setQuantity(3);
    ContainmentApi.move(heap as never, room as never);
    vi.spyOn(StuffApi, 'clone').mockImplementation(async () => made() as never);
    const heaps = (): number[][] =>
      room.getContents().filter((t): t is Heap => t instanceof Heap).map((h) => [h.getQuantity(), Number(h.getMass().rawValue().toFixed(6))]);
    await as(d, () => d.eat(heap));
    await passes(1);
    await as(d, async () => SchedulerApi.cancelByType(d, 'eating'));
    expect(heaps()).toEqual([[2, 0.4], [1, 0.36]]);
    // Eaten to the end there is nothing left of one.
    await as(d, () => d.eat(heap));
    await passes(1201);
    expect(heaps()).toEqual([[1, 0.4], [1, 0.36]]);
  });

  it('what is bigger than a sitting is left, and says so', async () => {
    const d = diner();
    const ham = makeStuff(() => new Provision());
    ham.setShortDescription('ham');
    ham.setMaterial(matter());
    ham.setMass(Quantity.of(3, 'kg'));
    ContainmentApi.move(ham as never, room as never);
    await as(d, () => d.eat(ham));
    await passes(1201);
    expect(ham.getMass().rawValue()).toBeCloseTo(2.6, 6);
    expect(self).toEqual(['You leave the rest of the ham.']);
  });

  it('a scrap takes less time, and a small helping less than a full one', async () => {
    const [d, e] = [diner(), diner()];
    await as(d, () => d.eat(bowl(0.05)));
    expect(meal(d).duration / 1000).toBeLessThan(450);
    await as(e, () => e.eat(bowl(0.2)));
    expect(meal(e).duration / 1000).toBeCloseTo(990, 6);
  });

  it('on their feet, in the saddle or in a hurry it goes down at once', async () => {
    for (const posture of [Postures.Stand, Postures.Mounted]) {
      const d = diner(posture);
      const b = bowl();
      const out = await as(d, () => d.eat(b));
      expect(out.ok && out.meal).toBeUndefined();
      expect(litresIn(b)).toBe(0);
    }
    const d = diner();
    const b = bowl();
    await as(d, () => d.eat(b, [], { quick: true }));
    expect(litresIn(b)).toBe(0);
  });

  it('one thing at a time', async () => {
    const d = diner();
    await as(d, () => d.eat(bowl()));
    expect(await as(d, () => d.eat(pizza()))).toEqual({ ok: false, reason: 'already-eating', facts: { what: 'stew' } });
    expect(d.currentMeal()).toMatchObject({ named: 'a bowl of stew', noun: 'stew' });
    expect(d.getMarkupLong(diner() as unknown as Stuff)).toMatch(/^[A-Z<].* is eating a bowl of stew\.$/m);
  });

  describe('⭐ every way it ends (D49)', () => {
    async function halfway(b = bowl()): Promise<{ d: Diner; b: CraftVessel }> {
      const d = diner();
      await as(d, () => d.eat(b));
      await passes(600);
      expect(litresIn(b)).toBeLessThan(0.3);
      expect(litresIn(b)).toBeGreaterThan(0.1);
      self = [];
      peers = [];
      return { d, b };
    }
    const LEFT = 'You leave the rest of the stew.';

    async function ends(d: Diner, b: CraftVessel, line: string): Promise<void> {
      await settle();
      expect(self).toEqual([line]);
      expect(peers).toHaveLength(1);
      expect(peers[0]).toContain('leaves the rest.');
      expect(d.currentMeal()).toBeNull();
      const left = litresIn(b);
      await passes(1300);
      expect(litresIn(b)).toBe(left);
      expect(self).toHaveLength(1);
    }

    it('cancel', async () => {
      const { d, b } = await halfway();
      await as(d, async () => SchedulerApi.cancelByType(d, 'eating'));
      await ends(d, b, LEFT);
    });

    it.each([Postures.Stand, Postures.Lie, Postures.Mounted])('standing, lying down or mounting (%s)', async (posture) => {
      const { d, b } = await halfway();
      d.setPosture(posture);
      await ends(d, b, LEFT);
    });

    it('carried off out of the room', async () => {
      const { d, b } = await halfway();
      ContainmentApi.move(d as never, makeStuffAtPath(() => new Location(), '/test/meal/place/yard') as never);
      await passes(200);
      await ends(d, b, LEFT);
    });

    it('out cold', async () => {
      const { d, b } = await halfway();
      vi.spyOn(d, 'getConsciousness').mockReturnValue('unconscious');
      await passes(200);
      await ends(d, b, LEFT);
    });

    it('attacked: a fight takes the hands', async () => {
      const { d, b } = await halfway();
      d.onSessionEntered({} as never);
      await ends(d, b, LEFT);
    });

    it('other work for the same hands, which starts', async () => {
      const { d, b } = await halfway();
      const work = {
        engagementId: '', type: 'test-kneading', actor: d, startedAt: 0, slots: new Set(['hands'] as const),
        interruptibleBy: new Set<never>(), cancelable: true, duration: 10_000, replaceableBy: [],
        onStart: () => undefined, onAbort: () => undefined, onComplete: () => undefined,
      } as unknown as DurativeActivity;
      class Kneading {}
      Object.setPrototypeOf(work, Kneading.prototype);
      (Kneading.prototype as unknown as DurativeActivity).onComplete = () => undefined;
      (Kneading.prototype as unknown as DurativeActivity).onAbort = () => undefined;
      const started = await as(d, async () => SchedulerApi.start(work));
      expect(started).toMatchObject({ ok: true, status: 'replaced' });
      await ends(d, b, LEFT);
    });

    it('a reboot', async () => {
      const { d, b } = await halfway();
      const { MixinApi } = await import('../../../api/mixin');
      vi.spyOn(MixinApi, 'isHasInteractive').mockReturnValue(true as never);
      (d as unknown as { isConnected(): boolean }).isConnected = () => true;
      expect(withRootContext(Object.create(AppLogic.prototype), 'reachZero', () => SchedulerApi.cancelForRestart())).toBe(1);
      await ends(d, b, LEFT);
    });

    it('full partway', async () => {
      const { d, b } = await halfway();
      d.setSolidVolume(METABOLIC_DEFAULTS.SOLID_CAP_LITRES);
      vi.spyOn(d, 'roomFor').mockReturnValue(0);
      await passes(200);
      await ends(d, b, "You're full, and leave the rest.");
    });

    it('the bowl is taken', async () => {
      const { d, b } = await halfway();
      ContainmentApi.move(b as never, makeStuffAtPath(() => new Location(), '/test/meal/place/kitchen') as never);
      await passes(200);
      await ends(d, b, 'The bowl is empty.');
    });

    it('somebody else has the last of it', async () => {
      const { d, b } = await halfway();
      b.getBulk('interior').setAmount(Quantity.of(0, 'L'));
      await passes(200);
      expect(self).toEqual(['The bowl is empty.']);
      expect(d.currentMeal()).toBeNull();
    });

    it('the food is gone altogether', async () => {
      const { d, b } = await halfway();
      await StuffApi.destruct(b as never);
      await passes(200);
      expect(self).toEqual(['The bowl is empty.']);
      expect(d.currentMeal()).toBeNull();
    });

    it('a pizza finished by the others is no pizza left', async () => {
      const d = diner();
      const pie = pizza();
      await as(d, () => d.eat(pie));
      await StuffApi.destruct(pie as never);
      await settle();
      expect(self).toEqual(["There's no pizza left."]);
    });

    it('a body that is gone says nothing', async () => {
      const { d } = await halfway();
      await StuffApi.destruct(d as never);
      await passes(1300);
      expect(self).toEqual([]);
    });
  });

  it('too full to start: the first bite is all the room it needs, and without it nothing goes in', async () => {
    const d = diner();
    vi.spyOn(d, 'roomFor').mockReturnValue(0.05);
    const b = bowl();
    expect((await as(d, () => d.eat(b))).ok).toBe(true);
    const e = diner();
    vi.spyOn(e, 'roomFor').mockReturnValue(0.01);
    const c = bowl();
    // The food, and never the bowl it is in.
    expect(await as(e, () => e.eat(c))).toEqual({ ok: false, reason: 'too-full', facts: { food: 'the stew' } });
    expect(litresIn(c)).toBe(0.4);
  });

  describe('what a finished meal was (D64, D71)', () => {
    it('⭐ eaten beside somebody, each shared it; eaten alone, nothing', async () => {
      const [a, b, onlooker] = [diner(), diner(), diner()];
      await as(a, () => a.eat(bowl()));
      await as(b, () => b.eat(bowl(0.2)));
      await passes(1300);
      const shared = beats.filter((x) => x.beat === 'share-meal').map((x) => x.roles);
      const id = (x: Diner): string => x.getIdentityPath()!;
      expect(shared).toEqual(
        expect.arrayContaining([
          { eater: id(a), companion: id(b) },
          { eater: id(b), companion: id(a) },
        ]),
      );
      expect(shared).toHaveLength(2);
      void onlooker;
      beats = [];
      await as(onlooker, () => onlooker.eat(bowl()));
      await passes(1300);
      expect(beats).toEqual([]);
    });

    describe('⭐ *The Empty Chair*', () => {
      const chairs = (): unknown[] => beats.filter((x) => x.beat === 'leave-place').map((x) => x.roles);
      let table: Fitting;
      /** A bowl on the table, and one of them eating out of it. */
      const eats = async (d: Diner, litres = 0.4): Promise<void> => {
        const b = bowl(litres);
        ContainmentApi.move(b as never, table as never);
        await as(d, () => d.eat(b));
      };
      beforeEach(() => {
        table = makeStuff(() => new Fitting());
        ContainmentApi.move(table as never, room as never);
      });

      it('laid for one more than sat: once, as the last of them finishes', async () => {
        const [host, guest] = [diner(), diner()];
        await as(host, async () => host.hasLaid(table, 3));
        await eats(host, 0.1);
        await eats(guest);
        await passes(900);
        expect(host.currentMeal()).toBeNull();
        expect(chairs()).toEqual([]);
        await passes(600);
        expect(chairs()).toEqual([{ host: host.getIdentityPath() }]);
        await eats(guest);
        await passes(1300);
        expect(chairs()).toHaveLength(1);
      });

      it('laid for who came, or for a party that hasn’t: a table not used yet is no empty chair', async () => {
        const host = diner();
        for (const places of [1, 4]) {
          await as(host, async () => host.hasLaid(table, places));
          await eats(host);
          await passes(1300);
        }
        expect(chairs()).toEqual([]);
      });

      it('somebody sitting by with nothing to eat is not gone', async () => {
        const host = diner();
        diner();
        await as(host, async () => host.hasLaid(table, 2));
        await eats(host);
        await passes(1300);
        expect(chairs()).toEqual([]);
      });

      it('whoever laid it and ate elsewhere has left nobody a place, and nobody lays one in another’s name', async () => {
        const [waiter, guest] = [diner(Postures.Stand), diner()];
        await as(waiter, async () => waiter.hasLaid(table, 2));
        await eats(guest);
        await passes(1300);
        expect(chairs()).toEqual([]);
        expect(() => TestHarnessApi.actAs(guest, () => waiter.hasLaid(table, 2))).toThrow();
      });
    });

    it('left unfinished, it is nobody’s', async () => {
      const [a, b] = [diner(), diner()];
      await as(a, () => a.eat(bowl()));
      await as(b, () => b.eat(bowl()));
      a.setPosture(Postures.Stand);
      await settle();
      expect(beats).toEqual([]);
    });

    it('⭐ a dish finished in company is remembered once more', async () => {
      const [a, b] = [diner(), diner()];
      const fond = vi.spyOn(a, 'rememberFondly').mockImplementation(() => undefined);
      await as(a, () => a.eat(bowl()));
      await as(b, () => b.eat(bowl()));
      await passes(1300);
      expect(fond).toHaveBeenCalledTimes(1);
    });

    it('⭐ the cook there to see it, and whoever fed somebody hungry with nothing', async () => {
      const [cook, d] = [diner(Postures.Stand), diner()];
      d.adjustReserve('satiation', Quantity.of(-80, '%'));
      const { BankingApi } = await import('../../../api/banking');
      vi.spyOn(BankingApi, 'cashOnHand').mockReturnValue({ minor: 0 } as never);
      vi.spyOn(BankingApi, 'primaryAccountIdOf').mockResolvedValue(null);
      await as(d, () => d.eat(bowl(0.4, cook.getIdentityPath()!)));
      await passes(1300);
      const who = { eater: d.getIdentityPath(), cook: cook.getIdentityPath() };
      expect(beats.find((x) => x.beat === 'finish-plate')?.roles).toEqual(who);
      expect(beats.find((x) => x.beat === 'provide')).toMatchObject({
        roles: { provider: who.cook, provided: who.eater },
        params: { kind: 'food', needy: true, sickened: false },
      });
    });

    it('their own cooking is nobody’s kindness', async () => {
      const d = diner();
      await as(d, () => d.eat(bowl(0.4, d.getIdentityPath()!)));
      await passes(1300);
      expect(beats).toEqual([]);
    });
  });
});

describe('⭐ so much of it as they said (R24)', () => {
  it('two slices are one meal, twice as long as one and more; without room for both, none', async () => {
    const [one, two] = [diner(), diner()];
    const p = pizza(2.4);
    await as(one, () => one.eat(p, [], { much: { kind: 'portions', count: 1 } }));
    await as(two, () => two.eat(p, [], { much: { kind: 'portions', count: 2 } }));
    const span = (d: Diner): number => (meal(d) as unknown as { duration: number }).duration;
    expect(two.currentMeal()?.named).toBe('two slices of red pizza');
    expect(span(two)).toBeGreaterThan(span(one));
    const full = diner();
    vi.spyOn(full, 'roomFor').mockReturnValue(0.4);
    const had = p.getMass().rawValue();
    expect(await as(full, () => full.eat(p, [], { much: { kind: 'portions', count: 2 } }))).toMatchObject({ ok: false, reason: 'too-full' });
    expect(p.getMass().rawValue()).toBe(had);
  });
});
