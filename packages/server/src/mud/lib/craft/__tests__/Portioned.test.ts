/**
 * ⭐ A whole food in portions (food-and-drink D28, D29, D69): eight slices
 * weigh the whole, bites and slices never count twice, a knife helps and never
 * gates, and a slice carried away is the pie: its matter, its maker, its poison
 * and its owner.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import PortionedFood from '../../../platform/thing/PortionedFood';
import SolidFood from '../../../platform/idea/material/SolidFood';
import ChattelRegistry from '../../../platform/idea/registry/ChattelRegistry';
import '../../../platform/idea/registry/WorldClockRegistry';
import Location from '../../place/Location';
import Holder from '../../stuff/Holder';
import { Creature } from '../../creature/Creature';
import { Grade } from '../Grade';
import type { CutPlan } from '../Cuttable';
import type { PortionTaken } from '../Portioned';
import type { Tooled } from '../Tool';
import type Material from '../../material/Material';
import type { Stuff } from '../../stuff/Stuff';
import type { Containable } from '../../spatial/Containable';
import type { VetoResult } from '../../errors';
import { Quantity } from '../../quantity';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { TestHarnessApi } from '../../../api/test-harness';
import { MaterialApi } from '../../../api/material';
import { WorldClockApi } from '../../../api/worldclock';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { makeStuff, makeStuffAtPath, stampIdentityPathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { installShapes } from '../../spatial/__tests__/size-fixture';
import { makeBody, tool, hold, type Body } from '../../slot/__tests__/carrying-fixture';
import { typed } from '../../command/__tests__/typed-line';
import CutController from '../../../platform/idea/cmd/crafting/CutController';
import { makeTool } from '../../../platform/idea/cmd/crafting/__tests__/branch-fixtures';

const PIZZA = '/test/idea/material/pizza';
const FLOUR = '/test/idea/material/flour';
const TOMATO = '/test/idea/material/tomato';
const BAKER = '/platform/agent/Avatar/baker';

const matter = (path: string, name: string): Material =>
  makeStuffAtPath(() => {
    const m = new SolidFood();
    m.setName(name);
    m.setDensity(Quantity.of(600, 'kg/m³'));
    m.setNutrients(['carb']);
    m.setNutrientAmounts({ carb: 300_000 });
    return m;
  }, path) as unknown as Material;

let room: Location;

function pizza(kg = 0.9): PortionedFood {
  const p = makeStuff(() => new PortionedFood());
  p.setShortDescription('red pizza');
  p.setKeywords(['pizza']);
  p.setPortions(8);
  p.setPortionNoun('slice');
  p.setMaterial(StuffApi.findByTemplatePath<Material>(PIZZA)!);
  p.setMass(Quantity.of(kg, 'kg'));
  p.setGrade(Grade.of('fine'));
  ContainmentApi.move(p, room);
  return p;
}

async function cut(food: PortionedFood, by: Stuff, knife = true): Promise<ReturnType<CutPlan['onComplete']>> {
  const tools = knife ? [makeTool('cutting') as unknown as Stuff & Tooled] : [];
  const plan = await food.cutPlan({ actor: by, tools, part: null, length: null, into: null, options: {} });
  if (!plan.ok) throw new Error(plan.reason);
  return plan.onComplete();
}

function person(): Body {
  const { me } = makeBody();
  ContainmentApi.move(me, room);
  return me;
}
/** Hands no slice will fill, so a whole pie can be taken a slice at a time. */
function table(): Holder {
  const t = makeStuff(() => new Holder());
  ContainmentApi.move(t, room);
  return t;
}
async function take(food: PortionedFood, by: Stuff): Promise<PortionedFood> {
  const out = await food.takeAway(by);
  if (!out.ok) throw new Error(out.reason);
  return out.portion as unknown as PortionedFood;
}
const kgOf = (f: PortionedFood): number => f.getMass().rawValue();
const poison = (f: PortionedFood): number =>
  MaterialApi.blendToxicity(f.ingestPayload(), f.getMaterial(), kgOf(f), kgOf(f)).reduce((n, t) => n + t.amount, 0);
const look = (f: PortionedFood): string => f.getMarkupLong(room);

