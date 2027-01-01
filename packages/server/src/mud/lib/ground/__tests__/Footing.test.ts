/**
 * ⭐⭐ A step is decided, never rolled: care against difficulty, and the same
 * body on the same ground always comes out the same. What each input costs is
 * tried here with the others held; so is what a fall does, whose glass it was,
 * and that a place which lists nothing trips nobody.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type Fauna from '../../species/Fauna';
import ConstructedPerson from '../../../platform/idea/species/ConstructedPerson';
import { Creature } from '../../creature/Creature';
import { MobileMixin } from '../../spatial/Mobile';
import { CarryingMixin } from '../../slot/Carrying';
import { GenderedMixin } from '../../character/Gendered';
import { Postures } from '../../slot/Postured';
import Hazard from '../../../platform/thing/Hazard';
import Shards from '../../../platform/thing/Shards';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import Stone from '../../../platform/idea/material/Stone';
import Hide from '../../../platform/idea/material/Hide';
import type Material from '../../material/Material';
import Good from '../../stuff/Good';
import Holder from '../../stuff/Holder';
import Location from '../../place/Location';
import Exit from '../../boundary/Exit';
import { Quantity } from '../../quantity';
import { LocomotionMode } from '../../../platform/idea/LocomotionMode';
import { SensorMixin } from '../../message/Sensor';
import { buildAllModes } from '../../locomotion/__tests__/test-helpers';
import { AccountabilityApi } from '../../../api/accountability';
import { BiomeApi } from '../../../api/biome';
import { ContainmentApi } from '../../../api/containment';
import { LocomotionApi } from '../../../api/locomotion';
import { MessageApi } from '../../../api/message';
import { Pronouns } from '@saxonberg/types';
import { MixinApi } from '../../../api/mixin';
import { PerceptionApi } from '../../../api/perception';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { TestHarnessApi } from '../../../api/test-harness';
import '../../../platform/idea/registry/WorldClockRegistry';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { setFlatGaits } from '../../species/__tests__/flat-body';
import { forgetFabrics } from '../../material/__tests__/fabrics';
import { withHands } from '../../slot/__tests__/carrying-fixture';
import { PLAN, shoes, socks, standPeoples, type People, type Piece } from '../../slot/__tests__/sized-people';
import type { Trauma } from '../../../platform/idea/Condition';
import type { AccountabilityFields } from '../../accountability/AccountabilityEvent';

class Walker extends SensorMixin(MobileMixin(GenderedMixin(CarryingMixin(Creature)))) {
  static _mixinName = 'FootingWalker';
}

let peoples: Record<People, Fauna>;
let said: { self: string[]; peers: string[] };
let light: { band: string; dark: boolean };
let k = 0;

const plain = (s: unknown): string => String(s).replace(/<[^>]+>/g, '');

beforeEach(() => {
  installV1QuantityMarshallers();
  buildAllModes();
  // The two paces the shared helper has no row for, as the platform ships them.
  for (const [name, speed, verb] of [['run', 2, 'runs'], ['sneak', 0.5, 'sneaks']] as const) {
    const m = makeStuff(() => new LocomotionMode());
    m.setName(name);
    m.setVerb(verb);
    m.setSpeed(speed);
    m.setMedium('ground');
    m.setRequiresBodyPlanMode(['walk']);
    stampTemplatePathForTest(m, `/platform/idea/LocomotionMode/${name}`);
  }
  peoples = standPeoples();
  setFlatGaits(peoples.human.getBodyPlan()!, ['walk', 'crawl', 'swim']);
  said = { self: [], peers: [] };
  light = { band: 'lit', dark: false };
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.meta = () => b;
    b.toSelf = (l: unknown) => (said.self.push(plain(l)), b);
    b.toPeers = (l: unknown) => (said.peers.push(plain(l)), b);
    b.send = () => {};
    return b as never;
  });
  vi.spyOn(BiomeApi, 'resolveAtmosphereFor').mockResolvedValue('air' as never);
  vi.spyOn(PerceptionApi, 'lightBandFor').mockImplementation(() => light as never);
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => 100_000);
});
afterEach(() => {
  vi.restoreAllMocks();
  forgetFabrics();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

function mat<M extends Material>(make: () => M, name: string, hardness: number, grip: { dry: number; wet: number }): M {
  const m = makeStuff(make);
  m.setName(name);
  const solid = m as unknown as { setHardness(q: unknown): void; setGrip(g: unknown): void };
  solid.setHardness(Quantity.of(hardness, 'MPa'));
  solid.setGrip(grip);
  stampTemplatePathForTest(m, `/nature/idea/material/footing/${name}-${++k}`);
  return m;
}
const leather = (): Hide => mat(() => new Hide(), 'leather', 20, { dry: 0.6, wet: 0.3 });
const granite = (): Stone => mat(() => new Stone(), 'granite', 200, { dry: 0.7, wet: 0.45 });

function walker(footShare = 1): Walker {
  const c = makeStuff(() => new Walker());
  c.setSpecies(peoples.human);
  c.setBornStature(1.75);
  c.setBornFoot(peoples.human.getFootMean() * footShare);
  c.setPronouns(Pronouns.She);
  stampTemplatePathForTest(c, `/platform/agent/Avatar/walker-${++k}`);
  return c;
}
/** Shoes of leather, a size 3, on a foot that is `footShare` of a 3. */
function shod(c: Walker, pair: Piece = shoes()): Piece {
  pair.setMaterial(leather());
  c.seatInSlots(pair, ['feet']);
  return pair;
}
function cobble(over: { difficulty?: number; underfoot?: 'catch' | 'slick' | ''; short?: string } = {}): Hazard {
  const h = makeStuff(() => new Hazard());
  h.setShortDescription(over.short ?? 'loose cobble');
  h.setStanding(true);
  h.setUnderfoot(over.underfoot ?? 'catch');
  h.setDifficulty(over.difficulty ?? 0.7);
  stampTemplatePathForTest(h, `/platform/thing/footing/test-${++k}`);
  return h;
}
/** Cross into a place that holds `things`, by `mode`. */
async function cross(c: Walker, things: readonly (Hazard | Shards | Good)[], mode = 'walk'): Promise<Location> {
  const street = makeStuff(() => new Location());
  const room = makeStuff(() => new Location());
  stampTemplatePathForTest(room, `/test/footing-${++k}`);
  ContainmentApi.move(c, street);
  for (const t of things) ContainmentApi.move(t as Good, room);
  const exit = makeStuff(() => new Exit({ direction: 'east', source: street, destination: room }));
  const went = await LocomotionApi.go(c, exit, mode);
  expect(went.ok, went.reason).toBe(true);
  return room;
}
const wounds = (c: Creature): Trauma[] => c.getConditions().filter((x): x is Trauma => x.kind === 'trauma');

