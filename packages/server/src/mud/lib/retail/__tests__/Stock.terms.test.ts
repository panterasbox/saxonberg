/**
 * The counter under the economic bootstrap (D11 / D14): a `terms`
 * purchasing policy, supplied lines the reset sweep never clones, the
 * stocking rule's ask against the shelf, and the terms price a shop that
 * never priced a good asks.
 *
 * ⚠ SYNTHETIC fixtures under `/test/**` — the kernel rule, not the
 * general store's rows.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import StockBase from "../Stock";
import Good from "../../../platform/thing/Good";
import ChattelRegistry from "../../../platform/idea/registry/ChattelRegistry";
import Place from "../../stuff/Place";
import { Idea } from "../../stuff/Idea";
import { NamedMixin } from "../../description/Named";
import { StuffApi } from "../../../api/stuff";
import { AppApi } from "../../../api/app";
import { ContainmentApi } from "../../../api/containment";
import { ExecutionContextApi } from "../../../api/execution-context";
import type { Stuff } from "../../stuff/Stuff";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../security/__tests__/test-setup";
import { BankingApi } from "../../../api/banking";
import { EmploymentApi } from "../../../api/employment";
import { ContractApi } from "../../../api/contract";
import BusinessEntity from "../../../platform/idea/Business";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "../../banking/__tests__/banking-test-harness";

const COUNTER = "/test/stock-terms/thing/counter";
const LIMES = "/test/stock-terms/thing/crate-of-limes";
const TORCH = "/test/stock-terms/thing/torch";
const SUPPLIER = "/test/stock-terms/idea/farm";

class Stock extends StockBase {}
class Crate extends Good {}
class Party extends NamedMixin(Idea) {
  static _mixinName = "StockTermsParty";
}

function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "stock-terms.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

let counter: Stock;
let room: Place;
let settings: Record<string, string>;

function crate(path: string, kw: string): Crate {
  const c = makeStuffAtPath(() => {
    const t = new Crate();
    t.setKeywords([kw]);
    return t;
  }, path);
  ContainmentApi.move(c as never, counter as never);
  return c;
}

beforeEach(async () => {
  StuffApi.clearAll();
  installBankingHarness(); // the in-memory Document path the chattel registry reads
  settings = { "retail.stockingElasticity": "0.5", "retail.termsMargin": "0.25" };
  vi.spyOn(AppApi, "setting").mockImplementation(((key: string) => settings[key] ?? "") as never);
  const reg = makeStuffAtPath(() => new ChattelRegistry(), "/platform/idea/registry/ChattelRegistry");
  await reg.onCreate();
  room = makeStuff(() => new Place());
  counter = makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [
      { itemTemplatePath: TORCH, par: 2 },
      { itemTemplatePath: LIMES, par: 4, from: { supplier: SUPPLIER }, pricing: "stocking" },
    ];
    s.prices = { [TORCH]: 2, [LIMES]: 10 };
    return s;
  }, COUNTER);
  ContainmentApi.move(counter as never, room as never);
});

afterEach(() => {
  teardownBankingHarness();
  vi.restoreAllMocks();
});

describe("Stock.purchasing — rung 0 is a counter that says terms", () => {
  it("defaults to consignment and refuses an unknown policy", () => {
    expect(counter.getPurchasing()).toBe("consignment");
    counter.setPurchasing("terms");
    expect(counter.getPurchasing()).toBe("terms");
    expect(() => counter.setPurchasing("wholesale")).toThrow(/not a policy/);
  });
});

describe("a supplied line is bought, never cloned", () => {
  it("reset() tops the import line and leaves the supplied one short", async () => {
    const clone = vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Crate(), path)) as never);
    await counter.reset();
    const cloned = clone.mock.calls.map((c) => c[0]);
    expect(cloned.filter((p) => p === TORCH)).toHaveLength(2);
    expect(cloned).not.toContain(LIMES);
    expect(counter.onHand(TORCH)).toBe(2);
    expect(counter.onHand(LIMES)).toBe(0);
  });

  it("shortSuppliedLines() names the supplier and the shortfall", () => {
    crate(LIMES, "limes");
    const short = counter.shortSuppliedLines();
    expect(short).toHaveLength(1);
    expect(short[0]).toMatchObject({ itemTemplatePath: LIMES, supplier: SUPPLIER, shortfall: 3 });
  });
});

describe("⭐ the stocking rule — the ask moves with the shelf (D14)", () => {
  it("an empty shelf asks base × (1 + e); at par, base; over par, less", () => {
    // Authored prices are whole zorkmids; the ask is minor (D14).
    expect(counter.priceFor(LIMES)).toBe(1500); // 10 × 1.5
    crate(LIMES, "limes");
    crate(LIMES, "limes");
    expect(counter.priceFor(LIMES)).toBe(1250); // 10 × (1 + 0.5 × 0.5) = 12.50 — exact to the hundredth now
    crate(LIMES, "limes");
    crate(LIMES, "limes");
    expect(counter.priceFor(LIMES)).toBe(1000); // at par
    for (let i = 0; i < 4; i += 1) crate(LIMES, "limes");
    expect(counter.priceFor(LIMES)).toBe(500); // 2×par: 10 × (1 − 0.5)
  });

  it("a fixed line asks its authored price whatever the shelf holds", () => {
    expect(counter.priceFor(TORCH)).toBe(200);
    crate(TORCH, "torch");
    crate(TORCH, "torch");
    crate(TORCH, "torch");
    expect(counter.priceFor(TORCH)).toBe(200);
    expect(counter.basePriceFor(LIMES)).toBe(1000);
  });

  it("the elasticity is the Schedule's", () => {
    settings["retail.stockingElasticity"] = "1";
    expect(counter.priceFor(LIMES)).toBe(2000);
  });
});

describe("⭐ #278 — the stocking bid is read off the ask WITH the bought unit on the shelf", () => {
  it("par 1, empty: the house never pays more for a unit than it then asks for it — no sell-then-buy-back profit", () => {
    counter.stockLines = [{ itemTemplatePath: LIMES, par: 1, from: { supplier: SUPPLIER }, pricing: "stocking", buys: true }];
    expect(counter.onHand(LIMES)).toBe(0);
    const bid = counter.bidFor(LIMES)!;
    // The pump: sell at the empty shelf's bid, then buy it back at the ask
    // the shelf posts once the unit is on it.
    crate(LIMES, "limes");
    const askAfter = counter.priceFor(LIMES)!;
    expect(bid).toBeLessThan(askAfter);
    expect(bid).toBe(Math.floor(1000 / 1.25)); // the ask at par (10), less the margin
    // Before the fix the bid came off the empty shelf's ask: 15 / 1.25 = 12 > 10.
    expect(bid).toBeLessThan(Math.floor(1500 / 1.25));
  });
});

describe("a terms good the shop never priced asks the supplier's price plus the margin", () => {
  const COFFEE = "/test/stock-terms/thing/coffee-sack";

  it("priceFor derives from the terms listing; the title line says whose it is", async () => {
    counter.setPurchasing("terms");
    const farm = makeStuffAtPath(() => {
      const p = new Party();
      p.setName("the farm outfit");
      return p;
    }, SUPPLIER);
    const sack = crate(COFFEE, "coffee");
    await asOwner(farm, () => sack.stampChattel(farm));
    counter.recordListing(sack.getChattelId(), SUPPLIER, 20, "terms");
    expect(counter.priceFor(COFFEE)).toBe(25); // 20 × 1.25
    const line = counter.termsLineFor(sack);
    expect(line).toMatch(/^Held on .*terms until sold; the shop asks /);
    // Priced by the house, the base wins and the terms price is history.
    counter.setPrice(COFFEE, 30); // whole zorkmids
    expect(counter.priceFor(COFFEE)).toBe(3000);
  });

  it("a good on consignment says its consignor's ask; a stock good says nothing", async () => {
    const alice = makeStuffAtPath(() => {
      const p = new Party();
      p.setName("Alice");
      return p;
    }, "/test/stock-terms/agent/alice");
    const torch = crate(TORCH, "torch");
    await asOwner(alice, () => torch.stampChattel(alice));
    counter.recordListing(torch.getChattelId(), "/test/stock-terms/agent/alice", 4);
    expect(counter.termsLineFor(torch)).toMatch(/^On consignment for .* at /);
    const plain = crate(TORCH, "torch");
    expect(counter.termsLineFor(plain)).toMatch(/^The shop asks /);
    const unpriced = crate("/test/stock-terms/thing/oddment", "oddment");
    expect(counter.termsLineFor(unpriced)).toBe("");
  });
});

describe("⭐ #278 — supplier terms the house cannot pay stand on its book", () => {
  it("a terms sale whose supplier payment is refused writes arrears that `house book` lists — the debt does not vanish", async () => {
    const COFFEE = "/test/stock-terms/thing/coffee-sack";
    const HOUSE = "/test/stock-terms/idea/house";
    counter.setPurchasing("terms");
    settings["banking.defaultCustodianBank"] = "goodkin";
    const farm = makeStuffAtPath(() => {
      const p = new Party();
      p.setName("the farm outfit");
      return p;
    }, SUPPLIER);
    await BankingApi.ensureVenueAccount(SUPPLIER, BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
    const sack = crate(COFFEE, "coffee");
    await asOwner(farm, () => sack.stampChattel(farm));
    counter.recordListing(sack.getChattelId(), SUPPLIER, 2000, "terms");
    const house = makeStuffAtPath(() => {
      const b = new BusinessEntity();
      b.banksAt = BankingApi.defaultCustodianBank();
      b.operatingLocations = [COUNTER];
      return b;
    }, HOUSE);
    vi.spyOn(EmploymentApi, "ensureOperatorAt").mockResolvedValue(house as never);
    vi.spyOn(ContractApi, "openingAdvance").mockResolvedValue({ ok: false, reason: "no-facility", detail: "" } as never);
    // The buyer's money went somewhere else first (a creditor's share): the
    // house's account holds nothing when its supplier is to be paid.
    vi.spyOn(EmploymentApi, "settleSale").mockResolvedValue({ tail: "(paid)", receipt: { method: "cash" } } as never);
    const bob = makeStuffAtPath(() => new Party(), "/test/stock-terms/agent/bob");
    const sold = await asOwner(bob, () => counter.sell({ buyer: bob, word: "coffee", ask: null }));
    expect(sold.ok).toBe(true);
    const owes = await asSystem(() => ContractApi.instrumentsOf(house.getAccountPath()));
    expect(owes).toEqual([
      expect.objectContaining({ kind: "arrears", role: "owes", owedMinor: 2000, counterparty: "the farm outfit" }),
    ]);
  });
});

describe("⚠⚠ a STACK on the shelf counts as its quantity", () => {
  it("a stackable line restocked twice stays at par — it does not grow every hour", async () => {
    const STAVES = "/test/stock-terms/thing/staves";
    counter.stockLines = [{ itemTemplatePath: STAVES, par: 5 }];
    const { StackableMixin } = await import("../../stuff/Stackable");
    class Stave extends StackableMixin(Good) {}
    const shelf = makeStuffAtPath(() => new Stave(), STAVES);
    shelf.setQuantity(5);
    ContainmentApi.move(shelf as never, counter as never);
    const clone = vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Stave(), path)) as never);
    await counter.reset();
    await counter.reset();
    expect(clone).not.toHaveBeenCalled();
    expect(counter.onHand(STAVES)).toBe(5);
  });
});
