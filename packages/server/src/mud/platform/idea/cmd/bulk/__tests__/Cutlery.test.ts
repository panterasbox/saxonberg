/**
 * ⭐ **Cutlery reads; it never gates** (AC11a).
 *
 * `eat` claims the first clean utensil in reach, dirties it — so a spoon
 * goes round the same claim/soil/wash loop as a bowl — and says so. With
 * nothing to hand you eat with your fingers: same act, same nutrition,
 * different sentence.
 *
 * ⚠ The failure mode this suite exists to prevent is a utensil becoming a
 * requirement. Food you can only eat with the right implement is a lock
 * dressed up as flavour, and both readings are asserted to SUCCEED.
 */

import "../../../../../../test-bootstrap";
import { withHands } from '../../../../../lib/slot/__tests__/carrying-fixture';
import { CarryingMixin } from '../../../../../lib/slot/Carrying';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import EatController from "../EatController";
import { Creature } from "../../../../../lib/creature/Creature";
import { NamedMixin } from "../../../../../lib/description/Named";
import { SensorMixin } from "../../../../../lib/message/Sensor";
import { CommandGiverMixin } from "../../../../../lib/command/CommandGiver";
import Good from "../../../../../lib/stuff/Good";
import Place from "../../../../../lib/stuff/Place";
import Material from "../../../../../lib/material/Material";
import SolidFood from '../../../material/SolidFood';
import CraftVessel from "../../../../thing/CraftVessel";
import Cutlery from "../../../../thing/Cutlery";
import { MixinApi } from "../../../../../api/mixin";
import type { UtensilKind } from "../../../../../lib/bulk/Cutlery";
import { Stuff } from "../../../../../lib/stuff/Stuff";
import { Quantity } from "../../../../../lib/quantity";
import { StuffApi } from "../../../../../api/stuff";
import { ContainmentApi } from "../../../../../api/containment";
import { MessageApi } from "../../../../../api/message";
import { Mml } from "../../../../../api/mml";
import { CommandApi, type CommandContext } from "../../../../../api/command";
import { CommandDefinition } from "../../../../../lib/command/CommandDefinition";
import type { MqlManyResult, MqlOneResult } from "../../../../../api/mql";
import { METABOLIC_DEFAULTS } from "../../../../../lib/metabolism/Metabolic";
import { UTENSIL_KINDS } from "../../../../../lib/bulk/Cutlery";
import { MetabolicMixin } from "../../../../../lib/metabolism/Metabolic";
import { VitalsMixin } from "../../../../../lib/vitals/Vitals";
import { EatingMixin } from "../../../../../lib/metabolism/Eating";
import { Idea } from "../../../../../lib/stuff/Idea";
import { existsSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { TestHarnessApi } from '../../../../../api/test-harness';
import { typed } from '../../../../../lib/command/__tests__/typed-line';
import PortionedFood from '../../../../thing/PortionedFood';
import Lump from '../../../../thing/Lump';

// ⭐ `NamedMixin` is composed EXPLICITLY, which is what a class that has
// a proper name now does — it is off the creature base, because a body
// is not a somebody. This fixture gives its eater a name, so it says so.
class TestEater extends SensorMixin(CommandGiverMixin(NamedMixin(CarryingMixin(Creature)))) {
  static _mixinName = "TestEaterCutlery";
}

const APPLE = "/stuff/idea/material/_test/cutlery-apple";

let self: string | null;
let peers: string | null;

/**
 * ⚠ Render at CAPTURE time, which is what `Scene.send` does. `eat`
 * destructs the food right after the scene, and a lazily-composed
 * `Mml.thing(target)` stringified afterwards is naming a destroyed Stuff.
 */
function captureScene(): void {
  self = null;
  peers = null;
  vi.spyOn(MessageApi, "scene").mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: Mml) => {
      self = body.toString();
      return b;
    };
    b.toPeers = (body: Mml) => {
      peers = body.toString();
      return b;
    };
    b.send = () => {};
    return b as never;
  });
}

function apple(loc: Stuff): Stuff {
  const t = makeStuff(() => new Good());
  t.setShortDescription("an apple");
  t.setMaterial(
    StuffApi.findByTemplatePath<Material>(APPLE) as unknown as Material,
  );
  // One portion of it: what a sitting takes.
  t.setMass(Quantity.of(METABOLIC_DEFAULTS.EAT_PORTION_LITRES, "kg"));
  ContainmentApi.move(t as never, loc as never);
  return t as unknown as Stuff;
}

