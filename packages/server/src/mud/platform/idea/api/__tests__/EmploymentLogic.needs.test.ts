/**
 * ⭐ What the world needs (front-page-sources W4, D21–D27): each house
 * files its own `house-needs` report under its own branch, and the front
 * page's demand is two index reads over those filings plus one gig read.
 *
 *  1. `Business.needs` — the largest opening, the deepest-short bought line,
 *     zeros for a closed house, the buying half carried when no counter is
 *     live, `…SinceS` kept while a need stays the top one.
 *  2. The pass writes once, and not again until something differs.
 *  3. `topNeeds` — one row per kind, the largest first, ties to the newer;
 *     a card key is a NUMBER and is ordered as one (verify-first, D21).
 *  4. The stand-up — a never-reported house is stood up and files; at most
 *     four per pass.
 *  5. `topOpenGig` — a lapsed posting is skipped, reward then recency, the
 *     Locality's name for *where*, never a path.
 *
 * Mongo is faked with an in-memory collection answering the store's real
 * queries (`document-query`).
 */

import '../../../../../test-bootstrap';
import { spySaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EmploymentApi } from '../../../../api/employment';
import { ContractApi } from '../../../../api/contract';
import { DocumentApi } from '../../../../api/document';
import { NavigationApi } from '../../../../api/navigation';
import { AddressApi } from '../../../../api/address';
import { ZoneApi } from '../../../../api/zone';
import type { SpatialZone } from '../../../../lib/zone/SpatialZone';
import { WorldClockApi } from '../../../../api/worldclock';
import { BankingApi } from '../../../../api/banking';
import { StuffApi } from '../../../../api/stuff';
import { Quantity } from '../../../../lib/quantity';
import { HouseNeeds, HOUSE_NEEDS_KIND } from '../../../../lib/employment/HouseNeeds';
import { ContractRecord } from '../../../../lib/employment/ContractRecord';
import { Template } from '../../../../lib/stuff/Template';
import BusinessEntity from '../../Business';
import StockBase from '../../../../lib/retail/Stock';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { findDocuments } from '../../../../lib/document/__tests__/document-query';
import type Locality from '../../Locality';

class Stock extends StockBase {}

const HOUSE = '/test/needs/idea/shop';
const COUNTER = '/test/needs/thing/counter';
const ROPE = '/platform/thing/rope';
const BOOK = '/platform/thing/book';

let store: Map<string, Record<string, unknown>>;
let saves: Array<Record<string, unknown>>;
let idCounter = 0;
let nowS = 1_000;

function house(path = HOUSE, over: Partial<BusinessEntity> = {}): BusinessEntity {
  return makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.name = 'the corner shop';
    b.banksAt = BankingApi.defaultCustodianBank();
    b.positions = [
      { key: 'hand', noun: 'hand', label: 'hauling', wageRate: 4, headcount: 1 },
      { key: 'clerk', noun: 'clerk', label: 'clerking', wageRate: 5, headcount: 3 },
      { key: 'porter', label: 'carrying bags', wageRate: 3, headcount: 2 },
    ];
    b.rosterSlots = [];
    b.operatingLocations = [COUNTER];
    Object.assign(b, over);
    return b;
  }, path);
}

function counter(onHand: Record<string, number>): Stock {
  const c = makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [
      { itemTemplatePath: ROPE, par: 4, buys: true },
      { itemTemplatePath: BOOK, par: 2, buys: true },
      // Short, but the house does not BUY it — never a need.
      { itemTemplatePath: '/platform/thing/lamp', par: 5 },
    ];
    return s;
  }, COUNTER);
  vi.spyOn(c, 'onHand').mockImplementation((p: string) => onHand[p] ?? 0);
  return c;
}

/** Seed a filed report straight into the fake store. */
function seedReport(path: string, data: Partial<ReturnType<HouseNeeds['serialize']>>): void {
  const report = new HouseNeeds({ label: 'somewhere', ...data }).serialize();
  const id = `id-${idCounter++}`;
  store.set(id, {
    _id: id,
    path: `${path}/needs`,
    owner: path,
    kind: HOUSE_NEEDS_KIND,
    data: report,
    keys: { hiringOpen: report.hiringOpen, buyingShort: report.buyingShort },
  });
}

