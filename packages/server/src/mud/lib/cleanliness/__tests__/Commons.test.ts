/**
 * ⭐⭐ The dirt remembers who left it (sanitation W6, D16–D18; requirements
 * pattern 1 and decisions 26–28).
 *
 * A deposit made by somebody keeps their name (`leftBy`) — the last to leave
 * it, an accident marked — saved with the deposits and gone with the dirt.
 * Read off it, through the real `NarrativeApi.occurred` gate and only where a
 * place expects something: `soil` when the next body in finds somebody else's
 * dirt past the place's norm (once), `tidy` when somebody cleans what they did
 * not leave, `soil` (hands) when a body walks its own restroom dirt out
 * unwashed and is seen.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Location from '../../place/Location';
import Furniture from '../../../platform/thing/Furniture';
import { NarrativeLogic } from '../../../platform/idea/api/NarrativeLogic';
import { NarrativeApi } from '../../../api/narrative';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { DirtKinds } from '../DirtKind';
import type { BeatOccurrence } from '../../narrative/Beat';
import type { Creature } from '../../creature/Creature';
import { Actor } from '../../creature/Actor';
import type Exit from '../../boundary/Exit';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installDirtKinds, soilBody } from './soil-fixtures';
import { DocumentApi } from '../../../api/document';
import { ParcelApi } from '../../../api/parcel';
import LawCatalogue from '../../../platform/idea/catalogue/LawCatalogue';
import type { StoredDocument } from '../../document/StoredDocument';
import type { ParcelRecord } from '../../parcel/ParcelRecord';

const DIRT = [
  { key: 'urine', adjective: 'urine-stained', form: 'film', answersTo: ['surfactant'], waterLifts: 0.8 },
  { key: 'feces', adjective: 'fouled', form: 'film', answersTo: ['surfactant'], waterLifts: 0.6 },
  { key: 'blood', adjective: 'bloodied', form: 'stain', answersTo: ['surfactant'], waterLifts: 0.5 },
  { key: 'crumbs', adjective: 'crumb-strewn', form: 'debris', answersTo: [], waterLifts: 0.9 },
];

let beats: BeatOccurrence[] = [];
let n = 0;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
};
const NO_EXIT = null as unknown as Exit;

function person(name: string): Creature {
  const c = soilBody();
  stampTemplatePathForTest(c, `/platform/agent/Avatar/${name}`);
  return c;
}

/** Somebody who sees: an acting body (a sensor), nothing more. */
class Watcher extends Actor {}

function watcher(name: string): Actor {
  return makeStuffAtPath(() => new Watcher(), `/platform/agent/Avatar/${name}`) as Actor;
}

/**
 * ⭐ The holder's house rules over `/test` (sanitation D143): each room a
 * provision names, with what it expects. A norm is a house rule now, never a
 * field of the room.
 */
let provisions: Record<string, unknown>[] = [];

function houseRules(): StoredDocument {
  const data = {
    title: 'House Rules of the Test',
    instrument: 'prohibition',
    status: 'draft',
    version: 'v0',
    enactment: { process: 'proprietary', body: 'the test' },
    articles: [{ id: '1', provisions }],
  };
  return { getPath: () => '/test/law/house-rules', getKind: () => 'law', getData: () => data } as unknown as StoredDocument;
}

function room(norms: { upkeep: string } | null = { upkeep: 'clean' }): Location {
  const r = makeStuffAtPath(() => new Location(), `/test/place/commons-${(n += 1)}`) as Location;
  r.setShortDescription('restroom');
  if (norms) {
    provisions.push({
      id: `1.${provisions.length + 1}`,
      text: 'Leave it as you found it.',
      enforcement: 'norm',
      norm: { upkeep: norms.upkeep, at: r.getTemplatePath() },
    });
    StuffApi.singletonSync('/platform/idea/catalogue/LawCatalogue', () => new LawCatalogue()).forget();
  }
  return r;
}

function mat(where: Location): Furniture {
  const m = makeStuff(() => new Furniture());
  ContainmentApi.move(m as never, where as never);
  return m;
}

function into(c: Creature, where: Location): void {
  ContainmentApi.move(c as never, where as never);
}

