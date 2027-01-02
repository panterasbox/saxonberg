/**
 * ⭐⭐ The house's opening orders (front-page D31; owner, 2026-12-23 G1; out
 * of its coffers, alpha-money W9): posted once, as the house, when what it
 * holds first covers them all — each a supply bounty for its par line's
 * category, `pieces` × what one piece holds, at the supplier counter's price
 * (the goods alone, D83), set aside from its coffers; and beside them the
 * house's ONE courier run, reward the carriage. Not while it cannot pay for
 * them, and not by a house that has posted a job already.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi } from "../../../api/banking";
import { ContractApi } from "../../../api/contract";
import { EmploymentApi } from "../../../api/employment";
import { WorldClockApi } from "../../../api/worldclock";
import { ContainmentApi } from "../../../api/containment";
import { Quantity } from "../../quantity";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import BusinessEntity from "../../../platform/idea/Business";
import StockBase from "../../retail/Stock";
import type { ParLine } from "../ParLine";
import { makeStuffAtPath, asModule, asSystem } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { Collections } from "../../persistence/Collections";
import { installBankingHarness, teardownBankingHarness, col, onGround } from "../../banking/__tests__/banking-test-harness";

class Stock extends StockBase {}
class Room extends ContainerMixin(Idea) {
  static _mixinName = "OpeningOrdersRoom";
}

const HOUSE = "/test/opening/bar/idea/business";
const HOUSE_COUNTER = "/test/opening/bar/thing/counter";
const SUPPLIER = "/test/opening/merchant/idea/merchant";
const SUPPLIER_ROOM = "/test/opening/merchant/place/shop";
const SUPPLIER_COUNTER = "/test/opening/merchant/thing/counter";
const BOARD = "/test/opening/bar/thing/works-board";
const BENCH = "/test/opening/bar/thing/receiving-bench";

/** What the supplier's counter sells each line in: price (minor) and what a piece holds. */
const PIECES: Record<string, { priceMinor: number; holds: number } | null> = {
  ale: { priceMinor: 3000, holds: 20 },
  gin: { priceMinor: 1000, holds: 0.75 },
  lime: { priceMinor: 200, holds: 10 },
};

function standUp(opts: { orders: Array<{ category: string; pieces: number }> }): BusinessEntity {
  makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.operatingLocations = [SUPPLIER_ROOM];
    return b;
  }, SUPPLIER);
  const room = makeStuffAtPath(() => new Room(), SUPPLIER_ROOM);
  const counter = makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [];
    return s;
  }, SUPPLIER_COUNTER);
  ContainmentApi.move(counter as never, room as never);
  const house = makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.setOpeningOrders(opts.orders);
    b.operatingLocations = [HOUSE_COUNTER];
    b.positions = [
      {
        key: "head",
        label: "keeping the stock",
        wageRate: 0,
        purchases: true,
        duties: [{ brain: "/lib/behavior/restocks", trigger: "candidate", config: { board: BOARD, bench: BENCH, reward: 3 } }],
      },
    ];
    for (const category of ["ale", "gin", "lime", "olive"]) {
      b.setParLine({ category, unit: category === "lime" || category === "olive" ? "count" : "L", level: 10, supplier: SUPPLIER });
    }
    return b;
  }, HOUSE);
  makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [];
    return s;
  }, HOUSE_COUNTER);
  return house;
}

/** Money put into the house's coffers. */
async function putIn(units: number): Promise<string> {
  const { accountId } = (await BankingApi.coffersOf(HOUSE))!;
  if (units > 0) await BankingApi.mint(accountId, BankingApi.money(units), "harness");
  return accountId;
}

/** As the roster's pass asks it. */
const opens = (): Promise<boolean> => asModule("/platform/idea/api/EmploymentLogic#EmploymentLogic", () => ContractApi.openingOrders(HOUSE));

const gigs = (): Array<Record<string, unknown>> => [...col(Collections.Contracts).values()].filter((r) => r.boardPath === BOARD);

