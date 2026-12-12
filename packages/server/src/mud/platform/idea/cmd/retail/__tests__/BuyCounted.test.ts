/**
 * ⭐ The counters of alpha-places W3 (D13–D15): a TRADE counter refuses
 * anyone not buying for a business before money moves; `buy <good> <count>`
 * prices, settles and hands over that many — a short shelf sells what it
 * holds and says so; a seller of one-of-a-kind goods refuses a count in
 * words; and a counter's own voice (`skin.greet` / `skin.served`) is said
 * around the sale. The harness is `BuyController.test.ts`'s.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import BuyController from "../BuyController";
import StockBase from "../../../../../lib/retail/Stock";
import Good from "../../../../../lib/stuff/Good";
import Coin from "../../../../thing/Coin";
import PlantPot, { PLANT_SLOT } from "../../../../thing/PlantPot";
import BankCounter from "../../../../thing/BankCounter";
import PaymentCard from "../../../../thing/PaymentCard";
import ChattelRegistry from "../../../registry/ChattelRegistry";
import { EmploymentApi } from "../../../../../api/employment";
import BusinessEntity from "../../../Business";
import { ChattelApi } from "../../../../../api/chattel";
import { Currency, BankingApi } from "../../../../../api/banking";
import { ContainmentApi } from "../../../../../api/containment";
import { StuffApi } from "../../../../../api/stuff";
import { ExecutionContextApi } from "../../../../../api/execution-context";
import { Quantity } from "../../../../../lib/quantity";
import { Document } from "../../../../../lib/persistence/Document";
import { CommandGiverMixin } from "../../../../../lib/command/CommandGiver";
import { SensorMixin } from "../../../../../lib/message/Sensor";
import { ContainerMixin } from "../../../../../lib/spatial/Container";
import { ContainableMixin } from "../../../../../lib/spatial/Containable";
import { NamedMixin } from "../../../../../lib/description/Named";
import { StackableMixin } from "../../../../../lib/stuff/Stackable";
import { StackableApi } from "../../../../../api/stackable";
import { Idea } from "../../../../../lib/stuff/Idea";
import { EmployedMixin } from "../../../../../lib/employment/Employed";
import { Mml } from "../../../../../api/mml";
import { readdirSync, readFileSync } from "fs";
import { fileURLToPath } from "url";
import { parse as parseYaml } from "yaml";
import ReasonCatalogue from "../../../catalogue/ReasonCatalogue";
import Place from "../../../../../lib/stuff/Place";
import { CommandDefinition } from "../../../../../lib/command/CommandDefinition";
import { CommandApi, type CommandContext } from "../../../../../api/command";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import type { Chattel } from '../../../../../lib/chattel/Chattel';
import {
  installBankingHarness,
  teardownBankingHarness,
} from "../../../../../lib/banking/__tests__/banking-test-harness";
import { TestHarnessApi } from '../../../../../api/test-harness';
// The counter mechanism is kernel substrate; the instanceable twin is
// the shopkeeping pack's, which the kernel may not import. A local
// fixture over the base is the whole of what these tests need.
class Stock extends StockBase {}

const BANK = "/test/city/counting-houses/bank-counter";
const STORE = "/test/city/general-store/counter";
const SHELF = "/test/city/general-store/consignment-shelf";

/** The store's Business (operates the counter + shelf; authored custody). */
async function makeStoreBusiness(): Promise<string> {
  const biz = makeStuffAtPath(
    () => new BusinessEntity(),
    "/test/city/general-store/business",
  );
  biz.proprietorPath = "";
  biz.positions = [];
  biz.operatingLocations = [STORE, SHELF];
  biz.banksAt = BankingApi.defaultCustodianBank();
  return EmploymentApi.operatingAccountOf(biz);
}
const TORCH = "/obj/test/Torch";
const POT = "/trade/farming/thing/pot/large";

