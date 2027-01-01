/**
 * The economic bootstrap's money substrate (W4): the four leg kinds
 * conserve; THE FLOOR refuses a posting that would take a real account
 * below zero, whole, with the cache untouched; a wage is refused where it
 * used to run red; `disburse` is supply-neutral cash genesis; the
 * perpetual rule buys up to money-per-active-member and never redeems;
 * `appropriate` moves without moving supply and refuses below the floor;
 * the override goes on the record with its reason; the price index reads
 * par over a basket nobody stocks.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi } from "../../../api/banking";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../config/AppSettings";
import { PlayerApi } from "../../../api/player";
import { CompactApi } from "../../../api/compact";
import { Money } from "../Money";
import { Account } from "../Account";
import { ExecutionContextApi } from "../../../api/execution-context";
import { Idea } from "../../stuff/Idea";
import { StuffApi } from "../../../api/stuff";
import Coin from "../../../platform/thing/Coin";
import BusinessEntity from "../../../platform/idea/Business";
import { ContainerMixin } from "../../spatial/Container";
import {
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../security/__tests__/test-setup";
import {
  installBankingHarness,
  rewarmAccounts,
  teardownBankingHarness,
  asModule,
  DOOR_CALLERS,
} from "./banking-test-harness";

const DAVE = "/platform/agent/Avatar/dave";
const BAR = "/test/business/bar";

class TestOwner extends Idea {
  static _mixinName = "TestOwner";
}
class Hands extends ContainerMixin(Idea) {
  static _mixinName = "Hands";
}

const zm = (n: number) => Money.of(n, BankingApi.compactCurrency());

async function asActor<T>(path: string, fn: () => Promise<T>): Promise<T> {
  const actor = makeStuffAtPath(() => new TestOwner(), path);
  return withRootContext(null, "bootstrap.reserve.test", () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  });
}

/** Layer Schedule rows over the harness's setting stub. */
function withRows(rows: Record<string, string>): void {
  const current = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, "setting").mockImplementation((k: string) => rows[k] ?? current(k));
}

describe("the floor (D3)", () => {
  beforeEach(async () => {
    installBankingHarness();
    await rewarmAccounts();
  });
  afterEach(() => teardownBankingHarness());

  it("⭐ refuses a posting that would take a real account below zero — whole, at the chokepoint, cache untouched", async () => {
    // Supplier terms have NO upstream solvency check (the shop pays what it
    // owes) — so they reach the chokepoint, and the chokepoint refuses.
    const terms = (from: string, n: number): Promise<string> =>
      asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms(from, "acct-supplier", zm(n), "terms"));
    await BankingApi.mint("acct-seller", zm(10), "harness");
    await expect(terms("acct-seller", 40)).rejects.toMatchObject({ reason: "insufficient-funds" });
    expect(asSystem(() => BankingApi.balanceOf("acct-seller")).minor).toBe(10);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
    // Within its means, it posts.
    await terms("acct-seller", 10);
    expect(asSystem(() => BankingApi.balanceOf("acct-seller")).minor).toBe(0);
  });

  it("an account the ledger has never seen holds nothing — it cannot pay", async () => {
    await expect(
      asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms("acct-ghost", "acct-supplier", zm(40), "terms")),
    ).rejects.toMatchObject({ reason: "insufficient-funds" });
  });

  it("⭐ a wage the employer cannot cover is REFUSED, never paid into the red", async () => {
    await BankingApi.mint("acct-bar", zm(10), "harness");
    await asActor(DAVE, () =>
      BankingApi.ensureVenueAccount(DAVE, BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency()),
    );
    await expect(BankingApi.payWage("acct-bar", DAVE, zm(20))).rejects.toThrow(/holds less than/);
    expect(asSystem(() => BankingApi.balanceOf("acct-bar")).minor).toBe(10);
    await BankingApi.payWage("acct-bar", DAVE, zm(10));
    expect(asSystem(() => BankingApi.balanceOf("acct-bar")).minor).toBe(0);
  });
});

