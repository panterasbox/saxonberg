/**
 * ⭐⭐ **What a way says, frozen** (lazy-places W-A0).
 *
 * Recorded while making a place still made every place its ways led to. A way
 * waits for its far side now, and nobody playing may be able to tell: these
 * words — `look`'s ways out, the wire's `WayRecord[]` and the card's
 * `NavWay[]` — must read as they did, whether or not the far side stands.
 *
 * Two places are read: Dave's Bar and its neighbors, from the SHIPPED rows
 * (less what stands in them), and a fixture hall with one way of each kind —
 * a locked door, a way nobody has built, a one-way way, a threshold into
 * another zone, a plain one. The hall's `exposure()` is read with its
 * neighbors standing.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import type { NavWay, WayRecord } from '@saxonberg/types';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { DiagnosticApi } from '../../../api/diagnostics';
import { ParcelApi } from '../../../api/parcel';
import { MessageApi } from '../../../api/message';
import { CardApi } from '../../../api/card';
import { CommandApi } from '../../../api/command';
import { TestHarnessApi } from '../../../api/test-harness';
import type { Mml } from '../../../api/mml';
import { CommandDefinition } from '../../../lib/command/CommandDefinition';
import LookController from '../../../platform/idea/cmd/perception/LookController';
import Structure from '../../../platform/idea/Structure';
import { CommandGiverMixin } from '../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../lib/message/Sensor';
import { PerceiverMixin } from '../../../lib/description/Perceiver';
import { AppSettings } from '../../../lib/config/AppSettings';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { NamedMixin } from '../../../lib/description/Named';
import { MobileMixin } from '../../../lib/spatial/Mobile';
import { Idea } from '../../../lib/stuff/Idea';
import type Location from '../../../lib/place/Location';
import { installStore, type Doc } from '../../../lib/persistence/__tests__/backend-store';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath, withRootContext } from '../../../lib/security/__tests__/test-setup';
import { buildMode } from '../../../lib/locomotion/__tests__/test-helpers';
import { attachGraph } from '../../../lib/place/__tests__/attachments-fixture';

const PACKS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../content');

/** Every shipped row at or under `path` in `pack`, less what stands in a place. */
function shipped(pack: string, path: string): Doc[] {
  const base = join(PACKS, pack, 'content');
  const files: string[] = [];
  const own = join(base, `${path}.yaml`);
  if (existsSync(own)) files.push(`${path}.yaml`);
  if (existsSync(join(base, path))) {
    for (const f of readdirSync(join(base, path), { recursive: true }) as string[]) {
      if (f.endsWith('.yaml')) files.push(`${path}/${f.split('\\').join('/')}`);
    }
  }
  return files.map((f) => {
    const row = YAML.parse(readFileSync(join(base, f), 'utf8')) as Doc;
    const data: Record<string, unknown> = { ...(row.data ?? {}) };
    for (const key of ['props', 'cast', 'adornments']) delete data[key];
    return { ...row, data, path: f.slice(0, -'.yaml'.length) };
  });
}

const HOUSE = '/world/_ways/house';
const STREET = '/world/_ways/street';
const wall = { material: '/stuff/idea/material/rock/granite', thicknessM: 0.3 };

const row = (path: string, cls: string, data: Record<string, unknown>): Doc => ({ path, class: cls, data });
const room = (leaf: string, name: string, at: [number, number, number], data: Record<string, unknown>): Doc =>
  row(`${HOUSE}/${leaf}`, '/platform/place/Hall', {
    shortDescription: name,
    register: 'definite',
    longDescription: `The ${name}.`,
    coords: { x: at[0], y: at[1], z: at[2] },
    enclosure: wall,
    ...data,
  });