describe('a whole food in portions', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installShapes();
    WorldClockApi._resetForTesting();
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(1_200) * 1000);
    matter(PIZZA, 'pizza');
    matter(FLOUR, 'flour');
    matter(TOMATO, 'tomato');
    room = makeStuff(() => new Location());
    vi.spyOn(StuffApi, 'clone').mockImplementation((async () => makeStuff(() => new PortionedFood())) as unknown as typeof StuffApi.clone);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  describe('cutting', () => {
    it('⭐ with a knife: eight neat slices, said once, and the food as good as it was', async () => {
      const p = pizza();
      const out = await cut(p, room);
      expect(out).toMatchObject({ ok: true, facts: { kind: 'portions', what: 'pizza', count: 8, noun: 'slice', ragged: false } });
      expect(p.getDivision()).toBe('neat');
      expect(p.getGradeBand()).toBe('fine');
      expect(look(p)).toContain('It is in eight slices.');
    });

    it('⭐ without one: ragged, a band poorer, and the poorest food gets no worse', async () => {
      const p = pizza();
      expect(await cut(p, room, false)).toMatchObject({ facts: { ragged: true } });
      expect(p.getGradeBand()).toBe('fair');
      expect(look(p)).toContain('It is in eight ragged slices.');
      const bad = pizza();
      bad.setGrade(Grade.of('poor'));
      await cut(bad, room, false);
      expect(bad.getGradeBand()).toBe('poor');
    });

    it('twice is refused by what it is already in; a slice is refused the same', async () => {
      const p = pizza();
      await cut(p, room);
      const again = { actor: room, tools: [], part: null, length: null, into: null, options: {} };
      expect(await p.cutPlan(again)).toMatchObject({ ok: false, reason: 'already-cut', facts: { portions: 'slices' } });
      const slice = await take(p, person());
      expect(await slice.cutPlan(again)).toMatchObject({ ok: false, reason: 'already-cut', facts: { portions: 'slices' } });
    });

    it('a food its row gives no portions is not divided', async () => {
      const p = makeStuff(() => new PortionedFood());
      expect(await p.cutPlan({ actor: room, tools: [], part: null, length: null, into: null, options: {} })).toMatchObject({ reason: 'not-cuttable' });
      expect(look(p)).not.toMatch(/left|It is in/);
    });
  });

  describe('one number for bites and slices', () => {
    it('⭐⭐ eight slices weigh the whole, and the last leaves nothing', async () => {
      const p = pizza(0.9);
      await cut(p, room);
      const plate = table();
      let taken = 0;
      for (let left = 8; left > 0; left -= 1) {
        expect(p.getPortionsLeft()).toBe(left);
        taken += kgOf(await take(p, plate));
      }
      expect(taken).toBeCloseTo(0.9, 12);
      expect(p.isDestroyed()).toBe(true);
      expect(room.getContents()).not.toContain(p);
      expect(plate.getContents()).toHaveLength(8);
    });

    it('⭐ a taste is not a slice: the count stands and every gram is still there', async () => {
      const p = pizza(0.8);
      await cut(p, room);
      await p.takeBite(0.01);
      expect(p.getPortionsLeft()).toBe(8);
      expect(p.getBites()).toBe(1);
      const plate = table();
      let taken = 0;
      while (!p.isDestroyed()) taken += kgOf(await take(p, plate));
      expect(taken).toBeCloseTo(0.79, 12);
      expect(plate.getContents()).toHaveLength(8);
    });

    it('⭐ enough bites are a slice gone', async () => {
      const p = pizza(0.8);
      await cut(p, room);
      for (let i = 0; i < 12; i += 1) await p.takeBite(0.01);
      expect(p.getPortionsLeft()).toBe(7);
      expect(look(p)).toContain('Seven slices are left.');
    });

    it('a pie that dries out has drier slices, not fewer', async () => {
      const p = pizza(0.8);
      await cut(p, room);
      await p.takePortion(3);
      p.setMass(Quantity.of(0.25, 'kg'));
      expect(p.getPortionsLeft()).toBe(5);
      expect(p.portionKg()).toBeCloseTo(0.05, 12);
    });
  });

  describe('eating from it', () => {
    const eater = (): Creature => {
      const c = makeStuff(() => new Creature());
      c.setMass(Quantity.of(70, 'kg'));
      return c;
    };

    it('⭐⭐ a slice at a time, cut or not, in the same words', async () => {
      const whole = pizza(0.8);
      const inSlices = pizza(0.8);
      await cut(inSlices, room);
      for (const p of [whole, inSlices]) {
        expect(await eater().eat(p)).toMatchObject({ ok: true, what: 'a slice of red pizza', foodName: 'a slice of red pizza' });
        expect(kgOf(p)).toBeCloseTo(0.7, 12);
        expect(p.getPortionsLeft()).toBe(7);
        // A slice gone is not a bite out of the pie, though somebody has begun it.
        expect(p.getBites()).toBe(0);
        expect(p.getImparted().startedOn).toBe(true);
      }
      expect(look(whole)).toContain('Seven ragged slices are left.');
      expect(look(inSlices)).toContain('Seven slices are left.');
    });

    it('⭐ a quarter of a big roast is more than a sitting: a bite off it, and nothing lost', async () => {
      const roast = pizza(3);
      roast.setShortDescription('roast');
      roast.setPortions(4);
      roast.setPortionNoun('piece');
      await cut(roast, room);
      const c = eater();
      expect(await c.eat(roast)).toMatchObject({ ok: true, what: 'the roast' });
      const eaten = c.solidVolume * 0.6;
      expect(eaten).toBeGreaterThan(0.2);
      expect(eaten).toBeLessThan(0.75);
      expect(kgOf(roast)).toBeCloseTo(3 - eaten, 9);
      expect(roast.getPortionsLeft()).toBe(4);
      expect(roast.getBites()).toBe(1);
    });

    it('a slice in the hand is eaten whole', async () => {
      const slice = await take(pizza(0.8), person());
      expect(await eater().eat(slice)).toMatchObject({ ok: true, what: 'the slice of red pizza' });
      expect(slice.isDestroyed()).toBe(true);
    });
  });

  describe('taking one away', () => {
    it('⭐ it is a thing in your hand, named for what it came off, and never answers to the pie\'s own word', async () => {
      const p = pizza();
      await cut(p, room);
      const me = person();
      const slice = await take(p, me);
      expect(slice.getContainer()).toBe(me);
      expect(slice.getPresentation()).toBe('a slice of red pizza');
      expect(slice.getPrimaryKeyword()).toBe('slice');
      expect(slice.getKeywords()).not.toContain('pizza');
      expect(look(slice)).toContain('A slice of red pizza, cut from the whole.');
      expect(look(slice)).not.toMatch(/left/);
      expect(kgOf(slice)).toBeCloseTo(0.9 / 8, 12);
    });

    it.each([
      ['loaf of bread', 'slice', 'slice of bread'],
      ['wheel of cheese', 'wedge', 'wedge of cheese'],
      ['flatbread', 'piece', 'piece of flatbread'],
      ['red pizza with a sprig of basil', 'slice', 'slice of red pizza with a sprig of basil'],
      ['batch of cookies', 'cookie', 'cookie'],
      ['batch of oat cookies', 'cookie', 'oat cookie'],
    ])('%s → %s → %s', (whole, noun, called) => {
      const p = pizza();
      p.setShortDescription(whole);
      p.setPortionNoun(noun);
      expect(p.portionPhrase().bare()).toBe(called);
      expect(p.portionsAsked(noun)).toBe(1);
      expect(p.portionsAsked(`${noun}s`)).toBe(1);
      expect(p.portionsAsked('pizza')).toBeNull();
    });

    it('⭐ a batch of things already apart is told as what it is: twelve cookies, not something in twelve', async () => {
      const p = pizza();
      p.setShortDescription('batch of oat cookies');
      p.setPortions(12);
      p.setPortionNoun('cookie');
      p.setDivision('neat');
      expect(look(p)).toMatch(/(^|\n)Twelve cookies\.$/);
      expect(look(await take(p, person()))).toContain('An oat cookie, one of a batch.');
      expect(look(p)).toMatch(/(^|\n)Eleven cookies are left\.$/);
    });

    it('⭐ off an uncut whole it is pulled off, ragged, and the pie is ragged from then on', async () => {
      const p = pizza();
      const me = person();
      const first = (await p.takeAway(me)) as Extract<PortionTaken, { ok: true }>;
      expect(first.torn).toBe(true);
      expect(p.getDivision()).toBe('ragged');
      expect((first.portion as unknown as PortionedFood).getGradeBand()).toBe('fair');
      expect(look(first.portion as unknown as PortionedFood)).toContain('A ragged slice of red pizza, pulled from the whole.');
      expect(await p.takeAway(me)).toMatchObject({ ok: true, torn: false });
      expect(p.getGradeBand()).toBe('fair');
    });

    it('⭐⭐ the slice is the pie: matter, heat, water, maker, recipe, smoke and who began it', async () => {
      const p = pizza();
      const changes = { '/test/reaction/char': 0.5 };
      p.setMakeup([
        { materialPath: FLOUR, fraction: 0.7, changes },
        { materialPath: TOMATO, fraction: 0.3 },
      ] as never);
      p.setImparted({ dissolvedAromatics: [{ type: '/base-library/aromas/works/smoke', amount: 8 }], cookedAtK: 650, startedOn: true } as never);
      p.stamp({ maker: BAKER, grade: Grade.of('fine'), recipe: 'red-pizza', craftedAt: 77 });
      p.stampThermalDose(300, 5);
      p.setStampedTemperatureK(340);
      p.setLastAmbientK(340);
      await cut(p, room);
      const slice = await take(p, person());
      expect(slice.getMakeup()).toEqual(p.getMakeup());
      expect(slice.getMakeup()[0]).toMatchObject({ changes });
      expect(slice.getImparted()).toEqual(p.getImparted());
      expect(slice.getImparted().startedOn).toBe(true);
      expect([slice.getMaker(), slice.getRecipe(), slice.getCraftedAt(), slice.getGradeBand()]).toEqual([BAKER, 'red-pizza', 77, 'fine']);
      expect(slice.getTemperature().rawValue()).toBeCloseTo(p.getTemperature().rawValue(), 6);
      expect(slice.getDoseSeconds()).toBeCloseTo(p.getDoseSeconds(), 6);
      expect(slice.ingestPayload()).toMatchObject({ maker: BAKER, recipeId: 'red-pizza', cookedAtK: 650 });
    });

    it('⭐⭐ a bad pie poisons as much in slices as it would have whole', async () => {
      const p = pizza();
      p.setImparted({ formedToxins: [{ type: 'ptomaine', amount: 40 }] });
      const whole = poison(p);
      expect(whole).toBeGreaterThan(0);
      await cut(p, room);
      const plate = table();
      let served = 0;
      while (!p.isDestroyed()) served += poison(await take(p, plate));
      expect(served).toBeCloseTo(whole, 9);
    });

    it('none left is said by its own word', async () => {
      const p = pizza();
      await cut(p, room);
      const me = person();
      // Two hands at the last slice.
      await p.takePortion(7);
      const [a, b] = await Promise.all([p.takeAway(me), p.takeAway(person())]);
      expect([a, b].filter((o) => o.ok)).toHaveLength(1);
      expect([a, b].find((o) => !o.ok)).toMatchObject({ reason: 'none-left', facts: { what: 'pizza' } });
    });

    it('⭐ hands full: nothing comes off and the pie is not even torn', async () => {
      const { me, plan } = makeBody();
      ContainmentApi.move(me, room);
      hold(me, plan, tool('mug', 0.3), 'hand:right');
      hold(me, plan, tool('lantern', 1), 'hand:left');
      const p = pizza();
      expect(await p.takeAway(me)).toMatchObject({ ok: false, reason: 'cannot-carry', facts: { why: { reason: 'nowhere-to-carry' } } });
      expect([p.getDivision(), p.getPortionsLeft(), p.getGradeBand()]).toEqual(['', 8, 'fine']);
    });

    it('⭐ what keeps the whole keeps a slice: a box that holds it for somebody, a pie fixed in place', async () => {
      class Check extends Holder {
        public canRemoveContainable(_thing: Stuff & Containable): VetoResult {
          return { ok: false, reason: 'not-yours' };
        }
      }
      const box = makeStuff(() => new Check());
      const p = pizza();
      ContainmentApi.move(p, box);
      expect(await p.takeAway(person())).toMatchObject({ reason: 'refused-by-container', facts: { said: 'not-yours' } });
      const shown = pizza();
      shown.setFixedInPlace(true);
      expect(await shown.takeAway(person())).toMatchObject({ reason: 'fixed-in-place' });
      expect(shown.getPortionsLeft()).toBe(8);
    });
  });

  describe('whose it is', () => {
    const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
    let owner: Body;
    let thief: Body;
    beforeEach(async () => {
      const pm = PersistenceManager.get();
      vi.spyOn(pm, 'isConnected').mockReturnValue(true);
      vi.spyOn(pm, 'find').mockResolvedValue([]);
      vi.spyOn(pm, 'save').mockImplementation(async (_c: string, d: unknown) => d as never);
      spySaveMany(pm);
      await makeStuffAtPath(() => new ChattelRegistry(), '/platform/idea/registry/ChattelRegistry').onCreate();
      owner = person();
      thief = person();
      stampIdentityPathForTest(owner, '/platform/agent/Avatar/owner');
      stampIdentityPathForTest(thief, '/platform/agent/Avatar/thief');
    });

    it('⭐⭐ a slice of somebody\'s pizza is still theirs in another\'s hand', async () => {
      const p = pizza();
      await p.stampChattel(owner);
      const slice = await take(p, thief);
      await settle();
      expect(slice.getContainer()).toBe(thief);
      expect(slice.stampedOwner()).toEqual({ kind: 'player', templatePath: '/platform/agent/Avatar/owner' });
    });

    it('⭐ and a slice of a shop\'s untitled one is titled to nobody, least of all to whoever took it', async () => {
      const slice = await take(pizza(), thief);
      await settle();
      expect(slice.stampedOwner()).toBeNull();
      expect(slice.isStamped()).toBe(false);
    });
  });
});

