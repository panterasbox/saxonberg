/**
 * ⭐⭐ **An act and a look stand the far place they need; nothing else does**
 * (lazy-places W-A2). Every way here leads to a place nobody has made.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '../../../api/stuff';
import { PerceptionApi } from '../../../api/perception';
import { DiagnosticApi } from '../../../api/diagnostics';
import { ContainmentApi } from '../../../api/containment';
import { LocomotionApi } from '../../../api/locomotion';
import { NavigationApi } from '../../../api/navigation';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { PerceiverMixin } from '../../description/Perceiver';
import { NamedMixin } from '../../description/Named';
import { ClimbableMixin } from '../../locomotion/Climbable';
import { ContainableMixin } from '../../spatial/Containable';
import { MobileMixin } from '../../spatial/Mobile';
import { SensorMixin } from '../../message/Sensor';
import { Idea } from '../../stuff/Idea';
import { AppSettings } from '../../config/AppSettings';
import type { Stuff } from '../../stuff/Stuff';
import type { Container } from '../../spatial/Container';
import type { BrainContext } from '../../behavior/brain';
import { brain as homes } from '../../behavior/homes';
import { brain as follows } from '../../behavior/follows';
import type Location from '../../../platform/place/Location';
import type Shore from '../../../platform/place/Shore';
import { VisionModality } from '../../../platform/idea/modalities/VisionModality';
import { buildMode } from '../../locomotion/__tests__/test-helpers';
import {
  installV1QuantityMarshallers,
  installV1QuantityTagTables,
} from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { attachGraph } from '../../place/__tests__/attachments-fixture';
import { makeStuff, makeStuffAtPath, seedKernelContentStore, withRootContext } from '../../security/__tests__/test-setup';

class Walker extends CommandGiverMixin(
  PerceiverMixin(NamedMixin(MobileMixin(SensorMixin(ContainableMixin(Idea))))),
) {
  static override _mixinName = 'FarReadsWalker';
}
const ZONE = '/world/_reads/land';
type Exits = Record<string, Record<string, unknown>>;
const place = (leaf: string, at: [number, number, number], exits: Exits = {}, more: Record<string, unknown> = {}, cls = '/platform/place/Location') => ({
  path: `${ZONE}/${leaf}`,
  class: cls,
  data: { shortDescription: leaf, coords: { x: at[0], y: at[1], z: at[2] }, exits, ...more },
});
const to = (leaf: string, more: Record<string, unknown> = {}) => ({ destination: `${ZONE}/${leaf}`, ...more });

async function rows(...extra: Array<Record<string, unknown>>): Promise<void> {
  seedKernelContentStore([{ path: ZONE, class: '/platform/idea/zone/CartesianZone', data: {} }, ...extra]);
  await AppSettings.warm();
}
const stand = (leaf: string): Promise<Location> => StuffApi.singleton<Location>(`${ZONE}/${leaf}`);
/** Which of the places stand. */
const standing = (...leaves: string[]): string[] =>
  leaves.filter((l) => StuffApi.findAllByTemplatePath(`${ZONE}/${l}`).length > 0);
function walkerIn(room: Location): Walker {
  const w = makeStuff(() => new Walker());
  w.setName('Alice');
  ContainmentApi.move(w, room);
  return w;
}