/** One way of each kind out of one hall. */
const FIXTURE: Doc[] = [
  row(HOUSE, '/platform/idea/zone/CartesianZone', { name: 'house', cellSize: 4 }),
  row(STREET, '/platform/idea/zone/CartesianZone', { name: 'street', cellSize: 4 }),
  row(`${HOUSE}/thing/vault-door`, '/platform/thing/Door', {
    shortDescription: 'vault door',
    keywords: ['door'],
    primaryKeyword: 'door',
    locked: true,
  }),
  room('hall', 'great hall', [0, 0, 0], {
    exits: {
      north: { destination: `${HOUSE}/vault`, door: `${HOUSE}/thing/vault-door`, media: ['ground'] },
      south: { destination: `${HOUSE}/store`, media: ['ground'] },
      east: { destination: `${HOUSE}/nowhere-yet`, media: ['ground'] },
      west: { destination: `${HOUSE}/chute`, media: ['ground'] },
      gate: { destination: `${STREET}/pavement`, media: ['ground'] },
    },
  }),
  room('vault', 'vault', [0, 1, 0], {
    exits: { south: { destination: `${HOUSE}/hall`, door: `${HOUSE}/thing/vault-door`, media: ['ground'] } },
  }),
  room('store', 'store', [0, -1, 0], { exits: { north: { destination: `${HOUSE}/hall`, media: ['ground'] } } }),
  room('chute', 'coal chute', [-1, 0, 0], {}),
  row(`${STREET}/pavement`, '/platform/place/Locale', {
    shortDescription: 'pavement',
    register: 'definite',
    coords: { x: 0, y: 0, z: 0 },
    enclosure: 'none',
    roof: 'none',
    exits: { house: { destination: `${HOUSE}/hall`, media: ['ground'] } },
  }),
];

class Looker extends CommandGiverMixin(PerceiverMixin(NamedMixin(MobileMixin(SensorMixin(ContainableMixin(Idea)))))) {
  static override _mixinName = 'WaysLooker';
}

const LOOK = 'verbs: [look]\ncontroller: NoopController\ndescription: stub\nopens_card: [subject]\n';

/** Bare `look` where `who` stands: the transcript's words, ids blanked. */
async function look(who: Looker, here: Location): Promise<string> {
  const said: string[] = [];
  const scene = vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    for (const m of ['topic', 'meta', 'toPeers', 'toContents', 'to']) b[m] = () => b;
    b.toSelf = (body: Mml) => {
      said.push(body.toString(who as never));
      return b;
    };
    b.send = () => {};
    return b as never;
  });
  const card = vi.spyOn(CardApi, 'open').mockReturnValue('card-1');
  const ctx = CommandApi.createCommandContext({
    commandGiver: who as never,
    location: here as never,
    commandText: 'look',
    executionId: 't',
    commandId: 't',
    verb: 'look',
    command: CommandDefinition.fromYaml(LOOK, '<test>'),
  });
  await withRootContext(null, 'ways.test', () =>
    TestHarnessApi.actAs(ctx.commandGiver, () =>
      makeStuff(() => new LookController()).execute({ target: { stuff: here, raw: '' } } as never, ctx),
    ),
  );
  scene.mockRestore();
  card.mockRestore();
  return said.join('\n').replace(/stuff-id="[^"]*"/g, 'stuff-id="#"');
}

interface Words {
  look: string;
  records: WayRecord[];
  ways: NavWay[];
}

/** Everything a screen is told of the ways out of `here` — ids blanked. */
async function words(who: Looker, here: Location): Promise<Words> {
  const exits = here.obviousExitsFor(who);
  const blank = <T extends WayRecord>(w: T): T =>
    w.boundary ? { ...w, boundary: { ...w.boundary, stuffId: '#' } } : w;
  const ways: NavWay[] = [];
  for (const exit of exits) ways.push(blank(await exit.wayFor(who)));
  return { look: await look(who, here), records: exits.map((e) => blank(e.wayRecord())), ways };
}

async function stand(path: string): Promise<Location> {
  return StuffApi.singleton<Location>(path);
}

