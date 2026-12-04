/**
 * The `stocks` beat (economic bootstrap D14) — the keeper who STOCKS the
 * counter. Each beat, every supplied line short of par sends the keeper
 * to the supplier's counter to buy the shortfall as the house, borrowing
 * at the house's bank first when the till is short — rung 1, the
 * real-bills rung — and home to shelve what was bought.
 *
 * ⭐ Controller-free, the `restocks` shape: `forceCommand` is a stub
 * dispatcher whose physical verbs (`buy` / `put`) are their containment
 * effect and whose money verbs (`bank borrow`) move a number. What the
 * beat TYPES is the thing under test — an NPC following a rule is still
 * a party posting a price, and every step is the literal verb a player
 * would type.
 *
 * ⭐ The WALK is not stubbed away: the fixture is a real three-room
 * neighbourhood with real doors, and the keeper walks it a `go` at a time
 * (`ctx.goTo`, B107). The `go` verb is a stub that takes the room's real
 * exit, `traverseWithDefault` is mocked (it writes through the
 * persistence layer), and the ROUTER is a planner over these three rooms'
 * own doors — the world index is not built in a unit test, and the
 * kernel's router has its own suite.
 *
 * ⚠ SYNTHETIC fixtures under `/test/**`, never the general store's rows.
 */

import '@saxonberg/server/test-bootstrap';
import { handsSpecies, wornGarment } from '@saxonberg/server/mud/lib/slot/__tests__/carrying-fixture';
import { Placements } from '@saxonberg/server/mud/lib/spatial/Placement';
import { seedKernelContentStore } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { brain as stocks } from '../stocks';
import type { BrainContext } from '@saxonberg/server/mud/lib/behavior/brain';
import Extra from '@saxonberg/server/mud/platform/agent/Extra';
import StockBase from "@saxonberg/server/mud/lib/retail/Stock";
import Good from '@saxonberg/server/mud/platform/thing/Good';
import BankCounter from '@saxonberg/server/mud/platform/thing/BankCounter';
import BusinessEntity from '@saxonberg/server/mud/platform/idea/Business';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import Location from '@saxonberg/server/mud/platform/place/Location';
import CartesianZone from '@saxonberg/server/mud/platform/idea/place/CartesianZone';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { BankingApi } from '@saxonberg/server/mud/api/banking';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { LocomotionApi } from '@saxonberg/server/mud/api/locomotion';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Money } from '@saxonberg/server/mud/lib/banking/Money';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { BrainMoves } from '@saxonberg/server/mud/lib/behavior/BrainMoves';
import { NavigationApi } from '@saxonberg/server/mud/api/navigation';
// The counter mechanism is kernel substrate; the instanceable twin is
// the shopkeeping pack's, which the kernel may not import. A local
// fixture over the base is the whole of what these tests need.
class Stock extends StockBase {}

const SHOP = '/test/stocks/place/shop';
// ⭐ Another district, so a row that knows only `/test/stocks/place`
// does not know the wholesaler.
const MARKET = '/test/stocks/elsewhere/market';
const HALL = '/test/stocks/place/hall';
const COUNTER = '/test/stocks/thing/counter';
const SUPPLIER_COUNTER = '/test/stocks/thing/cash-and-carry';
const BANK = '/test/stocks/thing/bank-counter';
const HOUSE = '/test/stocks/idea/house';
const SUPPLIER = '/test/stocks/idea/distributor';
const LIMES = '/test/stocks/thing/crate-of-limes';
const COFFEE = '/test/stocks/thing/coffee-sack';

class Crate extends Good {}

/** The rooms she walked into, in order — the authored way, observed. */
let walked: string[] = [];

/** One door, taken: the containment half of a traverse, without Mongo. */
async function step(
  mover: unknown,
  exit: { getDestinationTemplatePath: () => string },
): Promise<{ ok: boolean }> {
  const path = exit.getDestinationTemplatePath();
  const dest = StuffApi.findByTemplatePath(path);
  if (!dest) throw new Error(`no room at ${path}`);
  ContainmentApi.move(mover as never, dest as never);
  walked.push(path);
  return { ok: true };
}
let shop: Location;
let market: Location;
let hall: Location;
let counter: Stock;
let supplierCounter: Stock;
let keeper: Extra;
let house: BusinessEntity;
/** The house's till in WHOLE zorkmids (the mocked balance answers in minor). */
let balance = 0;
let typed: string[] = [];

