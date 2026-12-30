/**
 * ⭐⭐ Hooves and horseshoes, by arithmetic: hard ground takes horn off an
 * unshod hoof and works a shoe off a shod one; a shoe is loose after half its
 * life and thrown at the end of it, when it lies on the floor and the hoof is
 * bruised; horn grows back by half-lives; and a horse at ordinary work never
 * goes lame. Nothing is rolled.
 */
import '@saxonberg/server/test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import Horseshoe from '../thing/Horseshoe';
import DraftAnimal from '@saxonberg/server/mud/platform/agent/DraftAnimal';
import Extra from '@saxonberg/server/mud/platform/agent/Extra';
import Garment from '@saxonberg/server/mud/platform/thing/equipment/Garment';
import Floor from '@saxonberg/server/mud/platform/thing/Floor';
import Fauna from '@saxonberg/server/mud/lib/species/Fauna';
import Exit from '@saxonberg/server/mud/lib/boundary/Exit';
import { Postures } from '@saxonberg/server/mud/lib/slot/Postured';
import Tool from '@saxonberg/server/mud/platform/thing/Tool';
import Tariff from '@saxonberg/server/mud/platform/thing/Tariff';
import Location from '@saxonberg/server/mud/lib/place/Location';
import Stone from '@saxonberg/server/mud/platform/idea/material/Stone';
import StructuralTissue from '@saxonberg/server/mud/platform/idea/material/StructuralTissue';
import Metal from '@saxonberg/server/mud/platform/idea/material/ElementalMetal';
import BodyPlan from '@saxonberg/server/mud/platform/idea/species/BodyPlan';
import { HORN_RESERVE_KEY } from '@saxonberg/server/mud/lib/ground/Footing';
import type { BodyDelta } from '@saxonberg/server/mud/lib/species/Body';
import type { Creature } from '@saxonberg/server/mud/lib/creature/Creature';
import type Material from '@saxonberg/server/mud/lib/material/Material';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { LocomotionApi } from '@saxonberg/server/mud/api/locomotion';
import { CraftingApi, type FitOutcome, type FitReplaced } from '@saxonberg/server/mud/api/crafting';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { buildAllModes } from '@saxonberg/server/mud/lib/locomotion/__tests__/test-helpers';
import { standShippedModules } from '@saxonberg/server/mud/lib/species/__tests__/shipped-modules';
import { ChattelMixin } from '@saxonberg/server/mud/lib/chattel/Chattel';
import { makeStuff, stampTemplatePathForTest } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const SPECIES = fileURLToPath(new URL('../../../species-and-names/content/stuff/idea/species/', import.meta.url));
const row = (rel: string): Record<string, unknown> => (YAML.parse(readFileSync(`${SPECIES}${rel}.yaml`, 'utf8')) as { data: Record<string, unknown> }).data;

/** A beast somebody can own. */
class Owned extends ChattelMixin(DraftAnimal) {}

let toSelf: string[];
let toRoom: string[];
/** Whose scene each line to oneself was. */
let toWhom: unknown[];
let k = 0;
const plain = (s: unknown): string => String(s).replace(/<[^>]+>/g, '');

