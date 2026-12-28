/**
 * ⭐ Clothes and shoes off the shelf in sizes: the slate says the run, a bare
 * `buy` takes the size in stock nearest the buyer's own foot and names it,
 * `--size` takes that one or says why not, a sized line serves only the
 * peoples it is cut for — and an unsized line is what it always was.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { parse as parseYaml } from "yaml";
import BuyController from "../BuyController";
import StockBase, { type StockLine } from "../../../../../lib/retail/Stock";
import Coin from "../../../../thing/Coin";
import BankCounter from "../../../../thing/BankCounter";
import PaymentCard from "../../../../thing/PaymentCard";
import ChattelRegistry from "../../../registry/ChattelRegistry";
import ReasonCatalogue from "../../../catalogue/ReasonCatalogue";
import BusinessEntity from "../../../Business";
import { EmploymentApi } from "../../../../../api/employment";
import { BankingApi } from "../../../../../api/banking";
import { ContainmentApi } from "../../../../../api/containment";
import { StuffApi } from "../../../../../api/stuff";
import { CommandApi } from "../../../../../api/command";
import { ExecutionContextApi } from "../../../../../api/execution-context";
import { TestHarnessApi } from "../../../../../api/test-harness";
import { Mml } from "../../../../../api/mml";
import { Quantity } from "../../../../../lib/quantity";
import { Refusal } from "../../../../../lib/errors";
import { Character } from "../../../../../lib/character/Character";
import { CommandDefinition } from "../../../../../lib/command/CommandDefinition";
import { Document } from "../../../../../lib/persistence/Document";
import Place from "../../../../../lib/stuff/Place";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import type Fauna from "../../../../../lib/species/Fauna";
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest, withRootContext } from "../../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { installBankingHarness, teardownBankingHarness } from "../../../../../lib/banking/__tests__/banking-test-harness";
import { forgetFabrics } from "../../../../../lib/material/__tests__/fabrics";
import { PEOPLES, piece, socks, standPeoples, type People, type Piece } from "../../../../../lib/slot/__tests__/sized-people";

class Stock extends StockBase {}
class Shopper extends Character {
  received: string[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(Mml.flatten(String((msg as { body?: unknown }).body ?? msg)));
  }
}

const STORE = "/test/cobbler/counter";
const SHOES = "/test/thing/canvas-shoes";
const SOCKS = "/test/thing/wool-socks";
const SIZES = ["1", "2", "3", "4", "5"];

let peoples: Record<People, Fauna>;

function shopper(people: People, foot = 1): Shopper {
  const who = makeStuffAtPath(() => new Shopper(), "/platform/agent/PrimaryAvatar", `/platform/agent/Avatar/${people}`);
  who.setSpecies(peoples[people]);
  who.setBornStature(peoples[people].getStature());
  who.setBornFoot(peoples[people].getFootMean() * foot);
  ContainmentApi.move(who, makeStuff(() => new Place()));
  return who;
}

async function counter(lines: StockLine[]): Promise<Stock> {
  const stock = makeStuffAtPath(() => {
    const s = new Stock();
    s.setStockLines(lines);
    s.setPrice(SHOES, 3);
    s.setPrice(SOCKS, 1);
    s.attendDurationMs = 0;
    s.staffingPolicy = "self-service";
    return s;
  }, STORE);
  await stock.reset();
  return stock;
}

const asOwner = <T>(owner: Stuff, fn: () => Promise<T>): Promise<T> =>
  withRootContext(null, "buy-sized.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });

async function fund(who: Shopper): Promise<void> {
  const bank = StuffApi.findByTemplatePath<BankCounter>("/test/bank") ?? makeStuffAtPath(() => {
    const b = new BankCounter();
    b.setCorpoKey("goodkin");
    return b;
  }, "/test/bank");
  ContainmentApi.move(makeStuff(() => new PaymentCard()), who);
  await asOwner(who, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
  const cash = await asOwner(who, () => BankingApi.issueCash(who as never, BankingApi.money(100)));
  await asOwner(who, () => bank.deposit(cash as never));
}

/** `buy <thing> [<count>] [--size <size>]`: what was said, a refusal worded by its shipped row. */
async function buy(who: Shopper, stock: Stock, thing: string, opts: { count?: string; size?: string } = {}): Promise<string> {
  const ctx = CommandApi.createCommandContext({
    commandGiver: who as never,
    location: who.getContainer() as never,
    commandSource: stock as never,
    commandText: "buy",
    executionId: "t",
    commandId: "t",
    verb: "buy",
    command: CommandDefinition.fromYaml("verbs: [buy]\ncontroller: NoopController\ndescription: stub\n", "<test>"),
  });
  who.received = [];
  try {
    await asOwner(who, () =>
      TestHarnessApi.actAs(who, () =>
        makeStuff(() => new BuyController()).execute({ thing, ...opts, counter: { stuff: stock as never, raw: "counter" } }, ctx),
      ),
    );
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    const row = fileURLToPath(new URL(`../../../../../../../../content/platform/content/reasons/retail/${err.reason}.yaml`, import.meta.url));
    return makeStuff(() => new ReasonCatalogue())
      .parse(parseYaml(readFileSync(row, "utf8")) as Record<string, unknown>, `/platform/reasons/retail/${err.reason}`)
      .say(err.facts)
      .toString();
  }
  return who.received.join("\n");
}

