/**
 * Wages, demo tax, and the deficit P&L. Covers:
 *   - payWage moves coin employer → worker as a categorized `wages` line;
 *   - the demo sales tax rides the sale's own posting, seller → treasury at
 *     the authored/inert rate, visible as a `tax` line in the seller's P&L;
 *     the treasury accumulates;
 *   - the deficit-as-target P&L: cogs/sales/wages/tax run the bar red, and a
 *     logged CB subsidy mint covers it — a visible, accountable faucet.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Currency, BankingApi, Money } from "../../../api/banking";
import type { Charge } from "../../../api/banking";
import PaymentCard from "../../../platform/thing/PaymentCard";
import { AppSettings } from "../../config/AppSettings";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { ContainmentApi } from "../../../api/containment";
import { ExecutionContextApi } from "../../../api/execution-context";
import { AppApi } from "../../../api/app";
import { AddressApi } from "../../../api/address";
import type Locality from "../../../platform/idea/Locality";
import type { Stuff } from "../../stuff/Stuff";
import {
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../security/__tests__/test-setup";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "./banking-test-harness";

class TestAvatar extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = "TestAvatar";
}


function avatar(path: string): TestAvatar {
  return makeStuffAtPath(() => new TestAvatar(), path);
}

async function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "banking.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

async function seedTax(rate: string): Promise<void> {
  const s = new AppSettings();
  s.setValue("banking.salesTaxRate", rate);
  s.setValue("banking.treasuryAccount", "treasury");
  await s.save();
  await AppSettings.warm();
}

/** A bar operator carrying a wallet, owning a funded bar account. */
async function barWith(funds: number): Promise<{
  operator: TestAvatar;
  barAcct: string;
}> {
  const operator = avatar("/platform/agent/Avatar/operator");
  const card = makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
  ContainmentApi.move(card, operator as never);
  const barAcct = await asOwner(operator, () =>
    BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency())
  );
  if (funds > 0) await BankingApi.mint(barAcct, Money.of(funds, BankingApi.compactCurrency()), "float", "subsidy");
  return { operator, barAcct };
}

describe("Wages", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => teardownBankingHarness());

  it("pays a wage employer → worker as a categorized line", async () => {
    const { barAcct } = await barWith(1000);
    const worker = avatar("/platform/agent/Avatar/wenna");
    const workerAcct = await asOwner(worker, () =>
      BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency())
    );

    await BankingApi.payWage(barAcct, "/platform/agent/Avatar/wenna", Money.of(80, BankingApi.compactCurrency()));
    expect(asSystem(() => BankingApi.balanceOf(workerAcct)).minor).toBe(80);

    const pnl = await asSystem(() => BankingApi.profitAndLoss(barAcct));
    expect(pnl.lines.wages).toBe(-80); // money out, on the labor line
  });
});

