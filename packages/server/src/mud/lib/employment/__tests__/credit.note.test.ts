/**
 * The Arrival Note, the standing facility and the wage refusal (economic
 * bootstrap W6, D9/D10/D18): a member's note is a `note` row, coin in
 * hand disbursed from the treasury (never a mint) and a paper filed at
 * `/home/<key>/papers/arrival-note`; the first wage discharges it on the
 * row and the paper; a business's first account is funded by a 0% loan
 * from the treasury; a wage the house cannot cover is refused onto the
 * book with the worker as creditor, paid first next time; with a working-
 * capital line earned, the house draws and pays.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi, Money } from "../../../api/banking";
import type { Charge } from "../../../api/banking";
import { ContractApi } from "../../../api/contract";
import { EmploymentApi } from "../../../api/employment";
import { DocumentApi } from "../../../api/document";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../config/AppSettings";
import { PlayerApi } from "../../../api/player";
import { WorldClockApi } from "../../../api/worldclock";
import { ExecutionContextApi } from "../../../api/execution-context";
import { ContainmentApi } from "../../../api/containment";
import { StuffApi } from "../../../api/stuff";
import { Quantity } from "../../quantity";
import { Idea } from "../../stuff/Idea";
import { EmployedMixin } from "../Employed";
import { Employment } from "../Employment";
import { ContainerMixin } from "../../spatial/Container";
import BusinessEntity from "../../../platform/idea/Business";
import BankCounter from "../../../platform/thing/BankCounter";
import StockBase from "../../retail/Stock";
import Coin from "../../../platform/thing/Coin";
import PaymentCard from "../../../platform/thing/PaymentCard";
import type { Stuff } from "../../stuff/Stuff";
import {
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  onGround,
  teardownBankingHarness,
  col,
  onceAfterRead,
  seedRow,
} from "../../banking/__tests__/banking-test-harness";
// The counter mechanism is kernel substrate; the instanceable twin is
// the shopkeeping pack's, which the kernel may not import. A local
// fixture over the base is the whole of what these tests need.
class Stock extends StockBase {}

const NEWCOMER = "/platform/agent/Avatar/newbie";
const SHOP = "/test/note/shop/idea/outfit";
const SHOP_COUNTER = "/test/note/shop/thing/counter";
const BANK = "/test/note/bank/idea/business";
const BANK_COUNTER = "/test/note/bank/thing/counter";
const GAME_DAY_S = 86_400;

class Hand extends EmployedMixin(Idea) {
  static _mixinName = "UnpaidHand";
}

class Hands extends ContainerMixin(Idea) {
  static _mixinName = "Hands";
}

const zm = (n: number) => Money.of(n, BankingApi.compactCurrency());
let gameNow = 100_000;

async function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "credit.note.test", () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

function withRows(rows: Record<string, string>): void {
  const current = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, "setting").mockImplementation((k: string) => rows[k] ?? current(k));
}

function cardHolder(path: string, accountId: string): Hands {
  const who = makeStuffAtPath(() => new Hands(), path);
  const card = makeStuffAtPath(() => new PaymentCard(), `${path}/card`);
  const pay = card.ensureCredential("payment");
  pay.linkAccount(accountId);
  pay.setActiveAccount(accountId);
  ContainmentApi.move(card as never, who as never);
  return who;
}

let bankCounter: BankCounter;

function standUpBank(charter: boolean): BusinessEntity {
  const bank = makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.banksAt = "goodkin";
    b.operatingLocations = [BANK_COUNTER];
    if (charter) b.setCharter(["bank"]);
    return b;
  }, BANK);
  bankCounter = makeStuffAtPath(() => {
    const c = new BankCounter();
    c.setCorpoKey("goodkin");
    c.terms = { loanRatePerGameYear: 0.05, repaymentShare: 0.25 };
    return c;
  }, BANK_COUNTER);
  return bank;
}

function standUpShop(openingAdvance = 0, shippedBy: string | null = "test-pack"): BusinessEntity {
  if (shippedBy !== null) seedRow({ path: SHOP, class: "/platform/idea/Business", sourcePack: shippedBy });
  const shop = makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.banksAt = "goodkin";
    // ⭐ The advance is the house's own row's (money-sweep W10) — none by default.
    b.setOpeningAdvance(openingAdvance);
    b.operatingLocations = [SHOP_COUNTER];
    b.positions = [{ key: "keeper", label: "keeping", wageRate: 10 }];
    return b;
  }, SHOP);
  makeStuffAtPath(() => {
    const s = new Stock();
    s.stockLines = [];
    return s;
  }, SHOP_COUNTER);
  return shop;
}

describe("the Arrival Note and the standing facility", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    gameNow = 100_000;
    vi.spyOn(WorldClockApi, "getNow").mockImplementation(() => Quantity.of(gameNow, "s"));
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(2);
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => {
        const coin = new Coin();
        coin._stampForTesting({ currency: "zorkmid" });
        return coin;
      }, path)) as unknown as typeof StuffApi.clone);
    withRows({
      [AppSettingKeys.reserveMoneyPerActiveMember]: "1000",
      [AppSettingKeys.treasuryArrivalPrincipal]: "20",
      [AppSettingKeys.treasuryNoteDischargeGameDays]: "30",
      [AppSettingKeys.reserveLadderLoansRequired]: "0",
      [AppSettingKeys.reserveLadderWorkingCapitalCap]: "500",
      [AppSettingKeys.reserveRepaymentShareMin]: "0.1",
      [AppSettingKeys.reserveRepaymentShareMax]: "0.5",
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("⭐ issueNote: a `note` row, twenty in hand from the treasury (no mint), a paper filed in the member's papers", async () => {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const supply0 = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;
    const issued = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;
    // The dials are whole zorkmids; the ledger is hundredths (D14).
    expect(issued.principal).toBe(2000);
    expect(issued.paperPath).toBe("/home/newbie/papers/arrival-note");
    // Coin in hand — disbursed from the treasury: the perpetual bought 2000
    // (two members at 1000), the treasury then holds 1980; supply grew by
    // the perpetual ONLY, never by the note.
    const coin = newbie.getContents().filter((c) => c instanceof Coin);
    expect(coin.length).toBeGreaterThan(0);
    const treasury = await BankingApi.treasuryAccountId(BankingApi.compactCurrency());
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(198000);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supply0 + 200000);
    // The row.
    const row = await asSystem(() => ContractApi.contractById(issued.contractId));
    expect(row?.kind).toBe("note");
    expect(row?.issuer).toEqual({ kind: "player", templatePath: NEWCOMER });
    expect(row?.holder).toEqual({ kind: "organization", templatePath: "/compact/executive/organization/treasury" });
    expect(row?.terms?.ratePerGameYear).toBe(0);
    expect(row?.terms?.dischargeOnFirstWage).toBe(true);
    expect(row?.owedMinor).toBe(2000);
    // The paper, in the member's own record store, in words with NO digits
    // in the face (the no-gauge rule), and no recourse.
    const paper = await as(newbie, () => DocumentApi.read("/home/newbie/papers/arrival-note")); // the member reads their own (privacy-holes D3)
    expect(paper?.kind).toBe("instrument");
    expect(paper?.owner).toBe("/home/newbie");
    const face = String((paper?.data as { face?: string }).face);
    expect(face).toMatch(/Arrival Note/);
    expect(face).toMatch(/Rate: none/);
    expect(face).toMatch(/Recourse: none beyond the security/);
    expect(face).toMatch(/No labor is ever owed/);
    // …and `wallet`'s line.
    const lines = await asSystem(() => ContractApi.instrumentsOf(NEWCOMER));
    expect(lines.map((l) => l.words)).toEqual([
      "You hold an Arrival Note for twenty zorkmids, at no interest, to the Treasury.",
    ]);
    // Idempotent.
    const again = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    expect(again.ok).toBe(false);
  });

  it("⭐ the first wage discharges the note: the row settles, the paper says so, `wallet` no longer lists it", async () => {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const issued = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    if (!issued.ok) throw new Error("no note");
    const discharged = await ContractApi.onWageLanded(NEWCOMER);
    expect(discharged).toEqual([issued.contractId]);
    const row = await asSystem(() => ContractApi.contractById(issued.contractId));
    expect(row?.state).toBe("settled");
    expect(row?.owedMinor).toBe(0);
    expect((await asSystem(() => ContractApi.eventsFor(issued.contractId))).map((e) => e.event)).toEqual(["advanced", "discharged"]);
    const paper = await as(newbie, () => DocumentApi.read("/home/newbie/papers/arrival-note")); // the member reads their own (privacy-holes D3)
    expect(String((paper?.data as { history?: string[] }).history?.[0])).toMatch(/Discharged: the first wage was earned/);
    expect(await asSystem(() => ContractApi.instrumentsOf(NEWCOMER))).toEqual([]);
    // A second wage discharges nothing.
    expect(await ContractApi.onWageLanded(NEWCOMER)).toEqual([]);
  });

  it("⭐ a recovered note reads the member's balance as the world, inside another's command (privacy-holes W4)", async () => {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const stranger = makeStuffAtPath(() => new Hands(), "/platform/agent/Avatar/stranger");
    const card = makeStuffAtPath(() => new PaymentCard(), `${NEWCOMER}/card`);
    ContainmentApi.move(card as never, newbie as never);
    const acct = await as(newbie, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
    await BankingApi.mint(acct, zm(500), "harness");
    const issued = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    if (!issued.ok) throw new Error("no note");
    // The stranger may not read the member's balance themselves…
    await expect(as(stranger, async () => BankingApi.balanceOf(acct))).rejects.toMatchObject({
      reason: "accounts-not-yours",
    });
    // …but the recovery inside the stranger's command reads it as the
    // world, and takes what the balance holds toward the note.
    expect(await as(stranger, () => ContractApi.recoverNote(NEWCOMER))).toBe(500);
    expect(asSystem(() => BankingApi.balanceOf(acct)).minor).toBe(0);
  });

  it("⭐ an append inside ANOTHER party's command reads the paper as the world and keeps its history (privacy-holes W1)", async () => {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const stranger = makeStuffAtPath(() => new Hands(), "/platform/agent/Avatar/stranger");
    const issued = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    if (!issued.ok) throw new Error("no note");
    // The stranger may not read the member's papers themselves…
    await expect(as(stranger, () => DocumentApi.read("/home/newbie/papers/arrival-note"))).rejects.toMatchObject({
      reason: "document-read-denied",
    });
    // …but the machine appending to them inside the stranger's command does,
    // as the world, and the discharge line lands on the member's paper.
    const original = DocumentApi.read.bind(DocumentApi);
    const systems: Array<string | null> = [];
    const spied = vi.spyOn(DocumentApi, "read").mockImplementation(async (path: string) => {
      systems.push(ExecutionContextApi.actingSystem());
      return original(path);
    });
    expect(await as(stranger, () => ContractApi.onWageLanded(NEWCOMER))).toEqual([issued.contractId]);
    spied.mockRestore();
    expect(systems).toContain("papers");
    const paper = await as(newbie, () => DocumentApi.read("/home/newbie/papers/arrival-note"));
    expect(String((paper?.data as { history?: string[] }).history?.[0])).toMatch(/Discharged: the first wage was earned/);
  });

  it("⭐ a paper that cannot be read is never rewritten without its history — the failure is thrown (D96)", async () => {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const issued = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    if (!issued.ok) throw new Error("no note");
    const before = await as(newbie, () => DocumentApi.read("/home/newbie/papers/arrival-note"));
    vi.spyOn(DocumentApi, "read").mockRejectedValue(new Error("the store is down"));
    const saved = vi.spyOn(DocumentApi, "saveInstrument");
    await expect(as(newbie, () => ContractApi.onWageLanded(NEWCOMER))).rejects.toThrow(/the store is down/);
    expect(saved).not.toHaveBeenCalled();
    vi.mocked(DocumentApi.read).mockRestore();
    const after = await as(newbie, () => DocumentApi.read("/home/newbie/papers/arrival-note"));
    expect(after?.data).toEqual(before?.data);
  });

  it("the lazy discharge: past the Schedule's game-days active, the note is forgiven on any read", async () => {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const issued = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    if (!issued.ok) throw new Error("no note");
    gameNow += 29 * GAME_DAY_S;
    expect((await asSystem(() => ContractApi.instrumentsOf(NEWCOMER))).length).toBe(1);
    gameNow += 2 * GAME_DAY_S;
    expect(await asSystem(() => ContractApi.instrumentsOf(NEWCOMER))).toEqual([]);
    expect((await asSystem(() => ContractApi.contractById(issued.contractId)))?.state).toBe("settled");
  });

  it("⭐ a house whose row names no opening advance opens on NOTHING (money-sweep W10)", async () => {
    standUpBank(true);
    const shop = standUpShop();
    const account = await EmploymentApi.operatingAccountOf(shop);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(0);
    expect(await asSystem(() => ContractApi.instrumentsOf(SHOP))).toEqual([]);
    expect((await ContractApi.treasuryPaper(BankingApi.compactCurrency())).openingAdvancesOwed).toBe(0);
    // Asked again, still nothing: no global dial stands behind it.
    expect(await ContractApi.openingAdvance(SHOP)).toMatchObject({ ok: false, reason: "no-facility" });
  });

  it("⭐ the Treasury advances only a house a pack ships: a row written in the world, naming its own figure, opens on nothing", async () => {
    standUpBank(true);
    const shop = standUpShop(500, null);
    seedRow({ path: SHOP, class: "/platform/idea/Business" });
    const account = await EmploymentApi.operatingAccountOf(shop);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(0);
    expect(await ContractApi.openingAdvance(SHOP)).toMatchObject({ ok: false, reason: "no-facility" });
  });

  it("⭐ the standing facility: a business's first account is funded by a 0% loan from the treasury, once — sized by its own row", async () => {
    standUpBank(true);
    const shop = standUpShop(500);
    const supply0 = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;
    const account = await EmploymentApi.operatingAccountOf(shop);
    // In hundredths: the dials say 500 and 1000 zorkmids (D14).
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(50000);
    // Supply: the perpetual bought 2000; the advance moved 500 of it.
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supply0 + 200000);
    const treasury = await BankingApi.treasuryAccountId(BankingApi.compactCurrency());
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(150000);
    const rows = await asSystem(() => BankingApi.entriesFor(account));
    expect(rows.find((r) => r.kind === "advance")?.category).toBe("advance");
    const lines = await asSystem(() => ContractApi.instrumentsOf(SHOP));
    expect(lines).toHaveLength(1);
    expect(lines[0]?.words).toMatch(/You owe the Treasury five hundred zorkmids at no interest \(the Treasury's opening advance\)/);
    // A second touch of the account advances nothing more.
    await EmploymentApi.operatingAccountOf(shop);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(50000);
    // The treasury's book reads it.
    const paper = await ContractApi.treasuryPaper(BankingApi.compactCurrency());
    expect(paper.openingAdvancesOwed).toBe(50000);
    // …and it repays like any loan: a sale takes the share.
    const patronAcct = await BankingApi.ensureVenueAccount("/platform/agent/Avatar/patron", BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
    await BankingApi.mint(patronAcct, zm(100000), "harness");
    const patron = cardHolder("/platform/agent/Avatar/patron", patronAcct);
    const sale: Charge = { amount: zm(10000), reason: "a sale", presented: true, payeeAccountId: account, category: "sales" };
    await as(patron, () => BankingApi.settle(sale, { kind: "credential" }));
    // The reserve's minimum share (a tenth) came back to the treasury.
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(151000);
    expect((await ContractApi.treasuryPaper(BankingApi.compactCurrency())).openingAdvancesOwed).toBe(49000);
  });

  it("⭐ an advance refused while the treasury is short stays OWED — asked again at the next touch, even after a sale (#337)", async () => {
    standUpBank(true);
    const shop = standUpShop(500);
    // Boot: nobody active yet, so the perpetual has bought nothing.
    const members = vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(0);
    const account = await EmploymentApi.operatingAccountOf(shop);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(0);
    // A sale lands first: the account has history now.
    const patronAcct = await BankingApi.ensureVenueAccount("/platform/agent/Avatar/patron", BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
    await BankingApi.mint(patronAcct, zm(100000), "harness");
    const patron = cardHolder("/platform/agent/Avatar/patron", patronAcct);
    const sale: Charge = { amount: zm(1000), reason: "a sale", presented: true, payeeAccountId: account, category: "sales" };
    await as(patron, () => BankingApi.settle(sale, { kind: "credential" }));
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(1000);
    // Members arrive; the next touch of the account is lent what is owed.
    members.mockResolvedValue(2);
    await EmploymentApi.operatingAccountOf(shop);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(51000);
    // …once.
    await EmploymentApi.operatingAccountOf(shop);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(51000);
  });

  it("⭐ three asks in the same tick still advance ONCE (sugar drive: a house took three)", async () => {
    standUpBank(true);
    const shop = standUpShop(500);
    const [account] = await Promise.all([
      EmploymentApi.operatingAccountOf(shop),
      EmploymentApi.operatingAccountOf(shop),
      EmploymentApi.operatingAccountOf(shop),
    ]);
    expect(asSystem(() => BankingApi.balanceOf(account!)).minor).toBe(50000);
    expect(await asSystem(() => ContractApi.instrumentsOf(SHOP))).toHaveLength(1);
  });

  it("⭐ a wage the house cannot cover is REFUSED onto the book with the worker as creditor; the next settlement pays arrears first", async () => {
    standUpBank(true);
    withRows({ [AppSettingKeys.reserveLadderLoansRequired]: "1" });
    const shop = standUpShop();
    const account = await EmploymentApi.operatingAccountOf(shop);
    await BankingApi.mint(account, zm(12), "harness");
    const workerKey = "/platform/agent/Avatar/tolla";
    await BankingApi.ensureVenueAccount(workerKey, BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
    const refused = await EmploymentApi.payHouseWage(shop, workerKey, 20);
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.reason).toBe("insufficient-funds");
    expect(refused.detail).toMatch(/one repaid inventory loans? (is|are) required; you have zero/);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(12);
    expect(shop.getPayrollArrears()).toEqual([{ workerKey, amountMinor: 20, at: gameNow }]);
    // The house earns; the next wage pays the arrear FIRST.
    await BankingApi.mint(account, zm(40), "harness");
    const paid = await EmploymentApi.payHouseWage(shop, workerKey, 10);
    expect(paid.ok).toBe(true);
    if (paid.ok) expect(paid.paidMinor).toBe(30);
    expect(shop.getPayrollArrears()).toEqual([]);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(22);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).overdraft).toBe(0);
  });

  it("⭐⭐ the unpaid hand: works on past one refusal, walks off past the stand and SAYS so, and the seat opens (sugar D10)", async () => {
    standUpBank(true);
    withRows({
      [AppSettingKeys.reserveLadderLoansRequired]: "1",
      [AppSettingKeys.employmentUnpaidStandGameDays]: "3",
    });
    const shop = standUpShop();
    const handKey = "/test/note/shop/agent/hand";
    onGround("/test/note/shop");
    shop.rosterSlots = [{ positionKey: "keeper", assignee: handKey, schedule: [] }] as never;
    const hand = makeStuffAtPath(() => new Hand(), handKey);
    const shift = (since: number) =>
      Employment.of({ organizationPath: SHOP, positionKey: "keeper", status: "on-shift", hiredAt: 0, onShiftSince: since });
    hand.employments = [shift(gameNow).serialize()];
    expect(shop.openingsFor("keeper")).toBe(0);

    // The first refusal: on the book, and the hand works on.
    gameNow += 8 * 3_600;
    await EmploymentApi.settleShiftWage(shop, handKey, shift(gameNow - 8 * 3_600));
    // 10 zorkmids an hour × 8 hours, in hundredths.
    expect(shop.arrearsOwedTo(handKey)).toEqual({ amountMinor: 8000, oldestAtS: gameNow });
    expect(hand.getEmployment(SHOP)?.status).toBe("on-shift");

    // Three game days on, still unpaid: they walk off, and say so.
    gameNow += 3 * GAME_DAY_S;
    // (A shift end claims the shift before it settles; one left open would be
    // settled by the walking off itself, D206.)
    hand.employments = [shift(gameNow).withStatus("off-shift", null).serialize()];
    await EmploymentApi.settleShiftWage(shop, handKey, shift(gameNow - 8 * 3_600));
    expect(shop.arrearsOwedTo(handKey)?.amountMinor).toBe(16000);
    expect(hand.getEmployment(SHOP)?.status).toBe("quit");
    // (an offstage hand has no room to say it in; the wire drive hears it)
    // The roster still names them; the seat is a vacancy.
    expect(shop.openingsFor("keeper")).toBe(1);
  });

  it("⭐ a hand nobody is standing near is LOADED to decide — not skipped (sugar drive 7: the island estate)", async () => {
    standUpBank(true);
    withRows({
      [AppSettingKeys.reserveLadderLoansRequired]: "1",
      [AppSettingKeys.employmentUnpaidStandGameDays]: "3",
    });
    const shop = standUpShop();
    const handKey = "/test/note/shop/agent/far-hand";
    onGround("/test/note/shop");
    shop.rosterSlots = [{ positionKey: "keeper", assignee: handKey, schedule: [] }] as never;
    const hand = makeStuffAtPath(() => new Hand(), handKey);
    const shift = (since: number) =>
      Employment.of({ organizationPath: SHOP, positionKey: "keeper", status: "on-shift", hiredAt: 0, onShiftSince: since });
    hand.employments = [shift(gameNow).serialize()];
    // Not resident: the index read misses; the load-on-use read finds them.
    const live = StuffApi.findByTemplatePath.bind(StuffApi);
    vi.spyOn(StuffApi, "findByTemplatePath").mockImplementation(((p: string) =>
      p === handKey ? null : live(p)) as never);
    const load = StuffApi.singleton.bind(StuffApi);
    const loads = vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) =>
      p === handKey ? hand : load(p)) as never);
    gameNow += 8 * 3_600;
    await EmploymentApi.settleShiftWage(shop, handKey, shift(gameNow - 8 * 3_600));
    gameNow += 3 * GAME_DAY_S;
    await EmploymentApi.settleShiftWage(shop, handKey, shift(gameNow - 8 * 3_600));
    expect(loads).toHaveBeenCalledWith(handKey);
    expect(hand.getEmployment(SHOP)?.status).toBe("quit");
  });

  it("with a working-capital line earned, a short house DRAWS and pays", async () => {
    const bank = standUpBank(true);
    withRows({ [AppSettingKeys.reserveLadderLoansRequired]: "0" });
    const shop = standUpShop();
    const account = await EmploymentApi.operatingAccountOf(shop);
    const bankAccount = await EmploymentApi.operatingAccountOf(bank);
    await BankingApi.mint(bankAccount, zm(1000), "harness");
    await BankingApi.mint(account, zm(5), "harness");
    const workerKey = "/platform/agent/Avatar/tolla";
    await BankingApi.ensureVenueAccount(workerKey, BankingApi.defaultCustodianBank(), "", BankingApi.compactCurrency());
    const paid = await EmploymentApi.payHouseWage(shop, workerKey, 20);
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.drewMinor).toBe(15);
    expect(paid.paidMinor).toBe(20);
    expect(asSystem(() => BankingApi.balanceOf(account)).minor).toBe(0);
    const loans = (await asSystem(() => ContractApi.instrumentsOf(SHOP))).filter((l) => l.role === "owes");
    expect(loans).toHaveLength(1);
    expect(loans[0]?.rung).toBe(2);
    expect(col("bank_ledger").size).toBeGreaterThan(0);
  });

  /** A member with an account and what the treasury holds for them. */
  async function unclaimedOf(minor: number): Promise<{ newbie: Hands; acct: string; id: string }> {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const card = makeStuffAtPath(() => new PaymentCard(), `${NEWCOMER}/card`);
    ContainmentApi.move(card as never, newbie as never);
    const acct = await as(newbie, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
    const id = await ContractApi.writeUnclaimed(NEWCOMER, minor);
    if (!id) throw new Error("nothing written");
    return { newbie, acct, id };
  }

  const heldIn = (acct: string): number => asSystem(() => BankingApi.balanceOf(acct)).minor;
  const eventsOf = async (id: string): Promise<string[]> => (await asSystem(() => ContractApi.eventsFor(id))).map((e) => e.event);
  const balanced = (): boolean => BankingApi.reconcile(BankingApi.compactCurrency()).balanced;

  it("⭐⭐ two returns at once are paid ONCE what the Treasury held (turns 1)", async () => {
    const { acct, id } = await unclaimedOf(700);
    const paid = await Promise.all([ContractApi.reclaimUnclaimed(NEWCOMER), ContractApi.reclaimUnclaimed(NEWCOMER)]);
    expect(paid.sort((a, b) => a - b)).toEqual([0, 700]);
    expect(heldIn(acct)).toBe(700);
    expect((await eventsOf(id)).filter((e) => e === "reclaimed")).toHaveLength(1);
    expect(balanced()).toBe(true);
  });

  it("⭐ a payment that fails leaves the property held, and the next return is paid it", async () => {
    const { acct, id } = await unclaimedOf(700);
    vi.spyOn(BankingApi, "reclaim").mockRejectedValueOnce(new Error("the ledger is down"));
    await expect(ContractApi.reclaimUnclaimed(NEWCOMER)).rejects.toThrow(/ledger is down/);
    expect(await asSystem(() => ContractApi.contractById(id))).toMatchObject({ state: "open", owedMinor: 700, closedAt: 0 });
    expect(await ContractApi.reclaimUnclaimed(NEWCOMER)).toBe(700);
    expect(heldIn(acct)).toBe(700);
  });

  it("⭐ a crash as the money moves, before anything is written after it: the next return is not paid again", async () => {
    const { acct } = await unclaimedOf(700);
    const reclaim = BankingApi.reclaim.bind(BankingApi);
    let posted!: () => void;
    const moved = new Promise<void>((resolve) => (posted = resolve));
    // The posting lands and the caller never hears of it: the process is gone.
    const cut = vi.spyOn(BankingApi, "reclaim").mockImplementation((async (...args: Parameters<typeof reclaim>) => {
      await reclaim(...args);
      posted();
      return new Promise<never>(() => undefined);
    }) as never);
    void ContractApi.reclaimUnclaimed(NEWCOMER);
    await moved;
    cut.mockRestore();
    expect(heldIn(acct)).toBe(700);
    expect(await ContractApi.reclaimUnclaimed(NEWCOMER)).toBe(0);
    expect(heldIn(acct)).toBe(700);
    expect(balanced()).toBe(true);
  });

  it("⭐⭐ two recoveries of one note at once take it ONCE from the balance (turns 1)", async () => {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const card = makeStuffAtPath(() => new PaymentCard(), `${NEWCOMER}/card`);
    ContainmentApi.move(card as never, newbie as never);
    const acct = await as(newbie, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
    await BankingApi.mint(acct, zm(5000), "harness");
    const issued = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    if (!issued.ok) throw new Error("no note");
    const taken = await Promise.all([ContractApi.recoverNote(NEWCOMER), ContractApi.recoverNote(NEWCOMER)]);
    expect(taken.sort((a, b) => a - b)).toEqual([0, 2000]);
    expect(heldIn(acct)).toBe(3000);
    expect((await eventsOf(issued.contractId)).filter((e) => e === "recovered")).toHaveLength(1);
    expect(balanced()).toBe(true);
  });

  it("⭐ a wage landing as the note is recovered settles it once: discharged or recovered, never both (turns 1)", async () => {
    const newbie = makeStuffAtPath(() => new Hands(), NEWCOMER);
    const card = makeStuffAtPath(() => new PaymentCard(), `${NEWCOMER}/card`);
    ContainmentApi.move(card as never, newbie as never);
    const acct = await as(newbie, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
    await BankingApi.mint(acct, zm(5000), "harness");
    const issued = await as(newbie, () => ContractApi.issueNote(NEWCOMER));
    if (!issued.ok) throw new Error("no note");
    const between = onceAfterRead("contracts", (q) => q.kind === "note", () => ContractApi.recoverNote(NEWCOMER));
    expect(await ContractApi.onWageLanded(NEWCOMER)).toEqual([]);
    expect(between()).toBe(true);
    expect(await eventsOf(issued.contractId)).toEqual(["advanced", "recovered"]);
    expect(heldIn(acct)).toBe(3000);
  });
});