describe('⭐⭐ into how many: the player says (R24)', () => {
  const VIEW = 'platform/content/platform/cmd/crafting/cut.yaml';
  let me: Body;
  let lines: string[];
  beforeEach(() => {
    installV1QuantityMarshallers();
    installShapes();
    matter(PIZZA, 'pizza');
    room = makeStuff(() => new Location());
    me = person();
    lines = [];
    const chain = { topic: () => chain, toSelf: (m: Mml) => (lines.push(Mml.flatten(String(m))), chain), toPeers: () => chain, send: () => undefined };
    vi.spyOn(MessageApi, 'scene').mockReturnValue(chain as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });
  async function say(line: string): Promise<string> {
    lines = [];
    const got = await typed(line, VIEW, me as unknown as Stuff, room);
    if (!got.ok) return got.why;
    await TestHarnessApi.actAs(me, () => makeStuff(() => new CutController()).execute(got.model as never, got.ctx));
    const no = got.ctx.getNotes().find((n) => n.kind === 'refused') as { reason: string } | undefined;
    return no?.reason ?? lines.join('|');
  }
  const knife = (): void => {
    const k = makeTool('cutting') as unknown as Stuff & Containable;
    (k as unknown as { setKeywords(k: string[]): void }).setKeywords(['knife']);
    ContainmentApi.move(k, room);
  };

  it('six neat slices, each a sixth of it, and the pizza remembers', async () => {
    knife();
    const p = pizza();
    expect(await say('cut pizza into 6')).toBe('You cut the pizza into six slices.');
    expect([p.getPortions(), p.getPortionsLeft()]).toEqual([6, 6]);
    expect(p.portionKg()).toBeCloseTo(0.15, 9);
    expect(await say('cut pizza into 4')).toBe('already-cut');
    expect(p.getPortions()).toBe(6);
  });

  it('any order, any way of naming it, and in as few as two or as many as twenty-four', async () => {
    knife();
    const [a, b, c] = [pizza(), pizza(), pizza()];
    expect(await say(`cut #${a.stuffId} with knife into 2`)).toBe('You cut the pizza into two slices.');
    expect(await say('cut second pizza into 24 using knife')).toBe('You cut the pizza into twenty-four slices.');
    expect(b.getPortions()).toBe(24);
    ContainmentApi.move(c, me);
    expect(await say('cut me:i:pizza into 3')).toBe('You cut the pizza into three slices.');
  });

  it('⭐ out of bounds, or a rope’s length, is refused, and it is not cut', async () => {
    knife();
    const p = pizza();
    for (const line of ['cut pizza into 1', 'cut pizza into 25', 'cut pizza into 2.5', 'cut pizza at 3 m', 'cut pizza --tight']) {
      expect(await say(line), line).toMatch(/^You can't cut .* like that\.$/);
    }
    expect(p.isCut()).toBe(false);
    expect(p.getPortions()).toBe(8);
  });
});