/** A utensil: a `CraftVessel` whose `category` is a utensil kind. */
/**
 * ⭐ A utensil is `Cutlery` now, not a `CraftVessel` — no interior slot it
 * never fills, no ice charge, and its kind is `utensilKind` rather than
 * the VESSEL `category` it used to borrow.
 */
function utensil(kind: UtensilKind, where: Stuff): Cutlery {
  const u = makeStuff(() => new Cutlery());
  u.setUtensilKind(kind);
  u.setShortDescription(`a ${kind}`);
  ContainmentApi.move(u as never, where as never);
  return u;
}

function ctxFor(actor: Stuff, loc: Stuff): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: loc as never,
    commandText: "eat",
    executionId: "test",
    commandId: "test",
    verb: "eat",
    command: CommandDefinition.fromYaml(
      "verbs: [eat]\ncontroller: NoopController\ndescription: stub\n",
      "<test>",
    ),
  });
}

const one = (stuff: Stuff | null, raw: string): MqlOneResult =>
  ({ stuff, raw }) as MqlOneResult;

/**
 * What the binder binds for `eat.yaml`'s `with` arg — every reachable
 * piece of cutlery, held gear first. ⚠ A controller test SKIPS the
 * binder, so the walk that used to live in `EatController` is
 * reproduced here, once, as the fixture; the controller only narrows
 * (`lint:controller-resolution`).
 */
const cutleryReachableBy = (eater: Stuff, loc: Stuff): MqlManyResult => {
  const stuff: Stuff[] = [];
  for (const holder of [eater, loc]) {
    if (!MixinApi.isContainer(holder)) continue;
    for (const c of holder.getContents()) if (MixinApi.isCutlery(c)) stuff.push(c);
  }
  return { stuff, raw: "fingers" } as unknown as MqlManyResult;
};

describe("eating with cutlery (AC11a)", () => {
  let eater: TestEater;
  let loc: Stuff;

  beforeEach(() => {
    installV1QuantityMarshallers();
    StuffApi.clearAll();
    captureScene();
    makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setName("apple");
      m.setAppearance("an apple");
      m.setNutrients(["sugar"]);
      return m;
    }, APPLE);
    loc = makeStuff(() => new Place()) as unknown as Stuff;
    eater = withHands(makeStuff(() => new TestEater()));
    (eater as unknown as { setName(n: string): void }).setName("bob");
    ContainmentApi.move(eater as never, loc as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  async function eat(target: Stuff): Promise<void> {
    const self = eater as unknown as Stuff;
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new EatController()).execute({ target: one(target, "apple"), with: cutleryReachableBy(self, loc) } as never, ctx$)))(ctxFor(self, loc));
  }

  it("⭐ with a spoon on the table: the act succeeds and the scene says so", async () => {
    const spoon = utensil("spoon", loc);
    await eat(apple(loc));
    expect(eater.solidVolume).toBeCloseTo(METABOLIC_DEFAULTS.EAT_PORTION_LITRES);
    expect(self!).toContain("with a spoon");
    expect(peers!).toContain("with a spoon");
    // …and the spoon is dirty, which is what puts it in the wash loop.
    expect(spoon.isSoiled()).toBe(true);
    expect(spoon.isClaimable()).toBe(false);
  });

  it("⭐ with NOTHING to hand: the same act succeeds, said differently", async () => {
    await eat(apple(loc));
    expect(eater.solidVolume).toBeCloseTo(METABOLIC_DEFAULTS.EAT_PORTION_LITRES);
    expect(self!).toContain("with your fingers");
    expect(peers!).toContain("with their fingers");
  });

  it("a carried utensil counts — held kit is reach", async () => {
    utensil("spoon", eater as unknown as Stuff);
    await eat(apple(loc));
    expect(self!).toContain("with a spoon");
  });

  it("a SOILED utensil is passed over for a clean one, and used when it is the only one they named (R24)", async () => {
    const dirty = utensil("spoon", loc);
    dirty.markUsed();
    const clean = utensil("table-knife", loc);
    await eat(apple(loc));
    expect(self!).toContain("with a table knife");
    expect(clean.isSoiled()).toBe(true);
    await eat(apple(loc));
    expect(self!).toContain("with a spoon");
  });

  it("⭐ nobody takes a fork to what is held, unless they ask for one", async () => {
    const fork = utensil("fork", loc);
    const me = eater as unknown as Stuff;
    const inReach = { ...cutleryReachableBy(me, loc), defaulted: true };
    const ctx$ = ctxFor(me, loc);
    await TestHarnessApi.actAs(me, () =>
      makeStuff(() => new EatController()).execute({ target: one(apple(loc), "apple"), with: inReach } as never, ctx$));
    expect(self!).toContain("with your fingers");
    expect(fork.isSoiled()).toBe(false);
  });

  it("the preference order is the vocabulary's order", async () => {
    expect([...UTENSIL_KINDS]).toEqual(["spoon", "fork", "table-knife"]);
    utensil("table-knife", loc);
    utensil("fork", loc);
    await eat(apple(loc));
    // A fork beats a table knife; a spoon would have beaten both.
    expect(self!).toContain("with a fork");
  });

  it("⚠ a bowl is not cutlery — and the kinds can no longer even collide", async () => {
    // ⭐ This used to be a real risk: the utensil kind and the vessel kind
    // were the SAME `category` field on `BulkableMixin`, so a vessel whose
    // kind happened to read `spoon` would have been eaten with. The two
    // vocabularies live on different mixins now — `utensilKind` on
    // `Cutlery`, `category` on `VesselKind` — so a bowl cannot be picked
    // up as cutlery by construction, not by a check.
    const bowl = makeStuff(() => new CraftVessel());
    bowl.setCategory("bowl");
    bowl.setShortDescription("a bowl");
    ContainmentApi.move(bowl as never, loc as never);

    await eat(apple(loc));
    expect(self!).toContain("with your fingers");
    expect(MixinApi.isCutlery(bowl)).toBe(false);
  });
});