/** The shoes a buyer has — in hand, or set down at their feet when both were full. */
const carried = (who: Shopper): Piece[] => ([...who.getContents(), ...who.getContainer()!.getContents()] as Stuff[]).filter((c) => c.getTemplatePath() === SHOES) as Piece[];
const line = (over: Partial<StockLine> = {}): StockLine => ({ itemTemplatePath: SHOES, par: 2, sizes: SIZES, cutFor: [PEOPLES.human, PEOPLES.halfling], ...over });

beforeEach(async () => {
  installBankingHarness();
  installV1QuantityMarshallers();
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  peoples = standPeoples();
  await makeStuffAtPath(() => new ChattelRegistry(), "/platform/idea/registry/ChattelRegistry").onCreate();
  vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
    if (path !== SHOES && path !== SOCKS) {
      const coin = makeStuffAtPath(() => {
        const c = new Coin();
        c._stampForTesting({ currency: "zorkmid" });
        return c;
      }, path);
      coin.setMass(Quantity.of(0.008, "kg"));
      return coin;
    }
    const g = path === SHOES ? piece(["feet"]) : socks();
    g.setShortDescription(path === SHOES ? "pair of canvas shoes" : "pair of wool socks");
    g.setKeywords(path === SHOES ? ["shoes", "pair", "canvas"] : ["socks"]);
    stampTemplatePathForTest(g, path);
    return g;
  }) as unknown as typeof StuffApi.clone);
  const biz = makeStuffAtPath(() => new BusinessEntity(), "/test/cobbler/outfit");
  biz.proprietorPath = "";
  biz.positions = [];
  biz.operatingLocations = [STORE];
  biz.banksAt = BankingApi.defaultCustodianBank();
  await EmploymentApi.operatingAccountOf(biz);
});
afterEach(() => {
  forgetFabrics();
  teardownBankingHarness();
  vi.restoreAllMocks();
});

