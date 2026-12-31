/**
 * The distilling pack's own suite (libations 3a + 3d): the two classes
 * compose and resolve into the pack `src/`; every shipped floor row is a
 * drawable floor product (census key, target, a home `container:` that
 * is a shipped Stock, a material the pack ships); the spawn sweep stands
 * the floor at target from the REAL rows; a `purchases` NPC is dealt the
 * house card at hire (idempotent); and one `consigns` beat carries the
 * floor stock to the cash-and-carry and lists it AS the outfit — a buyer
 * at the counter then splits to the outfit's operating account.
 *
 * The brain drives the literal verbs through `forceCommand` (the giver's own method since the OO sweep);
 * here that seam is a dispatcher onto the REAL controllers (`wallet use
 * house` → WalletUseController, `shelf consign … --ask` → ShelfConsignController, `get`
 * → the containment move the verb performs), the `HouseAccount` harness
 * shape — the parser/binder is not in the loop (controller tests skip the
 * binder); the live drive is where the typed line is proven.
 */

import '@saxonberg/server/test-bootstrap';
import { withHands, handsSpecies, wornGarment } from '@saxonberg/server/mud/lib/slot/__tests__/carrying-fixture';
import { Placements } from '@saxonberg/server/mud/lib/spatial/Placement';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NavigationApi } from '@saxonberg/server/mud/api/navigation';
import { readdirSync, readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import YAML from 'yaml';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest, withRootContext, asSystem } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installBankingHarness, teardownBankingHarness } from '@saxonberg/server/mud/lib/banking/__tests__/banking-test-harness';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ModuleApi } from '@saxonberg/server/mud/api/module';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ShadowApi } from '@saxonberg/server/mud/api/shadow';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { ZoneApi } from '@saxonberg/server/mud/api/zone';
import { ResidencyApi } from '@saxonberg/server/mud/api/residency';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { CommandApi, type CommandContext } from '@saxonberg/server/mud/api/command';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { ChattelApi } from '@saxonberg/server/mud/api/chattel';
import { BankingApi, Currency } from '@saxonberg/server/mud/api/banking';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { Template } from '@saxonberg/server/mud/lib/stuff/Template';
import { Document } from '@saxonberg/server/mud/lib/persistence/Document';
import Metal from '@saxonberg/server/mud/lib/material/Metal';

let fillSeq = 0;

/**
 * Fill a bottle the way a REAL clone arrives filled — the row's
 * `interiorMaterial` + `interiorAmount` go through the hydrator, so a
 * spawned floor bottle holds its product.
 *
 * ⚠ Load-bearing, not decoration: the census counts PRODUCT, and an
 * empty vessel reports `vessel:<keyword>` however its row is authored
 * (`Bottle.getCensusKey`). A mock that hands back an empty bottle is a
 * mock of something that never happens, and it hid exactly the bug the
 * derive was added to catch — a floor that reads at target while bare.
 */
function fillLikeAClone(bottle: { setBulkMaterial: (a: string, m: never) => void; setBulkAmount: (a: string, q: Quantity<'L'>) => void; setInteriorCapacity: (q: Quantity<'L'>) => void; interiorBulk: boolean }, name: string, liters = 0.75): void {
  const material = makeStuffAtPath(() => {
    const m = new Metal();
    m.setName(name);
    m.setKeywords([name]);
    m.setTags(['liquid']);
    return m;
  }, `/stuff/idea/material/bulk/${name}-fill-${fillSeq++}`) as unknown as never;
  bottle.interiorBulk = true;
  bottle.setInteriorCapacity(Quantity.of(liters, 'L'));
  bottle.setBulkMaterial('interior', material);
  bottle.setBulkAmount('interior', Quantity.of(liters, 'L'));
}
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { ExitableMixin } from '@saxonberg/server/mud/lib/boundary/Exitable';
import { brain as consigns } from '@saxonberg/content-trade-shopkeeping/src/behavior/consigns';
import Extra from '@saxonberg/server/mud/platform/agent/Extra';
import type { BrainContext } from '@saxonberg/server/mud/lib/behavior/brain';
import { BrainMoves } from '@saxonberg/server/mud/lib/behavior/BrainMoves';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import StockBase from '@saxonberg/server/mud/lib/retail/Stock';

class Stock extends StockBase {}
import BankCounter from '@saxonberg/server/mud/platform/thing/BankCounter';
import PaymentCard from '@saxonberg/server/mud/platform/thing/PaymentCard';
import Coin from '@saxonberg/server/mud/platform/thing/Coin';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import ChattelRegistry from '@saxonberg/server/mud/platform/idea/registry/ChattelRegistry';
import BusinessEntity from '@saxonberg/server/mud/platform/idea/Business';
import WalletUseController from '@saxonberg/server/mud/platform/idea/cmd/banking/wallet/WalletUseController';
import ShelfConsignController from '@saxonberg/server/mud/platform/idea/cmd/retail/ShelfConsignController';
import BuyController from '@saxonberg/server/mud/platform/idea/cmd/retail/BuyController';
import SpiritBottle from '../thing/SpiritBottle';
import Still from '../thing/Still';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

