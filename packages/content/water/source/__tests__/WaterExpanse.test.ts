/**
 * The water tier (maritime B1): sea state DERIVED from wind, fetch and
 * depth with no row authoring it; a deck reading the sea cell under
 * its craft (maritime revision 3: the sea is the water source); the fishery reading that cell from the bands' stock; the
 * sounding; and the pilot's `told` claims, signed.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { NavigationApi } from '@saxonberg/server/mud/api/navigation';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Template } from '@saxonberg/server/mud/lib/stuff/Template';
import { GeoPosition } from '@saxonberg/server/mud/lib/expanse/GeoPosition';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import WaterExpanse from '../idea/WaterExpanse';
import WaterBand from '../idea/WaterBand';
import FisheryRegistry from '../idea/FisheryRegistry';
import Pilot from '../agent/Pilot';
import { BankingApi } from '@saxonberg/server/mud/api/banking';
import DepthReading from '../idea/reading/DepthReading';
import { ExpanseApi } from '@saxonberg/server/mud/api/expanse';
import AquaticAnimal from '@saxonberg/server/mud/platform/idea/species/AquaticAnimal';

/** The sea's origin — what the graph's points are measured from. */
const ORIGIN = new GeoPosition(50, 0);
/** A chart point as the graph authors it: range (m) and bearing from the origin. */
function focusAt(latDeg: number, lonDeg: number): { rho: number; theta: number } {
  const p = new GeoPosition(latDeg, lonDeg);
  return { rho: ORIGIN.distanceNm(p) * 1852, theta: ORIGIN.bearingTo(p) };
}
/** A belt between two chart corners, authored relative to the origin. */
function belt(latMin: number, latMax: number, lonMin = ORIGIN.lonDeg - 30, lonMax = ORIGIN.lonDeg + 30) {
  return { kind: 'belt' as const, from: focusAt(latMin, lonMin), to: focusAt(latMax, lonMax) };
}
/** A corridor between two chart points, authored relative to the origin. */
function corridor(from: [number, number], to: [number, number], widthNm: number) {
  return { kind: 'corridor' as const, from: focusAt(...from), to: focusAt(...to), widthM: widthNm * 1852 };
}


const SEA = '/test/sea/gray';
let sea: WaterExpanse;
const live = new Map<string, Stuff>();

function band(key: string, set: (b: WaterBand) => void): WaterBand {
  const b = makeStuffAtPath(() => new WaterBand(), `${SEA}/${key}`);
  set(b);
  live.set(`${SEA}/${key}`, b);
  sea.invalidate();
  return b;
}

beforeEach(() => {
  StuffApi.clearAll();
  live.clear();
  sea = makeStuffAtPath(() => new WaterExpanse(), SEA);
  sea.setOrigin(ORIGIN);
  live.set(SEA, sea);
  vi.spyOn(Template, 'findDescendants').mockImplementation(async () =>
    [...live.keys()].filter((p) => p.startsWith(`${SEA}/`)).map((path) => ({ path, data: {} }) as unknown as Template),
  );
  vi.spyOn(Template, 'findWhereDataHas').mockResolvedValue([]);
  vi.spyOn(StuffApi, 'singleton').mockImplementation(async (p: string) => {
    const s = live.get(p);
    if (!s) throw new Error(`no fixture ${p}`);
    return s as never;
  });
});

afterEach(() => vi.restoreAllMocks());