describe("a line in sizes", () => {
  it("⭐ the slate says the run; an unsized line prints as it always did", async () => {
    const stock = await counter([line(), { itemTemplatePath: SOCKS, par: 1 }]);
    expect(stock.getLong()).toContain("On the shelves: canvas-shoes (1–5) (3), wool-socks (1).");
    expect(stock.onHand(SHOES), "par of each size of each people").toBe(20);
    expect(stock.onHand(SOCKS)).toBe(1);
    await stock.reset();
    expect(stock.onHand(SHOES), "at par, a sweep adds nothing").toBe(20);
    // Two sweeps at once (a jump of the clock) fill one gap once.
    for (const pair of (stock.getContents() as Stuff[]).filter((c) => c.getTemplatePath() === SHOES).slice(0, 7)) StuffApi.destruct(pair);
    await Promise.all([stock.reset(), stock.reset(), stock.reset()]);
    expect(stock.onHand(SHOES)).toBe(20);
  });

  it("⭐ bare, it is the size nearest your own foot; a size asked for is that one", async () => {
    const stock = await counter([line()]);
    const who = shopper("human", 1.08);
    await fund(who);
    expect(await buy(who, stock, "canvas-shoes")).toMatch(/^You buy a pair of canvas shoes \(4\) for 3 zorkmids\.$/);
    expect(carried(who).map((g) => [g.sizeLabel(), g.getCutForSpecies()])).toEqual([["4", PEOPLES.human]]);
    expect(await buy(who, stock, "canvas-shoes", { size: "2" })).toMatch(/ \(2\) for /);
    expect(carried(who).map((g) => g.sizeLabel())).toEqual(["4", "2"]);
    // The nearest in stock, once your own is gone.
    await buy(who, stock, "canvas-shoes", { size: "4" });
    expect(await buy(who, stock, "shoes")).toMatch(/ \(5\) for /);
  });

  it("a count is that many of one size, and a short shelf of it says so", async () => {
    const stock = await counter([line()]);
    const who = shopper("human");
    await fund(who);
    vi.spyOn(CommandApi, "wordReason").mockResolvedValue({ line: Mml.text("That was all there was."), topic: "act.deed" } as never);
    expect(await buy(who, stock, "canvas-shoes", { count: "2" })).toMatch(/You buy 2 pairs of canvas shoes \(3\) for 6 zorkmids\.$/m);
    expect(await buy(who, stock, "canvas-shoes", { count: "3", size: "1" })).toMatch(/2 pairs of canvas shoes \(1\) for 6 zorkmids\. That was all there was\./);
    expect(carried(who).map((g) => g.sizeLabel()).sort()).toEqual(["1", "1", "3", "3"]);
  });

  it("⭐ a size there is none of, and a size there is none left of, are two refusals", async () => {
    const stock = await counter([line()]);
    const who = shopper("human");
    await fund(who);
    expect(await buy(who, stock, "canvas-shoes", { size: "9" })).toBe("There is no size 9 in canvas shoes. They come in 1 to 5.");
    await buy(who, stock, "canvas-shoes", { count: "2", size: "5" });
    expect(await buy(who, stock, "canvas-shoes", { size: "5" })).toBe(
      'The shelf is bare of "canvas-shoes" in a 5. It is sold here — there is just none of it today.',
    );
  });

  it("⭐ each people buys from its own run, and a people with none is told so — by its own name", async () => {
    const stock = await counter([line()]);
    const small = shopper("halfling");
    await fund(small);
    expect(await buy(small, stock, "canvas-shoes")).toMatch(/ \(3\) for /);
    expect(carried(small)[0]!.getCutForSpecies()).toBe(PEOPLES.halfling);
    const troll = shopper("troll");
    expect(await buy(troll, stock, "canvas-shoes")).toBe("Nothing here is cut for a troll.");
    expect(await buy(troll, stock, "canvas-shoes", { size: "3" })).toBe("Nothing here is cut for a troll.");
  });

  it("a line that names no people is cut for the chart's own", async () => {
    const stock = await counter([line({ cutFor: undefined, par: 1 })]);
    expect(stock.onHand(SHOES)).toBe(5);
    expect(await buy(shopper("halfling"), stock, "canvas-shoes")).toBe("Nothing here is cut for a halfling.");
  });

  it("⭐ an unsized good is sold as ever, to anybody, and has no size to ask for", async () => {
    const stock = await counter([{ itemTemplatePath: SOCKS, par: 2 }]);
    const troll = shopper("troll");
    await fund(troll);
    expect(await buy(troll, stock, "wool-socks", { size: "3" })).toBe("There is no size 3 in wool socks.");
    expect(await buy(troll, stock, "wool-socks")).toMatch(/^You buy a pair of wool socks for 1 zorkmid\.$/);
  });

  it("a line in sizes that is not an import, or peoples with no sizes, is an authoring error", () => {
    const s = makeStuff(() => new Stock());
    expect(() => s.setStockLines([line({ from: { supplier: "/x" } })])).toThrow(/an import/);
    expect(() => s.setStockLines([line({ sizes: [] })])).toThrow(/lists the sizes/);
    expect(() => s.setStockLines([line({ sizes: undefined })])).toThrow(/give it sizes/);
  });
});