describe("the four kinds (D2)", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => teardownBankingHarness());

  it("advance / repayment / appropriation / escheat are real→real and conserve", async () => {
    await BankingApi.mint("acct-a", zm(100), "harness");
    // The Api has no generic poster; the kinds are exercised through the
    // rules that post them below. Here: the vocabulary is closed and the
    // sentinel rule holds for each (a mint's sentinel on an advance fails).
    const { BankTransaction } = await import("../Transaction");
    for (const kind of ["advance", "repayment", "appropriation", "escheat"] as const) {
      expect(() =>
        BankTransaction.assertConserving(kind, [
          { from: "acct-a", to: "acct-b", amount: 10, currency: BankingApi.compactCurrency() },
        ]),
      ).not.toThrow();
      expect(() =>
        BankTransaction.assertConserving(kind, [
          { from: Account.ISSUANCE, to: "acct-b", amount: 10, currency: BankingApi.compactCurrency() },
        ]),
      ).toThrow(/real accounts/);
    }
  });
});

describe("disburse — cash genesis is a withdrawal (D9)", () => {
  beforeEach(() => {
    installBankingHarness();
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => {
        const coin = new Coin();
        coin._stampForTesting({ currency: "zorkmid" });
        return coin;
      }, path)) as unknown as typeof StuffApi.clone);
  });
  afterEach(() => teardownBankingHarness());

  it("moves balance into coin without moving supply, and refuses below the floor", async () => {
    // Coin is whole zorkmids: 40 and 25 zorkmids, in hundredths.
    await BankingApi.mint("acct-t", zm(4000), "harness");
    const supply = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;
    const hands = makeStuffAtPath(() => new Hands(), "/test/hands");
    const coin = await asModule(DOOR_CALLERS.contractLogic, () => BankingApi.disburse("acct-t", hands, zm(2500), "arrival"));
    expect(coin).toBeDefined();
    expect(asSystem(() => BankingApi.balanceOf("acct-t")).minor).toBe(1500);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supply);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
    await expect(asModule(DOOR_CALLERS.contractLogic, () => BankingApi.disburse("acct-t", hands, zm(1600), "arrival"))).rejects.toThrow(/holds less than/);
  });
});

describe("the perpetual rule (D9)", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => teardownBankingHarness());

  it("buys up to money-per-active-member × active members into the treasury, and never redeems", async () => {
    withRows({ [AppSettingKeys.reserveMoneyPerActiveMember]: "2000" });
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(3);
    const first = await BankingApi.reconcilePerpetual(BankingApi.compactCurrency());
    // The dial is whole zorkmids a member; the target is minor (D14).
    expect(first.target).toBe(600000);
    expect(first.minted).toBe(600000);
    const treasury = await BankingApi.treasuryAccountId(BankingApi.compactCurrency());
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(600000);
    // Idempotent at the same target.
    const again = await BankingApi.reconcilePerpetual(BankingApi.compactCurrency());
    expect(again.minted).toBe(0);
    // Fewer members: NEVER redeems.
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(1);
    const fewer = await BankingApi.reconcilePerpetual(BankingApi.compactCurrency());
    expect(fewer.minted).toBe(0);
    expect(fewer.outstanding).toBe(600000);
    // More members: buys the difference only.
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(4);
    const more = await BankingApi.reconcilePerpetual(BankingApi.compactCurrency());
    expect(more.minted).toBe(200000);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(800000);
    // The treasury's own account is at the Central Bank.
    const rows = await BankingApi.accountsOf();
    void rows;
    expect(await BankingApi.custodianOf(treasury)).toBe(Account.CENTRAL_BANK_INSTITUTION);
  });
});