function reports(): Array<Record<string, unknown>> {
  return [...store.values()].filter((d) => d.kind === HOUSE_NEEDS_KIND);
}

beforeEach(() => {
  // ⭐ The goods' rows, read by path (D27a) — a bought line is named by its row.
  const named: Record<string, Record<string, unknown>> = {
    [ROPE]: { shortDescription: 'coil of rope', register: 'indefinite' },
    [BOOK]: { shortDescription: 'notebook', register: 'indefinite' },
  };
  vi.spyOn(Template, 'findByPath').mockImplementation((async (path: string) =>
    path in named ? ({ path, data: named[path] } as unknown as Template) : null) as typeof Template.findByPath);
  store = new Map();
  saves = [];
  idCounter = 0;
  nowS = 1_000;
  StuffApi.clearAll();
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(nowS, 's'));
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1>; limit?: number }) => {
      if (col !== 'documents') return [] as never;
      return findDocuments(store.values(), query, options) as never;
    },
  );
  vi.spyOn(pm, 'save').mockImplementation(async (col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
    if (col === 'documents') {
      saves.push(doc);
      store.set(id, { ...doc, _id: id });
    }
    return id;
  });
  spySaveMany(pm);
  vi.spyOn(NavigationApi, 'attachedWithin').mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('Business.needs — what one house most needs now (D23)', () => {
  it('⭐ the largest opening and the deepest-short line it BUYS', async () => {
    const b = house();
    counter({ [ROPE]: 3, [BOOK]: 0 });
    const n = await b.needs(null, 500);
    expect(n.hiringOpen).toBe(3);
    expect(n.hiringWhat).toBe('clerk');
    expect(n.hiringSinceS).toBe(500);
    // rope: 1 − 3/4 = 250‰; book: 1 − 0/2 = 1000‰. The lamp is not bought.
    expect(n.buyingShort).toBe(1000);
    expect(n.buyingWhat).toBe('notebook');
    expect(n.label).toBe('the corner shop');
  });

  it('a seat with no noun is named by its label', async () => {
    const b = house(HOUSE, {
      positions: [{ key: 'porter', label: 'carrying bags', wageRate: 3, headcount: 2 }],
    } as Partial<BusinessEntity>);
    expect((await b.needs(null, 1)).hiringWhat).toBe('carrying bags');
  });

  it('⭐ a closed house is not hiring', async () => {
    const b = house();
    counter({});
    b.setClosed(true);
    const n = await b.needs(null, 1);
    expect(n.hiringOpen).toBe(0);
    expect(n.hiringWhat).toBe('');
    expect(n.buyingShort).toBe(1000); // its counter still says what it buys
  });

  it('⭐ with no counter live the buying half is CARRIED — stock cannot have moved', async () => {
    const b = house();
    const before = new HouseNeeds({ label: 'x', buyingShort: 400, buyingWhat: 'rope', buyingSinceS: 77 });
    const n = await b.needs(before, 900);
    expect(n.buyingShort).toBe(400);
    expect(n.buyingWhat).toBe('rope');
    expect(n.buyingSinceS).toBe(77);
  });

  it('a need that stays the top one keeps its since; a new top need starts now', async () => {
    const b = house();
    const c = counter({ [ROPE]: 0, [BOOK]: 2 });
    const first = await b.needs(null, 100);
    expect(first.buyingWhat).toBe('coil of rope');
    const again = await b.needs(first, 200);
    expect(again.hiringSinceS).toBe(100);
    expect(again.buyingSinceS).toBe(100);
    vi.spyOn(c, 'onHand').mockImplementation((p: string) => (p === ROPE ? 4 : 0));
    const moved = await b.needs(again, 300);
    expect(moved.buyingWhat).toBe('notebook');
    expect(moved.buyingSinceS).toBe(300);
  });

  it('⭐ D27a: never a key — a seat\'s keyword noun reads as words; an unnamed line is passed over, logged', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const b = house(HOUSE, {
      positions: [{ key: 'ice-cutter', noun: 'ice-cutter', label: 'cutting ice', wageRate: 3, headcount: 2 }],
    } as Partial<BusinessEntity>);
    const c = makeStuffAtPath(() => {
      const s = new Stock();
      s.stockLines = [
        { itemTemplatePath: '/trade/sugar/thing/raw-sugar-block', par: 4, buys: true },
        { itemTemplatePath: ROPE, par: 4, buys: true },
      ];
      return s;
    }, COUNTER);
    vi.spyOn(c, 'onHand').mockImplementation((p: string) => (p === ROPE ? 2 : 0));
    const n = await b.needs(null, 1);
    expect(n.hiringWhat).toBe('ice cutter');
    // The sugar is shorter but its row names nothing: the rope is the need.
    expect(n.buyingWhat).toBe('coil of rope');
    expect(n.buyingShort).toBe(500);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('raw-sugar-block'));
  });

  it('a counter at par on every bought line is no buying need', async () => {
    const b = house();
    counter({ [ROPE]: 4, [BOOK]: 2 });
    expect((await b.needs(null, 1)).buyingShort).toBe(0);
  });
});