describe('sea state is derived', () => {
  it('⭐ a long fetch running onto a shoal is rougher than the same wind over deep water', async () => {
    band('deep', (b) => {
      b.setExtent(belt(49, 50));
      b.setFetchKm(150);
      b.setDepthM(80);
    });
    band('bar', (b) => {
      b.setExtent(belt(50, 51));
      b.setFetchKm(150);
      b.setDepthM(4);
    });
    const deep = await sea.seaStateAt(new GeoPosition(49.5, 0), null);
    const shoal = await sea.seaStateAt(new GeoPosition(50.5, 0), null);
    expect(shoal.steep).toBe(true);
    expect(deep.steep).toBe(false);
    expect(shoal.heightM).toBeGreaterThan(deep.heightM);
    expect(await sea.seaReadAt(new GeoPosition(50.5, 0), null)).toMatch(/short and steep/);
  });

  it('⭐ a crossing says what the SEA changed — and nothing when nothing did', async () => {
    band('deep', (b) => {
      b.setExtent(belt(49, 50));
      b.setFetchKm(150);
      b.setDepthM(80);
    });
    band('bar', (b) => {
      b.setExtent(belt(50, 51));
      b.setFetchKm(150);
      b.setDepthM(4);
    });
    band('deep2', (b) => {
      b.setExtent(belt(48, 49));
      b.setFetchKm(150);
      b.setDepthM(80);
    });
    const onto = await sea.changesAcross(new GeoPosition(49.9, 0), new GeoPosition(50.1, 0), null);
    expect(onto.some((l) => /The sea gets up — .*short and steep/.test(l))).toBe(true);
    expect(onto).toContain('The water pales over shallow ground.');
    const off = await sea.changesAcross(new GeoPosition(50.1, 0), new GeoPosition(49.9, 0), null);
    expect(off).toContain('The water darkens as the bottom falls away.');
    expect(await sea.changesAcross(new GeoPosition(48.9, 0), new GeoPosition(49.1, 0), null)).toEqual([]);
  });

  it('the narrow band\'s lean wins: the sea runs from its direction', async () => {
    band('belt', (b) => {
      b.setExtent(belt(49, 51));
      b.setLean({ directionDeg: 0, strengthMps: 0 });
    });
    band('race', (b) => {
      b.setExtent(corridor([50, -1], [50, 1], 2));
      b.setLean({ directionDeg: 270, strengthMps: 8 });
    });
    const s = await sea.seaStateAt(new GeoPosition(50, 0), null);
    expect(s.fromDeg).toBe(270);
    expect(await sea.seaReadAt(new GeoPosition(50, 0), null)).toMatch(/from the west/);
  });

  it('the sounding reads the narrowest band\'s depth, else the sea\'s own', async () => {
    band('bank', (b) => {
      b.setExtent(belt(50, 51));
      b.setDepthM(12);
      b.setBottom('coarse sand and shell');
    });
    expect(await sea.depthAt(new GeoPosition(50.5, 0))).toBe(12);
    expect(await sea.bottomAt(new GeoPosition(50.5, 0))).toBe('coarse sand and shell');
    expect(await sea.depthAt(new GeoPosition(10, 0))).toBe(sea.getDepthM());
  });
});

