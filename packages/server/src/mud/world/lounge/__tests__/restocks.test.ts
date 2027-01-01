/**
 * The keeper's back loop — libations D7 decision (h), **rewritten by
 * logistics D11**. Proves the `restocks` brain over the lounge's own
 * shape: a short rail against a par sheet, a funded house account, a
 * works board and a receiving bench.
 *
 * ⭐⭐ She does not shop any more. A beat now (1) reads the sheet, (2)
 * `wallet use house`, (3) `job post`s a goods order per short line
 * — funded by the house, escrowed at post, collected FROM the
 * supplier's counter and delivered TO the bench, with the house's one
 * courier run beside it for the carriage (front-page D83) — and (4) empties the
 * bench onto the rail. Somebody else carries the goods; that is the
 * whole of the logistics build's forcing function.
 *
 * The brain drives literal verbs through `forceCommand` (the giver's own
 * method since the OO sweep); here that seam is a dispatcher onto the
 * REAL `wallet` and `job` controllers over the real ContractApi/
 * BankingApi, with the physical verbs (`get` / `put` / `wash`) as their
 * containment effect. `shiftStateOf` is stubbed on-shift the way the
 * offstage suite does.
 *
 * ⚠⚠ Three defects this file found the moment the post path got its
 * first test, none of which a one-beat drive could see:
 *
 *   1. the exemplar scan read `getCategory()` — a bottle's VESSEL KIND —
 *      so no bulk par line ever matched and the flagship gin line
 *      ordered nothing, silently;
 *   2. every bottle on the rail is chattel-marked (the bar bought it), so
 *      the gig bound to THAT bottle: "deliver the bottle you are pointing
 *      at", which is nobody's work. Hence `job post --kind`;
 *   3. a bounty has no expiry and the line stays short until it is
 *      carried, so the keeper re-posted and re-escrowed every beat until
 *      the house was broke. Hence the pending-kinds guard.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { brain as restocks } from '../../../lib/behavior/restocks';
import type { BrainContext } from '../../../lib/behavior/brain';
import JobPostController from '../../../platform/idea/cmd/work/JobPostController';
import JobBoard from '../../../platform/thing/JobBoard';
import ShelfConsignController from '../../../platform/idea/cmd/retail/ShelfConsignController';
import WalletUseController from '../../../platform/idea/cmd/banking/wallet/WalletUseController';
import StockBase from "../../../lib/retail/Stock";
import Package from '../../../platform/thing/Package';
import CraftVessel from '../../../platform/thing/CraftVessel';
import Coin from '../../../platform/thing/Coin';
import BankCounter from '../../../platform/thing/BankCounter';
import PaymentCard from '../../../platform/thing/PaymentCard';
import ChattelRegistry from '../../../platform/idea/registry/ChattelRegistry';
import BusinessEntity from '../../../platform/idea/Business';
import Material from '../../../lib/material/Material';
import { EmploymentApi } from '../../../api/employment';
import { Currency, BankingApi } from '../../../api/banking';
import { ContractApi } from '../../../api/contract';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { NavigationApi } from '../../../api/navigation';
import { MixinApi } from '../../../api/mixin';
import { ExecutionContextApi } from '../../../api/execution-context';
import { CommandApi, type CommandContext } from '../../../api/command';
import { Quantity } from '../../../lib/quantity';
import { Document } from '../../../lib/persistence/Document';
import { CommandDefinition } from '../../../lib/command/CommandDefinition';
import { CommandGiverMixin } from '../../../lib/command/CommandGiver';
import { EmployedMixin } from '../../../lib/employment/Employed';
import { SensorMixin } from '../../../lib/message/Sensor';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { SealableMixin } from '../../../lib/spatial/Sealable';
import IceBlock from '../../../platform/thing/IceBlock';
import Good from '../../../lib/stuff/Good';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { MobileMixin } from '../../../lib/spatial/Mobile';
import { NamedMixin } from '../../../lib/description/Named';
import { Idea } from '../../../lib/stuff/Idea';
import Place from '../../../lib/stuff/Place';
import type { Stuff } from '../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { EmploymentLogic } from '../../../platform/idea/api/EmploymentLogic';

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

import {
  installBankingHarness,
  teardownBankingHarness,
} from '../../../lib/banking/__tests__/banking-test-harness';
import { TestHarnessApi } from '../../../api/test-harness';
// The counter mechanism is kernel substrate; the instanceable twin is
// the shopkeeping pack's, which the kernel may not import. A local
// fixture over the base is the whole of what these tests need.
class Stock extends StockBase {}

const BANK = '/stuff/test/lounge/bank-counter';
const BAR = '/world/lounge/place/bar';
const BAR_BIZ = '/world/lounge/idea/business';
const SHELF = '/trade/hospitality/thing/back-bar';
const RACK = '/trade/hospitality/thing/glass-rack';
// ⭐ The ROOM is the locality's and the MECHANISM is distribution's —
// fermentation's D10 decoupling kept whole, with the showroom where its
// door is (a roller door on the Counting-Houses avenue).
const CASH_AND_CARRY = '/world/terminus/city/counting-houses/cash-and-carry';
const COUNTER = '/world/terminus/city/counting-houses/distributor/thing/counter';
const DISTRIBUTION = '/world/terminus/city/counting-houses/distributor/idea/business';
const OUTFIT = '/world/terminus/city/goods-yards/veshko/idea/outfit';
const FLOOR = '/world/terminus/city/goods-yards/veshko/place/distillery';
const GIN = '/trade/distilling/idea/material/spirit/gin';
const CARD = '/platform/thing/issued/PaymentCard';
// The two logistics fixtures the D11 keeper works off, at the paths the
// shipped lounge row names.
const BOARD = '/trade/haulage/thing/works-board';
const BENCH = '/trade/haulage/thing/receiving-bench';
const ICEBOX = '/world/lounge/thing/_test-icebox';
const REWARD = 30;
/** The kind the distributor's counter sells, and its posted price. */
const GIN_BOTTLE = '/goods/cuisine/thing/drink/spirit-bottle/gin';
const GIN_PRICE = 10;
/** One bottle's order: the goods alone — the carriage is the house's courier run's (front-page D83). */
const ORDER = GIN_PRICE;