describe('the needs pass — a house files its own report (D24)', () => {
  it('⭐ files under the house\'s own branch, then writes nothing until something differs', async () => {
    house();
    const c = counter({ [ROPE]: 3, [BOOK]: 2 });
    await EmploymentApi.fileNeeds();
    expect(reports()).toHaveLength(1);
    expect(reports()[0]!.path).toBe(`${HOUSE}/needs`);
    expect(reports()[0]!.owner).toBe(HOUSE);
    expect((reports()[0]!.data as Record<string, unknown>).buyingShort).toBe(250);
    const written = saves.length;

    nowS += 3_600;
    await EmploymentApi.fileNeeds();
    expect(saves.length).toBe(written);

    vi.spyOn(c, 'onHand').mockImplementation((p: string) => (p === ROPE ? 1 : 2));
    nowS += 3_600;
    await EmploymentApi.fileNeeds();
    expect(saves.length).toBe(written + 1);
    expect((reports()[0]!.data as Record<string, unknown>).buyingShort).toBe(750);
  });

  it('a house with nothing to ask still files — its report is what marks it reported', async () => {
    house(HOUSE, { positions: [], operatingLocations: [] } as Partial<BusinessEntity>);
    await EmploymentApi.fileNeeds();
    expect(reports()).toHaveLength(1);
    expect((reports()[0]!.data as Record<string, unknown>).hiringOpen).toBe(0);
  });
});

describe('the stand-up — a house nobody has visited files its first report (D25)', () => {
  it('⭐ stands up never-reported houses, at most four a pass, and skips the reported', async () => {
    const paths = Array.from({ length: 6 }, (_, i) => `/test/needs/idea/house-${i}`);
    seedReport(paths[0]!, { hiringOpen: 1, hiringWhat: 'hand' });
    vi.spyOn(NavigationApi, 'attachedWithin').mockResolvedValue(paths);
    const stood: string[] = [];
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (p: string) => {
      stood.push(p);
      return house(p, { operatingLocations: [] } as Partial<BusinessEntity>);
    }) as unknown as typeof StuffApi.singleton);

    await EmploymentApi.fileNeeds();
    expect(stood).toEqual(paths.slice(1, 5));
    expect(reports().map((r) => r.path).sort()).toEqual(paths.slice(0, 5).map((p) => `${p}/needs`).sort());

    // The next pass: the stood houses are live (filed in the first loop),
    // the last is stood up now.
    await EmploymentApi.fileNeeds();
    expect(stood).toEqual(paths.slice(1, 6));
    expect(reports()).toHaveLength(6);
  });
});