let graph: ReturnType<typeof attachGraph>;

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  installV1QuantityTagTables();
  graph = attachGraph();
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
  buildMode('walk');
});
afterEach(() => {
  AppSettings._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('an act through a way nobody has taken', () => {
  const bank = place('bank', [0, 0, 0], { north: to('pool', { media: ['ground', 'water'] }), south: to('lawn') });
  const pool = place('pool', [0, 1, 0], {}, { water: { of: 'nowhere:pool', depthM: 3 } }, '/platform/place/Pool');

  it('⭐ refuses a walk into water over your head, having stood the water to see; the card asks nothing', async () => {
    await rows(bank, pool, place('lawn', [0, -1, 0]));
    const here = await stand('bank');
    const who = walkerIn(here);
    const north = here.getExit('north')!;
    expect((await north.wayFor(who)).take).toEqual({ ok: true });
    expect(standing('pool', 'lawn')).toEqual([]);

    expect(await LocomotionApi.go(who, north, 'walk')).toMatchObject({
      ok: false,
      reason: 'You would be in over your head there; swim, or go down to it.',
    });
    expect(standing('pool', 'lawn')).toEqual(['pool']);
    expect(who.getContainer()).toBe(here);
  });

  it('stands nothing for a way its own side refuses', async () => {
    await rows(place('bank', [0, 0, 0], { south: to('lawn', { blocked: true }) }), place('lawn', [0, -1, 0]));
    const here = await stand('bank');
    expect((await LocomotionApi.go(walkerIn(here), here.getExit('south')!, 'walk')).ok).toBe(false);
    expect(standing('lawn')).toEqual([]);
  });

  it('a climb the near place vetoes says so, and does not throw', async () => {
    await rows(place('bank', [0, 0, 0], { up: to('ledge', { media: ['vertical'] }) }), place('ledge', [0, 0, 1]));
    const here = await stand('bank');
    class Ladder extends ClimbableMixin(ContainableMixin(Idea)) {}
    const ladder = makeStuff(() => new Ladder());
    ladder.setAxes(['*']);
    ContainmentApi.move(ladder, here);
    buildMode('climb');
    vi.spyOn(here, 'canExit').mockReturnValue({ ok: false, reason: 'Not yet.' });
    const said = await LocomotionApi.go(walkerIn(here), here.getExit('up')!, 'climb');
    expect(said).toMatchObject({ ok: false, reason: 'Not yet.' });
  });

  it('⭐ the mover is asked about a floor that stands (a horse and the ice)', async () => {
    await rows(place('bank', [0, 0, 0], { south: to('lawn') }), place('lawn', [0, -1, 0]));
    const here = await stand('bank');
    const who = walkerIn(here);
    let saw: Stuff | null = null;
    vi.spyOn(who, 'beforeTraverse').mockImplementation((via) => {
      saw = via.getDestination();
      return { ok: false, gate: 'blocked', reason: 'It will not go out on it.' };
    });
    await LocomotionApi.go(who, here.getExit('south')!, 'walk');
    expect(saw).toBe(await stand('lawn'));
  });

  it('⭐ a kept door finds the man inside it when it is tried, and a probe makes nothing', async () => {
    const KEPT = '/world/_reads/exits/kept';
    await rows(
      { path: KEPT, class: '/platform/idea/KeptDoor', data: { keptBy: '/world/_reads/house' } },
      place('bank', [0, 0, 0], { south: to('lawn', { kind: KEPT }) }),
      place('lawn', [0, -1, 0]),
    );
    const here = await stand('bank');
    const who = walkerIn(here);
    const door = here.getExit('south')!;
    expect((await door.canTraverse(who, 'walk', { probe: true })).ok).toBe(true);
    expect(standing('lawn')).toEqual([]);
    expect((await door.canTraverse(who, 'walk')).ok).toBe(true);
    expect(standing('lawn')).toEqual(['lawn']);
  });
});

describe('a kept door and the house behind it', () => {
  const KEPT = '/world/_reads/exits/kept';
  const HOUSE = '/world/_reads/house';
  const kept = [
    { path: KEPT, class: '/platform/idea/KeptDoor', data: { keptBy: HOUSE } },
    { path: HOUSE, class: '/platform/idea/Business', data: { proprietorPath: '', positions: [], operatingLocations: [`${ZONE}/lawn`] } },
    place('bank', [0, 0, 0], { south: to('lawn', { kind: KEPT }) }),
    place('lawn', [0, -1, 0], { north: to('bank', { kind: KEPT }) }),
  ];

  /** Hold the house's making until told; answers the way to let it go. */
  function holdTheHouse(): () => void {
    let release = (): void => undefined;
    const held = new Promise<void>((done) => (release = done));
    const real = StuffApi.clone.bind(StuffApi);
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string, ...rest: []) => {
      if (path === HOUSE) await held;
      return real(path, ...rest);
    }) as never);
    return release;
  }

  it('⭐⭐ its own staff, walking in while it is still standing up, wait for it and get through; walking out waits for nothing', async () => {
    await rows(...kept);
    graph.table = { [`${ZONE}/lawn`]: [[HOUSE, 'house']] };
    const release = holdTheHouse();
    const bank = await stand('bank');
    const lawn = await stand('lawn');
    const coming = walkerIn(bank);
    const going = walkerIn(lawn);
    let through = 0;
    const walks = [
      LocomotionApi.go(coming, bank.getExit('south')!, 'walk'),
      LocomotionApi.go(going, lawn.getExit('north')!, 'walk'),
    ].map((walk) => walk.then((said) => ((through += 1), said)));
    await new Promise((r) => setTimeout(r, 30));
    expect([coming.getContainer(), going.getContainer()]).toEqual([bank, bank]);
    expect(through).toBe(1);
    release();
    expect((await Promise.all(walks)).map((said) => said.ok)).toEqual([true, true]);
    expect(coming.getContainer()).toBe(lawn);
    expect(going.getContainer()).toBe(bank);
  });

  it('a house that cannot stand holds nobody at its door', async () => {
    await rows(...kept.filter((r) => r.path !== HOUSE));
    graph.table = { [`${ZONE}/lawn`]: [[HOUSE, 'house']] };
    const bank = await stand('bank');
    expect((await LocomotionApi.go(walkerIn(bank), bank.getExit('south')!, 'walk')).ok).toBe(true);
  });
});

