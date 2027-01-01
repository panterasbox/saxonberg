/**
 * ⭐⭐ **A place stands with its zones, and a zone is staged like anything
 * else** (lazy places, W-A3). The chain up to the root stands before the
 * place does; what a zone's row lists under `props:` and `cast:` stands
 * whenever the zone does, is never waited for by the zone, and is not let go.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { RuntimeDiagnostic } from '@saxonberg/types';
import { StuffApi } from '../../../api/stuff';
import { DiagnosticApi } from '../../../api/diagnostics';
import { EmploymentApi } from '../../../api/employment';
import { MixinApi } from '../../../api/mixin';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import { Template } from '../../stuff/Template';
import { AppSettings } from '../../config/AppSettings';
import type { Stuff } from '../../stuff/Stuff';
import type Place from '../../stuff/Place';
import type { Zone } from '../Zone';
import type Location from '../../../platform/place/Location';
import type CartesianZone from '../../../platform/idea/zone/CartesianZone';
import type MintedZone from '../../../platform/idea/zone/MintedZone';
import { attachGraph } from '../../place/__tests__/attachments-fixture';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { asSystem, seedKernelContentStore } from '../../security/__tests__/test-setup';

const TOWN = '/world/_staged';
const QUARTER = `${TOWN}/quarter`;
const INN = `${QUARTER}/inn`;
const BAR = `${INN}/bar`;
const HALL = `${INN}/hall`;
const HAND = `${INN}/agent/hand`;
const HOUSE = `${INN}/idea/house`;

const GRID = '/platform/idea/zone/CartesianZone';
const room = (path: string, x: number, more: Record<string, unknown> = {}) => ({
  path,
  class: '/platform/place/Location',
  data: { shortDescription: path.split('/').pop(), coords: { x, y: 0, z: 0 }, ...more },
});
const town = (inn: Record<string, unknown> = {}, ...extra: Array<Record<string, unknown>>) => [
  { path: TOWN, class: GRID, data: { latitude: 51, celestialProfile: null } },
  { path: QUARTER, class: '/platform/idea/zone/FolderZone', data: {} },
  { path: INN, class: GRID, data: inn },
  room(BAR, 0),
  room(HALL, 1),
  ...extra,
];
const stands = (path: string): boolean => StuffApi.findByIdentityPath(path).length > 0;
const idle = { idleMs: 1e9, reason: 'idle' } as const;
const quiet = (ms = 30) => new Promise((done) => setTimeout(done, ms));

let graph: ReturnType<typeof attachGraph>;
let told: RuntimeDiagnostic[];

async function rows(list: Array<Record<string, unknown>>): Promise<void> {
  seedKernelContentStore(list);
  await AppSettings.warm();
}

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  graph = attachGraph();
  told = [];
  vi.spyOn(DiagnosticApi, 'record').mockImplementation((async (d: RuntimeDiagnostic) => void told.push(d)) as never);
});
afterEach(() => {
  AppSettings._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a place stands with its zone and every zone above it', () => {
  it('⭐⭐ three deep, all standing before the place is made, and no other place', async () => {
    await rows(town());
    const before: boolean[] = [];
    const real = StuffApi.clone.bind(StuffApi);
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string, ...rest: []) => {
      const made = await real(path, ...rest);
      if (path === HALL) before.push(stands(TOWN), stands(QUARTER), stands(INN));
      return made;
    }) as never);
    const hall = await StuffApi.singleton<Location>(HALL);
    expect(before).toEqual([true, true, true]);
    expect(hall.getZone()!.getTemplatePath()).toBe(INN);
    expect(stands(BAR)).toBe(false);
    for (const path of [TOWN, QUARTER, INN]) {
      expect(StuffApi.findByTemplatePath<Zone>(path)!.getStoodMs()).toBeGreaterThan(0);
    }
  });

  it('a zone stood on its own brings its chain too', async () => {
    await rows(town());
    await StuffApi.singleton(INN);
    expect([TOWN, QUARTER].every(stands)).toBe(true);
  });

  it('a copy brings the chain over where it is filed, and a parent let go comes back with the next place', async () => {
    const COPY = `${QUARTER}/lot-1`;
    await rows(town({}, { path: `${TOWN}/plan`, class: '/platform/idea/zone/MintedZone', data: {} }, room(`${COPY}/den`, 0), room(`${COPY}/loft`, 1)));
    await StuffApi.clone<MintedZone>(`${TOWN}/plan`, undefined, { asIdentityPath: COPY });
    const den = await StuffApi.singleton<Location>(`${COPY}/den`);
    expect(den.getZone()!.getIdentityPath()).toBe(COPY);
    expect(stands(QUARTER)).toBe(true);

    StuffApi.destruct(StuffApi.findByTemplatePath(QUARTER)!);
    await StuffApi.singleton(`${COPY}/loft`);
    expect(stands(QUARTER)).toBe(true);
  });

  it('many places made at once wait for one chain', async () => {
    await rows(town());
    const made = await Promise.all([BAR, HALL].map((p) => StuffApi.singleton<Location>(p)));
    expect(new Set(made.map((p) => p.getZone()))).toEqual(new Set([StuffApi.findByTemplatePath(INN)]));
  });
});

describe('a zone is staged like anything else', () => {
  it('⭐ its set stands from a boot entry', async () => {
    await rows(town({ props: [BAR] }));
    await StuffApi.singleton(INN);
    await vi.waitFor(() => expect(stands(BAR)).toBe(true));
    expect(stands(HALL)).toBe(false);
  });

  it('⭐ and from the first arrival anywhere in it', async () => {
    await rows(town({ props: [BAR] }));
    await StuffApi.singleton(HALL);
    await vi.waitFor(() => expect(stands(BAR)).toBe(true));
    expect(told.map((d) => d.message)).toEqual([]);
  });

  it('a zone that says nothing brings nothing', async () => {
    await rows(town());
    await StuffApi.singleton(HALL);
    await quiet();
    expect(stands(BAR)).toBe(false);
  });

  it('⭐⭐ the zone does not wait for its set, and the set waits for the zone', async () => {
    await rows(town({ props: [BAR] }));
    let release = (): void => undefined;
    const held = new Promise<void>((done) => (release = done));
    const real = StuffApi.clone.bind(StuffApi);
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string, ...rest: []) => {
      if (path === BAR) await held;
      return real(path, ...rest);
    }) as never);
    const inn = await StuffApi.singleton<CartesianZone>(INN);
    expect(inn.isStaged()).toBe(false);
    expect(stands(BAR)).toBe(false);
    release();
    await inn.standSet();
    expect(stands(BAR)).toBe(true);
    expect(inn.isStaged()).toBe(true);
  });

  it('⭐ a staged place is not let go while its zone stands, whichever zone above it says so', async () => {
    await rows([{ path: TOWN, class: GRID, data: { props: [BAR] } }, ...town().slice(1)]);
    const over = await StuffApi.singleton<CartesianZone>(TOWN);
    await over.standSet();
    const bar = StuffApi.findByTemplatePath<Place>(BAR)!;
    const hall = await StuffApi.singleton<Location>(HALL);
    for (const thing of bar.getContents()) StuffApi.destruct(thing);
    for (const thing of hall.getContents()) StuffApi.destruct(thing);
    expect(bar.canEvict(idle)).toEqual({ ok: false, reason: 'its zone keeps it standing' });
    expect(over.canEvict(idle).ok).toBe(false);
    expect(hall.canEvict(idle).ok).toBe(true);

    await over.applyProps([]);
    expect(bar.canEvict(idle).ok).toBe(true);
    expect(over.canEvict(idle).ok).toBe(true);
  });

  it('standing it again when it all stands reads no row and makes nothing; a line added is stood by the next arrival', async () => {
    await rows(town({ props: [BAR] }, room(`${INN}/attic`, 2)));
    const inn = await StuffApi.singleton<CartesianZone>(INN);
    await inn.standSet();
    const walk = vi.spyOn(Template, '_stageEntries');
    await inn.standSet();
    expect(walk).not.toHaveBeenCalled();

    await inn.applyProps([BAR, HALL]);
    await StuffApi.singleton(`${INN}/attic`);
    await vi.waitFor(() => expect(stands(HALL)).toBe(true));
    expect(walk).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a place of another zone', { props: [`${TOWN}/yard`] }, /only what lies under its own path/],
    ['a thing', { props: [`${INN}/stool`] }, /put a thing on the row of its place/],
    ['a room its warren makes', { props: [`${INN}/deck`] }, /its warren makes that room/],
    ['a place set on another', { props: [BAR, { template: HALL, on: BAR }] }, /nothing here holds a thing on another/],
    ['two of one place', { props: [{ template: BAR, count: 2 }] }, /can only ever be one of/],
    ['a place that is a kind', { props: [`${INN}/kind`] }, /abstract/i],
    ['a place with no row', { props: [`${INN}/nowhere`] }, /no template at/],
    ['one of many people', { cast: [`${INN}/agent/extra`] }, /cast it on a place/],
    ['a person under props', { props: [HAND] }, /that is cast, not props/],
  ])('⭐ refuses %s, telling its keeper once and making nothing', async (_what, data, words) => {
    await rows([
      ...town(data),
      room(`${TOWN}/yard`, 4),
      { ...room(`${INN}/kind`, 5), abstract: true },
      { ...room(`${INN}/deck`, 6), class: '/platform/place/Compartment' },
      { path: `${INN}/stool`, class: '/platform/thing/Thing', data: {} },
      { path: `${INN}/agent/extra`, class: '/platform/agent/Extra', data: {} },
      { path: HAND, class: '/platform/agent/Cast', data: {} },
    ]);
    const inn = await StuffApi.singleton<CartesianZone>(INN);
    await inn.standSet();
    await inn.standSet();
    const mine = told.filter((d) => d.path === INN);
    expect(mine.map((d) => d.message)).toEqual([expect.stringMatching(words)]);
    for (const p of [`${TOWN}/yard`, `${INN}/stool`, `${INN}/deck`, `${INN}/kind`, `${INN}/agent/extra`, HAND]) {
      expect(stands(p), p).toBe(false);
    }
  }, 30_000);

  it('one bad line does not cost the next', async () => {
    await rows(town({ props: [`${INN}/nowhere`, BAR] }));
    await (await StuffApi.singleton<CartesianZone>(INN)).standSet();
    expect(stands(BAR)).toBe(true);
  });
});

describe('the people of a zone, and of the houses in it', () => {
  const allHours = [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [0, 24] }];
  const house = (at: string) => ({
    path: HOUSE,
    class: '/platform/idea/Business',
    data: {
      proprietorPath: '',
      positions: [{ key: 'hand', label: 'keeping the bar', wageRate: 4, fulfills: ['serving'] }],
      rosterSlots: [{ positionKey: 'hand', assignee: HAND, schedule: allHours }],
      operatingLocations: [at],
    },
  });
  const hand = { path: HAND, class: '/platform/agent/Cast', data: {} };
  const where = () => {
    const who = StuffApi.findByTemplatePath<Stuff>(HAND);
    return who !== undefined && MixinApi.isContainable(who) ? (who.getContainer()?.getTemplatePath() ?? null) : 'not made';
  };
  beforeEach(() => vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(Quantity.of(12 * 3600, 's')));

  it('⭐⭐ a house is brought current when its room stands: the hand cast there is on shift, and there is one of him', async () => {
    graph.table = { [BAR]: [[HOUSE, 'house']] };
    await rows([...town().filter((r) => r.path !== BAR), room(BAR, 0, { cast: [HAND] }), house(BAR), hand]);
    await StuffApi.singleton(BAR);
    await vi.waitFor(() => {
      const who = StuffApi.findByTemplatePath<Stuff>(HAND)!;
      expect(MixinApi.isEmployed(who) && who.isOnShift()).toBe(true);
    });
    expect(where()).toBe(BAR);
    expect(StuffApi.findAllByTemplatePath(HAND)).toHaveLength(1);
  });

  it('⭐ a person cast by the zone goes to her station, when a house that stands rosters her', async () => {
    graph.table = { [BAR]: [[HOUSE, 'house']] };
    await rows(town({ props: [BAR], cast: [HAND] }, house(BAR), hand));
    await StuffApi.singleton(INN);
    await vi.waitFor(() => expect(where()).toBe(BAR));
    expect(told.filter((d) => d.path === INN)).toEqual([]);
  });

  it('⭐ one nobody rosters is nowhere, and her keeper is told', async () => {
    await rows(town({ cast: [HAND] }, hand));
    await (await StuffApi.singleton<CartesianZone>(INN)).standSet();
    expect(where()).toBeNull();
    expect(told.map((d) => d.message)).toEqual([expect.stringMatching(/no house that stands has them on its roster, so they are nowhere/)]);
  });

  it('⭐⭐ the roster pass reads the season from the zone, and stands no room for it', async () => {
    await rows(town({}, house(BAR), hand));
    await StuffApi.singleton(HOUSE);
    asSystem(() => EmploymentApi.tickRoster());
    await quiet(60);
    expect(stands(INN)).toBe(true);
    expect([BAR, HALL].filter(stands)).toEqual([]);
  });
});