describe('⚠⚠ the verbs are actually AFFORDED (the binder, not the controller)', () => {
  it('a body that eats offers `eat`; one with a digestion buffer offers `vomit`', () => {
    // ⭐ This is the assertion whose absence let both verbs ship
    // unreachable: every other test in the suite instantiates
    // `EatController` directly, which skips the binder entirely. A live
    // drive typed `eat stew` at a bowl of stew and the world answered
    // "I don't understand 'eat'".
    const selfOf = (cls: unknown): string[] | undefined =>
      (cls as { commandContributions?: { self?: string[] } })
        .commandContributions?.self;
    // ⭐ `eat` is the eater's (EatingMixin), `vomit` digestion's
    // (MetabolicMixin) — controllers-are-io D6.
    expect(selfOf(EatingMixin(Idea))).toContain('platform/cmd/bulk/eat.yaml');
    expect(selfOf(MetabolicMixin(VitalsMixin(Idea)))).toContain('platform/cmd/bulk/vomit.yaml');
  });

  it('…and the shipped views those names point at exist', () => {
    const views = join(
      fileURLToPath(new URL('../../../../../../../../', import.meta.url)),
      'content/platform/content/platform/cmd/bulk',
    );
    expect(existsSync(join(views, 'eat.yaml'))).toBe(true);
    expect(existsSync(join(views, 'vomit.yaml'))).toBe(true);
  });
});