describe('a beast beside a way whose far side does not stand', () => {
  const animal = (room: Location, more: Record<string, unknown>) =>
    Object.assign(walkerIn(room), {
      bondWith: () => 1,
      isWaiting: () => false,
      rememberPlace: () => undefined,
      getTrail: () => [],
      ...more,
    });
  const yard = place('yard', [0, 0, 0], { east: to('lane'), north: to('byre') });

  it('⭐ homes by the name of a place it remembers', async () => {
    await rows(yard, place('lane', [1, 0, 0]), place('byre', [0, 1, 0]));
    const { MixinApi } = await import('../../../api/mixin');
    vi.spyOn(MixinApi, 'isBonded').mockReturnValue(true);
    const go = vi.fn(async () => undefined);
    const host = animal(await stand('yard'), { getHome: () => `${ZONE}/byre`, bondWith: () => 0 });
    await homes.act({ host, go } as unknown as BrainContext);
    expect(go).toHaveBeenCalledWith('north');
  });

  it('follows past the ways that lead nowhere anybody stands', async () => {
    await rows(yard, place('lane', [1, 0, 0]), place('byre', [0, 1, 0]));
    const { MixinApi } = await import('../../../api/mixin');
    vi.spyOn(MixinApi, 'isBonded').mockReturnValue(true);
    const host = animal(await stand('yard'), { rememberFollowed: () => undefined });
    const leaver = walkerIn(await stand('byre'));
    const go = vi.spyOn(LocomotionApi, 'go').mockResolvedValue({ ok: true });
    await follows.act({ host, perceived: { subject: leaver } } as unknown as BrainContext);
    expect(go.mock.calls.map(([, exit]) => exit.getDirection())).toEqual(['north']);
  });
});