describe('EmploymentApi.topNeeds — the world\'s demand from the filings (D27)', () => {
  it('⭐ a card key is a NUMBER, read in numeric order (12 above 9 — never a string sort)', async () => {
    // Filed through the real transport, so the card is the kind's own.
    house('/test/needs/idea/a', { positions: [{ key: 'h', noun: 'hand', label: 'x', wageRate: 1, headcount: 9 }], operatingLocations: [] } as Partial<BusinessEntity>);
    house('/test/needs/idea/b', { positions: [{ key: 'h', noun: 'cook', label: 'x', wageRate: 1, headcount: 12 }], operatingLocations: [] } as Partial<BusinessEntity>);
    await EmploymentApi.fileNeeds();
    const cards = reports().map((r) => (r.keys as Record<string, unknown>).hiringOpen);
    expect(cards.every((k) => typeof k === 'number')).toBe(true);
    const ordered = await DocumentApi.findByKey(HOUSE_NEEDS_KIND, 'hiringOpen', { min: 1, order: 'desc', limit: 8 });
    expect(ordered.map((d) => d.getPath())).toEqual(['/test/needs/idea/b/needs', '/test/needs/idea/a/needs']);
    expect((await EmploymentApi.topNeeds())[0]).toEqual({ kind: 'hiring', what: 'cook', where: 'the corner shop' });
  });

  it('⭐ one row per kind: the largest, ties to the newer; no field for a poster or a price', async () => {
    seedReport('/w/a', { label: 'the bakery', hiringOpen: 2, hiringWhat: 'baker', hiringSinceS: 10 });
    seedReport('/w/b', { label: 'the forge', hiringOpen: 2, hiringWhat: 'striker', hiringSinceS: 50, buyingShort: 300, buyingWhat: 'charcoal', buyingSinceS: 5 });
    seedReport('/w/c', { label: 'the dairy', hiringOpen: 1, hiringWhat: 'milker', buyingShort: 900, buyingWhat: 'salt', buyingSinceS: 5 });
    const rows = await EmploymentApi.topNeeds();
    expect(rows).toEqual([
      { kind: 'hiring', what: 'striker', where: 'the forge' },
      { kind: 'buying', what: 'salt', where: 'the dairy' },
    ]);
    for (const row of rows) expect(Object.keys(row).sort()).toEqual(['kind', 'what', 'where']);
  });

  it('a report naming no readable place is skipped; nothing filed → no rows', async () => {
    expect(await EmploymentApi.topNeeds()).toEqual([]);
    seedReport('/w/a', { label: '/test/x/idea/farm-unit', hiringOpen: 5, hiringWhat: 'hand' });
    seedReport('/w/b', { label: 'the mill', hiringOpen: 1, hiringWhat: 'miller' });
    expect(await EmploymentApi.topNeeds()).toEqual([{ kind: 'hiring', what: 'miller', where: 'the mill' }]);
  });
});