describe('the step', () => {
  it('⭐ the same step comes out the same, a thousand times over', () => {
    const c = walker();
    shod(c);
    ContainmentApi.move(c, makeStuff(() => new Location()));
    for (const [hazard, mode] of [[cobble(), 'walk'], [cobble({ difficulty: 0.95 }), 'run'], [cobble({ underfoot: 'slick', difficulty: 1.1 }), 'run']] as const) {
      const first = c.stepClears(hazard, mode);
      const answers = new Set(Array.from({ length: 1_000 }, () => c.stepClears(hazard, mode)));
      expect([...answers]).toEqual([first]);
    }
  });

  it('each thing costs what it costs, the rest held: loose shoes, the pace, the dark, the drink, the load', () => {
    const place = makeStuff(() => new Location());
    const at = (difficulty: number, mode = 'walk', c = walker()): boolean => {
      if (c.outermostAt('body.leg.left.foot') === null) shod(c);
      ContainmentApi.move(c, place);
      return c.stepClears(cobble({ difficulty }), mode);
    };
    // A sober walk by day in shoes that fit, the cobble seen: 1.15.
    expect(at(1.14)).toBe(true);
    expect(at(1.16)).toBe(false);
    // A run is a quarter off it; a sneak half of three tenths on.
    expect(at(0.89, 'run')).toBe(true);
    expect(at(0.91, 'run')).toBe(false);
    expect(at(1.29, 'sneak')).toBe(true);
    expect(at(1.31, 'sneak')).toBe(false);
    // A foot 7 % under the shoe.
    expect(at(1.0, 'walk', walker(0.93))).toBe(false);
    // …and wool in the shoe takes it up.
    const wool = walker(0.93);
    wool.seatInSlots(socks(), ['feet']);
    shod(wool);
    expect(at(1.0, 'walk', wool)).toBe(true);
    // A very dim street: not seen coming, and six tenths of the dark's cost.
    light = { band: 'very-dim', dark: true };
    expect(at(0.75)).toBe(true);
    expect(at(0.77)).toBe(false);
    light = { band: 'lit', dark: false };
    const drunk = walker();
    vi.spyOn(drunk, 'getBAC').mockReturnValue(Quantity.of(0.1, 'g/dL') as never);
    expect(at(0.84, 'walk', drunk)).toBe(true);
    expect(at(0.86, 'walk', drunk)).toBe(false);
    const laden = walker();
    vi.spyOn(laden, 'burdenBand').mockReturnValue('over');
    expect(at(0.84, 'walk', laden)).toBe(true);
    expect(at(0.86, 'walk', laden)).toBe(false);
  });

  it('a slick floor asks what the sole holds: hobnails and rubber where plain leather goes', () => {
    const place = makeStuff(() => new Location());
    const c = walker();
    const pair = shod(c);
    ContainmentApi.move(c, place);
    const wet = cobble({ underfoot: 'slick', difficulty: 1.6, short: 'wet stone' });
    wet.setMaterial(granite());
    expect(c.stepClears(wet, 'run')).toBe(false);
    pair.setTread(1.25);
    expect(c.stepClears(wet, 'run')).toBe(true);
    pair.setTread(1);
    pair.setMaterial(mat(() => new Hide(), 'rubber', 5, { dry: 0.9, wet: 0.6 }));
    expect(c.stepClears(wet, 'run')).toBe(true);
    // Ice has no solid surface to hold.
    expect(leather().gripAgainst(null, true)).toBeLessThan(leather().gripAgainst(granite(), true));
  });

  it('grip is the pair\'s, whichever way round', () => {
    const [a, b] = [leather(), granite()];
    expect(a.gripAgainst(b, true)).toBeCloseTo(b.gripAgainst(a, true), 10);
    expect(a.gripAgainst(b, true)).toBeCloseTo(Math.sqrt(0.3 * 0.45), 10);
    expect(a.gripAgainst(b, false)).toBeGreaterThan(a.gripAgainst(b, true));
  });
});