describe('⭐ eating a MEAL out of the dish it came in', () => {
  /** A served dish: a bulk vessel holding an edible blend. */
  function servedDish(loc: Stuff): CraftVessel {
    const d = makeStuff(() => new CraftVessel());
    (d as unknown as { interiorBulk: boolean }).interiorBulk = true;
    d.setInteriorCapacity(Quantity.of(1, 'L'));
    d.setCategory('bowl');
    d.setShortDescription('a bowl');
    // The slot's material by PATH — the shape every bulk fixture in the
    // suite uses; `setMaterial` needs a live singleton to read a path off.
    (d as unknown as { interiorMaterial: string }).interiorMaterial = APPLE;
    const slot = d.getBulk('interior');
    slot.setAmount(Quantity.of(0.4, 'L'));
    slot.setPayload({
    });
    ContainmentApi.move(d as never, loc as never);
    return d;
  }

  let eater2: TestEater;
  let loc2: Stuff;

  // ⚠ Its OWN setup: this describe sits outside the first one, so the
  // material registration and the scene capture up there never ran for
  // it — which read as "the feature is broken" when the fixture simply
  // had no world.
  beforeEach(() => {
    installV1QuantityMarshallers();
    StuffApi.clearAll();
    captureScene();
    makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setName('apple');
      m.setAppearance('an apple');
      m.setNutrients(['carb']);
      return m;
    }, APPLE);
    loc2 = makeStuff(() => new Place()) as unknown as Stuff;
    eater2 = withHands(makeStuff(() => new TestEater()));
    (eater2 as unknown as { setName(n: string): void }).setName('ann');
    ContainmentApi.move(eater2 as never, loc2 as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⚠ the meal is eaten and the DISH survives — a bowl to wash, not a bowl destroyed', async () => {
    // The live drive typed `eat stew` at a bowl of stew and heard "you
    // can't eat a bowl". A cooked meal is a blend inside a claimed dish,
    // so the vessel IS what `eat` resolves to.
    const dish = servedDish(loc2);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new EatController()).execute({ target: one(dish as unknown as Stuff, 'stew') } as never, ctx$)))(ctxFor(eater2 as unknown as Stuff, loc2));
    expect(eater2.solidVolume).toBeGreaterThan(0);
    expect((eater2.digestionPools.carb ?? 0)).toBeGreaterThan(0);
    expect(dish.isDestroyed()).toBe(false);
    expect(dish.getBulk('interior').getAmount().rawValue()).toBeCloseTo(0, 6);
  });

  it('⭐ …and what comes in a dish is eaten with the spoon in reach, asked for or not', async () => {
    utensil('spoon', loc2);
    const me = eater2 as unknown as Stuff;
    const ctx$ = ctxFor(me, loc2);
    await TestHarnessApi.actAs(me, () =>
      makeStuff(() => new EatController()).execute(
        { target: one(servedDish(loc2) as unknown as Stuff, 'stew'), with: { ...cutleryReachableBy(me, loc2), defaulted: true } } as never,
        ctx$,
      ));
    expect(self!).toContain('with a spoon');
  });

  it('⭐ hurried off the fire it burns the tongue, and says so after how it tasted', async () => {
    vi.spyOn(eater2, 'takeMouthful').mockReturnValue({ sore: false, liking: { score: 0.8, word: 'delicious' }, tastePhrases: () => ['salty'] } as never);
    vi.spyOn(eater2, 'settleMouthful').mockResolvedValue();
    const scald = vi.spyOn(eater2, 'scaldTongue').mockReturnValue(true);
    const me = eater2 as unknown as Stuff;
    const ctx$ = ctxFor(me, loc2);
    await TestHarnessApi.actAs(me, () =>
      makeStuff(() => new EatController()).execute({ target: one(servedDish(loc2) as unknown as Stuff, 'stew') } as never, ctx$));
    expect(scald).toHaveBeenCalledTimes(1);
    expect(self!).toBe('You eat an apple with your fingers. It is delicious.\nYou hurry a mouthful of the apple, and it burns your tongue.');
  });

  it('⭐ sat down to, it says how it starts and what it tastes of', async () => {
    const meal = { kind: 'engagement-started', engagementId: 'm', engagementType: 'eating', startedAt: 0, cancelable: true };
    vi.spyOn(eater2, 'eat').mockResolvedValue({
      ok: true, fromDish: true, what: 'a bowl of onion soup', foodName: 'a bowl', utensil: null, meal,
      savor: { sore: false, liking: { score: 0.8, word: 'delicious' }, tastePhrases: () => ['savory', 'a little sweet'] },
      hungerHelped: false,
    } as never);
    const me = eater2 as unknown as Stuff;
    const ctx$ = ctxFor(me, loc2);
    const note = vi.spyOn(ctx$, 'note');
    await TestHarnessApi.actAs(me, () =>
      makeStuff(() => new EatController()).execute({ target: one(servedDish(loc2) as unknown as Stuff, 'soup') } as never, ctx$));
    expect(self!).toBe('You settle in with a bowl of onion soup.\nIt tastes savory and a little sweet. It is delicious.');
    expect(peers!).toMatch(/ sits down to a bowl of onion soup\.$/);
    expect(note).toHaveBeenCalledWith(meal);
  });

  it('and cutlery narrates on this arm too', async () => {
    utensil('spoon', loc2);
    const self2 = eater2 as unknown as Stuff;
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new EatController()).execute({
        target: one(servedDish(loc2) as unknown as Stuff, 'stew'),
        with: cutleryReachableBy(self2, loc2),
      } as never, ctx$)))(ctxFor(self2, loc2));
    expect(self!).toContain('with a spoon');
  });
});