describe('the sea as a water a deck cites, and the sea fishery', () => {
  // ⭐ The deck is ASKED which craft it is part of (`Place.structureNow`,
  // harbors review 1) — a keyed deck's ship is its warren's.
  let craftNow: Stuff | null = null;
  const deck = {
    getTemplatePath: () => '/test/ship/deck',
    getDurableHandle: () => null,
    isPlace: () => true,
    structureNow: () => craftNow,
    structure: async () => craftNow,
  } as unknown as Stuff;
  function onCraft(at: GeoPosition): void {
    craftNow = { getExpansePosition: () => at, getExpanse: () => SEA } as unknown as Stuff;
    vi.spyOn(MixinApi, 'isPositioned').mockReturnValue(true);
  }

  it('⭐ a deck reads the 0.1° cell under its craft — and the ref moves with her', () => {
    onCraft(new GeoPosition(50.237, -4.461));
    expect(sea.currentWaterRef(SEA, deck)).toBe(`${SEA}@50.2,-4.5`);
    onCraft(new GeoPosition(50.61, -4.2));
    expect(sea.currentWaterRef(SEA, deck)).toBe(`${SEA}@50.6,-4.2`);
  });

  it('⭐ a bucket over the side brings up salt water at the sea\'s temperature', async () => {
    onCraft(new GeoPosition(50.237, -4.461));
    const read = await sea.readWater(SEA, deck, 0);
    expect(read?.ref).toBe(`${SEA}@50.2,-4.5`);
    expect(read?.frozen).toBe(false);
    expect(read?.draw).toEqual({
      materialPath: '/nature/idea/material/bulk/salt-water',
      temperatureK: sea.getWaterTemperatureK(),
    });
  });

  it('a place on no craft and no landing is not yet knowable — pending, never a wrong cell', async () => {
    const strand = { getTemplatePath: () => '/elsewhere/strand', getDurableHandle: () => null, isPlace: () => false } as unknown as Stuff;
    expect(sea.currentWaterRef(SEA, strand)).toBeNull();
    const read = await sea.readWater(SEA, strand, 0);
    expect(read?.pending).toBe(true);
    expect(read?.draw).toBeNull();
  });

  it('⭐ the lead sounds the sea under a keyed deck\'s ship — the deck is asked, never its row', async () => {
    band('bank', (b) => {
      b.setExtent(belt(50, 51));
      b.setDepthM(12);
    });
    const at = new GeoPosition(50.5, 0);
    // A smack of a kind: minted `<kind>/<serial>`, her deck keyed by it.
    const smack = { getExpansePosition: () => at, getExpanse: () => SEA, getIdentityPath: () => '/test/ship/smack/k1' } as unknown as Stuff;
    const keyedDeck = {
      getTemplatePath: () => '/test/ship/rooms/deck',
      getDurableHandle: () => '/test/ship/rooms/deck#k1/deck',
      isPlace: () => true,
      craftHere: async () => smack,
    } as unknown as Stuff;
    vi.spyOn(MixinApi, 'isVoyaging').mockImplementation(((s: unknown) => s === smack) as never);
    const craftAt = vi.spyOn(ExpanseApi, 'craftAt').mockRejectedValue(new Error('the row was asked'));
    const lead = makeStuffAtPath(() => new DepthReading(), '/system/water/idea/reading/depth');
    expect(await lead.truth(keyedDeck)).toBe(12);
    expect(craftAt).not.toHaveBeenCalled();
  });

  it('⭐ the fishery reads a sea cell from the stock its bands place', async () => {
    band('banks', (b) => {
      b.setExtent(belt(50, 51));
      b.setStock({ '/test/species/herring': 0.5 });
    });
    const reg = makeStuffAtPath(() => new FisheryRegistry(), '/test/fishery');
    // A real kind that lives in a water (species W1: the fishery asks for
    // the Habitat capability, never a structural double).
    const herring = makeStuffAtPath(() => new AquaticAnimal(), '/test/species/herring');
    herring.setHabitat({ tolerances: {}, abundance: 1, role: 'forage', fightRating: 1 });
    herring.setCommonNames(['herring']);
    vi.spyOn(herring, 'fitIn').mockReturnValue({ fit: 0, limiting: null });
    // ⭐ The sea holds what its bands NAME, each species loaded at the read
    // (the scan sweep) — so the herring is served where the band names it.
    const real = StuffApi.singleton.bind(StuffApi);
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (p: string) =>
      p === '/test/species/herring' ? herring : real(p)) as never);
    vi.spyOn(reg, 'read').mockResolvedValue(null);
    const standing = await reg.standingAt(`${SEA}@50.5,0.0`, 0);
    expect(standing?.species).toHaveLength(1);
    expect(standing?.species[0]!.capacity).toBe(20);
    expect(standing?.water.salinityPpt).toBe(35);
    expect(await reg.standingAt(`${SEA}@10.0,0.0`, 0).then((s) => s?.species.length)).toBe(0);
  });
});

describe('the pilot', () => {
  it('a pilot\'s knowledge is written as told claims, signed with their name', async () => {
    const pilot = makeStuffAtPath(() => new Pilot(), '/test/pilot');
    pilot.setOf(SEA);
    pilot.setEntries([{ kind: 'band', path: `${SEA}/westerlies`, name: 'the Westerlies', where: 'ten miles south of the bar' }]);
    const reader = {
      keepsMaps: () => true,
      mapOwnerKey: () => '/platform/agent/Avatar/reader',
    } as unknown as Stuff;
    vi.spyOn(MixinApi, 'isCartographer').mockImplementation(((x: unknown) => x === reader) as never);
    const record = vi.spyOn(NavigationApi, 'recordPlace').mockResolvedValue();
    vi.spyOn(NavigationApi, 'mapNow').mockReturnValue(5);
    expect(await pilot.writeClaimsFor(reader, { by: '/test/pilot' })).toBe(1);
    const claims = record.mock.calls[0]![2];
    expect(claims[0]).toMatchObject({ kind: 'band', channel: 'told', toldBy: '/test/pilot', where: 'ten miles south of the bar' });
  });

  it('⭐ the claims are asked before the coin — a buyer with no map is never charged (C27)', async () => {
    const pilot = makeStuffAtPath(() => new Pilot(), '/test/pilot-c27');
    pilot.setOf(SEA);
    pilot.setEntries([{ kind: 'band', path: `${SEA}/westerlies`, name: 'the Westerlies' }]);
    pilot.setFee(500);
    const noMap = { keepsMaps: () => false } as unknown as Stuff;
    vi.spyOn(MixinApi, 'isCartographer').mockImplementation(((x: unknown) => x === noMap) as never);
    const settle = vi.spyOn(BankingApi, 'settle');
    const out = await pilot.sellWaterTo(noMap);
    expect(out).toMatchObject({ ok: false, reason: 'nothing-to-tell' });
    expect(settle).not.toHaveBeenCalled();
  });
});

