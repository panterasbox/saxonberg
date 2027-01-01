/**
 * ⭐⭐ The ground on the foot, by arithmetic: a tight shoe blisters at the
 * distance its dial says and a fitting one never does; rough ground takes a
 * soft bare sole raw and a hard one not at all; a callus builds by distance and
 * fades by half-lives; ice is said once; and everything walked is per meter, so
 * a sole's life is a number. Every sentence is told when its state begins.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type Fauna from '../../species/Fauna';
import { Creature } from '../../creature/Creature';
import { MobileMixin } from '../../spatial/Mobile';
import { SensorMixin } from '../../message/Sensor';
import { DurableMixin } from '../../material/Durable';
import { AssembledMixin } from '../../craft/Assembled';
import { CraftedMixin } from '../../craft/Crafted';
import { SoilableMixin } from '../../cleanliness/Soilable';
import { DirtKinds } from '../../cleanliness/DirtKind';
import { CALLUS_RESERVE_KEY } from '../Footing';
import Floor from '../../../platform/thing/Floor';
import Extra from '../../../platform/agent/Extra';
import Stone from '../../../platform/idea/material/Stone';
import Hide from '../../../platform/idea/material/Hide';
import type Material from '../../material/Material';
import Location from '../../place/Location';
import Exit from '../../boundary/Exit';
import { Quantity } from '../../quantity';
import { buildAllModes } from '../../locomotion/__tests__/test-helpers';
import { BiomeApi } from '../../../api/biome';
import { ContainmentApi } from '../../../api/containment';
import { LocomotionApi } from '../../../api/locomotion';
import { MessageApi } from '../../../api/message';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { PersistableMixin } from '../../persistence/Persistable';
import { Document } from '../../persistence/Document';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { ParcelApi } from '../../../api/parcel';
import { PersistableApi } from '../../../api/persistable';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { setFlatGaits, setFlatParts, type FlatPart } from '../../species/__tests__/flat-body';
import { forgetFabrics } from '../../material/__tests__/fabrics';
import { Piece, shoes, socks, standPeoples, PLAN, type People } from '../../slot/__tests__/sized-people';
import type { Trauma } from '../../../platform/idea/Condition';
import BodyPlan from '../../../platform/idea/species/BodyPlan';

class Walker extends SensorMixin(MobileMixin(Creature)) {
  static _mixinName = 'TreadWalker';
  public person = true;
  public override isPerson(): boolean {
    return this.person;
  }
}
class Shoe extends DurableMixin(Piece) {
  static _mixinName = 'TreadShoe';
}

class Boots extends AssembledMixin(DurableMixin(CraftedMixin(Piece))) {
  static _mixinName = 'TreadBoots';
}

class KeptWalker extends PersistableMixin(Walker) {
  static _mixinName = 'KeptTreadWalker';
}

let peoples: Record<People, Fauna>;
let said: string[];
/** What a bystander was told. */
let told: string[];
let nowMs: number;
let k = 0;
const plain = (s: unknown): string => String(s).replace(/<[^>]+>/g, '');