beforeEach(() => {
  installDirtKinds(DIRT as Record<string, unknown>[]);
  provisions = [];
  vi.spyOn(DocumentApi, 'list').mockImplementation(async (prefix: string) => (prefix === '/test/law' ? [houseRules()] : []));
  vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation((path: string) =>
    path.startsWith('/test/')
      ? ({ getExtent: () => '/test', getParentParcel: () => null } as unknown as ParcelRecord)
      : null,
  );
  beats = [];
  vi.spyOn(NarrativeLogic.prototype, 'occurred').mockImplementation(async (occ: readonly BeatOccurrence[]) => {
    beats.push(...occ);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('leftBy — the dirt remembers who left it (D17)', () => {
  it('keeps the last leaver per site and kind; wear names nobody; restored through its door', async () => {
    const mara = person('mara');
    const bo = person('bo');
    const m = makeStuff(() => new Furniture());
    m.soil(DirtKinds.URINE, 0.3, mara);
    expect(m.leftByAt('')).toEqual([
      { site: '', kind: DirtKinds.URINE, by: '/platform/agent/Avatar/mara', accident: false, told: false },
    ]);
    // Ordinary wear (no `by`) leaves the name as it was.
    m.soil(DirtKinds.URINE, 0.1);
    expect(m.leftByAt('')[0]?.by).toBe('/platform/agent/Avatar/mara');
    // The last to leave it there is who it remembers.
    m.soil(DirtKinds.URINE, 0.1, bo);
    expect(m.leftByAt('')[0]?.by).toBe('/platform/agent/Avatar/bo');
    // The restore door (the snapshot's record).
    const copy = makeStuff(() => new Furniture());
    await copy.setDeposits({ ...m.deposits });
    copy.setLeftBy({ ...m.leftBy, '|bogus': { by: '' } });
    expect(copy.leftByAt('').map((e) => e.by)).toEqual(['/platform/agent/Avatar/bo']);
  });

  it('an accident is marked: the limit says so, and a body\'s blood always is', () => {
    const mara = person('mara');
    const m = makeStuff(() => new Furniture());
    m.soil(DirtKinds.URINE, 0.3, mara, '', null, true);
    m.soil(DirtKinds.BLOOD, 0.3, mara);
    expect(m.leftByAt('').every((e) => e.accident)).toBe(true);
  });

  it('a removal that takes it takes the name: gone, or half of it by somebody; a rinse by nobody does not', () => {
    const mara = person('mara');
    const m = makeStuff(() => new Furniture());
    m.soil(DirtKinds.URINE, 0.4, mara);
    m.removeSoil(DirtKinds.URINE, 0.6);
    expect(m.hasLeftBy()).toBe(true);
    m.removeSoil(DirtKinds.URINE, 0.6, '', mara);
    expect(m.hasLeftBy()).toBe(false);
  });
});

describe('soil — the next one in finds it (D17)', () => {
  it('⭐ fires once, against the place\'s norm, naming leaver, finder and the place', async () => {
    const r = room();
    const m = mat(r);
    const mara = person('mara');
    const bo = person('bo');
    const cy = person('cy');
    m.soil(DirtKinds.URINE, 0.5, mara);
    into(bo, r);
    r.onEntered(bo as never, NO_EXIT);
    await settle();
    expect(beats).toHaveLength(1);
    expect(beats[0]).toMatchObject({
      beat: 'soil',
      roles: { soiler: '/platform/agent/Avatar/mara', affected: '/platform/agent/Avatar/bo' },
      params: { what: 'place', norm: 'clean', band: 'soiled', place: r.getPresentation() },
      durable: false,
    });
    // Ten people walking in tell it once.
    into(cy, r);
    r.onEntered(cy as never, NO_EXIT);
    await settle();
    expect(beats).toHaveLength(1);
  });

  it.each([
    ['your own dirt', 'mara', { upkeep: 'clean' }, false],
    ['an accident', 'bo', { upkeep: 'clean' }, true],
    ['within the norm (a dive bar tolerates soiled)', 'bo', { upkeep: 'soiled' }, false],
    ['no norm at all (a dining room nobody declared)', 'bo', null, false],
  ])('nothing for %s', async (_why, finder, norms, accident) => {
    const r = room(norms as { upkeep: string } | null);
    const m = mat(r);
    const mara = person('mara');
    const who = finder === 'mara' ? mara : person(finder);
    m.soil(DirtKinds.URINE, 0.5, mara, '', null, accident);
    into(who, r);
    r.onEntered(who as never, NO_EXIT);
    await settle();
    expect(beats).toHaveLength(0);
  });
});

describe('tidy — somebody cleans what they did not leave (D17)', () => {
  it('⭐ one beat per leaver per act, with the accident mark; their own clean is no beat', async () => {
    const r = room();
    const m = mat(r);
    const mara = person('mara');
    const bo = person('bo');
    into(bo, r);
    m.soil(DirtKinds.URINE, 0.5, mara);
    m.soil(DirtKinds.FECES, 0.5, mara);
    m.washSite({ waterK: 310, hardnessDgh: 4, cleansers: [], effort: 3, by: bo }, '');
    await settle();
    expect(beats.map((b) => [b.beat, b.roles, b.params.accident, b.params.onShift])).toEqual([
      ['tidy', { tidier: '/platform/agent/Avatar/bo', for: '/platform/agent/Avatar/mara' }, false, false],
    ]);
    expect(m.hasLeftBy()).toBe(false);

    beats = [];
    m.soil(DirtKinds.URINE, 0.5, mara, '', null, true);
    m.removeSoil(DirtKinds.URINE, 1, '', bo);
    await settle();
    expect(beats[0]?.params.accident).toBe(true);

    beats = [];
    m.soil(DirtKinds.URINE, 0.5, mara);
    m.removeSoil(DirtKinds.URINE, 1, '', mara);
    await settle();
    expect(beats).toHaveLength(0);
  });

  it('where nothing is expected, nothing is told', async () => {
    const r = room(null);
    const m = mat(r);
    m.soil(DirtKinds.CRUMBS, 0.5, person('mara'));
    m.removeSoil(DirtKinds.CRUMBS, 1, '', person('bo'));
    await settle();
    expect(beats).toHaveLength(0);
  });
});

describe('soil (hands) — walking your own dirt out unwashed, seen (D17)', () => {
  it('⭐ seen at the basins: told once; unseen or washed, nothing', async () => {
    const r = room();
    const mara = person('mara');
    const bo = watcher('bo');
    into(mara, r);
    ContainmentApi.move(bo as never, r as never);
    mara.soilHands(DirtKinds.URINE, 0.1, mara);
    expect(mara.carriesOwnDirtOnHands()).toBe(true);
    await mara.noteLeftUnwashed(r);
    expect(beats).toHaveLength(1);
    expect(beats[0]).toMatchObject({
      beat: 'soil',
      roles: { soiler: '/platform/agent/Avatar/mara', affected: '/platform/agent/Avatar/bo' },
      params: { what: 'hands', staff: false, place: r.getPresentation() },
    });
    expect(beats[0]?.witnesses).toEqual(['/platform/agent/Avatar/bo']);
    // Told once.
    expect(mara.carriesOwnDirtOnHands()).toBe(false);

    // Washed: the name goes with the dirt, residue and all.
    beats = [];
    mara.soilHands(DirtKinds.URINE, 0.1, mara);
    mara.washHands({ waterK: 300, hardnessDgh: 4, cleansers: [], effort: 1 });
    expect(mara.carriesOwnDirtOnHands()).toBe(false);

    // Unseen: nobody there.
    const alone = person('alone');
    const empty = room();
    into(alone, empty);
    alone.soilHands(DirtKinds.URINE, 0.1, alone);
    await alone.noteLeftUnwashed(empty);
    expect(beats).toHaveLength(0);
  });
});

describe('the seats (D17)', () => {
  it('a commons beat is refused from anywhere but its seats', async () => {
    vi.restoreAllMocks();
    await expect(
      (async () => NarrativeApi.occurred({
        beat: 'soil',
        roles: { soiler: '/a', affected: '/b' },
        params: {},
        witnesses: [],
        actId: '',
        causeId: null,
        at: 0,
        where: null,
        durable: false,
      }))(),
    ).rejects.toThrow(/denied NarrativeApi.occurred/);
  });
});
