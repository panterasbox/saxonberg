/**
 * ⭐⭐⭐ **The gate: making one place makes one place** (lazy places D12).
 *
 * Every shipped pack is installed into a store in memory, and each authored
 * place of the launch world is stood, one at a time, in a world where no other
 * place stands. What may stand afterwards is that place, its zones, and the
 * places a zone in its chain says stand with it (`props:`). Nothing else: a way
 * waits for its far side, and no person, thing or house loads a place to set a
 * scene. Places not yet written are held to it the day they ship, and none is
 * excused.
 */

import '../../../test-bootstrap';
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import { existsSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { StuffApi } from '../../api/stuff';
import { PackApi } from '../../api/pack';
import { PersistApi } from '../../api/persist';
import { NavigationApi } from '../../api/navigation';
import { ContractApi } from '../../api/contract';
import { ScheduleApi } from '../../api/schedule';
import { MixinApi } from '../../api/mixin';
import { ExecutionContextApi } from '../../api/execution-context';
import { AppSettings } from '../../lib/config/AppSettings';
import { Document } from '../../lib/persistence/Document';
import { Template } from '../../lib/stuff/Template';
import Place from '../../lib/stuff/Place';
import type { Stuff } from '../../lib/stuff/Stuff';
import type LoungeWarren from '../lounge/idea/LoungeWarren';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { quietConsole, store, stubPersist, type Row } from '../../platform/idea/api/__tests__/pack-harness';

const PACKS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../content');
/** The suite's own scaffold, refused in a live world. */
const TEST_PACK = 'test-fixtures';

// A whole install, then every launch place: minutes on a busy box.
vi.setConfig({ testTimeout: 900_000, hookTimeout: 900_000 });

let installed: Row[] = [];
/** The Treasury's opening advance, held back: with it a house posts the orders it opens with. */
let firstDay: MockInstance<typeof ContractApi.openingAdvance>;

const paths = (things: Iterable<Stuff>): string[] => [...things].map((o) => o.getTemplatePath() ?? o.stuffId);
const standingPlaces = (): string[] => paths([...StuffApi.getAllObjects()].filter((o) => o.isPlace())).sort();

/** A world with no place in it, over `rows`: the two records a place reads at once as it is made, and nothing else. */
async function emptied(rows: readonly Row[] = installed): Promise<void> {
  // ⚠ What the last world had begun (a house a step from its next hand) goes on
  // after it is cleared. It lands here, in a world nobody asks about.
  StuffApi.clearAll();
  await quieted();
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  store.rows = [...rows];
  byPath = new Map(rows.filter((r) => r.__col === 'content').map((r) => [r.path!, r]));
  await AppSettings.warm();
  await StuffApi.singleton('/platform/idea/catalogue/DisciplineCatalogue');
  await StuffApi.singleton('/platform/idea/registry/LocationGraphRegistry');
  // What belongs with each place is worked out now, not while a place waits for it.
  await NavigationApi.attachedTo('/world');
}

/** The content rows by path: a world reads thousands of them one at a time, and nothing here writes one. */
let byPath = new Map<string, Row>();
function readContentByPath(): void {
  const find = PersistApi.find;
  vi.spyOn(PersistApi, 'find').mockImplementation((async (col: string, query: Record<string, unknown>, ...rest: []) => {
    if (col !== 'content' || typeof query.path !== 'string' || Object.keys(query).length > 1) return find.call(PersistApi, col, query, ...rest);
    const row = byPath.get(query.path);
    return row === undefined ? [] : [structuredClone(row)];
  }) as never);
}

/** Everything under way, and whatever that goes on to bring up. */
const quieted = (): Promise<unknown> =>
  ExecutionContextApi.runRoot(null, 'boot', () => StuffApi.settled(120_000), { acting: { system: 'boot' } });

/** Stand `path` alone; which places stand that it, and its zones' own sets, do not account for. */
async function alsoMadeBy(path: string): Promise<string[]> {
  const place = await StuffApi.singleton<Place>(path);
  const zone = place.getZone();
  if (zone === null || !MixinApi.isLocationZone(zone)) throw new Error(`${path} stands in no zone`);
  // Its houses and its travel stops, then whatever those go on to bring up.
  await zone.attachedStood(place);
  await quieted();
  const zones = Template.ancestorPaths(path).flatMap((above) => StuffApi.findByIdentityPath<Stuff>(above));
  // The chain stands to the root: nothing above the place that is a zone is missing.
  expect(zones).toContain(zone);
  return standingPlaces().filter((other) => {
    if (other === path) return false;
    const staged = StuffApi.findByTemplatePath<Place>(other)!;
    return !zones.some((above) => MixinApi.isLocationZone(above) && above.stages(staged));
  });
}

beforeAll(async () => {
  quietConsole();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  stubPersist();
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
  const roots = readdirSync(PACKS)
    .filter((pack) => pack !== TEST_PACK && existsSync(join(PACKS, pack, 'pack.yaml')))
    .map((pack) => join(PACKS, pack));
  expect((await PackApi.install(roots)).filter((r) => r.failure !== null)).toEqual([]);
  readContentByPath();
  // ⭐ Each line once. Which places stand does not turn on how many olives are in
  // the jar, nor on how full a shelf is.
  const once = (lines: unknown, key: string): unknown =>
    Array.isArray(lines) ? lines.map((l) => (typeof l === 'object' && l !== null && key in l ? { ...l, [key]: 1 } : l)) : lines;
  installed = store.rows.map((r) => {
    const data = { ...r.data };
    if ('props' in data) data.props = once(data.props, 'count');
    if ('stockLines' in data) data.stockLines = once(data.stockLines, 'par');
    return { ...r, data };
  });
  // What is made is asked about, not what it does next: a cook's own beat walks
  // him into his kitchen, and one left over from the last world would in this one.
  vi.spyOn(ScheduleApi, 'schedule').mockReturnValue({ id: 'never' } as never);
  vi.spyOn(ScheduleApi, 'recurring').mockReturnValue({ id: 'never' } as never);
  // Nor what a house does on the first day it ever trades: the last case lets it.
  firstDay = vi.spyOn(ContractApi, 'openingAdvance').mockResolvedValue({ ok: false, reason: 'no-facility', detail: '' });
});
afterAll(() => {
  AppSettings._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Every authored place of the launch world, one row one place. */
async function launchPlaces(): Promise<string[]> {
  const out: string[] = [];
  for (const row of installed) {
    if (row.__col !== 'content' || !row.path?.startsWith('/world/') || row.abstract === true) continue;
    const cls = (await Template.findByPath(row.path))?.class;
    if (!cls) continue;
    const ctor = (await StuffApi.loadClassByPath(cls)) as new () => Stuff;
    if (ctor.prototype instanceof Place) out.push(row.path);
  }
  return out;
}

/** What each of `places` makes besides itself, in a world of its own. */
async function found(places: readonly string[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const path of places) {
    await emptied();
    const also = await alsoMadeBy(path);
    if (also.length > 0) out[path] = also;
  }
  return out;
}

const TOWN = '/world/_gate';
const HALL = `${TOWN}/quarter/inn/place/hall`;

/** Drive step 1's place: four ways out, one with a door two places share, three zones deep, a lamp and a person in it. */
function fourWays(): Row[] {
  const row = (path: string, cls: string, data: Record<string, unknown> = {}): Row => ({ path, class: cls, data, __col: 'content' });
  const room = (path: string, x: number, y: number, exits: Record<string, unknown>): Row =>
    row(path, '/platform/place/Location', { shortDescription: path.split('/').pop(), coords: { x, y, z: 0 }, exits });
  const inn = `${TOWN}/quarter/inn`;
  const door = `${inn}/thing/door`;
  const at = (leaf: string): string => `${inn}/place/${leaf}`;
  return [
    row(TOWN, '/platform/idea/zone/CartesianZone'),
    row(`${TOWN}/quarter`, '/platform/idea/zone/FolderZone'),
    row(inn, '/platform/idea/zone/CartesianZone'),
    row(door, '/platform/thing/Door', { shortDescription: 'door' }),
    room(HALL, 0, 0, {
      north: { destination: at('vault'), door },
      south: { destination: at('store') },
      east: { destination: at('study') },
      west: { destination: `${TOWN}/quarter/lane` },
    }),
    room(at('vault'), 0, 1, { south: { destination: HALL, door } }),
    room(at('store'), 0, -1, { north: { destination: HALL } }),
    room(at('study'), 1, 0, { west: { destination: HALL } }),
  ];
}

describe('making one place makes one place', () => {
  it('⭐⭐ four ways out, three zones deep: its zones to the root, its door, and no other place', async () => {
    await emptied([...installed, ...fourWays()]);
    expect(await alsoMadeBy(HALL)).toEqual([]);
    const stood = (path: string): boolean => StuffApi.findByIdentityPath(path).length === 1;
    expect([TOWN, `${TOWN}/quarter`, `${TOWN}/quarter/inn`, `${TOWN}/quarter/inn/thing/door`].every(stood)).toBe(true);
  });

  it('⭐⭐⭐ every authored place of the launch world', async () => {
    const places = await launchPlaces();
    expect(places.length).toBeGreaterThan(30);
    expect(await found(places)).toEqual({});
  });

  it('⭐⭐ the first room of the lounge: itself, and what the lounge\'s row stages', async () => {
    await emptied();
    const warren = await StuffApi.singleton<LoungeWarren>('/world/lounge/idea/warren');
    const host = await warren.getHost();
    await quieted();
    const staged = (await Template.findByPath('/world/lounge'))!.data.props as string[];
    expect(staged.length).toBeGreaterThan(0);
    expect(standingPlaces().filter((path) => path !== host.getTemplatePath())).toEqual([...staged].sort());
  });

  /**
   * ⚠ Not a making but an ACT, and the one the launch world takes with nobody
   * in it: on the first day it ever trades the bar orders its stock, at the
   * price its suppliers' counters ask, so the two shops it names stand (the
   * requirements: something that names a far place stands that place). Once: the
   * Treasury lends an opening advance one time, and a restart orders nothing.
   */
  it('⚠ the bar on its first day orders from two shops of Market Street, which stand for it, and no other', async () => {
    firstDay.mockRestore();
    await emptied();
    await alsoMadeBy('/world/lounge/place/bar');
    const shops = ['/world/eternal-city/greengrocer/place/greengrocer', '/world/eternal-city/merchant/place/merchant'];
    await vi.waitFor(() => expect(standingPlaces()).toEqual(expect.arrayContaining(shops)), { timeout: 120_000, interval: 500 });
    await quieted();
    expect(standingPlaces().filter((path) => !path.startsWith('/world/lounge/'))).toEqual(shops);
  });
});