class Hand extends EmployedMixin(
  MobileMixin(SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))))),
) {
  static _mixinName = 'RestockHand';
}

let seq = 0;

function asPrincipal<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, 'restocks.test', () => {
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

function business(path: string, positions: BusinessEntity['positions'], locations: string[]): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), path);
  b.proprietorPath = '';
  b.positions = positions;
  b.operatingLocations = locations;
  b.banksAt = BankingApi.defaultCustodianBank();
  return b;
}

function stock(path: string, kw: string): Stock {
  return makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [];
    s.attendDurationMs = 0;
    s.staffingPolicy = 'self-service';
    s.serverPositionKeys = [];
    s.setKeywords([kw]);
    return s;
  }, path);
}

/**
 * A synthetic open container — the back-bar shelf and the glass rack.
 * The brain puts things on/in them and the gather walk descends them
 * because they are open `Container`s, not because of any class the
 * kernel knows: hospitality's `GlassRack` ships in its own pack.
 */
class TestRack extends ContainerMixin(Good) {}
/** A shut cold box (the cookhouse icebox's shape: Sealable over a container). */
class TestIcebox extends SealableMixin(ContainerMixin(Good)) {}

describe("the keeper's back loop — Tolla orders Dave's Bar's rail in, and receives it", () => {
  let bar: Place;
  let floor: Place;
  let cashAndCarry: Place;
  let counter: Stock;
  let floorStock: Stock;
  let shelf: TestRack;
  let rack: TestRack;
  let board: JobBoard;
  let bench: TestRack;
  let barBiz: BusinessEntity;
  let outfit: BusinessEntity;
  let gin: Material;
  let barAccount: string;
  let outfitAccount: string;
  let tolla: Hand;

  function ginBottle(path = GIN_BOTTLE): Package {
    const b = makeStuffAtPath(() => new Package(), path);
    b.setKeywords(['gin', 'bottle', 'spirit']);
    b.setPrimaryKeyword('gin');
    b.setCensusKey('spirit:gin');
    b.setBulkMaterial('interior', gin);
    b.setBulkAmount('interior', Quantity.of(0.75, 'L'));
    return b;
  }

  /**
   * ⭐ A bottle of gin for sale on the supplier's counter at its posted
   * price: what the reward reimburses (owner, 2026-12-17 — the goods at
   * the supplier's posted prices).
   */
  function ginOnCounter(price = GIN_PRICE, path = GIN_BOTTLE): Package {
    const b = ginBottle(path);
    ContainmentApi.move(b as never, counter as never);
    counter.setPrice(path, price);
    return b;
  }

  beforeEach(async () => {
    installBankingHarness();
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(
      () => undefined,
      async () => undefined,
    );
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      if (path === CARD) return makeStuffAtPath(() => new PaymentCard(), path);
      const c = makeStuffAtPath(() => {
        const coin = new Coin();
        coin._stampForTesting({ currency: 'zorkmid' });
        return coin;
      }, path);
      c.setMass(Quantity.of(0.008, 'kg'));
      return c;
    }) as unknown as typeof StuffApi.clone);
    vi.spyOn(EmploymentLogic.prototype, 'shiftStateOf').mockReturnValue('on-shift');
    const reg = makeStuffAtPath(() => new ChattelRegistry(), '/platform/idea/registry/ChattelRegistry');
    await reg.onCreate();
    makeStuffAtPath(() => {
      const b = new BankCounter();
      b.setCorpoKey('goodkin');
      return b;
    }, BANK);

    gin = makeStuffAtPath(() => {
      const m = new Material();
      m.setName('gin');
      m.setKeywords(['gin']);
      m.setTags(['spirit', 'gin']);
      m.setDensity(Quantity.of(940, 'kg/m³'));
      return m;
    }, GIN) as unknown as Material;

    bar = makeStuffAtPath(() => new Place(), BAR);
    floor = makeStuffAtPath(() => new Place(), FLOOR);
    cashAndCarry = makeStuffAtPath(() => new Place(), CASH_AND_CARRY);
    shelf = makeStuffAtPath(() => new TestRack(), SHELF);
    shelf.setKeywords(['back-bar', 'shelf']);
    shelf.setPrimaryKeyword('back-bar');
    ContainmentApi.move(shelf as never, bar as never);
    rack = makeStuffAtPath(() => new TestRack(), RACK);
    rack.setKeywords(['rack', 'glass-rack']);
    rack.setPrimaryKeyword('rack');
    ContainmentApi.move(rack as never, bar as never);
    // The two D11 fixtures: the board she posts to and the bench a
    // hauler drops onto. The bench is a plain open container here for
    // the same reason the shelf is — its class ships in another pack.
    board = makeStuffAtPath(() => new JobBoard(), BOARD);
    ContainmentApi.move(board as never, bar as never);
    bench = makeStuffAtPath(() => new TestRack(), BENCH);
    bench.setKeywords(['bench', 'receiving']);
    bench.setPrimaryKeyword('bench');
    ContainmentApi.move(bench as never, bar as never);
    counter = stock(COUNTER, 'counter');
    ContainmentApi.move(counter as never, cashAndCarry as never);
    floorStock = stock('/world/terminus/city/goods-yards/veshko/thing/stock', 'stock');
    ContainmentApi.move(floorStock as never, floor as never);

    business(DISTRIBUTION, [{ key: 'clerk', label: 'clerking', wageRate: 5 }], [CASH_AND_CARRY, COUNTER]);
    outfit = business(OUTFIT, [{ key: 'hand', label: 'running the floor', wageRate: 3, purchases: true }], [FLOOR]);
    outfitAccount = await EmploymentApi.operatingAccountOf(outfit);
    barBiz = business(
      BAR_BIZ,
      [
        { key: 'bartender', label: 'tending bar', wageRate: 4 },
        {
          key: 'keeper',
          label: 'keeping the bar',
          wageRate: 0,
          purchases: true,
          // The seat's duty, as the lounge row authors it: its carriage is
          // what the house's courier run pays (front-page D83).
          duties: [{ brain: '/lib/behavior/restocks', trigger: 'candidate', config: { shelf: SHELF, rack: RACK, board: BOARD, bench: BENCH, reward: REWARD } }],
        },
      ],
      [BAR],
    );
    barBiz.setParLine({ category: 'gin', level: 1.5, unit: 'L', supplier: DISTRIBUTION });
    barBiz.setParLine({ category: 'coupe', level: 2, unit: 'count' });
    barAccount = await EmploymentApi.operatingAccountOf(barBiz);

    tolla = makeStuffAtPath(() => new Hand(), `/world/lounge/agent/tolla-${seq++}`);
    tolla.setName('Tolla Ninthall');
    ContainmentApi.move(tolla as never, bar as never);
    await barBiz.appoint(tolla, 'keeper');
  });
  afterEach(() => {
    teardownBankingHarness();
    vi.restoreAllMocks();
  });

  /** An outfit hand consigns `n` gin bottles at the counter, as the outfit. */
  async function consignGin(n: number, ask: number): Promise<Package[]> {
    const hand = makeStuffAtPath(() => new Hand(), `/world/terminus/city/goods-yards/veshko/agent/hand-${seq++}`);
    hand.setName('Orrin');
    ContainmentApi.move(hand as never, cashAndCarry as never);
    await outfit.appoint(hand, 'hand');
    const c = ctx(hand, cashAndCarry, null, 'wallet use house');
    await asPrincipal(hand, () => TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new WalletUseController()).execute({ subcommand: 'use', corpo: 'house' } as never, c)));
    expect(rejections(c)).toEqual([]);
    const out: Package[] = [];
    for (let i = 0; i < n; i++) {
      const b = ginBottle();
      ContainmentApi.move(b as never, hand as never);
      const cc = ctx(hand, cashAndCarry, counter, `shelf consign gin --ask ${ask}`);
      await asPrincipal(hand, () => TestHarnessApi.actAs(cc.commandGiver, () => makeStuff(() => new ShelfConsignController()).execute(
        // ⚠ `shelf` is bound by the view; a hand-built model must carry it.
        { thing: bindHeld(hand, 'gin'), ask: String(ask), shelf: { stuff: shelf, raw: 'shelf' } },
        cc,
      )));
      expect(rejections(cc)).toEqual([]);
      out.push(b);
    }
    return out;
  }

  /** Rejection reasons the dispatcher's own `job post` collected. */
  let posted: string[] = [];

  /** The literal verbs, dispatched onto the real controllers as the keeper. */
  function installDispatcher(): string[] {
    const lines: string[] = [];
    posted = [];
    vi.spyOn(
      tolla as unknown as { forceCommand(text: string): Promise<void> },
      'forceCommand',
    ).mockImplementation(async (text: string) => {
      const giver = tolla;
      void giver;
      if (text === 'sense') return; // the teleport's own arrival sense
      lines.push(text);
      const who = giver as unknown as Hand;
      const here = who.getContainer() as Place;
      const [verb, ...rest] = text.split(' ');
      const find = (kw: string, from: Stuff[]): Stuff | undefined =>
        from.find((c) => (kw.startsWith('#') ? c.stuffId === kw.slice(1) : MixinApi.isPerceptible(c) && c.hasKeyword(kw)));
      if (verb === 'wallet') {
        const c = ctx(who, here, null, text);
        await asPrincipal(who, () => TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new WalletUseController()).execute({ subcommand: 'use', corpo: 'house' } as never, c)));
        expect(rejections(c)).toEqual([]);
        return;
      }
      if (verb === 'job') {
        // `job post <kw> to <dest> for <n> --kind --bounty --business --from <origin>`
        // — parsed the way the binder would, then straight onto the real
        // controller with the BOARD bound as the view's `board` default
        // binds it (controllers-are-io W7: the board is an argument).
        // `job post <condition phrase> for <n> [flags]` — the phrase is
        // greedy up to `for`, exactly as the binder hands it over.
        const m = /^job post (.+?) for (\d+)(.*)$/.exec(text);
        expect(m, `unparsed: ${text}`).not.toBeNull();
        const [, condition, reward, flags] = m!;
        const c = ctx(who, here, board, text);
        await asPrincipal(who, () =>
          TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new JobPostController()).execute(
            {
              subcommand: 'post',
              board: { raw: 'board', stuff: board },
              condition,
              reward,
              bounty: flags!.includes('--bounty'),
              business: flags!.includes('--business'),
              ...(/--from (\S+)/.exec(flags!)
                ? { from: /--from (\S+)/.exec(flags!)![1] }
                : {}),
            } as never,
            c,
          )),
        );
        posted.push(...rejections(c));
        return; // a refusal is the brain's own business — it reads the board
      }
      if (verb === 'put') {
        const item = find(rest[0]!, who.getContents() as Stuff[]);
        const target = find(rest[2]!, here.getContents() as Stuff[]);
        if (item && target && MixinApi.isContainer(target)) ContainmentApi.move(item as never, target as never);
        return;
      }
      if (verb === 'get') {
        const kw = rest[0]!;
        const item = find(kw, [
          ...(here.getContents() as Stuff[]),
          ...(here.getContents() as Stuff[]).flatMap((c) =>
            MixinApi.isContainer(c) ? (c.getContents() as Stuff[]) : [],
          ),
        ]);
        if (item) ContainmentApi.move(item as never, who as never);
        return;
      }
      if (verb === 'open' || verb === 'close') {
        const box = find(rest[0]!, here.getContents() as Stuff[]);
        if (box && MixinApi.isSealable(box)) box.setOpen(verb === 'open');
        return;
      }
      if (verb === 'wash') {
        const item = find(rest[0]!, who.getContents() as Stuff[]) as CraftVessel | undefined;
        if (item) (item as unknown as { soiled: boolean }).soiled = false;
        return;
      }
      throw new Error(`unexpected verb ${text}`);
    });
    return lines;
  }

  function brainCtx(): BrainContext {
    return {
      host: tolla,
      config: { shelf: SHELF, rack: RACK, board: BOARD, bench: BENCH, reward: REWARD },
      state: {},
      trigger: { source: 'cadence', raw: 'cadence:10m' },
      say: () => undefined,
      emote: async () => undefined,
      emoteFree: () => undefined,
    } as unknown as BrainContext;
  }

  /** The goods orders the keeper posted — every open gig on the board but the house's courier run. */
  async function gigs() {
    return (await ContractApi.openGigsOn(BOARD)).filter((g) => g.clause?.condition.template !== 'courier');
  }

  /** The house's courier run(s) on the board (front-page D83). */
  async function runs() {
    return (await ContractApi.openGigsOn(BOARD)).filter((g) => g.clause?.condition.template === 'courier');
  }

  it('⭐⭐ one beat with a funded house: the short line is POSTED as a kind-bound carriage bounty, collected at the supplier and dropped on the bench; the house escrows it', async () => {
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    // One bottle on the rail against a 1.5 L par: short, and with an
    // exemplar to point at. ⚠ It is CHATTEL-MARKED, like every bottle a
    // bar actually owns — which is the whole reason `--kind` exists.
    const onRail = ginBottle();
    ContainmentApi.move(onRail as never, shelf as never);
    await asPrincipal(tolla, () => onRail.stampChattel(barBiz as never));
    ginOnCounter();
    const lines = installDispatcher();

    await restocks.act(brainCtx());

    // ⭐ One bottle at the counter's price — the goods alone (D83).
    expect(lines).toEqual([
      'wallet use house',
      `job post supply 0.75 liters of gin to ${BENCH} for ${ORDER} ` +
        `--bounty --business --from ${CASH_AND_CARRY}`,
    ]);
    expect(posted).toEqual([]);
    expect(tolla.getContainer()).toBe(bar);

    const open = await gigs();
    expect(open).toHaveLength(1);
    const condition = open[0]!.clause?.condition;
    // ⭐ KIND-bound, not instance-bound — any bottle of gin will do.
    // ⭐ The order names what the BAR WANTS — gin, by the liter — not a
    // particular bottle. A hauler may fill it however they like.
    expect(condition?.item).toEqual({
      kind: 'category',
      category: 'gin',
      unit: 'L',
    });
    expect(condition?.destinationPath).toBe(BENCH);
    // ⭐ Collected at the DISTRIBUTOR's counter room, which is what makes
    // the leg a real corridor rather than an errand from nowhere.
    expect(open[0]!.origin).toBe(CASH_AND_CARRY);
    // A bounty escrows at post, out of the HOUSE's account.
    expect(BankingApi.escrowBalanceOf(open[0]!.contractId).minor).toBe(ORDER * 100);
    // ⭐⭐ D83: and the house's ONE courier run beside it — the carriage, its
    // own escrow, worded where it is posted.
    const run = await runs();
    expect(run).toHaveLength(1);
    expect(run[0]!.rewardMinor).toBe(REWARD * 100);
    expect(run[0]!.title).toMatch(/^Courier: whatever needs stocking, from .+$/);
    expect(BankingApi.escrowBalanceOf(run[0]!.contractId).minor).toBe(REWARD * 100);
    expect(asSystem(() => BankingApi.balanceOf(barAccount)).minor).toBe((200 - ORDER - REWARD) * 100);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);

    // ⚠⚠ The second beat posts NOTHING. The line is still short (nobody
    // has carried anything yet) and the bounty never expires, so without
    // the pending-kinds guard she escrows another reward every beat until
    // the house is broke. This assertion is the guard.
    lines.length = 0;
    await restocks.act(brainCtx());
    expect(lines).toEqual([]);
    expect(await gigs()).toHaveLength(1);
    expect(await runs()).toHaveLength(1);
    expect(asSystem(() => BankingApi.balanceOf(barAccount)).minor).toBe((200 - ORDER - REWARD) * 100);
  });

  it('⭐ woken again while she is still posting, she orders nothing twice', async () => {
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    const onRail = ginBottle();
    ContainmentApi.move(onRail as never, shelf as never);
    await asPrincipal(tolla, () => onRail.stampChattel(barBiz as never));
    ginOnCounter();
    installDispatcher();
    // Somebody speaks to her: `requestBeat` starts a beat beside the one that is running, on the same wiring.
    const c = brainCtx();
    await Promise.all([restocks.act(c), restocks.act(c)]);
    expect(await gigs()).toHaveLength(1);
    expect(asSystem(() => BankingApi.balanceOf(barAccount)).minor).toBe((200 - ORDER - REWARD) * 100);
    // And the one errand over, the next beat works as ever.
    await restocks.act(c);
    expect(await gigs()).toHaveLength(1);
  });

  it('⭐ a supplier nobody has loaded is FOLLOWED, not skipped (sugar W6 — load on use)', async () => {
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    const onRail = ginBottle();
    ContainmentApi.move(onRail as never, shelf as never);
    await asPrincipal(tolla, () => onRail.stampChattel(barBiz as never));
    ginOnCounter();
    const lines = installDispatcher();
    // The supplier and its room read as not-yet-loaded; the par line still
    // names them, so the brain loads them through `singleton`.
    const live = StuffApi.findByTemplatePath.bind(StuffApi);
    vi.spyOn(StuffApi, 'findByTemplatePath').mockImplementation(((path: string) =>
      path === DISTRIBUTION || path === CASH_AND_CARRY ? null : live(path)) as never);
    const loads = vi.spyOn(StuffApi, 'singleton');
    // The location graph knows the cash-and-carry is a place.
    vi.spyOn(NavigationApi, 'node').mockImplementation((async (p: string) =>
      p === CASH_AND_CARRY ? ({ identity: p } as never) : null) as never);

    await restocks.act(brainCtx());

    expect(loads.mock.calls.map((c) => c[0])).toEqual(
      expect.arrayContaining([DISTRIBUTION, CASH_AND_CARRY]),
    );
    expect(lines.some((l) => l.includes(`--from ${CASH_AND_CARRY}`))).toBe(true);
  });

  it('⭐⭐⭐ A COLD RAIL still orders — the bar can OPEN', async () => {
    /*
     * ⚠⚠⚠ The state a fresh realm boots into, and the one this build
     * shipped broken until the drive's own informational line gave it
     * away: the bar row carries NO bottles on purpose, so every supplied
     * line is at literal zero — and an order names an item the poster
     * can reach. With nothing on the rail to point at, the keeper
     * ordered nothing, forever. **Dave's Bar could not open.**
     *
     * The par line names what the house stocks, and the order names the
     * KIND (`--of`). Which gin this bar buys is the proprietor's
     * decision anyway, so it is authored where the level is.
     */
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    barBiz.setParLine({
      category: 'gin',
      level: 1.5,
      unit: 'L',
      supplier: DISTRIBUTION,
      exemplar: '/goods/cuisine/thing/drink/spirit-bottle/gin',
    });
    // The kind is on the supplier's counter, at its price.
    ginOnCounter();
    const lines = installDispatcher();

    await restocks.act(brainCtx());

    // Two bottles cover 1.5 L: 2 × 10, the goods alone.
    expect(lines).toEqual([
      'wallet use house',
      `job post supply 1.5 liters of gin to ${BENCH} ` +
        `for ${2 * GIN_PRICE} --bounty --business --from ${CASH_AND_CARRY}`,
    ]);
    expect(posted).toEqual([]);
    const open = await gigs();
    expect(open).toHaveLength(1);
    expect(open[0]!.clause?.condition.item).toEqual({
      kind: 'category',
      category: 'gin',
      unit: 'L',
    });
    expect(BankingApi.escrowBalanceOf(open[0]!.contractId).minor).toBe(2 * GIN_PRICE * 100);
  });

  it('⭐⭐⭐ a NONSENSE exemplar does not matter — the order names the CATEGORY', async () => {
    /*
     * ⚠⚠ This test used to assert the opposite, and the change IS the
     * point. A bulk order bound a template path, so the keeper's
     * exemplar decided what a hauler had to bring — an opinion about
     * PACKAGING dressed as a requirement, and a bad exemplar made the
     * whole line unorderable.
     *
     * ⭐ The order now says what the par sheet says: six liters of gin.
     * The exemplar is irrelevant, a hauler may fill it with a demijohn
     * or eight bottles or one keg, and *"the player solved it their own
     * way"* stops being a failure mode.
     *
     * (The guard against ordering a kind that is NOTHING still exists —
     * it lives where kinds are still named, in the work-verbs suite.)
     */
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    barBiz.setParLine({
      category: 'gin',
      level: 1.5,
      unit: 'L',
      supplier: DISTRIBUTION,
      exemplar: '/trade/distilling/thing/no-such-spirit',
    });
    // Priced by the gin the counter does sell — the cheapest by what a piece holds.
    ginOnCounter();
    const lines = installDispatcher();

    await restocks.act(brainCtx());

    expect(posted).toEqual([]);
    const open = await gigs();
    expect(open).toHaveLength(1);
    expect(open[0]!.clause?.condition.item).toEqual({
      kind: 'category',
      category: 'gin',
      unit: 'L',
    });
    expect(lines[1]).toContain('supply 1.5 liters of gin');
  });

  it('⭐ a line orders only what the house can fund — the goods, with the carriage kept for the run (sugar W6, D83)', async () => {
    // 42 in the till: one bottle (10) with the run's carriage (30) beside it, not the two 1.5 L wants (20 + 30).
    await BankingApi.mint(barAccount, BankingApi.money(42), "harness");
    barBiz.setParLine({ category: 'gin', level: 1.5, unit: 'L', supplier: DISTRIBUTION, exemplar: GIN_BOTTLE });
    ginOnCounter();
    const lines = installDispatcher();

    await restocks.act(brainCtx());

    expect(lines, JSON.stringify(lines)).toHaveLength(2);
    expect(lines[1]).toBe(
      `job post supply 0.75 liters of gin to ${BENCH} for ${ORDER} ` +
        `--bounty --business --from ${CASH_AND_CARRY}`,
    );
    expect(await gigs()).toHaveLength(1);
    expect(await runs()).toHaveLength(1);
    expect(asSystem(() => BankingApi.balanceOf(barAccount)).minor).toBe((42 - ORDER - REWARD) * 100);
  });

  it('⭐ the reward prices the EXEMPLAR the counter sells — the proprietor\'s gin, not the cheapest (owner, 2026-12-17)', async () => {
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    barBiz.setParLine({ category: 'gin', level: 1.5, unit: 'L', supplier: DISTRIBUTION, exemplar: GIN_BOTTLE });
    ginOnCounter();
    ginOnCounter(6, '/trade/distilling/thing/spirit-bottle/cheap-gin');
    const lines = installDispatcher();
    await restocks.act(brainCtx());
    expect(lines.find((l) => l.startsWith('job post'))).toContain(` for ${2 * GIN_PRICE} --bounty`);
  });

  it('⭐ a line the supplier sells nothing of is not posted — nobody could buy it there', async () => {
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    barBiz.setParLine({ category: 'gin', level: 1.5, unit: 'L', supplier: DISTRIBUTION, exemplar: GIN_BOTTLE });
    const lines = installDispatcher();
    await restocks.act(brainCtx());
    expect(lines.filter((l) => l.startsWith('job post'))).toEqual([]);
    // ⚠ Not vacuous: the same line with a bottle on the counter posts (above).
    expect(await gigs()).toHaveLength(0);
  });

  it('⭐ a house that cannot fund ONE piece and its carriage posts nothing rather than a refused order', async () => {
    await BankingApi.mint(barAccount, BankingApi.money(ORDER + REWARD - 1), "harness");
    barBiz.setParLine({ category: 'gin', level: 1.5, unit: 'L', supplier: DISTRIBUTION, exemplar: GIN_BOTTLE });
    ginOnCounter();
    const lines = installDispatcher();
    await restocks.act(brainCtx());
    // ⚠ Not vacuous: the same line at a price it CAN fund posts (above).
    expect(lines.filter((l) => l.startsWith('job post'))).toEqual([]);
    expect(await gigs()).toHaveLength(0);
  });

  it('⭐⭐ she is `pressing` only while there is a line she can ORDER — posted, unfundable or clean, the rail is idle (culture-language drive step 6)', async () => {
    barBiz.setParLine({ category: 'gin', level: 1.5, unit: 'L', supplier: DISTRIBUTION, exemplar: GIN_BOTTLE });
    ginOnCounter();
    // Short, and nothing in the till: nothing she can order.
    expect((await restocks.urgency(brainCtx())).band).toBe('idle');
    // Funded: the line is hers to order.
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    expect((await restocks.urgency(brainCtx())).band).toBe('pressing');
    // Ordered: it waits on the road, not on her.
    installDispatcher();
    await restocks.act(brainCtx());
    expect(await gigs()).toHaveLength(1);
    expect((await restocks.urgency(brainCtx())).band).toBe('idle');
  });

  it('⭐ the urgency remembers its answer until what it reads changes — the board is not asked every beat (P36)', async () => {
    barBiz.setParLine({ category: 'gin', level: 1.5, unit: 'L', supplier: DISTRIBUTION, exemplar: GIN_BOTTLE });
    ginOnCounter();
    const state: Record<string, unknown> = {};
    const ctx = (): BrainContext => ({ ...brainCtx(), state }) as BrainContext;
    const board = vi.spyOn(ContractApi, 'openGigsOn');
    expect((await restocks.urgency(ctx())).band).toBe('idle');
    expect((await restocks.urgency(ctx())).band).toBe('idle');
    expect(board).toHaveBeenCalledTimes(1);
    // The till moves: asked again, and now she can order.
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    expect((await restocks.urgency(ctx())).band).toBe('pressing');
    expect(board).toHaveBeenCalledTimes(2);
    // She orders: the board moved, so the next read asks it.
    installDispatcher();
    await restocks.act(ctx());
    expect((await restocks.urgency(ctx())).band).toBe('idle');
  });

  it('⭐⭐ a FUNGIBLE count line is ordered by its tag, never its row (sugar W6 — the lime)', async () => {
    // A stack has no identity a kind-bound gig can count, so the board
    // refuses "supply 6 <row>" — the sugar house's lime was never ordered.
    await BankingApi.mint(barAccount, BankingApi.money(200), "harness");
    const coin = makeStuffAtPath(() => new Coin(), '/test/thing/lump');
    expect(MixinApi.isStackable(coin)).toBe(true);
    // The counter sells it by the lump, at 2 (a quicklime lump: its material is liming).
    const quicklime = makeStuffAtPath(() => {
      const m = new Material();
      m.setName('quicklime');
      m.setTags(['liming']);
      m.setDensity(Quantity.of(3300, 'kg/m³'));
      return m;
    }, '/test/idea/material/quicklime') as unknown as Material;
    const lump = makeStuffAtPath(() => {
      const c = new Coin();
      // A stack the custody record can value (any stack will do; this one is the test's).
      c._stampForTesting({ currency: 'zorkmid' });
      return c;
    }, '/test/thing/lump');
    lump.setMaterial(quicklime);
    ContainmentApi.move(lump as never, counter as never);
    counter.setPrice('/test/thing/lump', 2);
    barBiz.setParLine({
      category: 'liming',
      level: 3,
      unit: 'count',
      supplier: DISTRIBUTION,
      exemplar: '/test/thing/lump',
    });
    const lines = installDispatcher();

    await restocks.act(brainCtx());

    expect(lines).toContain(
      `job post supply 3 pieces of liming to ${BENCH} for ${3 * 2} ` +
        `--bounty --business --from ${CASH_AND_CARRY}`,
    );
    const open = await gigs();
    expect(open.map((g) => g.clause?.condition.item)).toContainEqual({
      kind: 'category',
      category: 'liming',
      unit: 'count',
    });
  });

  it('⭐⭐ what is on the bench is shelved one at a time, itself, and nothing off the rail is picked up for it', async () => {
    barBiz.removeParLine('gin');
    const onRail = ginBottle();
    ContainmentApi.move(onRail as never, bar as never);
    const came = [ginBottle(), ginBottle(), ginBottle()];
    for (const b of came) ContainmentApi.move(b as never, bench as never);
    const lines = installDispatcher();
    await restocks.act(brainCtx());
    const shelved = lines.map((l) => l.replace(/^(get #\S+|put #\S+).*$/, '$1'));
    expect(shelved).toEqual(came.flatMap((b) => [`get #${b.stuffId}`, `put #${b.stuffId}`]));
    expect(onRail.getContainer()).toBe(bar);
    expect((bench as unknown as Place).getContents()).toEqual([]);
  });

  it('the bussing beat: a soiled, empty glass loose in the bar is collected, washed and racked', async () => {
    barBiz.removeParLine('gin'); // nothing to order this beat — only the glass line
    const dirty = makeStuffAtPath(() => new CraftVessel(), '/trade/hospitality/thing/serving-vessel/coupe');
    dirty.interiorBulk = true;
    dirty.setKeywords(['coupe', 'glass']);
    dirty.setPrimaryKeyword('coupe');
    dirty.setCategory('coupe');
    (dirty as unknown as { soiled: boolean }).soiled = true;
    ContainmentApi.move(dirty as never, bar as never);
    const clean = makeStuffAtPath(() => new CraftVessel(), '/trade/hospitality/thing/serving-vessel/coupe');
    clean.interiorBulk = true;
    clean.setKeywords(['coupe', 'glass']);
    clean.setCategory('coupe');
    ContainmentApi.move(clean as never, rack as never);
    const lines = installDispatcher();
    await restocks.act(brainCtx());
    // Nothing to order (no supplier on the glass line); the dirty glass
    // cycles. ⚠⚠ By its id, never `get coupe`: `get` binds greedily and a
    // bar with six dirty coupes would put all six in her hands at once.
    const it = `#${dirty.stuffId}`;
    expect(lines).toEqual([`get ${it}`, `wash ${it}`, `put ${it} in rack`]);
    expect(dirty.getContainer()).toBe(rack);
    expect(dirty.isSoiled()).toBe(false);
    expect(clean.getContainer()).toBe(rack);
    // ⭐ Two more: one a beat, for a wash takes time and the sink is one.
    const more = [dirty, clean];
    for (const g of more) {
      (g as unknown as { soiled: boolean }).soiled = true;
      ContainmentApi.move(g as never, bar as never);
    }
    await restocks.act(brainCtx());
    expect(more.map((g) => g.getContainer() === rack && !g.isSoiled()).sort()).toEqual([false, true]);
    await restocks.act(brainCtx());
    expect(more.every((g) => g.getContainer() === rack && !g.isSoiled())).toBe(true);
  });

  it('⭐ a delivered block of ice goes IN the shut icebox, and the box is shut again (storage-and-ice D21 — unpackIntoCold)', async () => {
    barBiz.removeParLine('gin');
    const ice = makeStuffAtPath(() => {
      const m = new Material();
      m.setName('ice');
      m.setTags(['solid', 'ice', 'frozen']);
      m.setDensity(Quantity.of(917, 'kg/m³'));
      return m;
    }, '/nature/idea/material/bulk/ice') as unknown as Material;
    const box = makeStuffAtPath(() => new TestIcebox(), ICEBOX);
    box.setKeywords(['icebox', 'box']);
    box.setPrimaryKeyword('icebox');
    box.setOpen(false);
    ContainmentApi.move(box as never, bar as never);
    const block = makeStuffAtPath(() => new IceBlock(), '/nature/thing/ice-block');
    block.setKeywords(['block', 'ice']);
    block.setPrimaryKeyword('block');
    block.setMaterial(ice);
    ContainmentApi.move(block as never, bench as never);
    const lines = installDispatcher();
    await restocks.act({ ...brainCtx(), config: { ...brainCtx().config, cold: ICEBOX } } as BrainContext);
    expect(lines).toEqual([`get #${block.stuffId}`, 'open icebox', `put #${block.stuffId} in icebox`, 'close icebox']);
    expect(block.getContainer()).toBe(box);
    expect(box.isOpen()).toBe(false);
  });
});
