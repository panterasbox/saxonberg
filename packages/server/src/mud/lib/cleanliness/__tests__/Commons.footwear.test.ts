/**
 * ⭐ Shoes off at the door (or on): a house rule read as somebody comes in.
 * The beat says which way they came and whether the holder saw; nobody is
 * stopped; nothing where no rule speaks of shoes, for the holder at home, or
 * for a body no shoe goes on.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type Fauna from '../../species/Fauna';
import { Creature } from '../../creature/Creature';
import { MobileMixin } from '../../spatial/Mobile';
import { SensorMixin } from '../../message/Sensor';
import Location from '../../place/Location';
import Exit from '../../boundary/Exit';
import { Commons } from '../Commons';
import { NarrativeLogic } from '../../../platform/idea/api/NarrativeLogic';
import LawCatalogue from '../../../platform/idea/catalogue/LawCatalogue';
import { BiomeApi } from '../../../api/biome';
import { ContainmentApi } from '../../../api/containment';
import { DocumentApi } from '../../../api/document';
import { LocomotionApi } from '../../../api/locomotion';
import { ParcelApi } from '../../../api/parcel';
import { PerceptionApi } from '../../../api/perception';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModes } from '../../locomotion/__tests__/test-helpers';
import { setFlatGaits } from '../../species/__tests__/flat-body';
import { forgetFabrics } from '../../material/__tests__/fabrics';
import { shoes, socks, standPeoples, type People } from '../../slot/__tests__/sized-people';
import type { BeatOccurrence } from '../../narrative/Beat';
import type { ParcelOwner, ParcelRecord } from '../../parcel/ParcelRecord';
import type { StoredDocument } from '../../document/StoredDocument';

class Guest extends SensorMixin(MobileMixin(Creature)) {
  static _mixinName = 'FootwearGuest';
  /** The stand-in peoples carry no personhood of their own. */
  public override isPerson(): boolean {
    return true;
  }
}

const HOLDER = '/platform/agent/Avatar/holder';
let peoples: Record<People, Fauna>;
let beats: BeatOccurrence[];
let norm: Record<string, unknown>;
let owner: ParcelOwner;
let sees: string[];
let k = 0;