describe("⭐⭐ the house's opening orders (front-page D31)", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    vi.spyOn(WorldClockApi, "getNow").mockImplementation(() => Quantity.of(100_000, "s"));
    onGround("/test/opening");
    vi.spyOn(StockBase.prototype, "pieceFor").mockImplementation(function (line: ParLine) {
      return PIECES[line.category] ?? null;
    });
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("⭐ posts each order once — 30 · 20 · 4, the goods alone — and one courier run of 3, set aside from its coffers; nothing when asked again", async () => {
    standUp({
      orders: [
        { category: "ale", pieces: 1 },
        { category: "gin", pieces: 2 },
        { category: "lime", pieces: 2 },
      ],
    });
    const account = await putIn(1_000);
    expect(await opens()).toBe(true);
    const all = gigs();
    expect(all).toHaveLength(4);
    const isRun = (g: Record<string, unknown>): boolean =>
      (g.clause as { condition: { template: string } }).condition.template === "courier";
    const posted = all.filter((g) => !isRun(g));
    expect(posted).toHaveLength(3);
    const byCategory = new Map(
      posted.map((g) => {
        const condition = (g.clause as { condition: { item: { category: string }; count: number; destinationPath: string } }).condition;
        return [condition.item.category, { reward: g.rewardMinor, count: condition.count, to: condition.destinationPath, g }];
      }),
    );
    expect(byCategory.get("ale")).toMatchObject({ reward: 3000, count: 20, to: BENCH });
    expect(byCategory.get("gin")).toMatchObject({ reward: 2000, count: 1.5, to: BENCH });
    expect(byCategory.get("lime")).toMatchObject({ reward: 400, count: 20, to: BENCH });
    for (const g of all) {
      expect(g).toMatchObject({ state: "open", claimMode: "open-bounty", origin: SUPPLIER_ROOM });
      expect((g.issuer as { kind: string; templatePath: string })).toEqual({ kind: "business", templatePath: HOUSE });
    }
    // ⭐ D83: ONE run beside the three orders — the house's, for whatever
    // it needs stocked, reward the duty's carriage, its title worded where
    // it is posted (no street in this test world: the supplier's own name).
    const run = all.find(isRun)!;
    expect(run).toMatchObject({ rewardMinor: 300, title: expect.stringMatching(/^Courier: whatever needs stocking, from .+$/) });
    expect((run.clause as { condition: unknown }).condition).toEqual({
      template: "courier",
      item: { kind: "identity", identityPath: HOUSE },
      destinationPath: BENCH,
    });
    // 54 held for the goods and 3 for the run.
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(100_000 - 5400 - 300);

    // A restart asks again, and finds them posted.
    expect(await opens()).toBe(true);
    expect(gigs()).toHaveLength(4);
  });

  it("⭐⭐ with nothing in its coffers it posts nothing and says nothing, and is asked again; the pass after they are filled posts them", async () => {
    standUp({ orders: [{ category: "ale", pieces: 1 }, { category: "gin", pieces: 2 }] });
    expect(await opens()).toBe(false);
    await putIn(52);
    expect(await opens()).toBe(false);
    expect([gigs(), warn.mock.calls]).toEqual([[], []]);
    await putIn(1);
    expect(await opens()).toBe(true);
    expect(gigs()).toHaveLength(3);
  });

  it("⛔ the roster's pass asks once at a time, however often it comes round", async () => {
    standUp({ orders: [{ category: "ale", pieces: 1 }] });
    await putIn(1_000);
    for (let i = 0; i < 3; i++) EmploymentApi.tickRoster();
    await vi.waitFor(() => expect(gigs()).toHaveLength(2));
    EmploymentApi.tickRoster();
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
    expect(gigs()).toHaveLength(2);
  });

  it("⛔ a house whose keeper has posted a job already orders for itself", async () => {
    standUp({ orders: [{ category: "ale", pieces: 1 }] });
    await putIn(1_000);
    col(Collections.Contracts).set("x", { _id: "x", contractId: "x", kind: "gig", state: "settled", issuer: { kind: "business", templatePath: HOUSE } });
    expect(await opens()).toBe(true);
    expect(gigs()).toEqual([]);
  });

  it("skips and SAYS an order its supplier sells nothing of", async () => {
    standUp({
      orders: [
        { category: "olive", pieces: 1 }, // unpriced: the counter sells none
        { category: "gin", pieces: 2 },
      ],
    });
    await putIn(23);
    expect(await opens()).toBe(true);
    // The gin order and the run beside it.
    expect(gigs().map((g) => (g.clause as { condition: { template: string } }).condition.template).sort()).toEqual(["courier", "supply"]);
    const said = warn.mock.calls.map((c) => String(c[0]));
    expect(said).toEqual([expect.stringMatching(/opening order for 1 of olive is not posted — .*sells nothing of it/)]);
  });
});