describe("appropriate (D9)", () => {
  beforeEach(() => {
    installBankingHarness();
    // Whoever acts here is the Minister: who may not is CoffersRight.test's.
    vi.spyOn(CompactApi, "holdsOffice").mockImplementation(async (_who, office) => office === "minister-of-finance");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("moves treasury → the payee's primary without moving supply; refuses below the floor", async () => {
    withRows({ [AppSettingKeys.reserveMoneyPerActiveMember]: "1000" });
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(1);
    const bar = await asActor(BAR, () =>
      BankingApi.ensureVenueAccount(BAR, BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency()),
    );
    await asActor("/platform/agent/Avatar/minister", () =>
      BankingApi.appropriate(BAR, zm(300), "a grant"),
    );
    const treasury = await BankingApi.treasuryAccountId(BankingApi.compactCurrency());
    expect(asSystem(() => BankingApi.balanceOf(bar)).minor).toBe(300);
    // The dial buys 1000 zorkmids (100000 minor); 300 minor moved out.
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(99700);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(100000);
    const rows = await asSystem(() => BankingApi.entriesFor(bar));
    expect(rows.find((r) => r.kind === "appropriation")?.category).toBe("appropriation");
    await expect(BankingApi.appropriate(BAR, zm(99701), "too much")).rejects.toThrow(/holds less than/);
  });

  it("⭐ hiring D12: a business that has never traded has its account opened by the shipped door, then the leg lands", async () => {
    withRows({ [AppSettingKeys.reserveMoneyPerActiveMember]: "1000" });
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(1);
    const COMPANY = "/test/business/company";
    const company = makeStuffAtPath(() => new BusinessEntity(), COMPANY);
    company.banksAt = BankingApi.defaultCustodianBank();
    expect(await BankingApi.primaryAccountIdOf(COMPANY)).toBeNull();
    await asActor("/platform/agent/Avatar/minister", () =>
      BankingApi.appropriate(COMPANY, zm(300), "founding capital"),
    );
    const account = await BankingApi.primaryAccountIdOf(COMPANY);
    expect(account).not.toBeNull();
    const rows = await asSystem(() => BankingApi.entriesFor(account!));
    const leg = rows.find((r) => r.kind === "appropriation");
    expect(leg?.amount).toBe(300);
    // G5: the opening advance may also land, so the balance is a floor.
    expect(asSystem(() => BankingApi.balanceOf(account!)).minor).toBeGreaterThanOrEqual(300);
  });

  it("…and a payee that is no business still has no account to receive into", async () => {
    withRows({ [AppSettingKeys.reserveMoneyPerActiveMember]: "1000" });
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(1);
    makeStuffAtPath(() => new TestOwner(), "/test/owner/nobody");
    await expect(
      asActor("/platform/agent/Avatar/minister", () =>
        BankingApi.appropriate("/test/owner/nobody", zm(10), "a grant"),
      ),
    ).rejects.toThrow(/has no account to receive into/);
  });
});

/**
 * The Governor, acting (money-sweep D7): the reserve's hand-typed doors
 * check the seat where the money moves, so the officer is the acting
 * author and holds the office.
 */
function seatGovernor(seated = true): void {
  vi.spyOn(ExecutionContextApi, "getActingAuthor").mockReturnValue({ name: "the governor" });
  vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(seated);
}

describe("the override (D9)", () => {
  beforeEach(async () => {
    installBankingHarness();
    await rewarmAccounts();
    seatGovernor();
  });
  afterEach(() => teardownBankingHarness());

  it("mints on the record with a reason; refuses without one", async () => {
    await expect(asModule(DOOR_CALLERS.overrideController, () => BankingApi.override("acct-x", zm(5), "   "))).rejects.toThrow(/reason/);
    await asModule(DOOR_CALLERS.overrideController, () => BankingApi.override("acct-x", zm(5), "the bar froze on a bug"));
    const rows = await asSystem(() => BankingApi.entriesFor("acct-x"));
    const row = rows.find((r) => r.kind === "mint");
    expect(row?.category).toBe("override");
    expect(row?.memo).toBe("the bar froze on a bug");
    const d = await BankingApi.reserveDashboard(BankingApi.compactCurrency());
    expect(d.overridesOutstanding).toBe(5);
  });

  it("⭐ checks the seat where the money moves, and names its caller (money-sweep D7)", async () => {
    // Off the seat: refused at the logic, nothing posts.
    vi.mocked(CompactApi.holdsOffice).mockResolvedValue(false);
    await expect(
      asModule(DOOR_CALLERS.overrideController, () => BankingApi.override("acct-x", zm(5), "a gift")),
    ).rejects.toThrow(/only the Governor/);
    // Nobody acting: refused (the override is a person's act).
    vi.mocked(ExecutionContextApi.getActingAuthor).mockReturnValue(null);
    vi.mocked(CompactApi.holdsOffice).mockResolvedValue(true);
    await expect(
      asModule(DOOR_CALLERS.overrideController, () => BankingApi.override("acct-x", zm(5), "a gift")),
    ).rejects.toThrow(/only the Governor/);
    // Seated, but from anywhere but the override verb: the door's gate.
    vi.mocked(ExecutionContextApi.getActingAuthor).mockReturnValue({ name: "the governor" });
    expect(() => BankingApi.override("acct-x", zm(5), "a gift")).toThrow(/denied/);
    expect(await asSystem(() => BankingApi.entriesFor("acct-x"))).toEqual([]);
  });
});

describe("the retirement — the override's inverse (test-world-lifecycle D10)", () => {
  beforeEach(async () => {
    installBankingHarness();
    await rewarmAccounts();
    seatGovernor();
  });
  afterEach(() => teardownBankingHarness());

  it("drains on the record with a reason: the balance and the supply fall by the amount, one ledger row", async () => {
    const currency = BankingApi.compactCurrency();
    await asModule(DOOR_CALLERS.overrideController, () => BankingApi.override("acct-x", zm(50), "staging"));
    const before = BankingApi.moneySupply(currency).minor;
    const rowsBefore = (await asSystem(() => BankingApi.entriesFor("acct-x"))).length;
    await asModule(DOOR_CALLERS.retireController, () => BankingApi.retire("acct-x", zm(20), "a test run's mint, returned"));
    expect(asSystem(() => BankingApi.balanceOf("acct-x")).minor).toBe(30);
    expect(BankingApi.moneySupply(currency).minor).toBe(before - 20);
    const rows = await asSystem(() => BankingApi.entriesFor("acct-x"));
    expect(rows.length).toBe(rowsBefore + 1);
    const row = rows.find((r) => r.kind === "drain");
    expect(row?.category).toBe("retire");
    expect(row?.memo).toBe("a test run's mint, returned");
    const d = await BankingApi.reserveDashboard(currency);
    expect(d.retiredOnRecord).toBe(20);
    expect(d.overridesOutstanding).toBe(50);
  });

  it("⛔ refuses more than the account holds, and posts nothing", async () => {
    await asModule(DOOR_CALLERS.overrideController, () => BankingApi.override("acct-x", zm(5), "staging"));
    const supply = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;
    const rows = (await asSystem(() => BankingApi.entriesFor("acct-x"))).length;
    await expect(asModule(DOOR_CALLERS.retireController, () => BankingApi.retire("acct-x", zm(6), "too much"))).rejects.toMatchObject({
      name: "Refusal",
      reason: "retire-over-balance",
    });
    expect(asSystem(() => BankingApi.balanceOf("acct-x")).minor).toBe(5);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supply);
    expect((await asSystem(() => BankingApi.entriesFor("acct-x"))).length).toBe(rows);
  });

  it("refuses an account that holds nothing, and an empty reason", async () => {
    await expect(asModule(DOOR_CALLERS.retireController, () => BankingApi.retire("acct-nobody", zm(1), "why"))).rejects.toMatchObject({
      reason: "retire-over-balance",
    });
    await asModule(DOOR_CALLERS.overrideController, () => BankingApi.override("acct-x", zm(5), "staging"));
    await expect(asModule(DOOR_CALLERS.retireController, () => BankingApi.retire("acct-x", zm(1), "  "))).rejects.toThrow(/reason/);
    await expect(asModule(DOOR_CALLERS.retireController, () => BankingApi.retire("acct-x", zm(0), "nothing"))).rejects.toMatchObject({ reason: "reserve-bad-amount" });
  });
});

describe("the price index (D20)", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => teardownBankingHarness());

  it("reads par over a basket whose counter does not exist", async () => {
    withRows({ [AppSettingKeys.reserveIndexBasket]: "/test/nowhere/counter" });
    const index = await BankingApi.priceIndex();
    expect(index.percent).toBe(100);
    expect(index.lines).toEqual([]);
  });

  it("⭐ stands an unvisited basket counter up and prices it (the scan sweep)", async () => {
    withRows({ [AppSettingKeys.reserveIndexBasket]: "/test/far/counter" });
    const counter = {
      pricedKeys: () => ["/test/far/thing"],
      basePriceFor: () => 10,
      priceFor: () => 12,
    };
    const { MixinApi } = await import("../../../api/mixin");
    vi.spyOn(MixinApi, "isPricedOffer").mockImplementation(((x: unknown) => x === counter) as never);
    const stood = vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) =>
      p === "/test/far/counter" ? counter : null) as never);
    const index = await BankingApi.priceIndex();
    expect(stood).toHaveBeenCalledWith("/test/far/counter");
    expect(index.lines).toHaveLength(1);
    expect(index.percent).toBe(120);
  });
});