describe("Demo sales tax", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => {
    teardownBankingHarness();
    AppSettings._resetForTesting();
  });

  /** A patron with a card and a funded account of their own. */
  async function patronWith(funds: number): Promise<TestAvatar> {
    const patron = avatar("/platform/agent/Avatar/patron");
    const card = makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
    ContainmentApi.move(card, patron as never);
    const acct = await asOwner(patron, () =>
      BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency())
    );
    await BankingApi.mint(acct, Money.of(funds, BankingApi.compactCurrency()));
    return patron;
  }

  function saleOf(amount: number, barAcct: string): Charge {
    return {
      amount: Money.of(amount, BankingApi.compactCurrency()),
      reason: "a drink",
      presented: true,
      payeeAccountId: barAcct,
      category: "sales",
      taxableMinor: amount,
    };
  }

  it("⭐ a sale carries its tax in its OWN posting — seller → treasury, one transaction id (money-sweep W4, #278)", async () => {
    await seedTax("0.08");
    const { barAcct } = await barWith(1000);
    const patron = await patronWith(1000);

    const receipt = await asOwner(patron, () => BankingApi.settle(saleOf(100, barAcct), { kind: "any" }));
    // ⭐ The treasury is `/compact/executive/organization/treasury`'s REAL account at the CB
    // (economic bootstrap D9), never a raw string id nobody owns.
    const treasury = await BankingApi.treasuryAccountId(BankingApi.compactCurrency());
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(8); // floor(100 * 0.08)
    expect(asSystem(() => BankingApi.balanceOf(barAcct)).minor).toBe(1092);
    const taxRows = (await asSystem(() => BankingApi.entriesFor(treasury))).filter((e) => e.category === "tax");
    expect(taxRows).toHaveLength(1);
    expect(taxRows[0]!.txId).toBe(receipt.txId);

    const barPnl = await asSystem(() => BankingApi.profitAndLoss(barAcct));
    expect(barPnl.lines.tax).toBe(-8); // visible as a P&L line on the seller
    const treasuryPnl = await asSystem(() => BankingApi.profitAndLoss(treasury));
    expect(treasuryPnl.lines.tax).toBe(8); // accumulates

    // another sale accumulates more; the treasury only grows
    await asOwner(patron, () => BankingApi.settle(saleOf(50, barAcct), { kind: "any" }));
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(12);
  });

  it("⭐ a sale on Market Street is taxed at Market Street's 5%, and the local share split by the law read at the venue (paths W9)", async () => {
    await seedTax("0.08");
    const { barAcct } = await barWith(1000);
    const patron = await patronWith(1000);
    const town = avatar("/platform/agent/Avatar/town");
    const street = await asOwner(town, () =>
      BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency())
    );
    const MARKET = "/address/market-street";
    const venue = avatar("/test/venue/till");
    vi.spyOn(AddressApi, "resolveLocalityFor").mockImplementation(
      async (at) => (at === venue ? ({ getTemplatePath: () => MARKET } as unknown as Locality) : null) as never,
    );
    vi.spyOn(AddressApi, "localityOwnTreasuryAccountId").mockImplementation(async (at) => (at === venue ? street : null) as never);
    const asked: Array<[string, string]> = [];
    vi.spyOn(AppApi, "settingAt").mockImplementation(async (key: string, place: string) => {
      asked.push([key, place]);
      if (key === "banking.salesTaxRate") return place === MARKET ? "0.05" : "0.08";
      return "0.5";
    });
    try {
      await asOwner(patron, () => BankingApi.settle({ ...saleOf(100, barAcct), taxAt: venue }, { kind: "any" }));
      const barPnl = await asSystem(() => BankingApi.profitAndLoss(barAcct));
      expect(barPnl.lines.tax).toBe(-5); // floor(100 * 0.05) — Market Street's, not the realm's 8
      const treasury = await BankingApi.treasuryAccountId(BankingApi.compactCurrency());
      expect(asSystem(() => BankingApi.balanceOf(street)).minor).toBe(2); // floor(5 * 0.5)
      expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(3);
      expect(asked).toContainEqual(["banking.salesTaxRate", MARKET]);
      expect(asked).toContainEqual(["banking.localTaxShare", MARKET]);

      // The same sale anywhere the realm's law applies pays the realm's 8%.
      await asOwner(patron, () => BankingApi.settle(saleOf(100, barAcct), { kind: "any" }));
      expect((await asSystem(() => BankingApi.profitAndLoss(barAcct))).lines.tax).toBe(-13);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("⭐ finalize #12: a sale reads its tax rate once — a rate changed mid-sale cannot split one sale between two rates", async () => {
    await seedTax("0.08");
    const { barAcct } = await barWith(1000);
    const patron = await patronWith(1000);
    const MARKET = "/address/market-street";
    const venue = avatar("/test/venue/till-once");
    vi.spyOn(AddressApi, "resolveLocalityFor").mockImplementation(
      async (at) => (at === venue ? ({ getTemplatePath: () => MARKET } as unknown as Locality) : null) as never,
    );
    vi.spyOn(AddressApi, "localityOwnTreasuryAccountId").mockResolvedValue(null as never);
    let rateReads = 0;
    vi.spyOn(AppApi, "settingAt").mockImplementation(async (key: string) => {
      if (key !== "banking.salesTaxRate") return "0";
      rateReads += 1;
      // Each read answers a different rate: two reads would disagree.
      return rateReads === 1 ? "0.05" : "0.5";
    });
    try {
      await asOwner(patron, () => BankingApi.settle({ ...saleOf(100, barAcct), taxAt: venue }, { kind: "any" }));
      expect(rateReads).toBe(1);
      expect((await asSystem(() => BankingApi.profitAndLoss(barAcct))).lines.tax).toBe(-5);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("is inert when no rate is configured (no tax leg)", async () => {
    const { barAcct } = await barWith(1000);
    const patron = await patronWith(1000);
    await asOwner(patron, () => BankingApi.settle(saleOf(100, barAcct), { kind: "any" }));
    expect(asSystem(() => BankingApi.balanceOf(barAcct)).minor).toBe(1100);
  });
});

describe("The floor — a house cannot run red (economic bootstrap D3)", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => {
    teardownBankingHarness();
    AppSettings._resetForTesting();
  });

  it("posts cogs/sales/tax within its means; a wage it cannot cover is refused, and there is no subsidy", async () => {
    await seedTax("0.08");
    // The bar starts with a small float; a supplier + a worker + a patron.
    const { operator, barAcct } = await barWith(0);
    const worker = avatar("/platform/agent/Avatar/wenna");
    await asOwner(worker, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
    const patron = avatar("/platform/agent/Avatar/patron");
    const patronCard = makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
    ContainmentApi.move(patronCard, patron as never);
    const patronAcct = await asOwner(patron, () =>
      BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency())
    );
    await BankingApi.mint(patronAcct, Money.of(1000, BankingApi.compactCurrency()));

    // cogs: the operator buys booze from a supplier (out of the bar account)
    await BankingApi.mint(barAcct, Money.of(200, BankingApi.compactCurrency()), "opening float", "subsidy");
    const cogs: Charge = {
      amount: Money.of(150, BankingApi.compactCurrency()),
      reason: "booze in",
      presented: true,
      payeeAccountId: "supplier-acct",
      category: "cogs",
    };
    await asOwner(operator, () => BankingApi.settle(cogs, { kind: "credential" }));

    // sales: a patron buys a drink (into the bar account) + tax remitted
    const sale: Charge = {
      amount: Money.of(60, BankingApi.compactCurrency()),
      reason: "a martini",
      presented: true,
      payeeAccountId: barAcct,
      category: "sales",
      taxableMinor: 60,
    };
    await asOwner(patron, () => BankingApi.settle(sale, { kind: "credential" }));

    // running balance: 200(float) − 150(cogs) + 60(sales) − 4(tax) = 106
    expect(asSystem(() => BankingApi.balanceOf(barAcct)).minor).toBe(106);

    // wages: a 120 wage the house cannot cover is REFUSED — no balance is
    // driven red against nobody; the employment seam borrows or refuses.
    await expect(
      BankingApi.payWage(barAcct, "/platform/agent/Avatar/wenna", Money.of(120, BankingApi.compactCurrency())),
    ).rejects.toThrow(/holds less than/);
    expect(asSystem(() => BankingApi.balanceOf(barAcct)).minor).toBe(106);
    // …and one it can cover posts.
    await BankingApi.payWage(barAcct, "/platform/agent/Avatar/wenna", Money.of(100, BankingApi.compactCurrency()));

    const pnl = await asSystem(() => BankingApi.profitAndLoss(barAcct));
    expect(pnl.lines.sales).toBe(60);
    expect(pnl.lines.cogs).toBe(-150);
    expect(pnl.lines.wages).toBe(-100);
    expect(pnl.lines.tax).toBe(-4);
    expect(pnl.balance).toBe(6);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).overdraft).toBe(0);
  });
});