/**
 * ⚠ **Stand in for the BINDER.** `consign`'s `thing` is a declared
 * `type: object` arg with `scope: [inventory]` — the binder resolves the
 * keyword against what you are carrying, and the controller just reads
 * it. A hand-built model skips the binder, so this harness has to do the
 * one thing the binder would have done.
 */
function bindHeld(giver: unknown, kw: string): { stuff: never; raw: string } {
  const held = (giver as { getContents?(): unknown[] }).getContents?.() ?? [];
  const found = held.find((i) => {
    const p = i as { hasKeyword?(k: string): boolean };
    return typeof p.hasKeyword === 'function' && p.hasKeyword(kw);
  });
  return { stuff: (found ?? null) as never, raw: kw };
}


const ROOT = '/trade/distilling';
const CONTENT = fileURLToPath(new URL('../../content/trade/distilling/', import.meta.url));

const BANK = '/stuff/test/distilling/bank-counter';
const COUNTER = '/stuff/test/distilling/counter';
const HOST_BIZ = '/stuff/test/distilling/host-business';
const OUTFIT = '/stuff/test/distilling/outfit';
const FLOOR_STOCK = '/stuff/test/distilling/floor-stock';
const CARD = '/stuff/thing/PaymentCard';
const FLOOR_ROOM = '/stuff/test/distilling/floor';
const COUNTER_ROOM = '/stuff/test/distilling/cash-and-carry';
/**
 * ⭐⭐ The transport pack's catalogue, stubbed BY SHAPE at its own path.
 *
 * Logistics D11: `consigns` walks now, and it plans the walk by asking
 * whatever answers at `/system/transport/idea/LaneCatalogue` for a
 * `planRoute`. The kernel brain must not import a pack, and this pack
 * must not depend on transport — so the seam is a duck-typed singleton
 * lookup, and this fixture stands in the place the real catalogue does.
 * If the shape ever drifts, the walk silently stops happening, which is
 * exactly what these two tests would then catch.
 */

/** A room with doors — the base `Place` is not `Exitable`, and the
 * shipped rooms this fixture stands for (`Locale`)
 * are. The floor needs one because the hand WALKS to the counter now. */
class TestRoom extends ExitableMixin(Place) {
  static _mixinName = 'TestRoom';
}

/*
 * ⭐⭐ **The stub catalogue is gone, and good riddance.** This fixture
 * carried a `TestLaneCatalogue extends Idea` with a two-parameter
 * `planRoute`, matched by the brain BY SHAPE — and its own comment
 * said what the hazard was: a drift in that signature would make the
 * hand's walk stop **silently**. The shape test existed because
 * routing lived in a pack and the mudlib does not import packs.
 *
 * Routing is the kernel's now, so the brain calls
 * `NavigationApi.routeBetween` and this fixture spies it: a TYPED seam
 * that drifts loudly, which is the fix for the hazard the stub
 * documented rather than solved.
 */

/**
 * A real NPC rung rather than a synthetic host — an `Extra` is the
 * thinnest thing that is one, and the brain's real mixin narrowing
 * (Mobile · Container · CommandGiver) holds on it without a fixture that
 * has to be kept in step with the brain.
 */
class TestHand extends Extra {
  static _mixinName = 'TestHand';
}

let seq = 0;

interface Row {
  file: string;
  path: string;
  class: string;
  extends?: string;
  data: Record<string, unknown>;
}

const CUISINE = fileURLToPath(new URL('../../../cuisine/content/goods/cuisine/', import.meta.url));
function rows(dir: string, from = CONTENT, root: string = ROOT): Row[] {
  const out: Row[] = [];
  // Recursive: a row sits in its family's folder (row-folders W4: spirit/, spirit-bottle/, kind/).
  for (const f of (readdirSync(join(from, dir), { recursive: true }) as string[]).sort()) {
    if (!f.endsWith('.yaml')) continue;
    const raw = YAML.parse(readFileSync(join(from, dir, f), 'utf8')) as {
      class: string;
      extends?: string;
      data: Record<string, unknown>;
    };
    out.push({ file: f, path: `${root}/${dir}/${f.replace(/\.yaml$/, '')}`, class: raw.class, extends: raw.extends, data: raw.data });
  }
  return out;
}

/**
 * ⭐ The three yards' PREMISES sit in the city since the economic
 * bootstrap (D6) — `/world/terminus/city/goods-yards/{crowsfoot,hollis,veshko}`
 * in the terminus pack: the floor, the Stock, the outfit, the hand (and
 * Volk, which is homed in Veshko's Stock). The trade keeps the mechanism
 * and the unbranded rail. A yard row is read from the terminus pack by
 * file; nothing here imports it.
 */