describe('the words of a way', () => {
  let looker: Looker;
  let told: string[];
  let graph: ReturnType<typeof attachGraph>;

  beforeEach(async () => {
    StuffApi.clearAll();
    installV1QuantityMarshallers();
    installStore([
      ...shipped('panterasbox-lounge', '/world/lounge'),
      ...shipped('trade-hospitality', '/trade/hospitality/place/bar'),
      ...shipped('platform', '/stuff/idea/biome'),
      ...shipped('base-library', '/stuff/idea/biome'),
      ...shipped('base-library', '/stuff/idea/material'),
      ...shipped('platform', '/platform/idea/persistence'),
      ...FIXTURE,
    ]);
    await AppSettings.warm();
    graph = attachGraph();
    buildMode('walk');
    told = [];
    vi.spyOn(DiagnosticApi, 'record').mockImplementation(async (d) => {
      if (d.channel === 'location-graph') told.push(`${d.path}: ${d.message}`);
      return undefined as never;
    });
    looker = makeStuff(() => new Looker());
    looker.setName('Alice');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it("Dave's Bar, as shipped, with its way back to the lounge", async () => {
    const bar = await stand('/world/lounge/place/bar');
    const host = await StuffApi.clone<Location>('/world/lounge/place/lounge');
    await host.addBidirectionalExit(bar, 'north', { opposite: 'south', keepLiveDestination: true });
    ContainmentApi.move(looker, bar);
    expect(await words(looker, bar)).toMatchSnapshot();
  });

  it('a hall with one way of each kind', async () => {
    const hall = await stand(`${HOUSE}/hall`);
    ContainmentApi.move(looker, hall);
    expect(await words(looker, hall)).toMatchSnapshot();
    expect(told).toMatchSnapshot();
    // ⭐ …and every word of it was said with the hall standing alone.
    for (const p of [`${HOUSE}/vault`, `${HOUSE}/store`, `${HOUSE}/chute`, `${STREET}/pavement`, STREET]) {
      expect(StuffApi.findAllByTemplatePath(p), p).toEqual([]);
    }
  });

  it('a way whose far side was let go', async () => {
    const hall = await stand(`${HOUSE}/hall`);
    await stand(`${HOUSE}/store`);
    ContainmentApi.move(looker, hall);
    StuffApi.destruct(StuffApi.findByTemplatePath(`${HOUSE}/store`)!);
    const south = hall.getExit('south')!;
    expect({ record: south.wayRecord(), way: await south.wayFor(looker) }).toMatchSnapshot();
  });

  it('a way into a place that is not open yet names the place', async () => {
    const hall = await stand(`${HOUSE}/hall`);
    ContainmentApi.move(looker, hall);
    vi.spyOn(ParcelApi, 'isPathPublished').mockImplementation((p) => p !== `${HOUSE}/chute`);
    expect((await hall.getExit('west')!.wayFor(looker)).take).toMatchSnapshot();
  });

  /** What is over and around the hall, as facts; a shared wall says what is across it. */
  function envelope(hall: Location): unknown {
    const e = hall.exposure();
    return {
      top: e.top,
      onGrade: e.onGrade,
      openSides: e.openSides,
      holdsAir: e.holdsAir(),
      openOpenings: hall.openExteriorOpenings(),
      walls: e.walls.map((w) => ({
        exterior: w.exterior,
        areaM2: w.areaM2,
        across: w.exit?.getDestinationTemplatePath() ?? null,
        by: w.exit?.getDirection() ?? null,
      })),
    };
  }

  async function hallOfAHouse(): Promise<Location> {
    const structure = makeStuffAtPath(() => new Structure(), `${HOUSE}/structure`);
    structure.setExtent(HOUSE);
    graph.table = { [HOUSE]: [[`${HOUSE}/structure`, 'structure']] };
    return stand(`${HOUSE}/hall`);
  }
  const AROUND = [`${HOUSE}/vault`, `${HOUSE}/store`, `${HOUSE}/chute`, `${STREET}/pavement`];

  it("the hall's envelope, its neighbors standing", async () => {
    const hall = await hallOfAHouse();
    for (const p of AROUND) await stand(p);
    expect(hall.exposure().interiorFaces().map((w) => w.neighbor?.getTemplatePath())).toEqual(AROUND.slice(0, 3));
    expect(envelope(hall)).toMatchSnapshot();
  });

  it("⭐ the hall's envelope, no neighbor standing: the same, by what its own building lists", async () => {
    const hall = await hallOfAHouse();
    const alone = envelope(hall);
    expect(hall.exposure().interiorFaces().map((w) => w.neighbor)).toEqual([undefined, undefined, undefined]);
    expect(hall.airChangesPerHour()).toBeGreaterThan(0);
    const ach = hall.airChangesPerHour();
    for (const p of AROUND) expect(StuffApi.findAllByTemplatePath(p), p).toEqual([]);

    for (const p of AROUND) await stand(p);
    hall.setRoof(hall.getRoof()); // the neighbors are re-read at most once a second
    expect(envelope(hall)).toEqual(alone);
    expect(hall.airChangesPerHour()).toBe(ach);
    expect(alone).toMatchSnapshot();
  });
});