/** What the keeper's row says she knows: her street (the window's side). */
const STREET = '/test/stocks/place';

function ctxFor(config: Record<string, unknown> = {}): BrainContext {
  const full = { counter: COUNTER, ...config };
  return {
    host: keeper as never,
    config: full,
    state: {},
    trigger: { source: 'cadence', raw: 'cadence:90s' },
    say: () => {},
    emote: async () => {},
    ...new BrainMoves(keeper as never, full).members(),
    emoteFree: () => {},
  };
}

function good(path: string, kw: string, into: Stuff): Crate {
  const c = makeStuffAtPath(() => {
    const t = new Crate();
    t.setKeywords([kw]);
    t.setPrimaryKeyword(kw);
    return t;
  }, path);
  ContainmentApi.move(c as never, into as never);
  return c;
}

function business(path: string, locations: string[]): BusinessEntity {
  return makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.proprietorPath = '';
    b.positions = [];
    b.operatingLocations = locations;
    b.banksAt = 'goodkin';
    return b;
  }, path);
}

/** The literal verbs, as their effect. */
async function dispatch(text: string): Promise<void> {
  typed.push(text);
  const [verb, ...rest] = text.split(' ');
  const kw = rest[0] ?? '';
  const room = keeper.getContainer() as Place;
  if (verb === 'wallet') return;
  if (verb === 'bank') {
    // `bank borrow <n> --for stock` — the window lends what was asked.
    balance += Number(rest[1]);
    return;
  }
  if (verb === 'buy') {
    const shelf = room.getContents().find((c): c is Stock => c instanceof Stock);
    const item = shelf?.resolveBuy(kw) ?? null;
    if (!shelf || !item) return;
    // The fake till counts whole zorkmids; a price reads in minor (D14).
    const price = (shelf.priceFor(item.getTemplatePath() ?? '') ?? 0) / 100;
    if (balance < price) return; // a refused buy leaves the good where it is
    // As `buy` does (owner, 2026-11-15): paid, then handed — `move` routes it.
    balance -= price;
    ContainmentApi.move(item as never, keeper as never);
    return;
  }
  if (verb === 'put') {
    // `put <kw> in <counterKw>` — what she carries, her pocket's included
    // (a pocketed crate is the apron's contents: size and carrying W9).
    const item = keeper
      .getCarriedContents()
      .find((c) => MixinApi.isPerceptible(c) && c.hasKeyword(kw));
    const target = room
      .getContents()
      .find((c) => MixinApi.isPerceptible(c) && c.hasKeyword(rest[2] ?? ''));
    if (item && target) ContainmentApi.move(item as never, target as never);
  }
}