const PREMISES = '/world/terminus/city/goods-yards';
const TERMINUS = fileURLToPath(new URL('../../../test-fixtures/content/world/terminus/city/goods-yards/', import.meta.url));
const YARDS = ['crowsfoot', 'hollis', 'veshko'];
function yardRows(branch: 'thing' | 'agent' | 'idea'): Row[] {
  const out: Row[] = [];
  for (const yard of YARDS) {
    const dir = join(TERMINUS, yard, branch);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).sort()) {
      if (!f.endsWith('.yaml')) continue;
      const raw = YAML.parse(readFileSync(join(dir, f), 'utf8')) as { class: string; extends?: string; data: Record<string, unknown> };
      out.push({ file: `${yard}/${branch}/${f}`, path: `${PREMISES}/${yard}/${branch}/${f.replace(/\.yaml$/, '')}`, class: raw.class, extends: raw.extends, data: raw.data });
    }
  }
  return out;
}
/** The trade's floor rows plus the yards' (Volk lives in Veshko's yard). */
const productRows = (): Row[] => [...rows('thing'), ...rows('thing/drink/spirit-bottle', CUISINE, '/goods/cuisine'), ...yardRows('thing')];
// A `vessel:` census key is the VESSEL faucet (empty glass at target —
// an empty is never product); the floor-product assertions skip it.
// ⭐ A bottle names its class through the `spirit-bottle` kind it extends
// (thing-rows W9); the kind itself is no bottle (no census key).
const floorRows = (): Row[] =>
  productRows().filter(
    (r) =>
      (r.class === `${ROOT}/thing/SpiritBottle` || r.extends === `${ROOT}/thing/kind/spirit-bottle`) &&
      typeof r.data?.censusKey === 'string' &&
      !String(r.data.censusKey).startsWith('vessel:'),
  );

function asPrincipal<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, 'distilling.test', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

function ctx(giver: Stuff, loc: Stuff, source: Stuff | null, text: string): CommandContext {
  const verb = text.split(' ')[0] ?? text;
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: loc as never,
    commandSource: (source ?? undefined) as never,
    commandText: text,
    executionId: 't',
    commandId: 't',
    verb,
    command: CommandDefinition.fromYaml(`verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`, '<test>'),
  });
}

function rejections(c: CommandContext): string[] {
  return c
    .getNotes()
    .filter((n) => n.kind === 'controller-rejected')
    .map((n) => (n as { reason: string }).reason);
}

describe('trade-distilling — the classes', () => {
  beforeEach(() => installV1QuantityMarshallers());

  it('SpiritBottle is a Bottle with the spirits preset; Still is a furnace that is also a tool', () => {
    const b = makeStuff(() => new SpiritBottle());
    stampTemplatePathForTest(b, `/obj/test/spirit-${seq++}`);
    expect(MixinApi.isChattel(b)).toBe(true);
    expect(MixinApi.isCirculating(b)).toBe(true);
    expect(MixinApi.isSealable(b)).toBe(true);
    expect(b.getClosure()).toBe('sealed');
    expect(b.getInteriorCapacity()?.value).toBe(0.75);
    expect(b.getKeywords()).toEqual(expect.arrayContaining(['bottle', 'spirit']));

    const s = makeStuff(() => new Still());
    stampTemplatePathForTest(s, `/obj/test/still-${seq++}`);
    expect(MixinApi.isTool(s)).toBe(true);
    expect(MixinApi.isThermal(s)).toBe(true);
    expect(s.getCapabilities()).toEqual(expect.arrayContaining(['still']));
    // ⭐⭐ The whiskey build made the pot real. A still was a furnace and a
    // tool and held nothing, which is why the three recipes naming it had
    // never run: `pour <vat> into still` failed closed at the binder with
    // "You can't pour anything into the still."
    expect(MixinApi.isBulkable(s)).toBe(true);
    expect(s.hasInteriorBulk(), 'a still with no pot is not a still').toBe(
      true,
    );
    // Crafted so the charge's grade and the charging hand ride through the
    // transfer seam and out again on the draw (the Vat's reason).
    expect(MixinApi.isCrafted(s)).toBe(true);
    // And Fractionating, which is the whole build: the interior is not one
    // liquid and gives up fractions in order as it is drawn.
    expect(MixinApi.isFractionating(s)).toBe(true);
    expect(MixinApi.isBurner(s), 'still a furnace').toBe(true);
  });

  it('the classes are stamped with their /trade/distilling module ids (the loader reaches the pack src/)', () => {
    expect(ModuleApi.lookup(SpiritBottle)).toBe(`${ROOT}/thing/SpiritBottle`);
    expect(ModuleApi.lookup(Still)).toBe(`${ROOT}/thing/Still`);
    expect(StuffApi.resolveClassFile(`${ROOT}/thing/SpiritBottle`).origin).toMatchObject({ root: ROOT });
  });
});