describe('ContractApi.topOpenGig — the one gig the front page names (D26)', () => {
  function gig(id: string, over: Partial<ContractRecord>): ContractRecord {
    const r = new ContractRecord();
    Object.assign(r, {
      contractId: id,
      kind: 'gig',
      state: 'open',
      origin: '/test/needs/place/plaza',
      clause: { condition: { template: 'deliver', item: { kind: 'template', path: '/platform/thing/rope' }, destinationPath: '/test/needs/place/yard' } },
      ...over,
    });
    return r;
  }

  beforeEach(() => {
    vi.spyOn(NavigationApi, 'node').mockImplementation((async (identity: string) => ({
      toGraphNode: () => ({ address: identity.startsWith('/test/needs') ? 'testbed' : null }),
    })) as unknown as typeof NavigationApi.node);
    vi.spyOn(AddressApi, 'coveringLocalityOf').mockImplementation(((a: string) =>
      a === 'testbed' ? ({ getName: () => 'The Testbed' } as unknown as Locality) : null) as typeof AddressApi.coveringLocalityOf);
    // ⭐ The rows' own names (D26c), read by path — nothing instanced.
    const rows: Record<string, Record<string, unknown>> = {
      '/platform/thing/rope': { shortDescription: 'coil of rope', register: 'indefinite' },
      '/test/needs/place/yard': { shortDescription: 'yard', register: 'definite' },
      '/test/needs/thing/gate': { shortDescription: 'east gate', register: 'definite' },
      '/test/needs/thing/nameless': {},
    };
    vi.spyOn(Template, 'findByPath').mockImplementation((async (path: string) =>
      path in rows ? ({ path, data: rows[path] } as unknown as Template) : null) as typeof Template.findByPath);
  });

  it('⭐ skips a lapsed posting; the highest reward, then the newest; the Locality\'s name', async () => {
    nowS = 5_000;
    vi.spyOn(ContractRecord, 'findByKind').mockResolvedValue([
      gig('lapsed', { rewardMinor: 900, postedAt: 10, postingExpiresAt: 4_000 }),
      gig('older', { rewardMinor: 50, postedAt: 10 }),
      gig('newer', { rewardMinor: 50, postedAt: 20, postingExpiresAt: 9_000 }),
      gig('small', { rewardMinor: 5, postedAt: 30 }),
    ]);
    const row = await ContractApi.topOpenGig();
    expect(row).toEqual({ kind: 'gig', what: 'deliver a coil of rope to the yard', where: 'The Testbed' });
  });

  it('a gig whose place no Locality covers is skipped — never shown with a path', async () => {
    vi.spyOn(ContractRecord, 'findByKind').mockResolvedValue([
      gig('nowhere', { rewardMinor: 99, origin: '/elsewhere/room' }),
      gig('here', { rewardMinor: 1, clause: { condition: { template: 'watch', item: { kind: 'template', path: '/test/needs/thing/gate' }, destinationPath: '/test/needs/thing/gate', gameHours: 4 } } } as Partial<ContractRecord>),
    ]);
    expect(await ContractApi.topOpenGig()).toEqual({ kind: 'gig', what: 'watch the east gate', where: 'The Testbed' });
  });

  it('⭐ a place with no address of its own reads its ZONE\'s (W7 drive: every testbed gig was skipped)', async () => {
    vi.spyOn(NavigationApi, 'node').mockImplementation((async () => ({
      toGraphNode: () => ({ address: '' }),
    })) as unknown as typeof NavigationApi.node);
    vi.spyOn(ZoneApi, 'resolveZoneForPath').mockImplementation((async (path: string) =>
      path.startsWith('/test/needs')
        ? ({ lookupField: async () => 'testbed' } as unknown as SpatialZone)
        : null) as typeof ZoneApi.resolveZoneForPath);
    vi.spyOn(ContractRecord, 'findByKind').mockResolvedValue([gig('zoned', { rewardMinor: 9 })]);
    expect(await ContractApi.topOpenGig()).toEqual({ kind: 'gig', what: 'deliver a coil of rope to the yard', where: 'The Testbed' });
  });

  it('⭐ never a key, a path or an id (D26c): a gig whose words cannot be found is skipped and logged', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const deliver = (item: Record<string, unknown>, dest = '/test/needs/place/yard') =>
      ({ clause: { condition: { template: 'delivery', item, destinationPath: dest } } }) as unknown as Partial<ContractRecord>;
    vi.spyOn(ContractRecord, 'findByKind').mockResolvedValue([
      gig('unnamed-row', { rewardMinor: 90, ...deliver({ kind: 'template', path: '/test/needs/thing/nameless' }) }),
      gig('unnamed-place', { rewardMinor: 80, ...deliver({ kind: 'template', path: '/platform/thing/rope' }, '/test/needs/place/nowhere') }),
      gig('old-chattel', { rewardMinor: 70, ...deliver({ kind: 'chattel', chattelId: 'ch-dpM123456' }) }),
      gig('chattel', { rewardMinor: 60, ...deliver({ kind: 'chattel', chattelId: 'ch-xyz123456', templatePath: '/platform/thing/rope' }) }),
    ]);
    // A one-item gig names the item by its KIND, as the one.
    expect(await ContractApi.topOpenGig()).toEqual({ kind: 'gig', what: 'deliver the coil of rope to the yard', where: 'The Testbed' });
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('no open gig → null', async () => {
    vi.spyOn(ContractRecord, 'findByKind').mockResolvedValue([]);
    expect(await ContractApi.topOpenGig()).toBeNull();
  });
});
