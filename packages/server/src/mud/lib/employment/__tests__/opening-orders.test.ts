/**
 * ⭐⭐ The house's opening orders (front-page D31; owner, 2026-12-23 G1):
 * posted once, as the house, right after the Treasury lends its opening
 * advance — each a supply bounty for its par line's category, `pieces` ×
 * what one piece holds, at the supplier counter's price (the goods alone,
 * D83), escrowed from the advance; and beside them the house's ONE courier
 * run, reward the carriage. Not on a second stand-up; skipped and said
 * when the house cannot fund one or the supplier sells nothing of it.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi } from "../../../api/banking";
import { ContractApi } from "../../../api/contract";
import { EmploymentApi } from "../../../api/employment";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../config/AppSettings";
import { PlayerApi } from "../../../api/player";
import { WorldClockApi } from "../../../api/worldclock";
import { ContainmentApi } from "../../../api/containment";
import { Quantity } from "../../quantity";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import BusinessEntity from "../../../platform/idea/Business";
import StockBase from "../../retail/Stock";
import type { ParLine } from "../ParLine";
import { makeStuffAtPath, asSystem } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { Collections } from "../../persistence/Collections";
import { installBankingHarness, teardownBankingHarness, col, seedRow } from "../../banking/__tests__/banking-test-harness";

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

function withRows(rows: Record<string, string>): void {
  const current = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, "setting").mockImplementation((k: string) => rows[k] ?? current(k));
}

/** What the supplier's counter sells each line in: price (minor) and what a piece holds. */
const PIECES: Record<string, { priceMinor: number; holds: number } | null> = {
  ale: { priceMinor: 3000, holds: 20 },
  gin: { priceMinor: 1000, holds: 0.75 },
  lime: { priceMinor: 200, holds: 10 },
};

function standUp(opts: { advance: number; orders: Array<{ category: string; pieces: number }> }): BusinessEntity {
  makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.banksAt = "goodkin";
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
  seedRow({ path: HOUSE, class: "/platform/idea/Business", sourcePack: "test-pack" });
  const house = makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.banksAt = "goodkin";
    b.setOpeningAdvance(opts.advance);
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

const gigs = (): Array<Record<string, unknown>> => [...col(Collections.Contracts).values()].filter((r) => r.boardPath === BOARD);

describe("⭐⭐ the house's opening orders (front-page D31)", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    vi.spyOn(WorldClockApi, "getNow").mockImplementation(() => Quantity.of(100_000, "s"));
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(0);
    // ⭐ A reset world: nobody active, the staged float alone funds the advance.
    withRows({
      [AppSettingKeys.reserveMoneyPerActiveMember]: "1000",
      [AppSettingKeys.reserveStagedFloat]: "170",
    });
    vi.spyOn(StockBase.prototype, "pieceFor").mockImplementation(function (line: ParLine) {
      return PIECES[line.category] ?? null;
    });
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("⭐ posts each order once with the advance — 30 · 20 · 4, the goods alone — and one courier run of 3, escrowed from it; nothing on a second stand-up", async () => {
    const house = standUp({
      advance: 170,
      orders: [
        { category: "ale", pieces: 1 },
        { category: "gin", pieces: 2 },
        { category: "lime", pieces: 2 },
      ],
    });
    const account = await EmploymentApi.operatingAccountOf(house);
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
    // Escrowed from the advance: 170 lent, 54 held for the goods and 3 for the run.
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(17000 - 5400 - 300);

    // A second stand-up (a restart) finds the advance lent and posts nothing.
    await EmploymentApi.operatingAccountOf(house);
    expect(await ContractApi.openingAdvance(HOUSE)).toMatchObject({ ok: false, reason: "already-advanced" });
    expect(gigs()).toHaveLength(4);
  });

  it("⛔⛔ asked for its account by every hand at once as they stand up, a house has ONE, one advance and one set of orders", async () => {
    const house = standUp({ advance: 170, orders: [{ category: "ale", pieces: 1 }] });
    const asked = await Promise.all([1, 2, 3].map(() => EmploymentApi.operatingAccountOf(house)));
    expect(new Set(asked).size).toBe(1);
    expect([...col(Collections.BankAccounts).values()].filter((r) => r.owner === HOUSE)).toHaveLength(1);
    expect([...col(Collections.Contracts).values()].filter((r) => (r.terms as { rung?: string } | null)?.rung === "opening")).toHaveLength(1);
    expect(gigs()).toHaveLength(2);
    expect(asSystem(() => BankingApi.balanceOf(asked[0]!)).minor).toBe(17000 - 3000 - 300);
  });

  it("skips and SAYS an order the house cannot fund, and one its supplier sells nothing of", async () => {
    const house = standUp({
      advance: 30,
      orders: [
        { category: "olive", pieces: 1 }, // unpriced: the counter sells none
        { category: "gin", pieces: 2 }, // 20 + the run's 3 — funded
        { category: "ale", pieces: 1 }, // 30 + 3 — the 10 left cannot fund it
      ],
    });
    await EmploymentApi.operatingAccountOf(house);
    const posted = gigs();
    // The gin order and the run beside it.
    expect(posted.map((g) => (g.clause as { condition: { template: string } }).condition.template).sort()).toEqual(["courier", "supply"]);
    const said = warn.mock.calls.map((c) => String(c[0]));
    expect(said.some((l) => /opening order for 1 of olive is not posted — .*sells nothing of it/.test(l))).toBe(true);
    expect(said.some((l) => /opening order for 1 of ale is not posted — the house cannot fund/.test(l))).toBe(true);
  });
});