beforeEach(async () => {
  // ⭐ Every exit is a clone of a kind row now, and this suite builds a
  // real little neighbourhood with real doors.
  seedKernelContentStore();
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  balance = 0;
  typed = [];
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
    key === 'retail.stockingElasticity' ? '0.5' : key === 'retail.termsMargin' ? '0.25' : '') as never);

  // ⭐ A real little neighbourhood, because the keeper now walks AUTHORED
  // directions through real doors — the walk is not mocked away, so a
  // wrong direction on her row fails the test the way it fails the shop.
  const zone = makeStuff(() => new CartesianZone());
  zone.setCellSize(1);
  shop = makeStuffAtPath(() => new Location(), SHOP);
  market = makeStuffAtPath(() => new Location(), MARKET);
  hall = makeStuffAtPath(() => new Location(), HALL);
  zone.addLocation(shop, 0, 0, 0);
  zone.addLocation(hall, -1, 0, 0); // the window, one west
  zone.addLocation(market, 0, -1, 0); // the wholesaler, one south
  await shop.addBidirectionalExit(hall, 'west');
  await shop.addBidirectionalExit(market, 'south');

  counter = makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [
      { itemTemplatePath: LIMES, par: 3, from: { supplier: SUPPLIER }, pricing: 'stocking' },
      { itemTemplatePath: COFFEE, par: 1, from: { supplier: SUPPLIER }, pricing: 'stocking' },
    ];
    s.prices = { [LIMES]: 10, [COFFEE]: 30 };
    s.setKeywords(['counter']);
    s.setPrimaryKeyword('counter');
    return s;
  }, COUNTER);
  ContainmentApi.move(counter as never, shop as never);

  supplierCounter = makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [];
    s.prices = { [LIMES]: 8, [COFFEE]: 22 };
    s.setKeywords(['till']);
    return s;
  }, SUPPLIER_COUNTER);
  ContainmentApi.move(supplierCounter as never, market as never);

  const bank = makeStuffAtPath(() => {
    const b = new BankCounter();
    b.setCorpoKey('goodkin');
    return b;
  }, BANK);
  // The setter loads the corpo dictionary; settle it here, never as a stray rejection.
  ContainmentApi.move(bank as never, hall as never);

  house = business(HOUSE, [COUNTER]);
  business(SUPPLIER, [SUPPLIER_COUNTER]);

  keeper = makeStuff(() => new Extra());
  // Two hands and a deep apron pocket (size and carrying W8: a beat's
  // crates need somewhere to go between the supplier and the counter, and
  // what is pocketed is still hers to shelve).
  const { species, plan } = handsSpecies();
  keeper.setSpecies(species);
  await wornGarment(keeper as never, plan, 'apron', 'torso', [
    { member: Placements.IN, name: 'pocket', mouth: { width: 1, height: 1 }, volumeM3: 2 },
  ]);
  ContainmentApi.move(keeper as never, shop as never);
  vi.spyOn(keeper, 'forceCommand').mockImplementation(dispatch as never);
  // ⭐ `go <dir>` — her own act — takes the room's REAL exit that way.
  vi.spyOn(keeper, 'executeCommand').mockImplementation((async (text: string) => {
    const dir = /^go (\S+)$/.exec(text)?.[1];
    if (dir === undefined) return dispatch(text);
    const here = keeper.getContainer() as unknown as Location | null;
    const exit = here?.getExits().get(dir);
    if (exit) await LocomotionApi.traverseWithDefault(keeper as never, exit as never);
  }) as never);
  // ⚠ The traverse writes through the persistence layer, so it is mocked
  // HERE and not one layer up: the exit it hands over is the real one.
  walked = [];
  vi.spyOn(LocomotionApi, 'traverseWithDefault').mockImplementation(step as never);
  // The router, over these rooms' own doors, scoped by the extent as the
  // kernel's is (an identity prefix).
  vi.spyOn(NavigationApi, 'routeBetween').mockImplementation((async (
    from: string,
    to: string,
    _profile: unknown,
    knowledge: { extent?: string },
  ) => {
    const inExtent = (p: string): boolean => !knowledge.extent || p.startsWith(knowledge.extent);
    const rooms = [shop, hall, market];
    const seen = new Map<string, { dir: string; to: string }[]>([[from, []]]);
    const queue = [from];
    while (queue.length > 0) {
      const at = queue.shift()!;
      if (at === to) return { ok: true, plans: [{ legs: seen.get(at)! }] };
      const room = rooms.find((r) => r.getTemplatePath() === at);
      for (const [dir, exit] of room?.getExits() ?? []) {
        const next = exit.getDestinationTemplatePath();
        if (next === null) continue;
        if (seen.has(next) || !inExtent(next)) continue;
        seen.set(next, [...seen.get(at)!, { dir, to: next }]);
        queue.push(next);
      }
    }
    return { ok: false, reason: 'no-way' };
  }) as never);
  // ⚠ A pack may not import `platform/idea/api/**` (the server's exports
  // map blocks it — a logic singleton is not pack surface), so the class
  // comes off the class table by path, the SeznickHouse shape.
  const EmploymentLogicCls = (await StuffApi.loadClassByPath(
    '/platform/idea/api/EmploymentLogic',
  )) as unknown as { prototype: Record<string, unknown> };
  vi.spyOn(EmploymentLogicCls.prototype as never, 'buysFor' as never).mockResolvedValue(
    [house] as never,
  );
  vi.spyOn(EmploymentApi, 'operatingAccountOf').mockResolvedValue('acct-house');
  vi.spyOn(BankingApi, 'balanceOf').mockImplementation(() => Money.of(balance * 100, 'zorkmid' as never));
  vi.spyOn(BankingApi, 'branchOf').mockReturnValue(bank as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('⭐ the keeper stocks the counter — buys the shortfall as the house, and shelves it', () => {
  it('a flush till buys every short line at the supplier and puts it on the counter, borrowing nothing', async () => {
    for (let i = 0; i < 4; i += 1) good(`${LIMES}`, 'limes', supplierCounter);
    good(COFFEE, 'coffee', supplierCounter);
    balance = 100; // 3 × 8 + 22 = 46
    await stocks.act(ctxFor());
    expect(typed.filter((t) => t === 'buy limes')).toHaveLength(3);
    expect(typed.filter((t) => t === 'buy coffee')).toHaveLength(1);
    expect(typed.filter((t) => t.startsWith('bank borrow'))).toHaveLength(0);
    expect(typed.filter((t) => t === 'put limes in counter')).toHaveLength(3);
    expect(typed.filter((t) => t === 'put coffee in counter')).toHaveLength(1);
    expect(counter.onHand(LIMES)).toBe(3);
    expect(counter.onHand(COFFEE)).toBe(1);
    expect(supplierCounter.onHand(LIMES)).toBe(1);
    expect(balance).toBe(54);
    // Home again, on its own feet.
    expect(keeper.getContainer()).toBe(shop);
    // Every step a literal verb, and the house's money.
    expect(typed[0]).toBe('wallet use house');
  });

  it('⭐ a thin till BORROWS the difference at the window first — rung 1, the real-bills rung', async () => {
    for (let i = 0; i < 3; i += 1) good(LIMES, 'limes', supplierCounter);
    balance = 10; // needs 24
    await stocks.act(ctxFor());
    expect(typed).toContain('bank borrow 14 --for stock');
    expect(typed.indexOf('bank borrow 14 --for stock')).toBeLessThan(typed.indexOf('buy limes'));
    expect(counter.onHand(LIMES)).toBe(3);
    expect(balance).toBe(0);
  });

  it('a refused loan buys what it can afford and stops, leaving the rest for the next beat', async () => {
    for (let i = 0; i < 3; i += 1) good(LIMES, 'limes', supplierCounter);
    balance = 17; // two crates' worth; the window refuses (the dispatcher is told to)
    const lend = vi.fn();
    vi.spyOn(keeper, 'forceCommand').mockImplementation((async (text: string) => {
      if (text.startsWith('bank borrow')) {
        lend(text);
        typed.push(text);
        return; // refused: nothing lands
      }
      return dispatch(text);
    }) as never);
    await stocks.act(ctxFor());
    expect(lend).toHaveBeenCalledWith('bank borrow 7 --for stock');
    expect(counter.onHand(LIMES)).toBe(2);
    expect(supplierCounter.onHand(LIMES)).toBe(1);
    expect(balance).toBe(1);
    expect(keeper.getContainer()).toBe(shop);
  });

  it('⭐⭐ she walks a PLANNED way a `go` at a time and comes back — out one door, in the next', async () => {
    for (let i = 0; i < 3; i += 1) good(LIMES, 'limes', supplierCounter);
    balance = 4; // short: the window first, then the wholesaler
    await stocks.act(ctxFor());
    // Home → the window → home → the wholesaler → home. Each leg is one
    // `go` through a real door, on a route planned within what she knows.
    expect(walked).toEqual([HALL, SHOP, MARKET, SHOP]);
    expect(keeper.getContainer()).toBe(shop);
  });

  it('⚠ a place outside what she knows is a place she does not go — the shop simply never restocks', async () => {
    for (let i = 0; i < 3; i += 1) good(LIMES, 'limes', supplierCounter);
    balance = 100;
    // Her row knows her street, and the wholesaler is in another district:
    // she stays in, and the till is untouched.
    await stocks.act(ctxFor({ knows: STREET }));
    expect(walked).toEqual([]);
    expect(typed).toEqual([]);
    expect(counter.onHand(LIMES)).toBe(0);
    expect(keeper.getContainer()).toBe(shop);
  });

  it("⚠ and she does not BORROW for a trip she can't make", async () => {
    for (let i = 0; i < 3; i += 1) good(LIMES, 'limes', supplierCounter);
    balance = 0; // she would have to borrow to buy
    // The window is reachable; the wholesaler is not. Nothing is owed
    // for goods she was never going to be able to fetch.
    await stocks.act(ctxFor({ knows: STREET }));
    expect(typed.filter((t) => t.startsWith('bank borrow'))).toEqual([]);
    expect(walked).toEqual([]);
  });

  it('⚠ a door that refuses leaves her where she stands, and the NEXT beat walks her home', async () => {
    for (let i = 0; i < 3; i += 1) good(LIMES, 'limes', supplierCounter);
    balance = 100;
    // The way back from the wholesaler is shut on the first beat.
    let shut = true;
    vi.spyOn(LocomotionApi, 'traverseWithDefault').mockImplementation((async (
      mover: unknown,
      exit: { getDestinationTemplatePath: () => string },
    ) => {
      // A shut door is a RETURNED refusal since the traversal refactor.
      if (shut && exit.getDestinationTemplatePath() === SHOP && walked.includes(MARKET)) {
        return { ok: false, gate: 'blocked', reason: 'the door is shut' };
      }
      return step(mover, exit);
    }) as never);
    await stocks.act(ctxFor());
    expect(keeper.getContainer()).toBe(market); // stranded, holding the goods
    expect(counter.onHand(LIMES)).toBe(0); // nothing shelved from a foreign floor
    // Next beat: the door opens, and the first thing she does is come home.
    shut = false;
    walked = [];
    await stocks.act(ctxFor());
    expect(walked[0]).toBe(SHOP);
    expect(keeper.getContainer()).toBe(shop);
    expect(counter.onHand(LIMES)).toBe(3);
  });

  it('a counter at par sends nobody anywhere', async () => {
    for (let i = 0; i < 3; i += 1) good(LIMES, 'limes', counter);
    good(COFFEE, 'coffee', counter);
    good(LIMES, 'limes', supplierCounter);
    balance = 100;
    await stocks.act(ctxFor());
    expect(typed).toEqual([]);
    expect(keeper.getContainer()).toBe(shop);
  });

  it('a supplier with nothing on the shelf is walked to for nothing — the beat buys only what is there', async () => {
    good(LIMES, 'limes', supplierCounter);
    balance = 100;
    await stocks.act(ctxFor());
    expect(typed.filter((t) => t === 'buy limes')).toHaveLength(1);
    expect(counter.onHand(LIMES)).toBe(1);
  });

  it('⚠ buys by a keyword that names the GOOD, not the first crate on the shelf', async () => {
    // Every crate answers to `crate`, and it is every crate's primary
    // keyword; the grapes stand first. The keeper sent for limes must
    // come home with limes.
    const GRAPES = '/test/stocks/thing/crate-of-grapes';
    for (let i = 0; i < 3; i += 1) {
      const g = good(GRAPES, 'crate', supplierCounter);
      g.setKeywords(['crate', 'grapes']);
    }
    supplierCounter.prices[GRAPES] = 8;
    for (let i = 0; i < 3; i += 1) {
      const l = good(LIMES, 'crate', supplierCounter);
      l.setKeywords(['crate', 'limes']);
    }
    balance = 100;
    await stocks.act(ctxFor());
    expect(typed.filter((t) => t === 'buy limes')).toHaveLength(3);
    expect(typed.filter((t) => t === 'buy crate')).toHaveLength(0);
    expect(counter.onHand(LIMES)).toBe(3);
    expect(supplierCounter.onHand(GRAPES)).toBe(3);
  });

  it('the beat is bounded by `batch`', async () => {
    for (let i = 0; i < 3; i += 1) good(LIMES, 'limes', supplierCounter);
    good(COFFEE, 'coffee', supplierCounter);
    balance = 100;
    await stocks.act(ctxFor({ batch: 2 }));
    expect(typed.filter((t) => t.startsWith('buy'))).toHaveLength(2);
  });
});