class TestGiver extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))),
) {
  static _mixinName = "TestGiver";
  received: unknown[] = [];
  protected handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

class Torch extends Good {}

/** A stackable shelf good — a heap of thirty is ONE object. */
class Stave extends StackableMixin(Good) {
  static _mixinName = "Stave";
}
const STAVE = "/obj/test/Stave";

function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "buy.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

function stubClones(): void {
  vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
    if (path === TORCH) {
      const t = makeStuffAtPath(() => new Torch(), path);
      t.setKeywords(["torch"]);
      return t;
    }
    if (path === POT) return makePot(path);
    if (path === STAVE) {
      const st = makeStuffAtPath(() => new Stave(), path);
      st.setKeywords(["stave"]);
      return st;
    }
    const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin.currency = "zorkmid";
    coin.denomination = 1;
    return coin;
  }, path);
    c.setMass(Quantity.of(0.008, "kg"));
    return c;
  }) as unknown as typeof StuffApi.clone);
}

async function bootChattel(): Promise<void> {
  const reg = makeStuffAtPath(
    () => new ChattelRegistry(),
    "/platform/idea/registry/ChattelRegistry",
  );
  await reg.onCreate();
}

function makeStore(opts: {
  attendDurationMs: number;
  staffingPolicy: "close" | "self-service";
  price: number;
}): { stock: Stock; torch: Torch } {
  const stock = makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [{ itemTemplatePath: TORCH, par: 1 }];
    s.setPrice(TORCH, opts.price);
    s.attendDurationMs = opts.attendDurationMs;
    s.staffingPolicy = opts.staffingPolicy;
    s.serverPositionKeys = ["clerk"];
    return s;
  }, STORE);
  const torch = makeStuffAtPath(() => {
    const t = new Torch();
    t.setKeywords(["torch"]);
    return t;
  }, TORCH);
  ContainmentApi.move(torch, stock as never);
  return { stock, torch };
}

/** A real `/trade/farming/thing/pot/large`-shaped good: Slotted + a bulk soil interior. */
function makePot(path: string): PlantPot {
  const pot = makeStuffAtPath(() => new PlantPot(), path);
  pot.setKeywords(["pot", "large pot"]);
  pot.interiorBulk = true;
  pot.setInteriorCapacity(Quantity.of(3, "L"));
  pot.setStaticSlots([
    { name: PLANT_SLOT, accepts: "SlottableMixin", capacity: 1 },
  ]);
  return pot;
}

/** A counter stocking the gardening line's headline good. */
function makePotStore(price: number): { stock: Stock; pot: PlantPot } {
  const stock = makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [{ itemTemplatePath: POT, par: 1 }];
    s.setPrice(POT, price);
    s.attendDurationMs = 0;
    s.staffingPolicy = "self-service";
    s.serverPositionKeys = ["clerk"];
    return s;
  }, STORE);
  const pot = makePot(POT);
  ContainmentApi.move(pot as never, stock as never);
  return { stock, pot };
}

function makeContext(
  giver: TestGiver,
  location: Place,
  stock: Stock,
): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
    commandSource: stock as never,
    commandText: "buy torch",
    executionId: "t",
    commandId: "t",
    verb: "buy",
    command: CommandDefinition.fromYaml(
      "verbs: [buy]\ncontroller: NoopController\ndescription: stub\n",
      "<test>",
    ),
  });
}