beforeEach(() => {
  installV1QuantityMarshallers();
  buildAllModes();
  peoples = standPeoples();
  setFlatGaits(peoples.human.getBodyPlan()!, ['walk']);
  beats = [];
  norm = { footwear: 'off' };
  owner = { kind: 'player', templatePath: HOLDER };
  sees = [HOLDER];
  vi.spyOn(NarrativeLogic.prototype, 'occurred').mockImplementation(async (occ: readonly BeatOccurrence[]) => void beats.push(...occ));
  const rules = {
    getPath: () => '/test/law/house-rules',
    getKind: () => 'law',
    getData: () => ({
      title: 'House Rules', instrument: 'prohibition', status: 'draft', version: 'v0',
      enactment: { process: 'proprietary', body: 'the holder' },
      articles: [{ id: '1', provisions: [{ id: '1.1', text: 'Shoes off at the door.', enforcement: 'norm', norm }] }],
    }),
  } as unknown as StoredDocument;
  vi.spyOn(DocumentApi, 'list').mockImplementation(async (root: string) => (root === '/test/law' ? [rules] : []));
  vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation((path: string) =>
    path.startsWith('/test/') ? ({ getExtent: () => '/test', getParentParcel: () => null } as unknown as ParcelRecord) : null,
  );
  vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async () => owner);
  vi.spyOn(PerceptionApi, 'witnessesOf').mockImplementation(() => sees);
  vi.spyOn(BiomeApi, 'resolveAtmosphereFor').mockResolvedValue('air' as never);
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => 100_000);
});
afterEach(() => {
  vi.restoreAllMocks();
  forgetFabrics();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

function guest(on: 'shoes' | 'socks' | 'shoes over socks' | 'nothing', id = `/platform/agent/Avatar/guest-${++k}`): Guest {
  const c = makeStuff(() => new Guest());
  c.setSpecies(peoples.human);
  c.setBornStature(1.75);
  if (/socks/.test(on)) c.seatInSlots(socks(), ['feet']);
  if (/^shoes/.test(on)) c.seatInSlots(shoes(), ['feet']);
  stampTemplatePathForTest(c, id);
  return c;
}
/** Walk in from the street; the act is never refused. */
async function enter(c: Guest, at = '/test/room'): Promise<Location> {
  const street = makeStuff(() => new Location());
  const room = makeStuffAtPath(() => new Location(), `${at}-${++k}`) as Location;
  room.setShortDescription('tea room');
  ContainmentApi.move(c, street);
  const way = makeStuff(() => new Exit({ direction: 'east', source: street, destination: room }));
  expect((await LocomotionApi.go(c, way, 'walk')).ok).toBe(true);
  expect(c.getContainer()).toBe(room);
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  return room;
}

describe('the house rule on shoes', () => {
  it('⭐ shoes on, shoes off, and in their socks: the beat says which, who holds the house, and that they saw', async () => {
    for (const [on, beat] of [
      ['shoes', 'entered-shod'],
      ['shoes over socks', 'entered-shod'],
      ['socks', 'entered-unshod'],
      ['nothing', 'entered-unshod'],
    ] as const) {
      beats = [];
      const c = guest(on);
      await enter(c);
      expect(beats, on).toEqual([
        expect.objectContaining({
          beat,
          roles: { guest: c.getIdentityPath(), holder: HOLDER },
          params: { rule: 'off', seen: true, place: 'a tea room' },
          durable: false,
        }),
      ]);
    }
  });

  it('nobody watching is said so; `required` is the same beat the other way about', async () => {
    sees = [];
    norm = { footwear: 'required' };
    await enter(guest('shoes'));
    expect(beats.map((b) => [b.beat, b.params.rule, b.params.seen])).toEqual([['entered-shod', 'required', false]]);
  });

  it('nothing: a rule about something else, no rule over the place, the holder at home, nobody holding it', async () => {
    await enter(guest('shoes', HOLDER));
    await enter(guest('shoes'), '/elsewhere/room');
    owner = null as never;
    await enter(guest('shoes'));
    norm = { upkeep: 'clean' };
    StuffApi.singletonSync<LawCatalogue>('/platform/idea/catalogue/LawCatalogue', () => new LawCatalogue()).forget();
    await enter(guest('shoes'));
    expect(beats).toEqual([]);
  });

  it('nothing for a body on hooves, which has no shoe to take off at a door', async () => {
    const c = guest('shoes');
    vi.spyOn(c.getBody()!, 'hoofKind').mockReturnValue('hoof');
    expect(c.isShod()).toBeNull();
    await enter(c);
    // …and an animal is nobody's guest.
    const dog = guest('nothing');
    vi.spyOn(dog, 'isPerson').mockReturnValue(false);
    await enter(dog);
    expect(beats).toEqual([]);
  });

  it('whose house it is: a group and an office are the institution, an organization its proprietor', async () => {
    const commons = new Commons(await enter(guest('nothing')));
    owner = { kind: 'group', path: '/test/groups/house' };
    expect(await commons.holder()).toBe('/test/groups/house');
    owner = { kind: 'organization', templatePath: '/test/idea/inn' };
    expect(await commons.holder()).toBe('/test/idea/inn');
    owner = { kind: 'player', templatePath: HOLDER };
    expect(await commons.holder()).toBe(HOLDER);
  });

  it('coming in costs next to nothing, the rules once read', async () => {
    const c = guest('shoes');
    norm = { upkeep: 'clean' };
    const room = await enter(c);
    await c.noteEntered(room); // the rules read, and the subjects they speak of found
    const list = vi.mocked(DocumentApi.list).mock.calls.length;
    const from = performance.now();
    for (let i = 0; i < 2_000; i++) await c.noteEntered(room);
    const each = (performance.now() - from) / 2_000;
    console.log(`an arrival, against the house rules: ${(each * 1000).toFixed(0)} µs`);
    expect(vi.mocked(DocumentApi.list).mock.calls.length, 'read from memory').toBe(list);
    expect(each).toBeLessThan(2);
  });
});