describe('what a look at a place stands', () => {
  let vision: VisionModality;
  const lux = (room: Location): number => vision.signalAt(room as unknown as Stuff & Container).intensity.rawValue();
  const look = (who: Walker, room: Location) =>
    withRootContext(null, 'farReads.test', () => PerceptionApi.observe(who, room));
  const SHUTTER = `${ZONE}/thing/shutter`;
  const lit = (lumens: number) => ({ ambientIntensity: lumens, shortDescription: 'street' });

  beforeEach(() => {
    vision = makeStuffAtPath(() => new VisionModality(), '/platform/idea/modalities/vision');
  });

  const shopRows = [
    place('shop', [0, 0, 0], { south: to('street'), east: to('cellar', { door: SHUTTER }) }),
    place('street', [0, -1, 0], { south: to('far-street') }, lit(900)),
    place('far-street', [0, -2, 0], {}, lit(900)),
    place('cellar', [1, 0, 0]),
    { path: SHUTTER, class: '/platform/thing/Door', data: { shortDescription: 'shutter' } },
  ];

  it('⭐⭐ a room with no light of its own is lit from its street; one way out, never two, never through a shut door', async () => {
    await rows(...shopRows);
    const shop = await stand('shop');
    expect(lux(shop)).toBe(0);
    const seen = await look(walkerIn(shop), shop);
    expect(standing('street', 'far-street', 'cellar')).toEqual(['street']);
    expect(lux(shop)).toBeGreaterThan(0);
    expect(seen.dark).toBe(false);
  });

  it('⭐ a thing looked at there is read by the same light, with no look at the room before it', async () => {
    await rows(...shopRows);
    const shop = await stand('shop');
    const who = walkerIn(shop);
    const other = walkerIn(shop);
    await withRootContext(null, 'farReads.test', () => PerceptionApi.observe(who, other));
    expect(standing('street', 'far-street', 'cellar')).toEqual(['street']);
    expect(lux(shop)).toBeGreaterThan(0);
  });

  it('a room with a light of its own stands nothing', async () => {
    await rows({ ...shopRows[0], data: { ...shopRows[0]!.data as object, ...lit(300) } }, ...shopRows.slice(1));
    const shop = await stand('shop');
    await look(walkerIn(shop), shop);
    expect(standing('street', 'far-street', 'cellar')).toEqual([]);
  });

  it('⭐⭐ a faint light of its own is not enough to see by: its street stands', async () => {
    await rows({ ...shopRows[0], data: { ...shopRows[0]!.data as object, ...lit(90) } }, ...shopRows.slice(1));
    const shop = await stand('shop');
    expect(vision.bandAt(shop as unknown as Stuff & Container)).toBe('dim');
    await look(walkerIn(shop), shop);
    expect(standing('street', 'far-street', 'cellar')).toEqual(['street']);
    expect(['lit', 'bright', 'blinding']).toContain(vision.bandAt(shop as unknown as Stuff & Container));
  });

  it('where nothing is missing, the light is not even asked for', async () => {
    await rows(...shopRows);
    const shop = await stand('shop');
    await stand('street');
    await stand('cellar');
    const asked = vi.spyOn(vision, 'lightsItself');
    await look(walkerIn(shop), shop);
    expect(asked).not.toHaveBeenCalled();
  });

  it('⭐ at a shore, the water at its edge — by day too', async () => {
    await rows(
      place('strand', [0, 0, 0], { north: to('pool', { media: ['water'] }), south: to('lawn') }, lit(900), '/platform/place/Shore'),
      place('pool', [0, 1, 0], {}, { water: { of: 'nowhere:pool', depthM: 3 } }, '/platform/place/Pool'),
      place('lawn', [0, -1, 0]),
    );
    const strand = (await stand('strand')) as Location & Shore;
    await look(walkerIn(strand), strand);
    expect(standing('pool', 'lawn')).toEqual(['pool']);
  });

  it('⭐ waits for what belongs with the place', async () => {
    await rows(place('shop', [0, 0, 0], {}, lit(900)), place('house', [5, 5, 5]));
    let release = (): void => undefined;
    const held = new Promise<void>((done) => (release = done));
    vi.spyOn(NavigationApi, 'attachedTo').mockImplementation(async (p) => {
      if (!p.endsWith('/shop')) return [];
      await held;
      return [`${ZONE}/house`];
    });
    const shop = await stand('shop');
    const looked = look(walkerIn(shop), shop);
    let done = false;
    void looked.then(() => (done = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(done).toBe(false);
    release();
    await looked;
    expect(standing('house')).toEqual(['house']);
  });
});