/** A buyer who may hold a seat — `buysFor()` is the trade rule's read. */
class Trader extends EmployedMixin(
  SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea))))),
) {
  static _mixinName = "TradeTestBuyer";
  received: unknown[] = [];
  protected handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

function said(who: { received: unknown[] }): string {
  return who.received
    .map((m) => {
      const body = (m as { body?: unknown }).body ?? m;
      return typeof body === "string" ? body : Mml.flatten(String((body as { toString(): string }).toString()));
    })
    .join("\n");
}

async function fund(giver: Stuff, amount: number): Promise<void> {
  const bank = makeStuffAtPath(() => {
    const b = new BankCounter();
    b.setCorpoKey("goodkin");
    return b;
  }, BANK);
  const card = makeStuff(() => new PaymentCard());
  ContainmentApi.move(card as never, giver as never);
  await asOwner(giver, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
  const cash = await asOwner(giver, () => BankingApi.issueCash(giver as never, BankingApi.money(amount)));
  await asOwner(giver, () => bank.deposit(cash as never));
}

/** A counter of staves (a heap is one object) at 2 a piece. */
function staveCounter(onShelf: number, opts: { tradeOnly?: boolean; skin?: Record<string, string> } = {}): Stock {
  const stock = makeStuffAtPath(() => {
    const st = new Stock();
    st.stockLines = [{ itemTemplatePath: STAVE, par: 30 }];
    st.setPrice(STAVE, 2);
    st.attendDurationMs = 0;
    st.staffingPolicy = "self-service";
    if (opts.tradeOnly) st.setTradeOnly(true);
    if (opts.skin) st.skin = opts.skin;
    return st;
  }, STORE);
  const heap = makeStuffAtPath(() => new Stave(), STAVE);
  heap.setKeywords(["stave"]);
  heap.setShortDescription("stave");
  heap.setQuantity(onShelf);
  ContainmentApi.move(heap as never, stock as never);
  return stock;
}

async function buy(giver: Trader, stock: Stock, thing: string, count?: string): Promise<CommandContext> {
  const loc = giver.getContainer() as unknown as Place;
  const ctx = makeContext(giver as unknown as TestGiver, loc, stock);
  await asOwner(giver, () =>
    TestHarnessApi.actAs(ctx.commandGiver, () =>
      makeStuff(() => new BuyController()).execute(
        { thing, ...(count !== undefined ? { count } : {}), counter: { stuff: stock as never, raw: "counter" } },
        ctx,
      ),
    ),
  );
  return ctx;
}

function rejection(ctx: CommandContext): string | undefined {
  return (ctx.getNotes().find((n) => n.kind === "controller-rejected" || n.kind === "command-rejected") as
    | { reason?: string }
    | undefined)?.reason;
}

describe("alpha-places W3 — trade only, a count, a counter's voice", () => {
  let giver: Trader;
  let storeAcct: string;

  beforeEach(async () => {
    installBankingHarness();
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(
      () => undefined,
      async () => undefined,
    );
    stubClones();
    await bootChattel();
    StackableApi.installMergeOnArrival();
    // The shipped rows word the refusals — so a test asserts the transcript's words.
    vi.spyOn(CommandApi, "wordReason").mockImplementation((async (code: string, facts: Record<string, unknown>) => {
      const dir = fileURLToPath(new URL("../../../../../../../../content/platform/content/reasons/", import.meta.url));
      const rel = (readdirSync(dir, { recursive: true }) as string[]).find((r) => r.endsWith(`${code}.yaml`) && (r === `${code}.yaml` || r.endsWith(`/${code}.yaml`)));
      if (!rel) return null;
      const data = parseYaml(readFileSync(`${dir}${rel}`, "utf8")) as Record<string, unknown>;
      const row = makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${rel.slice(0, -5)}`);
      return { line: row.say(facts), topic: "act.deed" };
    }) as never);
    const loc = makeStuff(() => new Place());
    giver = makeStuffAtPath(() => new Trader(), "/platform/agent/Avatar/wren");
    giver.setName("Wren");
    ContainmentApi.move(giver as never, loc as never);
    await fund(giver, 300);
    storeAcct = await makeStoreBusiness();
  });
  afterEach(() => {
    teardownBankingHarness();
    vi.restoreAllMocks();
  });

  it("⛔ TRADE ONLY: a buyer who buys for no business is refused before money moves (D13)", async () => {
    const stock = staveCounter(30, { tradeOnly: true });
    const ctx = await buy(giver, stock, "stave");
    expect(rejection(ctx)).toBe("trade-only");
    expect(said(giver)).toContain("TRADE ONLY. These doors open for the trade.");
    expect(stock.onHand(STAVE)).toBe(30);
    expect(asSystem(() => BankingApi.balanceOf(storeAcct)).minor).toBe(0);
  });

  it("⭐ TRADE ONLY admits a holder of a seat that purchases", async () => {
    const stock = staveCounter(30, { tradeOnly: true });
    const house = makeStuffAtPath(() => new BusinessEntity(), "/test/idea/the-bar");
    vi.spyOn(giver, "buysFor").mockResolvedValue([house as never]);
    const ctx = await buy(giver, stock, "stave");
    expect(rejection(ctx)).toBeUndefined();
    expect(stock.onHand(STAVE)).toBe(29);
  });

  it("⭐ a count prices, settles once and hands over that many (D14)", async () => {
    const stock = staveCounter(30);
    const ctx = await buy(giver, stock, "stave", "3");
    expect(rejection(ctx)).toBeUndefined();
    expect(stock.onHand(STAVE)).toBe(27);
    expect(asSystem(() => BankingApi.balanceOf(storeAcct)).minor).toBe(600);
    const bought = giver.getContents().filter((c) => (c.getTemplatePath() ?? "") === STAVE);
    expect(bought.reduce((n, c) => n + (c as unknown as Stave).getQuantity(), 0)).toBe(3);
    expect(said(giver)).toMatch(/You buy 3 staves for \S*6/);
  });

  it("⭐ a short shelf sells what it holds, charges for that many, and says so", async () => {
    const stock = staveCounter(4);
    const ctx = await buy(giver, stock, "stave", "6");
    expect(rejection(ctx)).toBeUndefined();
    expect(stock.onHand(STAVE)).toBe(0);
    expect(asSystem(() => BankingApi.balanceOf(storeAcct)).minor).toBe(800);
    expect(said(giver)).toMatch(/You buy 4 staves for [^.]*8[^.]*\. That was all there was\./);
  });

  it("a second word that is not a count is the binder's own quote hint, and nothing is sold", async () => {
    const stock = staveCounter(30);
    const ctx = await buy(giver, stock, "dog", "loaf");
    const note = ctx.getNotes().find((n) => n.kind === "command-rejected") as { reason?: string; suggestion?: string };
    expect(note?.reason).toBe("bind-failed");
    expect(note?.suggestion).toBe('buy "dog loaf"');
    expect(stock.onHand(STAVE)).toBe(30);
  });

  it("⭐ the counter's voice: greet before the outcome, served after it (D15)", async () => {
    const stock = staveCounter(30, { skin: { greet: "The register rings.", served: "Mind the step." } });
    await buy(giver, stock, "stave");
    expect(said(giver)).toMatch(/The register rings\.\nYou buy [\s\S]*? for [^.]*2[^.]*\. Mind the step\./);
  });

  it("⛔ a seller of one-of-a-kind goods refuses a count over one, in words", async () => {
    const stock = staveCounter(30);
    stock.setShortDescription("counter");
    expect(stock.countRefusal({ buyer: giver, word: "boat", ask: null })).toBeNull();
    const out = stock.countRefusal({ buyer: giver, word: "boat", ask: null, count: 2 });
    expect(out).toMatchObject({ reason: "count-not-taken" });
    // The row words it at emit (the seller throws it; the envelope's refused path).
    const worded = await CommandApi.wordReason(out!.reason, out!.facts);
    expect(Mml.flatten(String(worded!.line))).toMatch(/sells one at a time\./);
  });

  it("⭐ a two-line greet is said as authored, line break kept, before the sale (the wine merchant)", async () => {
    const stock = staveCounter(4, { skin: { greet: "The whistle shrills down the tube.\nThe dumbwaiter rises." } });
    await buy(giver, stock, "stave", "6");
    expect(said(giver)).toMatch(
      /The whistle shrills down the tube\.\nThe dumbwaiter rises\.\nYou buy 4 staves for [^.]*8[^.]*\. That was all there was\./,
    );
  });

  it("⛔ TRADE ONLY fires whatever the buyer named — a good the counter does not stock", async () => {
    const stock = staveCounter(30, { tradeOnly: true });
    const ctx = await buy(giver, stock, "apples");
    expect(rejection(ctx)).toBe("trade-only");
    expect(said(giver)).toContain("TRADE ONLY. These doors open for the trade.");
  });

  it("an unset voice says nothing around the sale", async () => {
    const stock = staveCounter(30);
    await buy(giver, stock, "stave");
    expect(said(giver)).toMatch(/^You buy /m);
    expect(said(giver)).not.toMatch(/rings|step/);
  });
});