describe('⭐⭐ how much, off what, and with what: the player says (R24)', () => {
  const VIEW = 'platform/content/platform/cmd/bulk/eat.yaml';
  let me: TestEater;
  let room: Stuff;
  let pizza: PortionedFood;

  beforeEach(() => {
    installV1QuantityMarshallers();
    StuffApi.clearAll();
    captureScene();
    makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setName('apple');
      m.setAppearance('an apple');
      m.setDensity(Quantity.of(1000, 'kg/m³'));
      return m;
    }, APPLE);
    room = makeStuff(() => new Place()) as unknown as Stuff;
    me = withHands(makeStuff(() => new TestEater()));
    ContainmentApi.move(me as never, room as never);
    pizza = whole('red pizza', 'pizza');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function whole(name: string, word: string): PortionedFood {
    const p = makeStuff(() => new PortionedFood());
    p.setShortDescription(name);
    p.setKeywords([word]);
    p.setMaterial(StuffApi.findByTemplatePath<Material>(APPLE)! as never);
    p.setMass(Quantity.of(0.8, 'kg'));
    p.setPortions(8);
    p.setPortionNoun('slice');
    p.setDivision('neat');
    ContainmentApi.move(p as never, room as never);
    return p;
  }
  function named(kind: UtensilKind, word: string): Cutlery {
    const u = utensil(kind, room);
    u.setShortDescription(word);
    u.setKeywords([word]);
    return u;
  }
  const kg = (p: PortionedFood): number => Math.round(p.getMass().rawValue() * 1e6) / 1e6;
  /** The line typed, bound by the shipped view and done: what they read, or why it was refused. */
  async function say(line: string): Promise<string> {
    self = null;
    const got = await typed(line, VIEW, me as unknown as Stuff, room);
    if (!got.ok) return got.why;
    await TestHarnessApi.actAs(me as unknown as Stuff, () => makeStuff(() => new EatController()).execute(got.model as never, got.ctx));
    const no = got.ctx.getNotes().find((n) => n.kind === 'refused') as { reason: string } | undefined;
    return no ? no.reason : Mml.flatten(self ?? '');
  }

  describe('⭐ a count means that many (R26)', () => {
    const olives = (n: number): Good[] =>
      Array.from({ length: n }, () => {
        const o = apple(room) as Good;
        o.setShortDescription('olive');
        o.setKeywords(['olive', 'olives']);
        o.setMass(Quantity.of(0.004, 'kg'));
        return o;
      });
    const left = (os: Good[]): number => os.filter((o) => !o.isDestroyed()).length;

    it('three loose ones go down as one helping, in one line', async () => {
      const five = olives(5);
      const before = me.solidVolume;
      expect(await say('eat 3 olives')).toBe('You eat three olives with your fingers.');
      expect(left(five)).toBe(2);
      const three = me.solidVolume - before;
      expect(await say('eat olive')).toMatch(/^You eat the olive with your fingers\./);
      expect(three).toBeCloseTo(3 * (me.solidVolume - before - three), 6);
    });

    it('more than there are takes what there are', async () => {
      const two = olives(2);
      expect(await say('eat 9 olives')).toBe('You eat two olives with your fingers.');
      expect(left(two)).toBe(0);
    });

    it('without room for all of them, none is eaten', async () => {
      const three = olives(3);
      vi.spyOn(me as never, 'roomFor').mockReturnValue(0.009 as never);
      expect(await say('eat 3 olives')).toBe('too-full');
      expect(left(three)).toBe(3);
    });

    it('a stack gives up as many, and keeps the rest', async () => {
      const pile = makeStuff(() => new Lump());
      pile.setShortDescription('date');
      pile.setKeywords(['date', 'dates']);
      pile.setMaterial(StuffApi.findByTemplatePath<Material>(APPLE) as unknown as Material);
      pile.setMass(Quantity.of(0.01, 'kg'));
      pile.setQuantity(8);
      ContainmentApi.move(pile as never, room as never);
      expect(await say('eat 3 dates')).toBe('You eat three dates with your fingers.');
      expect(pile.getQuantity()).toBe(5);
      expect(pile.getMass().rawValue()).toBeCloseTo(0.01, 9);
    });
  });

  it('⭐ two slices off the whole, and one, by the same reading `get` has', async () => {
    expect(await say('eat 2 slices from pizza')).toBe('You eat two slices of red pizza with your fingers.');
    expect(kg(pizza)).toBeCloseTo(0.6, 6);
    expect(pizza.getPortionsLeft()).toBe(6);
    expect(await say('eat slice from pizza')).toBe('You eat a slice of red pizza with your fingers.');
    expect(pizza.getPortionsLeft()).toBe(5);
    expect(await say('eat crust from pizza')).toBe("You don't find any 'crust' in a red pizza.");
    expect(await say('eat slice from florb')).toBe("You don't see any 'florb' here.");
    expect(pizza.getPortionsLeft()).toBe(5);
  });

  it('names the whole as anywhere: an ordinal, an id, a chain; and `with` in either order', async () => {
    const other = whole('white pizza', 'pizza');
    expect(await say('eat 2 slices from second pizza')).toContain('two slices of white pizza');
    expect(await say(`eat 2 slices from #${other.stuffId}`)).toContain('two slices of white pizza');
    expect(await say('eat slice with fingers from second pizza')).toContain('a slice of white pizza with your fingers');
    expect(pizza.getPortionsLeft()).toBe(8);
  });

  it('⭐ by weight or by volume, and not a guess at a word that is neither', async () => {
    expect(await say('eat pizza --amount 100g')).toMatch(/^You eat the red pizza/);
    expect(kg(pizza)).toBeCloseTo(0.7, 6);
    await say('eat pizza --amount 0.05kg');
    expect(kg(pizza)).toBeCloseTo(0.65, 6);
    await say('eat pizza --amount 50ml');
    expect(kg(pizza)).toBeCloseTo(0.6, 6);
    expect(await say('eat pizza --amount florb')).toBe('not-a-measure');
    expect(kg(pizza)).toBeCloseTo(0.6, 6);
  });

  it('⭐ more than there is room for is refused whole, and nothing is touched', async () => {
    const fork = named('fork', 'fork');
    vi.spyOn(me, 'roomFor').mockReturnValue(0.15);
    expect(await say('eat 2 slices from pizza with fork')).toBe('too-full');
    expect(await say('eat pizza --amount 200g')).toBe('too-full');
    expect([kg(pizza), fork.isSoiled()]).toEqual([0.8, false]);
  });

  it('⭐ with fingers, though a clean spoon lies by a bowl; with a named fork, though it is bread', async () => {
    const spoon = named('spoon', 'spoon');
    const bowl = makeStuff(() => new CraftVessel());
    (bowl as unknown as { interiorBulk: boolean }).interiorBulk = true;
    bowl.setInteriorCapacity(Quantity.of(1, 'L'));
    bowl.setShortDescription('bowl');
    bowl.setKeywords(['bowl']);
    (bowl as unknown as { interiorMaterial: string }).interiorMaterial = APPLE;
    bowl.getBulk('interior').setAmount(Quantity.of(0.8, 'L'));
    ContainmentApi.move(bowl as never, room as never);
    expect(await say('eat bowl with fingers')).toMatch(/with your fingers\.$/);
    expect(spoon.isSoiled()).toBe(false);
    expect(await say('eat pizza with spoon')).toMatch(/with a spoon\.$/);
    expect(spoon.isSoiled()).toBe(true);
    // Used already, and it is still the one they named.
    expect(await say('eat pizza with spoon')).toMatch(/with a spoon\.$/);
    expect(await say('eat pizza with florb')).toBe("You don't see any 'florb' here.");
    // Something that goes by the name is what they mean.
    named('fork', 'fingers');
    expect(await say('eat pizza with fingers')).toMatch(/with a fork\.$/);
  });
});