describe('the fall', () => {
  it('⭐ a run over it in the dark: the line, what was held flies, down, and the ankle turned', async () => {
    const c = walker();
    shod(c);
    const mug = makeStuff(() => new Good());
    mug.setShortDescription('coffee');
    ContainmentApi.move(mug, c);
    c.seatInSlots(mug, ['hand:left']);
    light = { band: 'very-dim', dark: true };
    const room = await cross(c, [cobble()], 'run');
    expect(said.self).toContain('You catch your foot on a loose cobble and go sprawling. Your coffee goes flying.\nYou are lying down.');
    expect(said.peers.some((l) => /catches a foot on a loose cobble and goes sprawling\. Her coffee goes flying\.$/.test(l))).toBe(true);
    expect(said.self.join(' ')).not.toMatch(/Your grip fails/);
    expect(mug.getContainer()).toBe(room);
    expect(c.getPosture()).toBe(Postures.Lie);
    expect(wounds(c)).toEqual([expect.objectContaining({ type: 'sprain', site: 'body.leg.left.foot' })]);
    expect(plain(c.getMarkupLong(c))).toMatch(/Your left ankle is turned\./);
    expect(plain(c.getMarkupLong(walker()))).not.toMatch(/ankle/);
  });

  it('at a walk it bruises; with empty hands nothing is said of them', async () => {
    const c = walker();
    shod(c);
    light = { band: 'pitch-black', dark: true };
    await cross(c, [cobble()]);
    expect(said.self).toContain('You catch your foot on a loose cobble and go sprawling.\nYou are lying down.');
    expect(wounds(c).map((w) => w.type)).toEqual(['contusion']);
  });

  it('a slip has its own line, and one step is one fall', async () => {
    const c = walker();
    shod(c);
    const wet = cobble({ underfoot: 'slick', difficulty: 9, short: 'wet stone' });
    wet.setRegister('definite');
    await cross(c, [wet, cobble({ difficulty: 9 })]);
    expect(said.self.filter((l) => /lying down/.test(l))).toEqual(['Your feet go out from under you on the wet stone.\nYou are lying down.']);
    const room = said.peers.filter((l) => /feet go/.test(l));
    expect(room).toHaveLength(1);
    expect(room[0]).toMatch(/^\S.*'s feet go out from under her on the wet stone\.$/);
  });

  it('⭐ the room sees the slip and what flew, in one line', async () => {
    const c = walker();
    shod(c);
    const mug = makeStuff(() => new Good());
    mug.setShortDescription('cup');
    ContainmentApi.move(mug, c);
    c.seatInSlots(mug, ['hand:left']);
    const wet = cobble({ underfoot: 'slick', difficulty: 9, short: 'wet stone' });
    wet.setRegister('definite');
    await cross(c, [wet]);
    const room = said.peers.filter((l) => /feet go|lets go/.test(l));
    expect(room).toHaveLength(1);
    expect(room[0]).toMatch(/'s feet go out from under her on the wet stone\. .+ lets go of a cup\.$/);
  });

  it('⭐ it is never used up, by day a walk clears it, and a swimmer, a passenger and a shelf meet nothing', async () => {
    const h = cobble();
    const day = walker();
    shod(day);
    await cross(day, [h]);
    expect(day.getPosture()).toBe(Postures.Stand);
    const hard = cobble({ difficulty: 9 });
    for (let i = 0; i < 2; i++) {
      const c = walker();
      await cross(c, [hard]);
      expect(c.getPosture()).toBe(Postures.Lie);
      expect(hard.isArmed()).toBe(true);
    }
    const swimmer = walker();
    swimmer.setEngagedMode(LocomotionApi.modeOf('swim'));
    expect(hard.resolveTraversal(swimmer, 'swim')).toBe(false);
    // Something else is moving this one: it is in no gait of its own.
    const carried = walker();
    expect(hard.resolveTraversal(carried, 'walk')).toBe(false);
    expect(carried.getPosture()).toBe(Postures.Stand);
  });

  it('⭐ a place that lists nothing trips nobody, whoever they are', async () => {
    light = { band: 'pitch-black', dark: true };
    const c = walker(0.8);
    shod(c);
    vi.spyOn(c, 'getBAC').mockReturnValue(Quantity.of(0.3, 'g/dL') as never);
    const step = vi.spyOn(c, 'stepClears');
    await cross(c, [makeStuff(() => new Good())], 'run');
    expect(step).not.toHaveBeenCalled();
    expect(c.getPosture()).toBe(Postures.Stand);
  });
});

function glass(by: Walker | null): Shards {
  const g = makeStuff(() => new Shards());
  g.setMaterial(mat(() => new Stone(), 'glass', 550, { dry: 0.4, wet: 0.1 }));
  g.setStanding(true);
  g.setDifficulty(1.25);
  g.setDelivery({ channel: 'edge', energy: 0.5, siteSelector: [] });
  g.setBrokenFrom('bottle');
  stampTemplatePathForTest(g, '/nature/thing/broken-glass');
  if (by !== null) g.placedBy = by.getIdentityPath()!;
  return g;
}

describe('broken glass, and who left it', () => {
  it('⭐ a made body walks over it on what it is made of: steel is a sole, whatever its plan says of skin', async () => {
    const kind = makeStuff(() => new ConstructedPerson());
    kind.setBodyPlan(peoples.human.getBodyPlan()!);
    kind.setAdultMass(95);
    kind.setStature(1.8);
    kind.setDefaultMaterial(mat(() => new Stone(), 'steel', 700, { dry: 0.35, wet: 0.12 }));
    stampTemplatePathForTest(kind, '/nature/idea/species/footing-made');
    const c = walker();
    c.setSpecies(kind);
    expect(c.soleAt('body.leg.left.foot').material?.getName()).toBe('steel');
    expect(c.footOpenToEdge()).toBeNull();
    await cross(c, [glass(null)]);
    expect(wounds(c)).toEqual([]);
    expect(said.self.join(' ')).not.toMatch(/step on broken glass/);
  });

  const flush = async (): Promise<void> => {
    for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
  };

  it('⭐ a bare foot is cut and the record names who left it; a sole turns it; a careful step goes round', async () => {
    const rows: AccountabilityFields[] = [];
    vi.spyOn(AccountabilityApi, 'record').mockImplementation((f) => void rows.push(f));
    const [host, bare, booted, soft, careful] = [walker(), walker(), walker(), walker(), walker()];
    shod(booted);
    soft.seatInSlots(socks(), ['feet']); // a wool sock is no sole
    soft.outermostAt('body.leg.left.foot');
    for (const c of [bare, booted]) await cross(c, [glass(host)]);
    await cross(careful, [glass(host)], 'sneak');
    await flush();
    expect(said.self).toContain('You step on broken glass. It opens the sole of your foot.');
    expect(said.peers.some((l) => /steps on broken glass and pulls up short\.$/.test(l))).toBe(true);
    expect(wounds(bare)).toEqual([expect.objectContaining({ type: 'laceration', site: 'body.leg.left.foot' })]);
    expect(bare.getPosture(), 'cut, not felled').toBe(Postures.Stand);
    expect(wounds(booted), 'the potter on her own floor').toEqual([]);
    expect(wounds(careful)).toEqual([]);
    // Whose floor it is, is looked up before the row is written.
    await vi.waitFor(() => expect(rows).toHaveLength(1));
    expect(rows).toEqual([
      expect.objectContaining({
        kind: 'harm', consented: false, leftOn: 'unkept',
        killer: host.getIdentityPath(), victim: bare.getIdentityPath(),
      }),
    ]);
  });

  it('your own glass is on nobody\'s record, nor is a place\'s', async () => {
    const record = vi.spyOn(AccountabilityApi, 'record');
    const own = walker();
    await cross(own, [glass(own)]);
    await cross(walker(), [glass(null)]);
    await flush();
    expect(wounds(own)).toHaveLength(1);
    expect(record).not.toHaveBeenCalled();
  });

  it('two people\'s glass is two heaps', () => {
    const [a, b] = [walker(), walker()];
    expect(glass(a).canMergeWith(glass(b))).toBe(false);
    const x = glass(a);
    const y = glass(a);
    y.setMaterial(x.getMaterial()!);
    expect(x.canMergeWith(y)).toBe(true);
    // Half of it is still theirs, and still a bottle.
    const half = glass(null);
    half.setBrokenFrom('');
    for (const f of MixinApi.getAllStackIdentityFields(Shards)) StuffApi.copyField(x, half, f);
    expect([half.getPlacedBy(), half.getBrokenFrom()]).toEqual([a.getIdentityPath(), 'bottle']);
  });

  it('⛔ no row says who left it, and nobody else may; a record coming back keeps it', async () => {
    const applier = makeStuff(() => new TemplateApplier());
    for (const mode of ['mint', 'go-live'] as const) {
      const g = glass(null);
      await applier.apply(g, { placedBy: '/platform/agent/Avatar/framed' }, { mode });
      expect(g.getPlacedBy(), mode).toBe('');
    }
    const kept = glass(null);
    await applier.apply(kept, { placedBy: '/platform/agent/Avatar/left-it' }, { mode: 'restore' });
    expect(kept.getPlacedBy()).toBe('/platform/agent/Avatar/left-it');

    const [me, them] = [walker(), walker()];
    const g = glass(null);
    expect(() => g.setPlacedBy(them.getIdentityPath()!)).toThrow();
    // The harness may say it, in a test world.
    const room = makeStuff(() => new Location());
    ContainmentApi.move(me, room);
    vi.spyOn(StuffApi, 'clone').mockResolvedValueOnce(glass(null) as never);
    expect(await TestHarnessApi.layHazard(`#${me.stuffId}`, '/nature/thing/broken-glass', `#${them.stuffId}`)).toMatchObject({ leftBy: them.getIdentityPath() });
    g.placedBy = them.getIdentityPath()!;
    await TestHarnessApi.actAs(me as never, async () => {
      // Not by blaming somebody, nor by clearing them, nor for a thing not broken.
      for (const by of [them, me, null]) expect(() => g.leftBy(g, by)).toThrow();
      expect(() => g.onMoved(them, room)).toThrow();
    });
    expect(g.getPlacedBy()).toBe(them.getIdentityPath());
  });

  it('⭐⭐ whoever last let it go is who left it: lifted it is nobody\'s, and however it gets down again it is theirs', async () => {
    const [host, guest] = [walker(), walker()].map((c) => withHands(c));
    const room = makeStuff(() => new Location());
    for (const c of [host!, guest!]) {
      vi.spyOn(c, 'isPerson').mockReturnValue(true);
      ContainmentApi.move(c, room);
    }
    const as = (who: Walker, act: () => void): Promise<void> => TestHarnessApi.actAs(who as never, async () => act());
    const g = glass(host!);
    ContainmentApi.move(g, room);
    expect(g.getPlacedBy(), 'where it broke').toBe(host!.getIdentityPath());

    await as(guest!, () => ContainmentApi.move(g, guest!));
    expect(g.getPlacedBy(), 'in the hand').toBe('');
    await as(guest!, () => ContainmentApi.move(g, room));
    expect(g.getPlacedBy(), 'thrown down').toBe(guest!.getIdentityPath());

    // Out of hands that open by themselves.
    await as(host!, () => ContainmentApi.move(g, host!));
    host!.releaseHeld();
    expect([g.getContainer(), g.getPlacedBy()], 'fallen').toEqual([room, host!.getIdentityPath()]);

    // Into a crate, which somebody else tips out.
    const crate = makeStuff(() => new Holder());
    ContainmentApi.move(crate, room);
    await as(host!, () => ContainmentApi.move(g, crate));
    expect(g.getPlacedBy(), 'put away').toBe('');
    await as(guest!, () => ContainmentApi.move(g, room));
    expect(g.getPlacedBy(), 'tipped out').toBe(guest!.getIdentityPath());
    await as(host!, () => ContainmentApi.move(g, crate));
    StuffApi.destruct(crate);
    expect(g.isDestroyed() ? '' : g.getPlacedBy(), 'by nobody').toBe('');

    const laid = glass(null);
    ContainmentApi.move(laid, room);
    expect(laid.getPlacedBy(), 'a place\'s own').toBe('');
  });

  it('⛔ nobody else trips, lames, tends or unshoes a body, nor wears its shoes out under it', async () => {
    const [me, them] = [walker(), walker()];
    const room = makeStuff(() => new Location());
    for (const c of [me, them]) {
      vi.spyOn(c, 'isPerson').mockReturnValue(true);
      ContainmentApi.move(c, room);
    }
    const pair = shod(them);
    const c = cobble();
    ContainmentApi.move(c, room);
    await TestHarnessApi.actAs(me as never, async () => {
      expect(() => them.takeFall(c, 'walk')).toThrow();
      expect(() => them.goLame('body.leg.left.foot', 'x')).toThrow();
      expect(() => them.tendFeet()).toThrow();
      expect(() => them.shoeOff('feet', true)).toThrow();
      expect(() => them.tread({} as never, 4, {} as never)).toThrow();
      expect(() => pair.treadOn(them, 'body.leg.left.foot', 1e9)).toThrow();
      expect(() => pair.setCutTo(PLAN, 1, 1, 0.1)).toThrow();
      expect(() => pair.setCutToFoot(0.1)).toThrow();
      expect(() => pair.cutToBody(me)).toThrow();
      expect(() => them.reseat(pair, 'feet', me)).toThrow();
    });
    expect([them.getPosture(), wounds(them)]).toEqual([Postures.Stand, []]);
  });
});

describe('when it is there', () => {
  it('wet or frozen, by the floor it lies on, and by nothing where there is no floor', () => {
    const room = makeStuff(() => new Location());
    const floor = { hasStandingWater: vi.fn(() => false), isFrozenOver: vi.fn(() => false), getSnowDepthM: vi.fn(() => 0) };
    const [wet, frozen] = [cobble(), cobble()];
    wet.setWhenGround('wet');
    frozen.setWhenGround('frozen');
    expect([wet.isPresent(), frozen.isPresent()], 'nowhere').toEqual([false, false]);
    for (const h of [wet, frozen]) ContainmentApi.move(h, room);
    vi.spyOn(room, 'getFloor').mockReturnValue(floor as never);
    expect([wet.isPresent(), frozen.isPresent()]).toEqual([false, false]);
    floor.hasStandingWater.mockReturnValue(true);
    expect([wet.isPresent(), frozen.isPresent()]).toEqual([true, false]);
    floor.isFrozenOver.mockReturnValue(true);
    expect(frozen.isPresent()).toBe(true);
  });

  it('gone, it is neither armed nor seen; unstated, it is always there', () => {
    const h = cobble({ difficulty: 9 });
    h.setWhenGround('frozen');
    const c = walker();
    const room = makeStuff(() => new Location());
    ContainmentApi.move(h, room);
    ContainmentApi.move(c, room);
    expect(h.isArmed()).toBe(false);
    expect(PerceptionApi.perceives(c, h)).toBe(false);
    h.setWhenGround('');
    expect(h.isArmed()).toBe(true);
    expect(PerceptionApi.perceives(c, h)).toBe(true);
    expect(() => h.setWhenGround('sometimes' as never)).toThrow(/wet, frozen/);
  });
});