beforeEach(() => {
  installV1QuantityMarshallers();
  buildAllModes();
  peoples = standPeoples();
  setFlatGaits(peoples.human.getBodyPlan()!, ['walk', 'swim']);
  said = [];
  told = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.meta = () => b;
    b.toSelf = (l: unknown) => (said.push(plain(l)), b);
    b.toPeers = (l: unknown) => (told.push(plain(l)), b);
    b.send = () => {};
    return b as never;
  });
  vi.spyOn(BiomeApi, 'resolveAtmosphereFor').mockResolvedValue('air' as never);
  WorldClockApi._resetForTesting();
  nowMs = 100_000;
  WorldClockApi._setNowProviderForTesting(() => nowMs);
});
afterEach(() => {
  vi.restoreAllMocks();
  forgetFabrics();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

function mat<M extends Material>(make: () => M, tags: string[], hardness: number): M {
  const m = makeStuff(make);
  m.setName(tags[0]!);
  m.setTags(tags);
  (m as unknown as { setHardness(q: unknown): void }).setHardness(Quantity.of(hardness, 'MPa'));
  stampTemplatePathForTest(m, `/nature/idea/material/tread/${tags[0]}-${++k}`);
  return m;
}
function ground(tags: string[], hardness: number, worked = false): Floor {
  const f = makeStuff(() => new Floor());
  f.setMaterial(mat(() => new Stone(), tags, hardness));
  f.setOnGrade(true);
  f.setWorked(worked);
  return f;
}
const gravel = (): Floor => ground(['rock', 'granular'], 200);
const setts = (): Floor => ground(['rock'], 200, true);
const boards = (): Floor => ground(['wood'], 30);
const ice = (): Floor => ground(['ice'], 0);

function walker(who: People = 'human', footShare = 1): Walker {
  const c = makeStuff(() => new Walker());
  c.setSpecies(peoples[who]);
  c.setBornStature(peoples[who].getStature());
  c.setBornFoot(peoples[who].getFootMean() * footShare);
  c.setLifecycleState('alive');
  stampTemplatePathForTest(c, `/platform/agent/Avatar/tread-${++k}`);
  return c;
}
function pair(hardness = 5): Shoe {
  const s = makeStuff(() => new Shoe());
  s.setMaterial(mat(() => new Hide(), ['canvas'], hardness));
  s.setMass(Quantity.of(0.6, 'kg'));
  s.setConstructionForm(shoes().getConstructionForm());
  s.setSlotClaim(PLAN, ['feet']);
  s.setShortDescription('pair of canvas shoes');
  return s;
}
const wear = <P extends Piece>(c: Walker, p: P): P => (c.seatInSlots(p, ['feet']), p);
/** Walk `meters` of `floor`, four at a time; how many it took for the first thing said. */
function walk(c: Walker, floor: Floor, meters: number): number | null {
  const mode = LocomotionApi.modeOf('walk')!;
  const before = said.length;
  let first: number | null = null;
  for (let m = 4; m <= meters; m += 4) {
    c.tread(floor, 4, mode);
    if (first === null && said.length > before) first = m;
  }
  return first;
}
const wounds = (c: Creature): Trauma[] => c.getConditions().filter((x): x is Trauma => x.kind === 'trauma');
const callus = (c: Creature): number => c.reserves[CALLUS_RESERVE_KEY]?.currentValue ?? 0;
const looksSelf = (c: Walker): string => plain(c.getMarkupLong(c));
const RAW = 'The soles of your feet are rubbed raw.';

describe('a shoe on a heel', () => {
  it('⭐ a size too small: some 270 m, said once, both heels, and never again while it is open', () => {
    const c = walker('human', 1 / 0.93);
    wear(c, pair());
    const at = walk(c, boards(), 4000);
    expect(at).toBeGreaterThan(240);
    expect(at).toBeLessThan(300);
    expect(said).toEqual(['Your heels are rubbing raw in a pair of canvas shoes.']);
    expect(wounds(c).map((w) => [w.type, w.site, w.mechanism])).toEqual([
      ['blister', 'body.leg.left.foot', 'chafing'],
      ['blister', 'body.leg.right.foot', 'chafing'],
    ]);
    expect(looksSelf(c)).toMatch(/Your heels are blistered\./);
    expect(plain(c.getMarkupLong(walker()))).not.toMatch(/blister/);
    expect(c.feltPain().band).toBe('sore');
    // It closes, and then a long enough walk raises it again.
    nowMs += (3 * 86_400 * 1000) / 4.25; // three game days
    expect(looksSelf(c)).not.toMatch(/blister/);
    expect(walk(c, boards(), 400)).not.toBeNull();
  });

  it('⭐ everybody\'s own issued pair, over ten kilometers: every people, the smallest foot to the largest', async () => {
    for (const who of Object.keys(peoples) as People[]) {
      for (const share of [0.865, 0.9, 0.95, 0.965, 1, 1.035, 1.05, 1.1, 1.135]) {
        const c = walker(who, share);
        const issued = pair();
        await issued.cutToWearer(c);
        wear(c, issued);
        c.tread(setts(), 10_000, LocomotionApi.modeOf('walk')!);
        expect(wounds(c), `${who} ${share}`).toEqual([]);
      }
    }
    expect(said).toEqual([]);
  });

  it('a rub half got to is slept off, and a sock that fills a loose pair raises nothing', () => {
    const c = walker('human', 1 / 0.93);
    wear(c, pair());
    walk(c, boards(), 200);
    expect(c.rub.heel).toBeGreaterThan(0.7);
    c.restFeet(24 * 60);
    expect(c.rub.heel).toBeLessThan(0.2);
    const loose = walker('human', 0.96);
    wear(loose, socks());
    wear(loose, pair());
    walk(loose, boards(), 4000);
    expect(wounds(loose)).toEqual([]);
  });

  it('a foot that is another size now is measured again in the same pair', () => {
    const c = walker('human');
    wear(c, pair());
    walk(c, boards(), 400);
    expect(c.rub.heel).toBe(0);
    c.setBornFoot(peoples.human.getFootMean() / 0.93);
    walk(c, boards(), 100);
    expect(c.rub.heel).toBeGreaterThan(0);
  });

  it('nobody but a feeling person: not an animal', () => {
    const c = walker('human', 1 / 0.93);
    c.person = false;
    wear(c, pair());
    walk(c, boards(), 4000);
    expect(wounds(c)).toEqual([]);
  });
});

describe('the ground on a bare sole', () => {
  it('⭐ gravel takes a soft sole raw in some 150 m, setts in some 375, and boards never', () => {
    const g = walker();
    expect(walk(g, gravel(), 1000)).toBe(152);
    expect(said).toEqual([RAW]);
    expect(wounds(g).map((w) => w.mechanism)).toEqual(['scraping', 'scraping']);
    expect(looksSelf(g)).toMatch(/You are barefoot\./);
    expect(looksSelf(g)).toContain(RAW);
    const s = walker();
    expect(walk(s, setts(), 1000)).toBeGreaterThan(370);
    const b = walker();
    expect(walk(b, boards(), 10_000)).toBeNull();
    expect(wounds(b)).toEqual([]);
    expect(b.soilAt()).toBe(0);
  });

  it('⭐ a sole hard as leather takes any of it, and says so; half way there it goes half as far again', () => {
    const c = walker();
    walk(c, boards(), 4);
    c.adjustReserve(CALLUS_RESERVE_KEY, Quantity.of(80, '%'));
    expect(walk(c, gravel(), 4000)).toBeNull();
    expect(looksSelf(c)).toMatch(/The soles of your feet are hard as leather\./);
    const half = walker();
    walk(half, boards(), 4);
    half.adjustReserve(CALLUS_RESERVE_KEY, Quantity.of(30, '%'));
    expect(walk(half, gravel(), 1000)).toBeGreaterThan(290);
  });

  it('⭐ a dragonborn\'s scales and a cat\'s hide take it with no callus at all', () => {
    const plan = makeStuff(() => new BodyPlan());
    plan.setSlots([{ name: 'feet', accepts: 'WearableMixin', capacity: 4, covers: ['body.leg.left.foot', 'body.leg.right.foot'] }]);
    const skin = mat(() => new Hide(), ['scale'], 20).getTemplatePath()!;
    setFlatParts(plan, [
      { key: 'body.torso', parent: null, tissues: [] },
      ...['left', 'right'].flatMap((side): FlatPart[] => [
        { key: `body.leg.${side}`, parent: 'body.torso', serves: ['locomotion'], tissues: [] },
        { key: `body.leg.${side}.foot`, parent: `body.leg.${side}`, tissues: [], integument: { skin: { material: skin } } },
      ]),
    ]);
    stampTemplatePathForTest(plan, '/test/scaled');
    peoples.orc.setBodyPlan(plan);
    const scaled = walker('orc');
    expect(scaled.isBarefoot()).toBe(true);
    expect(walk(scaled, gravel(), 10_000)).toBeNull();
    expect(callus(scaled)).toBe(0);
    const cat = walker('orc');
    cat.person = false;
    walk(cat, gravel(), 10_000);
    expect([cat.isBarefoot(), wounds(cat).length, callus(cat)]).toEqual([false, 0, 0]);
  });

  it('⭐ a callus builds by distance: hard after 7.2 km of the roughest, four times that of the softest', () => {
    const c = walker();
    const mode = LocomotionApi.modeOf('walk')!;
    // Eased in, as feet are: no more of a day's gravel than they will stand.
    for (let day = 0; day < 400 && callus(c) < 60; day++) {
      walk(c, boards(), 100);
      c.restFeet(24 * 60);
    }
    // 28.8 km of boards, at a quarter of the rate.
    expect(callus(c)).toBeCloseTo(60, 0);
    const rough = walker();
    rough.tread(gravel(), 1200, mode);
    expect(callus(rough)).toBeCloseTo(0, 5); // raw at once, and raw soles harden nothing
    const before = callus(c);
    c.tread(gravel(), 1200, mode);
    expect(callus(c) - before).toBeCloseTo(10, 5);
  });

  it('⭐ …and fades by half in twenty days shod; barefoot and still, not at all', () => {
    const c = walker();
    walk(c, boards(), 4);
    c.adjustReserve(CALLUS_RESERVE_KEY, Quantity.of(100, '%'));
    c.restFeet(20 * 1440);
    expect(callus(c)).toBe(100);
    wear(c, pair());
    for (let i = 0; i < 20 * 24; i++) c.restFeet(60);
    expect(callus(c)).toBeCloseTo(50, 6);
    c.restFeet(10 * 1440);
    expect(callus(c)).toBeCloseTo(50 * Math.SQRT1_2, 6);
  });

  it('⭐ a person who came into the world barefoot has hard soles, once; one who came shod has not', async () => {
    const bare = makeStuff(() => new Extra());
    bare.setSpecies(peoples.human);
    vi.spyOn(bare, 'isPerson').mockReturnValue(true);
    bare.hardenSoles();
    expect(callus(bare)).toBe(100);
    bare.adjustReserve(CALLUS_RESERVE_KEY, Quantity.of(-70, '%'));
    bare.hardenSoles();
    expect(callus(bare)).toBe(30);
    const shod = walker();
    wear(shod, pair());
    shod.hardenSoles();
    expect(shod.hasReserve(CALLUS_RESERVE_KEY)).toBe(false);
  });
});

describe('ice, and what lies on a floor', () => {
  it('⭐ the cold is said as it begins, not at every step, and freezes a foot in 120 m', () => {
    const c = walker();
    walk(c, ice(), 60);
    expect(said).toEqual(['Your bare feet ache with the cold.']);
    walk(c, boards(), 4);
    walk(c, ice(), 4);
    expect(said).toHaveLength(2);
    expect(wounds(c)).toEqual([]);
    walk(c, ice(), 60);
    expect(wounds(c).map((w) => w.type)).toEqual(['frostbite', 'frostbite']);
    // Said as it lands, and not again however far they go on it.
    const NUMB = 'Your feet have gone numb and white.';
    expect(said.slice(2)).toEqual([NUMB]);
    walk(c, ice(), 1000);
    expect(said.filter((l) => l === NUMB)).toHaveLength(1);
    expect(told.filter((l) => /numb/.test(l)), 'nobody else is told').toEqual([]);
    const shod = walker();
    wear(shod, pair());
    said = [];
    walk(shod, ice(), 1000);
    expect([said, wounds(shod)]).toEqual([[], []]);
  });

  it('⭐ a mire to the ankle; waste off any floor, other dirt off a filthy one, and never more for walking it twice', () => {
    const c = walker();
    const mire = ground(['earth'], 2);
    vi.spyOn(mire, 'hasStandingWater').mockReturnValue(true);
    vi.spyOn(mire, 'isFrozenOver').mockReturnValue(false);
    walk(c, mire, 4);
    expect(c.soilLookLine(c)).toMatch(/^You are barefoot\. Your feet are filthy, /);
    expect(c.soilLookLine(null)).toMatch(/^They are barefoot\. Their feet are filthy, /);
    const byre = setts();
    byre.soil(DirtKinds.MANURE, 0.3);
    byre.soil(DirtKinds.CRUMBS, 0.05);
    const d = walker();
    walk(d, byre, 40);
    expect(d.soilLoad(DirtKinds.MANURE, 'body.leg.left.foot')).toBeCloseTo(0.15, 2);
    expect(d.soilLoad(DirtKinds.CRUMBS, 'body.leg.left.foot')).toBe(0);
    const shod = walker();
    wear(shod, pair());
    walk(shod, mire, 40);
    expect(shod.soilAt('body.leg.left.foot')).toBe(0);
  });
});

describe('a shoe\'s own sole', () => {
  it('⭐ leather lasts 150 km of setts and canvas 37; a townsperson\'s week is a third of a canvas pair at most', () => {
    const wornBy = (hardness: number, floor: Floor, meters: number): number => {
      const c = walker();
      const s = wear(c, pair(hardness));
      c.tread(floor, meters, LocomotionApi.modeOf('walk')!);
      return 1 - s.getWearCondition();
    };
    expect(wornBy(20, setts(), 75_000)).toBeCloseTo(0.5, 6);
    expect(wornBy(5, setts(), 18_750)).toBeCloseTo(0.5, 6);
    expect(wornBy(5, boards(), 100_000)).toBe(0);
    // Five hundred crossings a day of a 4 m street, seven days, all of it paved.
    expect(wornBy(5, setts(), 500 * 4 * 7)).toBeLessThan(0.38);
  });

  it('worn through, it lets the ground in', () => {
    const c = walker();
    const s = wear(c, pair());
    s.setCondition(0);
    expect(walk(c, gravel(), 200)).toBe(152);
  });

  const gone = /worn through/;
  it('⭐ a pair of one piece says it has worn through as it does, once, and again after a mend; a bystander hears nothing', () => {
    const c = walker();
    const s = wear(c, pair());
    s.setCondition(0.11);
    walk(c, setts(), 1200);
    expect(said.filter((l) => gone.test(l))).toEqual(['Your canvas shoes have worn through.']);
    s.setCondition(0.11);
    walk(c, setts(), 1200);
    expect(said.filter((l) => gone.test(l))).toHaveLength(2);
    expect(told).toEqual([]);
    // One thing, and not a pair of them.
    said = [];
    s.setShortDescription('straw overshoe');
    s.setCondition(0.11);
    walk(c, setts(), 1200);
    expect(said.filter((l) => gone.test(l))).toEqual(['Your straw overshoe has worn through.']);
  });

  it('⭐ a pair that counts its soles says so of the first to go, and again only when they have been mended', () => {
    const c = walker();
    const boots = makeStuff(() => new Boots());
    boots.setConstructionForm(shoes().getConstructionForm());
    boots.setSlotClaim(PLAN, ['feet']);
    wear(c, boots);
    const leather = mat(() => new Hide(), ['leather'], 20);
    boots.setMaterial(leather);
    boots.setMass(Quantity.of(1.4, 'kg'));
    boots.setShortDescription('pair of leather boots');
    const part = { template: '/x/part', count: 2, material: leather.getTemplatePath()!, grade: 'fair' as const, condition: 1, failed: 0, makers: [] };
    boots.recordAssembly(
      [
        { ...part, part: 'upper', plural: 'uppers', role: 'structural' },
        { ...part, part: 'sole', plural: 'soles', role: 'wear' },
      ],
      [],
    );
    const LINE = 'One of the soles of your leather boots has worn through.';
    const mode = LocomotionApi.modeOf('walk')!;
    const life = (): void => {
      for (let i = 0; i < 40; i++) c.tread(setts(), 4000, mode);
    };
    life();
    expect(boots.getParts().find((l) => l.part === 'sole')!.failed).toBe(1);
    expect(said.filter((l) => gone.test(l))).toEqual([LINE]);
    life();
    expect(boots.getParts().find((l) => l.part === 'sole')!.failed).toBe(2);
    expect(said.filter((l) => gone.test(l)), 'the second sole').toEqual([LINE]);
    boots.replaceMembers('sole', 2, { material: leather.getTemplatePath()!, grade: 'fair', maker: '' });
    life();
    expect(said.filter((l) => gone.test(l))).toEqual([LINE, LINE]);
    expect(told).toEqual([]);
  });
});

describe('the crossing itself', () => {
  it('a step costs little: what a shod body and a bare one pay on boards and on setts', () => {
    const mode = LocomotionApi.modeOf('walk')!;
    const cost = (c: Walker, floor: Floor): string => {
      const t0 = process.cpuUsage();
      for (let i = 0; i < 1000; i++) c.tread(floor, 4, mode);
      const u = process.cpuUsage(t0);
      return ((u.user + u.system) / 1000).toFixed(0);
    };
    const shod = walker();
    wear(shod, pair());
    const bare = walker();
    walk(bare, boards(), 4);
    bare.adjustReserve(CALLUS_RESERVE_KEY, Quantity.of(90, '%'));
    console.log(`tread, µs: shod ${cost(shod, boards())} / ${cost(shod, setts())}, bare ${cost(bare, boards())} / ${cost(bare, setts())}`);
  });

  it('⭐ a body going by its own power treads the place it comes into, by that place\'s size; a swimmer does not; a bare foot is a band quieter', async () => {
    const c = walker();
    const [a, b] = [makeStuff(() => new Location()), makeStuff(() => new Location())];
    vi.spyOn(b, 'getLinearExtent').mockReturnValue(12);
    const floor = gravel();
    vi.spyOn(b, 'getFloor').mockReturnValue(floor);
    ContainmentApi.move(c, a);
    const tread = vi.spyOn(c, 'tread');
    const way = makeStuff(() => new Exit({ direction: 'east', source: a, destination: b }));
    expect((await LocomotionApi.go(c, way, 'walk')).ok).toBe(true);
    expect(tread.mock.calls.map(([f, m, mode]) => [f, m, mode.getName()])).toEqual([[floor, 12, 'walk']]);
    c.tread(floor, 4000, LocomotionApi.modeOf('swim')!);
    expect(wounds(c)).toEqual([]);
    c.setEngagedMode(LocomotionApi.modeOf('walk'));
    expect(LocomotionApi.emissionAt(c)?.noiseLevel).toBe('quiet');
    wear(c, pair());
    expect(LocomotionApi.emissionAt(c)?.noiseLevel).toBe('normal');
  });
});

describe('how far it has gone today', () => {
  it('⭐ counts what was walked, not what was swum, and starts again at midnight', () => {
    const c = walker();
    const day = 86_400;
    const at = (gameS: number): void => {
      nowMs = WorldClockApi.toRealSeconds(gameS) * 1000;
    };
    at(3 * day + 60);
    expect(c.walkedTodayM()).toBe(0);
    walk(c, boards(), 40);
    c.tread(boards(), 300, LocomotionApi.modeOf('swim')!);
    expect(c.walkedTodayM()).toBe(40);
    at(4 * day - 60);
    walk(c, gravel(), 8);
    expect(c.walkedTodayM()).toBe(48);
    at(4 * day + 60);
    expect(c.walkedTodayM()).toBe(0);
    walk(c, boards(), 12);
    expect(c.walkedTodayM()).toBe(12);
  });
});

describe('over a restart', () => {
  it('⭐ a callus, how far a rub has got, and what shoe was thrown, are the body\'s own record', async () => {
    let kept: Record<string, unknown>[] = [];
    const find = vi.fn(async (col: string) => (col === 'holder_snapshots' ? kept : []));
    const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
      if (col === 'holder_snapshots') kept = [JSON.parse(JSON.stringify(doc)) as Record<string, unknown>];
      return 'id';
    });
    vi.spyOn(PersistenceManager, 'get').mockReturnValue(
      withSaveMany({ isConnected: () => true, save, find, findById: vi.fn(), delete: vi.fn() }) as unknown as PersistenceManager,
    );
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: '/test/groups/test' });
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    const at = '/test/tread/kept';
    const first = makeStuffAtPath(() => new KeptWalker(), at);
    first.setSpecies(peoples.human);
    first.setLifecycleState('alive');
    walk(first, boards(), 4);
    first.adjustReserve(CALLUS_RESERVE_KEY, Quantity.of(80, '%'));
    first.rub = { heel: 0.5, sole: 0, chill: 0 };
    first.shoeOff('hoof:left', true);
    const hard = callus(first);
    await PersistableApi.capture(first);
    StuffApi.unregister(first);
    const again = makeStuffAtPath(() => new KeptWalker(), at);
    again.setSpecies(peoples.human);
    await PersistableApi.materialize(again);
    expect(callus(again)).toBeCloseTo(hard, 6);
    expect(again.rub.heel).toBeCloseTo(0.5, 6);
    expect(again.thrownFrom).toEqual(['hoof:left']);
    expect(looksSelf(again)).toMatch(/hard as leather/);
  });
});