beforeEach(() => {
  buildAllModes();
  standShippedModules();
  const keratin = makeStuff(() => new StructuralTissue());
  keratin.setHardness(Quantity.of(55, 'MPa'));
  stampTemplatePathForTest(keratin, '/stuff/idea/material/tissue/keratin');
  toSelf = [];
  toRoom = [];
  toWhom = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation((who: unknown) => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.meta = () => b;
    b.toSelf = (l: unknown) => (toSelf.push(plain(l)), toWhom.push(who), b);
    b.toPeers = (l: unknown) => (toRoom.push(plain(l)), b);
    b.send = () => {};
    return b as never;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

function species(plan: string, delta: string, massKg: number, statureM: number): Fauna {
  const at = `/stuff/idea/species/BodyPlan/${plan}`;
  let p = StuffApi.findByTemplatePath<BodyPlan>(at);
  if (!p) {
    p = makeStuff(() => new BodyPlan());
    const r = row(`BodyPlan/${plan}`);
    p.setSlots(r.slots as never);
    p.applyModules(r.modules as never);
    stampTemplatePathForTest(p, at);
  }
  const s = makeStuff(() => new Fauna());
  s.setBodyPlan(p);
  s.setAdultMass(massKg);
  s.setStature(statureM);
  s.applyBody(row(delta).body as BodyDelta);
  stampTemplatePathForTest(s, `/stuff/idea/species/hoof-test/${k++}`);
  return s;
}
function made<M extends Material>(make: () => M, tags: string[], hardness: number): M {
  const m = makeStuff(make);
  m.setName(tags[0]!);
  m.setTags(tags);
  (m as unknown as { setHardness(q: unknown): void }).setHardness(Quantity.of(hardness, 'MPa'));
  stampTemplatePathForTest(m, `/stuff/idea/material/hoof-test/${tags[0]}-${k++}`);
  return m;
}
function ground(tags: string[], hardness: number, worked = false): Floor {
  const f = makeStuff(() => new Floor());
  f.setMaterial(made(() => new Stone(), tags, hardness));
  f.setOnGrade(true);
  f.setWorked(worked);
  return f;
}
const rock = (): Floor => ground(['rock', 'granular'], 200);
const setts = (): Floor => ground(['rock'], 200, true);

function shoe(goesOn = 'hoof'): Horseshoe {
  const s = makeStuff(() => new Horseshoe());
  s.goesOn = goesOn;
  s.setMaterial(made(() => new Metal(), ['iron'], 600));
  s.setMass(Quantity.of(0.4, 'kg'));
  s.setShortDescription('horseshoe');
  return s;
}
function mare(): DraftAnimal {
  const h = makeStuff(() => new DraftAnimal());
  h.setSpecies(species('quadruped', 'kind/equine', 640, 1.75));
  h.setLifecycleState('alive');
  h.sex = 'female';
  h.setShortDescription('mare');
  h.setRegister('definite');
  stampTemplatePathForTest(h, `/test/hoof/mare-${k++}`);
  const place = makeStuff(() => new Location());
  ContainmentApi.move(h, place);
  return h;
}
function satyr(): Extra {
  const e = makeStuff(() => new Extra());
  e.setSpecies(species('biped', 'animalia/chordata/mammalia/primates/hominidae/homo/satyrus', 63, 1.7));
  e.setLifecycleState('alive');
  e.setShortDescription('satyr');
  vi.spyOn(e, 'isPerson').mockReturnValue(true);
  stampTemplatePathForTest(e, `/test/hoof/satyr-${k++}`);
  ContainmentApi.move(e, makeStuff(() => new Location()));
  return e;
}
/** Nailed on where it is wanted, by hand; what came off, or `undefined` when no hoof here wants it. */
function nail(c: Creature, s: Horseshoe): Horseshoe | null | undefined {
  const slot = c.footSlotFor(s);
  return slot === null ? undefined : (c.reseat(s, slot, c) as Horseshoe | null);
}
/** The farrier's round: the hooves seen to, and what he made nailed to the bare ones. */
function shoeAll(c: Creature, made: Horseshoe[]): void {
  c.tendFeet();
  for (const s of made) expect(nail(c, s)).toBeNull();
}
const tread = (c: Creature, floor: Floor, metres: number): void => c.tread(floor, metres, LocomotionApi.modeOf('walk')!);
const horn = (c: Creature): number => c.reserves[HORN_RESERVE_KEY]?.currentValue ?? 100;
const bruises = (c: Creature): string[] => c.getConditions().flatMap((x) => (x.kind === 'trauma' ? [`${x.type} ${x.site}`] : []));
const looks = (c: Creature, viewer: Creature): string => plain(c.getMarkupLong(viewer));
/** Near fore first, as a farrier goes round. */
const shoes = (c: Creature): (Horseshoe | null)[] => c.footSites().map((h) => c.outermostAt(h) as Horseshoe | null);

describe('a hoof takes a shoe, and no foot does', () => {
  it('⭐ four go on a horse, one to a hoof; two halves go on a cloven hoof and on no other', () => {
    const h = mare();
    shoeAll(h, [shoe(), shoe(), shoe(), shoe()]);
    expect(shoes(h).every((s) => s !== null)).toBe(true);
    expect(new Set(shoes(h)).size).toBe(4);
    expect(looks(h, satyr())).toMatch(/She is shod all round\./);
    const s = satyr();
    expect(nail(s, shoe())).toBeUndefined();
    expect(nail(h, shoe('cloven-hoof'))).toBeUndefined();
    shoeAll(s, [shoe('cloven-hoof'), shoe('cloven-hoof')]);
    expect(looks(s, s)).toMatch(/You are shod\.(?! Your)/);
    // Nothing to dress, all the same: a horse in iron is not dressed.
    expect(looks(h, s)).not.toMatch(/dressed|turned out|wearing|got up/i);
  });

  it('⭐ a pair made to a foot goes on nothing that stands on hooves, and there is no foot there to measure', () => {
    const s = satyr();
    const pair = makeStuff(() => new Garment());
    pair.setSlotClaim('/stuff/idea/species/BodyPlan/biped', ['feet']);
    expect(pair.fitOn(s)).toMatchObject({ refused: true, wrongBody: true });
    pair.setSlotClaim('/stuff/idea/species/BodyPlan/biped', ['torso']);
    expect(pair.fitOn(s).wrongBody).toBe(false);
    expect(s.bornMeasure('foot')).toBeNull();
    expect(s.getFootLength()).toBeNull();
  });

  it('⭐ by hand it goes to the first bare hoof, near fore first, then to a loose one, which comes off; else nowhere', () => {
    const h = mare();
    const by = satyr();
    const mine = [shoe(), shoe(), shoe(), shoe()];
    for (const s of mine) expect(nail(h, s)).toBeNull();
    expect(shoes(h)).toEqual(mine);
    expect(nail(h, shoe())).toBeUndefined();
    mine[2]!.setSeat(0.2);
    expect(looks(h, by)).toMatch(/She is shod\. Her near hind shoe is loose\./);
    expect(nail(h, shoe())).toBe(mine[2]);
    expect(looks(h, by)).toMatch(/shod all round/);
  });

  it('⭐ `fit horseshoe to mare` nails it with whatever strikes, says which hoof, and lays a nobody\'s mare\'s old one down beside her', async () => {
    const h = mare();
    const by = satyr();
    const fit = (part: Horseshoe): Promise<FitOutcome> =>
      TestHarnessApi.actAs(by as never, () => CraftingApi.fit({ whole: h, part }));
    expect(await fit(shoe())).toMatchObject({ ok: false, reason: 'missing-tool', detail: 'striking' });
    const hammer = makeStuff(() => new Tool());
    hammer.setCapabilities(['striking']);
    ContainmentApi.move(hammer, by.getContainer()!);
    const said = (await fit(shoe())) as FitReplaced;
    expect(plain(said.words?.self)).toBe("You fit the horseshoe to the mare's near fore and nail it home.");
    expect(plain(said.words?.peers)).toMatch(/satyr fits the horseshoe to the mare's near fore and nails it home\.$/);
    expect(await fit(shoe('cloven-hoof'))).toMatchObject({ ok: false, reason: 'no-line', detail: '' });
    for (let i = 0; i < 3; i++) await fit(shoe());
    const old = shoes(h)[3]!;
    old.setSeat(0.2);
    expect(await fit(shoe())).toMatchObject({ ok: true, returned: old });
    expect(old.getContainer(), 'hers, not whoever took it off her').toBe(h.getContainer());
  });

  it('⭐⭐ whose body it is: your own and your beast\'s, by hand; nobody else\'s, whoever asks', async () => {
    const [me, them] = [satyr(), satyr()];
    const place = me.getContainer()!;
    ContainmentApi.move(them, place);
    const hammer = makeStuff(() => new Tool());
    hammer.setCapabilities(['striking']);
    ContainmentApi.move(hammer, place);
    const fit = (by: Extra, whole: Creature, part: Horseshoe): Promise<FitOutcome> =>
      TestHarnessApi.actAs(by as never, () => CraftingApi.fit({ whole, part }));

    expect(await fit(them, them, shoe('cloven-hoof'))).toMatchObject({ ok: true });
    shoes(them)[0]!.setSeat(0.2);
    const on = shoes(them);
    const mine = shoe('cloven-hoof');
    await expect(fit(me, them, mine)).rejects.toMatchObject({ name: 'Refusal', reason: 'theirs-to-order' });
    expect(shoes(them)).toEqual(on);
    expect(mine.isDestroyed()).toBe(false);

    // A beast with a name on it is its owner's to have shod.
    const beast = makeStuff(() => new Owned());
    beast.setSpecies(species('quadruped', 'kind/equine', 640, 1.75));
    beast.setLifecycleState('alive');
    ContainmentApi.move(beast, place);
    vi.spyOn(beast, 'stampedOwner').mockReturnValue({ kind: 'player', templatePath: them.getIdentityPath()! });
    await expect(fit(me, beast, shoe())).rejects.toMatchObject({ reason: 'not-yours' });
    for (let i = 0; i < 4; i++) expect(await fit(them, beast, shoe())).toMatchObject({ ok: true });
    const old = shoes(beast)[2]!;
    old.setSeat(0.2);
    expect(await fit(them, beast, shoe())).toMatchObject({ ok: true, returned: old });
    let up: unknown = old.getContainer();
    while (up !== them && up !== null && up !== place) up = (up as { getContainer(): unknown }).getContainer();
    expect(up, 'back to its owner').toBe(them);
    // Nor by code.
    await TestHarnessApi.actAs(me as never, async () => {
      expect(() => beast.reseat(shoe(), 'hoof:left', me)).toThrow();
      expect(() => beast.reseat(shoe(), 'hoof:left', them)).toThrow();
    });
  });
});

describe('the ground works a shoe loose', () => {
  it('⭐⭐ loose after half its life, thrown at the end: on the floor, the hoof bruised, the line said; no two hooves the same', () => {
    const h = mare();
    const at = h.getContainer();
    shoeAll(h, [shoe(), shoe(), shoe(), shoe()]);
    const four = shoes(h);
    const setAt = four.map(() => 0);
    let walked = 0;
    for (; walked < 60_000 && shoes(h).some((s) => s !== null); walked += 100) {
      tread(h, rock(), 100);
      h.footSites().forEach((hoof, i) => {
        if (setAt[i] === 0 && h.outermostAt(hoof) === null) setAt[i] = walked + 100;
      });
    }
    console.log(`thrown at, metres of bare rock: ${setAt.join(', ')}`);
    expect(new Set(setAt).size, 'four shoes, four distances').toBeGreaterThan(1);
    for (const m of setAt) {
      expect(m).toBeGreaterThanOrEqual(30_000);
      expect(m).toBeLessThanOrEqual(50_100);
    }
    for (const s of four) expect(s!.getContainer()).toBe(at);
    expect(four.every((s) => s!.getSeat() === 1), 'off the hoof there is nothing to be loose from').toBe(true);
    expect(toRoom.filter((l) => /throws a shoe/.test(l))).toHaveLength(4);
    expect(toRoom).toContain('The mare throws a shoe. She goes lame on the near fore.');
    expect(bruises(h)).toContain('contusion body.leg.frontLeft.hoof');
  });

  it('⭐ a person is told it is theirs, and the room that it is somebody\'s; a lame leg costs every crossing', () => {
    const s = satyr();
    shoeAll(s, [shoe('cloven-hoof'), shoe('cloven-hoof')]);
    shoes(s)[0]!.setSeat(0.3);
    expect(looks(s, s)).toMatch(/You are shod\. Your near shoe is loose\./);
    const spent = (): number => {
      const before = s.getEndurance().current.rawValue();
      s.drainForLimp();
      return before - s.getEndurance().current.rawValue();
    };
    expect(spent()).toBe(0);
    shoes(s)[0]!.setSeat(0.00001);
    tread(s, setts(), 4);
    expect(toSelf).toEqual(['You throw a shoe, and the hoof bruises.']);
    expect(toRoom.at(-1)).toMatch(/satyr throws a shoe\. .* goe?s? lame on the near hoof\.$/);
    expect(spent()).toBeGreaterThan(0);
    // Shod again, it is sound.
    shoeAll(s, [shoe('cloven-hoof')]);
    expect(bruises(s)).toEqual([]);
    expect(spent()).toBe(0);
  });

  it('⭐ a look says one is thrown, while its hoof is bare; one never shod, or bared by a hand, says nothing', () => {
    const THROWN = /has thrown a shoe/;
    const h = mare();
    const by = satyr();
    expect(looks(h, by)).not.toMatch(THROWN);
    // Three shod and one never: nothing was thrown.
    shoeAll(h, [shoe(), shoe(), shoe()]);
    expect(looks(h, by)).not.toMatch(THROWN);
    const lose = (): void => {
      shoes(h)[0]!.setSeat(0.00001);
      tread(h, setts(), 4);
    };
    lose();
    expect(looks(h, by)).toMatch(/She has thrown a shoe\./);
    expect(toRoom.join(' '), 'the look is not told to a room').not.toMatch(THROWN);
    // A shoe on it again, and then prised off by hand.
    expect(nail(h, shoe())).toBeNull();
    expect(looks(h, by)).not.toMatch(THROWN);
    const on = shoes(h)[0]!;
    h.vacateAll(on, [...on.occupiedSlots().values()].flat());
    expect(looks(h, by)).not.toMatch(THROWN);
    // Thrown one after another until she wears none: no longer a shod horse.
    expect(nail(h, shoe())).toBeNull();
    lose();
    for (const s of shoes(h)) s?.setSeat(0.00001);
    tread(h, setts(), 4);
    expect(shoes(h).every((s) => s === null)).toBe(true);
    expect(looks(h, by)).not.toMatch(THROWN);
  });

  it('⭐ your own: you have thrown a shoe', () => {
    const s = satyr();
    shoeAll(s, [shoe('cloven-hoof'), shoe('cloven-hoof')]);
    shoes(s)[0]!.setSeat(0.00001);
    tread(s, setts(), 4);
    expect(looks(s, s)).toMatch(/You have thrown a shoe\./);
  });

  it('⭐ let go of by the hand that held it, it came off no hoof: it goes down, and no hoof is told', async () => {
    const me = satyr();
    const held = shoe('cloven-hoof');
    ContainmentApi.move(held, me);
    const hand = me.handSlots()[0]!;
    me.seatInSlots(held, [hand]);
    await TestHarnessApi.actAs(me as never, async () => {
      expect(() => me.vacate(hand, held)).not.toThrow();
    });
    expect(held.occupiedSlots().size).toBe(0);
    expect(me.hasThrownShoe()).toBe(false);
  });

  it('soft ground asks nothing of a shoe or a hoof', () => {
    const h = mare();
    shoeAll(h, [shoe(), shoe(), shoe()]);
    tread(h, ground(['wood'], 30), 1_000_000);
    expect(shoes(h).filter((s) => s !== null).every((s) => s!.getSeat() === 1)).toBe(true);
    expect(horn(h)).toBe(100);
  });
});

describe('the paths a horse goes by', () => {
  /** Two places and the way between them, the far one floored in setts. */
  function yard(h: Creature): { far: Location; way: Exit } {
    const far = makeStuff(() => new Location());
    const floor = setts();
    vi.spyOn(far, 'getFloor').mockReturnValue(floor);
    vi.spyOn(far, 'getLinearExtent').mockReturnValue(4);
    const way = makeStuff(() => new Exit({ direction: 'west', source: h.getContainer() as Location, destination: far }));
    return { far, way };
  }

  it('⭐⭐ ridden, it is the horse that goes, and the horse that throws it; the rider comes too and is told nothing of theirs', async () => {
    const h = mare();
    h.setMountSlot('back:1');
    shoeAll(h, [shoe(), shoe(), shoe(), shoe()]);
    const rider = satyr();
    ContainmentApi.move(rider, h.getContainer()!);
    const { far, way } = yard(h);
    expect(await LocomotionApi.go(rider, way, 'ride'), 'on nothing').toMatchObject({ ok: false, gate: 'noConveyance' });
    rider.transferOccupancy(null, { host: h, slot: 'back:1' });
    rider.setPosture(Postures.Mounted);
    shoes(h)[0]!.setSeat(0.00001);
    expect(await LocomotionApi.go(rider, way, 'ride')).toMatchObject({ ok: true });
    expect(h.getContainer()).toBe(far);
    expect(rider.getContainer()).toBe(far);
    expect(toRoom).toContain('The mare throws a shoe. She goes lame on the near fore.');
    expect(toSelf).toContain('You throw a shoe, and the hoof bruises.');
    expect(toWhom[toSelf.indexOf('You throw a shoe, and the hoof bruises.')], 'the horse\'s own, not the rider\'s').toBe(h);
  });

  it('by its own act, led or loose, the same', async () => {
    const h = mare();
    shoeAll(h, [shoe(), shoe(), shoe(), shoe()]);
    const { far, way } = yard(h);
    shoes(h)[0]!.setSeat(0.00001);
    expect(await LocomotionApi.go(h, way, undefined, { silent: true })).toMatchObject({ ok: true });
    expect(h.getContainer()).toBe(far);
    expect(toRoom).toContain('The mare throws a shoe. She goes lame on the near fore.');
  });
});

describe('a draft animal its row stands in shoes', () => {
  it('⭐ is shod once, after its record has had its say: what it threw since stays thrown', async () => {
    vi.spyOn(StuffApi, 'clone').mockImplementation(async () => shoe() as never);
    const h = mare();
    h.shod = '/trade/smithing/thing/horseshoe/horseshoe';
    await DraftAnimal.hydrateFromSource(h);
    expect(shoes(h).every((s) => s !== null)).toBe(true);
    shoes(h)[0]!.setSeat(0.00001);
    tread(h, rock(), 4);
    await DraftAnimal.hydrateFromSource(h);
    expect(shoes(h).filter((s) => s !== null)).toHaveLength(3);
    // A foot that is gone wants no shoe.
    h.severPart('body.leg.rearLeft');
    expect(h.bareFootSites()).toEqual(['body.leg.frontLeft.hoof']);
  });
});

describe('an unshod hoof', () => {
  it('⭐ wears by the metre of hard ground, bruises when it is short, says so once, and grows back by half-lives', () => {
    const h = mare();
    tread(h, rock(), 20_000);
    expect(horn(h)).toBeCloseTo(50, 6);
    h.restFeet(10 * 1440);
    expect(horn(h)).toBeCloseTo(75, 6);
    tread(h, rock(), 22_400);
    expect(bruises(h)).toEqual(['contusion body.leg.frontLeft.hoof']);
    expect(toRoom).toEqual(['The mare goes lame on the near fore.']);
    expect(looks(h, satyr())).toMatch(/Her hooves are worn short\./);
    tread(h, rock(), 4);
    expect(toRoom).toHaveLength(1);
    shoeAll(h, []);
    expect(horn(h)).toBe(100);
    expect(bruises(h)).toEqual([]);
  });

  it('shod on three feet, a quarter of it is the bare one\'s', () => {
    const h = mare();
    shoeAll(h, [shoe(), shoe(), shoe()]);
    tread(h, rock(), 8_000);
    expect(horn(h)).toBeCloseTo(95, 6);
  });

  it('⭐⭐ a working horse never goes lame of its work: 500 crossings a day, a game year, unshod, on setts and on bare rock', () => {
    const least = (floor: Floor, crossings: number, days: number): number => {
      const h = mare();
      let low = 100;
      for (let d = 0; d < days; d++) {
        tread(h, floor, crossings * 4);
        low = Math.min(low, horn(h));
        h.restFeet(1440);
      }
      expect(bruises(h).length > 0, `${crossings} a day`).toBe(low <= 20);
      return low;
    };
    const onSetts = least(setts(), 500, 365);
    const onRock = least(rock(), 500, 365);
    const flogged = least(rock(), 1000, 30);
    console.log(`least horn in a year, %: setts ${onSetts.toFixed(1)}, rock ${onRock.toFixed(1)}; 1000 a day on rock ${flogged.toFixed(1)}`);
    expect(onSetts).toBeGreaterThan(65);
    expect(onRock).toBeGreaterThan(20);
    expect(flogged).toBeLessThanOrEqual(20);
  });
});

describe('`order shoeing`', () => {
  const MAKES = '/trade/smithing/recipes/horseshoe';
  let slate: Tariff;
  let iron: number;
  let craft: MockInstance<typeof CraftingApi.craft>;

  function shop(place: Location): void {
    slate = makeStuff(() => new Tariff());
    slate.prices = { shoeing: 4 };
    slate.services = { shoeing: 'shoeing' };
    const does = { makes: MAKES, taken: 'shoes {whose} hooves.' };
    slate.shoeings = { shoeing: { hoof: does, 'cloven-hoof': does } };
    ContainmentApi.move(slate, place);
    vi.spyOn(CraftingApi, 'recipes').mockReturnValue({ getRecipeAt: () => ({ getDiscipline: () => 'smithing' }) } as never);
    vi.spyOn(CraftingApi, 'fulfillingHand').mockResolvedValue(satyr());
    vi.spyOn(slate as never, 'payRefusal').mockReturnValue(null as never);
    vi.spyOn(slate, 'collect').mockResolvedValue({ paid: true, note: '' });
    vi.spyOn(slate as never, 'payPiecework').mockResolvedValue(undefined as never);
    craft = vi.spyOn(CraftingApi, 'craft').mockImplementation(async (req) => {
      if (iron < (req.enoughFor ?? 1)) return { ok: false, reason: 'insufficient-input', detail: 'iron' } as never;
      iron--;
      return { ok: true, output: shoe(slateKind) } as never;
    });
  }
  let slateKind = 'hoof';
  const order = (by: Extra, subject: Creature): Promise<unknown> =>
    TestHarnessApi.actAs(by as never, async () => {
      const plan = await slate.orderPlanFor({ by, phrase: 'shoeing', key: 'shoeing', subject, location: null });
      return plan.ok ? plan.onComplete() : plan;
    });

  it('⭐ makes none unless there is iron for every bare hoof, in the shop\'s own words, and leaves nothing about', async () => {
    const me = satyr();
    const place = me.getContainer() as Location;
    const h = mare();
    ContainmentApi.move(h, place);
    shop(place);
    slateKind = 'hoof';
    const about = place.getContents().length;
    iron = 3;
    expect(await order(me, h)).toMatchObject({ ok: false, reason: 'insufficient-input', facts: { craft: { detail: 'iron' }, stage: 'make' } });
    expect([iron, place.getContents().length, h.bareFootSites().length]).toEqual([3, about, 4]);
    expect(slate.collect).not.toHaveBeenCalled();
    iron = 4;
    expect(await order(me, h)).toMatchObject({ ok: true });
    expect([iron, h.bareFootSites().length]).toEqual([0, 0]);
  });

  it('⭐⭐ on your own hooves or a beast you may have shod; never on somebody else, however well you pay', async () => {
    const [me, them] = [satyr(), satyr()];
    const place = me.getContainer() as Location;
    ContainmentApi.move(them, place);
    shop(place);
    slateKind = 'cloven-hoof';
    iron = 10;
    await expect(order(me, them)).rejects.toMatchObject({ name: 'Refusal', reason: 'theirs-to-order' });
    expect(craft).not.toHaveBeenCalled();
    expect(shoes(them)).toEqual([null, null]);
    expect(await order(me, me)).toMatchObject({ ok: true });
    expect(shoes(me).every((s) => s !== null)).toBe(true);
  });
});