describe('trade-distilling — the floor rows', () => {
  it('every floor bottle is a LINE on a shipped Stock, over a shipped material', () => {
    // ⭐ The producer names its lines (the scan sweep's review): a
    // floor bottle is on some yard Stock's `stockLines`, and the bottle
    // says nothing about where it is made.
    const lined = new Set(
      productRows()
        .filter((r) => r.class === '/trade/shopkeeping/thing/Stock')
        .flatMap((r) => ((r.data.stockLines ?? []) as Array<{ itemTemplatePath: string }>))
        .map((l) => l.itemTemplatePath),
    );
    const materials = new Set(rows('idea/material').map((r) => r.path));
    const floor = floorRows();
    // ⭐ The roster, by producer: Veshko makes the six unbranded rail
    // pours AND Volk (same still, same liquid, one carries a mark);
    // Hollis puts its own mark on Veshko's whiskey and rum and distills
    // nothing; Crowsfoot is the small house — its gin plus the four
    // botanical specialties the menu cannot do without.
    expect(floor.length).toBe(7 + 2 + 5);
    for (const r of floor) {
      expect(typeof r.data.censusKey, r.file).toBe('string');
      expect(r.data.container, `${r.file} names no home`).toBeUndefined();
      expect(lined.has(r.path), `${r.file} is a stock line`).toBe(true);
      expect(materials.has(r.data.interiorMaterial as string), `${r.file} material`).toBe(true);
    }
    // (The counter itself moved to the `distribution` pack —
    // fermentation D10; its brokerage shape is asserted there-adjacent
    // in the kernel's restocks/annex suites.)
  });

  it('every hand names the COUNTER as its host shelf and its own stock (the annex names the host)', () => {
    // ⭐ Consigning is each outfit's hand SEAT's work (agent-taxonomy W5).
    for (const hand of yardRows('idea').filter((r) => r.file.endsWith('/outfit.yaml'))) {
      const seat = (hand.data.positions as Array<{ key: string; duties?: unknown[] }>).find((p) => p.key === 'hand')!;
      const spec = (seat.duties as Array<{ brain: string; config: Record<string, unknown> }>).find(
        (b) => b.brain === '/trade/shopkeeping/behavior/consigns',
      );
      expect(spec, hand.file).toBeDefined();
      expect(spec!.config.shelf).toBe('/world/terminus/city/counting-houses/distributor/thing/counter');
      expect(String(spec!.config.stock)).toMatch(new RegExp(`^${PREMISES}/(crowsfoot|hollis|veshko)/thing/stock$`));
      // Every floor row homed in this hand's stock has an ask.
      const asks = spec!.config.ask as Record<string, number>;
      for (const r of floorRows().filter((r) => r.data.container === spec!.config.stock)) {
        expect(asks[r.data.censusKey as string], `${hand.file} asks ${r.file}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('trade-distilling — the sweep stands the floor at target from the shipped rows', () => {
  let stock: Stock;
  beforeEach(() => {
    installV1QuantityMarshallers();
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    const settings: Record<string, string> = {
      [AppSettingKeys.residencySpawnMode]: 'enforce',
      [AppSettingKeys.residencySpawnPerRegionCap]: '256',
    };
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) => settings[key] ?? '');
    // The floor outfit's Stock — a Vessel, not a room: the rows' home.
    stock = makeStuff(() => {
      const st = new Stock();
      st.stockLines = [];
      return st;
    });
    stampTemplatePathForTest(stock, `${ROOT}/thing/floor-stock`);
    vi.spyOn(ZoneApi, 'resolveZoneForPath').mockResolvedValue({
      getTemplatePath: () => `${ROOT}/place/floor`,
      lookupField: async () => undefined,
    } as never);
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(SpiritBottle);
    // The shipped rows, targets scaled to 2 each: the arithmetic of the
    // loop is `SpawnBatch`'s; here the point is that THESE rows draw. (A
    // containment move is O(room contents) in the kernel today, so the
    // authored 12-per-key floor would cost this suite ~30 s.)
    const floor = floorRows()
      .filter((r) => r.data.container === `${ROOT}/thing/floor-stock`)
      .map((r) => ({ ...r, data: { ...r.data, regionTarget: 2 } as Record<string, unknown> }));
    vi.spyOn(Template, 'findWhereDataHas').mockResolvedValue(
      floor.map((r) => ({
        path: r.path,
        class: r.class,
        data: r.data,
        isAbstract: () => false,
      })) as never,
    );
    vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
      const row = floor.find((r) => r.path === path)!;
      const b = makeStuff(() => new SpiritBottle());
      stampTemplatePathForTest(b, path);
      b.setCensusKey(row.data.censusKey as string);
      b.regionTarget = row.data.regionTarget as number;
      // A real clone arrives FILLED (the row authors interiorMaterial +
      // interiorAmount); an empty one is not product and would not count.
      fillLikeAClone(b as never, String(row.data.primaryKeyword ?? 'spirit'));
      ContainmentApi.move(b as never, stock as never);
      return b as unknown as Stuff;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('one sweep places regionTarget of every generic; the next places nothing', async () => {
    const floor = floorRows().filter((r) => r.data.container === `${ROOT}/thing/floor-stock`);
    const want = floor.length * 2;
    const first = await ResidencyApi.spawnNow();
    expect(first.placed).toBe(want);
    expect(stock.getContents().length).toBe(want);
    const second = await ResidencyApi.spawnNow();
    expect(second.placed).toBe(0);
  });
});

describe('trade-distilling — the outfit consigns as itself, and the house card at hire', () => {
  let floorRoom: TestRoom;
  let counterRoom: TestRoom;
  let counter: Stock;
  let floorStock: Stock;
  let outfit: BusinessEntity;
  let outfitAccount: string;
  let hostAccount: string;

  function bottle(key: string, kw: string): SpiritBottle {
    const b = makeStuffAtPath(() => new SpiritBottle(), `${ROOT}/thing/${kw}`);
    b.setKeywords([kw, 'bottle', 'spirit']);
    b.setPrimaryKeyword(kw);
    b.setCensusKey(key);
    fillLikeAClone(b as never, kw);
    return b;
  }

  beforeEach(async () => {
    installBankingHarness();
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(
      () => undefined,
      async () => undefined,
    );
    // ⚠ The stub must let the ENGINE's own rows through. Every exit is
    // a clone of a kind row now, so a blanket "any path is a coin" made
    // `applyExits` bind a coin as if it were an exit —
    // `exit.bind is not a function`, from a stub that had simply never
    // been asked for anything but money.
    const realClone = StuffApi.clone.bind(StuffApi);
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      if (path.startsWith('/platform/idea/exits/') || path.startsWith('/platform/thing/Boundary')) {
        return realClone(path);
      }
      if (path === CARD) return makeStuffAtPath(() => new PaymentCard(), path);
      // `issueCash` mints coin for the buyer's float.
      const c = makeStuffAtPath(() => {
        const coin = new Coin();
        coin._stampForTesting({ currency: 'zorkmid' });
        return coin;
      }, path);
      c.setMass(Quantity.of(0.008, 'kg'));
      return c;
    }) as unknown as typeof StuffApi.clone);
    const reg = makeStuffAtPath(() => new ChattelRegistry(), '/platform/idea/registry/ChattelRegistry');
    await reg.onCreate();
    makeStuffAtPath(() => {
      const b = new BankCounter();
      b.setCorpoKey('goodkin');
      return b;
    }, BANK);

    floorRoom = makeStuffAtPath(() => new TestRoom(), FLOOR_ROOM);
    counterRoom = makeStuffAtPath(() => new TestRoom(), COUNTER_ROOM);
    // ⭐ The DOOR. Every producer floor got one in the logistics build,
    // and it is why the hand can walk instead of teleporting: an
    // exitless island has no honest answer but magic.
    await floorRoom.applyExits({
      out: { destination: COUNTER_ROOM, media: ['ground'], edgeMinutes: 4 },
    });
    await counterRoom.applyExits({
      back: { destination: FLOOR_ROOM, media: ['ground'], edgeMinutes: 4 },
    });
    // The two-room plan this fixture needs, and nothing else. ⚠ Typed:
    // a change to `routeBetween`'s shape fails to compile here instead
    // of quietly answering `undefined` and stranding the hand.
    vi.spyOn(NavigationApi, 'routeBetween').mockImplementation(
      async (from: string, to: string) => {
        const known = [FLOOR_ROOM, COUNTER_ROOM];
        if (!known.includes(from) || !known.includes(to) || from === to) {
          return { ok: false, reason: 'no-way', expanded: 2 };
        }
        return {
          ok: true,
          expanded: 2,
          plans: [
            {
              source: 'world',
              profile: { mode: 'walk', medium: 'ground' },
              nodes: [from, to],
              legs: [
                {
                  from,
                  to,
                  dir: from === FLOOR_ROOM ? 'out' : 'back',
                  minutes: 4,
                  conditional: false,
                },
              ],
              cost: { minutes: 4, legs: 1, conditional: 0, unmeasured: 0 },
              assumptions: [],
              leastCertain: -1,
            },
          ],
        };
      },
    );
    counter = makeStuffAtPath(() => {
      const s = new Stock();
      s.stockLines = [];
      s.attendDurationMs = 0;
      s.staffingPolicy = 'self-service';
      s.serverPositionKeys = [];
      s.setKeywords(['counter']);
      return s;
    }, COUNTER);
    ContainmentApi.move(counter as never, counterRoom as never);
    floorStock = makeStuffAtPath(() => {
      const s = new Stock();
      s.stockLines = [];
      s.setKeywords(['stock']);
      return s;
    }, FLOOR_STOCK);
    ContainmentApi.move(floorStock as never, floorRoom as never);

    const host = makeStuffAtPath(() => new BusinessEntity(), HOST_BIZ);
    host.proprietorPath = '';
    host.positions = [{ key: 'clerk', label: 'clerking', wageRate: 5 }];
    host.operatingLocations = [COUNTER, COUNTER_ROOM];
    host.banksAt = BankingApi.defaultCustodianBank();
    hostAccount = await EmploymentApi.operatingAccountOf(host);

    outfit = makeStuffAtPath(() => new BusinessEntity(), OUTFIT);
    outfit.proprietorPath = '';
    outfit.positions = [{ key: 'hand', label: 'running the floor', wageRate: 3, purchases: true }];
    outfit.operatingLocations = [FLOOR_ROOM, FLOOR_STOCK];
    outfit.banksAt = BankingApi.defaultCustodianBank();
    outfitAccount = await EmploymentApi.operatingAccountOf(outfit);
  });
  afterEach(() => {
    teardownBankingHarness();
    vi.restoreAllMocks();
  });

  async function makeHand(): Promise<TestHand> {
    const hand = makeStuffAtPath(() => new TestHand(), `/stuff/test/distilling/hand-${seq++}`);
    // Two hands and an apron pocket (size and carrying W8): the house card
    // dealt at hire goes into the pocket, and the hands carry the stock.
    const { species, plan } = handsSpecies();
    hand.setSpecies(species);
    await wornGarment(hand as never, plan, 'apron', 'torso', [
      { member: Placements.IN, name: 'pocket', mouth: { width: 0.2, height: 0.2 }, volumeM3: 0.01 },
    ]);
    ContainmentApi.move(hand as never, floorRoom as never);
    return hand;
  }

  /** The literal verbs, dispatched onto the real controllers as the hand. */
  function installDispatcher(hand: TestHand): string[] {
    const lines: string[] = [];
    // Dispatch is `hand.forceCommand(text)` since the OO sweep, so the
    // hand is the interception seam.
    // ⭐ A brain's own steps (`go`) are `executeCommand` since B107 — the
    // same seam, so both are intercepted alike.
    const viaHand = (impl: (text: string) => Promise<void>): void => {
      for (const m of ['forceCommand', 'executeCommand'] as const) {
        vi.spyOn(hand as unknown as Record<typeof m, (text: string) => Promise<void>>, m).mockImplementation(impl);
      }
    };
    viaHand(async (text: string) => {
      const giver = hand;
      // A teleport auto-senses on arrival (Mobile's own forced `sense`) —
      // not the brain's line; dropped from the record.
      if (text === 'sense') return;
      lines.push(text);
      const here = (giver as unknown as TestHand).getContainer() as Place;
      const [noun, ...words] = text.split(' ');
      // ⭐ A noun's subcommand (`shelf consign`, `house draw` — controllers-are-io
      // W7) dispatches here like the flat verb it replaced.
      const [verb, ...rest] = noun === 'shelf' || noun === 'house' ? words : [noun, ...words];
      if (verb === 'get') {
        // `get 1 <kw>` — the quantity form the beat uses so a lift takes
        // ONE of a keyword rather than every match on the floor (see
        // `trade-shopkeeping/src/behavior/consigns.ts`). The real verb takes a leading
        // count; the stub has to as well, or the lift silently matches
        // nothing and the beat stops at the first good.
        const rst = /^\d+$/.test(rest[0] ?? '') ? rest.slice(1) : rest;
        const kw = rst[0]!;
        const stock = here.getContents().find((c): c is Stock => c instanceof Stock);
        const item = stock?.getContents().find((c) => MixinApi.isPerceptible(c) && c.hasKeyword(kw));
        if (item) ContainmentApi.move(item as never, giver as never);
        return;
      }
      if (verb === 'go') {
        // ⭐ The walk. `go <dir>` off the room's own exits — the hand
        // travels on its feet through the door the floor now has.
        const exit = (here as unknown as TestRoom).getExits().get(rest[0]!);
        const dest = exit
          ? StuffApi.findByTemplatePath(exit.getDestinationTemplatePath() ?? '')
          : null;
        if (dest && MixinApi.isContainer(dest)) {
          ContainmentApi.move(giver as never, dest as never);
        }
        return;
      }
      if (verb === 'wallet') {
        const c = ctx(giver, here, null, text);
        await asPrincipal(giver, () =>
          TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new WalletUseController()).execute({ subcommand: 'use', corpo: 'house' } as never, c)),
        );
        expect(rejections(c)).toEqual([]);
        return;
      }
      if (verb === 'consign') {
        const thing = rest[0]!;
        const ask = rest[rest.indexOf('--ask') + 1]!;
        const c = ctx(giver, here, counter, text);
        await asPrincipal(giver, () => TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new ShelfConsignController()).execute(
          // ⚠ Skips the BINDER: the shelf is a declared arg in `consign.yaml`.
          { thing: bindHeld(giver, thing), ask, shelf: { stuff: counter as never, raw: 'shelf' } },
          c,
        )));
        expect(rejections(c)).toEqual([]);
        return;
      }
      throw new Error(`unexpected verb ${text}`);
    });
    void hand;
    return lines;
  }

  it('hire into a purchases position deals the house card, once', async () => {
    const hand = await makeHand();
    await outfit.appoint(hand, 'hand');
    const cards = () => hand.getCarriedContents().filter((c) => MixinApi.isCredentialWallet(c));
    expect(cards().length).toBe(1);
    const pay = (cards()[0] as unknown as PaymentCard).getCredential('payment');
    expect(pay?.hasAccount(outfitAccount)).toBe(true);
    expect(pay?.getActiveAccount()).toBe(outfitAccount);
    // Idempotent: a second hire (or the roster re-materializing) deals nothing.
    await outfit.appoint(hand, 'hand');
    expect(cards().length).toBe(1);
  });

  it('a hand that has lost its card (it persists with the hand; this is the one-off) is dealt one on the next roster tick', async () => {
    const hand = await makeHand();
    await outfit.appoint(hand, 'hand');
    const cards = () => hand.getCarriedContents().filter((c) => MixinApi.isCredentialWallet(c));
    expect(cards().length).toBe(1);
    // The card left the hand somehow (a theft, a drop) — the roster deals another.
    ContainmentApi.move(cards()[0] as never, floorRoom as never);
    expect(cards().length).toBe(0);
    outfit.rosterSlots = [
      { positionKey: 'hand', assignee: hand.getTemplatePath()!, schedule: [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [0, 24] }] },
    ] as never;
    EmploymentApi.tickRoster();
    await new Promise((r) => setTimeout(r, 50));
    expect(cards().length).toBe(1);
  });

  it('a lift that declines (too heavy) stops the beat — the rest of the floor waits for the next one', async () => {
    const hand = await makeHand();
    await outfit.appoint(hand, 'hand');
    const gin = bottle('spirit:gin', 'gin');
    const vodka = bottle('spirit:vodka', 'vodka');
    ContainmentApi.move(gin as never, floorStock as never);
    ContainmentApi.move(vodka as never, floorStock as never);
    const lines: string[] = [];
    // `get gin` declines (too-heavy-to-lift): the bottle stays on the floor.
    // ⭐ A brain's own steps (`go`) are `executeCommand` since B107 — the
    // same seam, so both are intercepted alike.
    const viaHand = (impl: (text: string) => Promise<void>): void => {
      for (const m of ['forceCommand', 'executeCommand'] as const) {
        vi.spyOn(hand as unknown as Record<typeof m, (text: string) => Promise<void>>, m).mockImplementation(impl);
      }
    };
    viaHand(async (text: string) => {
      if (text === 'sense') return;
      lines.push(text);
      if (text === 'get vodka') ContainmentApi.move(vodka as never, hand as never);
    });
    const brainCtx = {
      host: hand,
      config: { stock: FLOOR_STOCK, shelf: COUNTER, defaultAsk: 10, batch: 6 },
      state: {},
      trigger: { source: 'cadence', raw: 'cadence:90s' },
      say: () => undefined,
      emote: async () => undefined,
      ...new BrainMoves(hand as never, { stock: FLOOR_STOCK, shelf: COUNTER }).members(),
      emoteFree: () => undefined,
    } as unknown as BrainContext;
    await consigns.act(brainCtx);
    const gets = lines.filter((l) => l.startsWith('get '));
    expect(gets.length).toBe(1); // stopped at the first decline, whichever bottle came first
    expect(gin.getContainer()).toBe(floorStock);
    if (gets[0] === 'get vodka') expect(lines).toContain('shelf consign vodka --ask 10');
  });

  it('the hand consigns only up to its outfit\'s headroom under the listing cap — never at an over-cap decline', async () => {
    const settings: Record<string, string> = { 'retail.consignment.listingCap': '1' };
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) => settings[key] ?? '');
    const hand = await makeHand();
    await outfit.appoint(hand, 'hand');
    const gin = bottle('spirit:gin', 'gin');
    const vodka = bottle('spirit:vodka', 'vodka');
    ContainmentApi.move(gin as never, floorStock as never);
    ContainmentApi.move(vodka as never, floorStock as never);
    const lines = installDispatcher(hand);
    const brainCtx = {
      host: hand,
      config: { stock: FLOOR_STOCK, shelf: COUNTER, defaultAsk: 10, batch: 6 },
      state: {},
      trigger: { source: 'cadence', raw: 'cadence:90s' },
      say: () => undefined,
      emote: async () => undefined,
      ...new BrainMoves(hand as never, { stock: FLOOR_STOCK, shelf: COUNTER }).members(),
      emoteFree: () => undefined,
    } as unknown as BrainContext;
    await consigns.act(brainCtx);
    // One lifted, one listed; the second bottle never left the floor.
    expect(lines).toEqual([
      'get 1 gin',
      'go out',
      'wallet use house',
      'shelf consign gin --ask 10',
      'go back',
    ]);
    expect(hand.getContainer()).toBe(floorRoom);
    expect(vodka.getContainer()).toBe(floorStock);
    expect(counter.activeListingCount(OUTFIT)).toBe(1);
    // The cap is full: the next beat lifts nothing and issues no verb.
    lines.length = 0;
    await consigns.act(brainCtx);
    expect(lines).toEqual([]);
    expect(vodka.getContainer()).toBe(floorStock);
  });

  it('one beat: the floor stock is carried to the counter and listed AS the outfit; a buy splits to its account', async () => {
    const hand = await makeHand();
    await outfit.appoint(hand, 'hand');
    const gin = bottle('spirit:gin', 'gin');
    const vodka = bottle('spirit:vodka', 'vodka');
    ContainmentApi.move(gin as never, floorStock as never);
    ContainmentApi.move(vodka as never, floorStock as never);
    const lines = installDispatcher(hand);

    const brainCtx = {
      host: hand,
      config: { stock: FLOOR_STOCK, shelf: COUNTER, ask: { 'spirit:gin': 14 }, defaultAsk: 10, batch: 6 },
      state: {},
      trigger: { source: 'cadence', raw: 'cadence:90s' },
      say: () => undefined,
      emote: async () => undefined,
      ...new BrainMoves(hand as never, { stock: FLOOR_STOCK, shelf: COUNTER }).members(),
      emoteFree: () => undefined,
    } as unknown as BrainContext;
    await consigns.act(brainCtx);

    // ⭐⭐ The verbs, in order: two gets on the floor, the WALK to the
    // counter, the wallet once, two consigns at the asks, and the walk
    // HOME. Logistics D11 — there is no `teleport` in this brain at all,
    // and every line here is one a player could type.
    expect(lines).toEqual([
      'get 1 gin',
      'get 1 vodka',
      'go out',
      'wallet use house',
      'shelf consign gin --ask 14',
      'shelf consign vodka --ask 10',
      'go back',
    ]);
    expect(hand.getContainer()).toBe(floorRoom);
    // Custody moved to the counter; the listing names the OUTFIT as consignor;
    // the good is stamped to the outfit (an organization, never the hand).
    expect(gin.getContainer()).toBe(counter);
    expect(counter.listingFor(gin.getChattelId())?.consignorKey).toBe(OUTFIT);
    expect(counter.listingFor(vodka.getChattelId())?.askMinor).toBe(1000); // typed 10, held in minor
    expect(await gin.chattelOwner()).toEqual({ kind: 'organization', templatePath: OUTFIT });
    // The hand went home.
    expect(hand.getContainer()).toBe(floorRoom);
    // A second beat with the floor empty does nothing.
    lines.length = 0;
    await consigns.act(brainCtx);
    expect(lines).toEqual([]);

    // A funded buyer at the counter: the ask splits to the outfit's account.
    const buyer = withHands(makeStuffAtPath(() => new TestHand(), '/platform/agent/Avatar/pat'));
    ContainmentApi.move(buyer as never, counterRoom as never);
    const card = makeStuff(() => new PaymentCard());
    ContainmentApi.move(card as never, buyer as never);
    await asPrincipal(buyer, () => BankingApi.openAccount('goodkin', 'goodkin', BankingApi.compactCurrency()));
    const bank = StuffApi.findByTemplatePath<BankCounter>(BANK)!;
    const cash = await asPrincipal(buyer, () => BankingApi.issueCash(buyer as never, BankingApi.money(50)));
    await asPrincipal(buyer, () => bank.deposit(cash as never));

    const before = asSystem(() => BankingApi.balanceOf(outfitAccount)).minor;
    const c = ctx(buyer, counterRoom, counter, 'buy gin');
    await asPrincipal(buyer, () => TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new BuyController()).execute(
      // ⚠ Skips the BINDER: the counter is a declared arg in `buy.yaml`.
      { thing: 'gin', counter: { stuff: counter as never, raw: 'counter' } },
      c,
    )));
    expect(rejections(c)).toEqual([]);
    expect(gin.getContainer()).toBe(buyer);
    expect(await gin.chattelOwner()).toEqual({ kind: 'player', templatePath: '/platform/agent/Avatar/pat' });
    // In minor (D14): a 14-zorkmid ask, the commission exact at 2.10.
    const commission = Math.round(1400 * 0.15);
    expect(asSystem(() => BankingApi.balanceOf(outfitAccount)).minor - before).toBe(1400 - commission);
    expect(asSystem(() => BankingApi.balanceOf(hostAccount)).minor).toBeGreaterThan(0);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });
});
