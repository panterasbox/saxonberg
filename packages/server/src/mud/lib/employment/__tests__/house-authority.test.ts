/**
 * ⭐⭐ Authority over a house's money (money-sweep W5) — over the real
 * banking ledger (the in-memory harness):
 *
 *  - Q3 `house payroll`: only someone on the roster, only up to what the
 *    house owes them (drive 5);
 *  - Q3 the house card works only for someone who buys for the house — a
 *    card in anybody else's hand (a corpse's looter, a quit hand) pays
 *    nothing (drive 5);
 *  - Q2/PG6 the wage of a worker with no account is paid in coin into their
 *    hands at `clock off`, and one they were not there for is owed and paid
 *    in coin at their next `clock on` (the coin half of drive 4).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi, Money } from "../../../api/banking";
import type { Charge } from "../../../api/banking";
import { EmploymentApi } from "../../../api/employment";
import { ContractApi } from "../../../api/contract";
import { PlayerApi } from "../../../api/player";
import { StuffApi } from "../../../api/stuff";
import { MixinApi } from "../../../api/mixin";
import { ContainmentApi } from "../../../api/containment";
import { WorldClockApi } from "../../../api/worldclock";
import { ExecutionContextApi } from "../../../api/execution-context";
import { Quantity } from "../../quantity";
import { Idea } from "../../stuff/Idea";
import Place from "../../stuff/Place";
import { Refusal } from "../../errors";
import BusinessEntity from "../../../platform/idea/Business";
import PaymentCard from "../../../platform/thing/PaymentCard";
import Coin from "../../../platform/thing/Coin";
import { ContainerMixin } from "../../spatial/Container";
import type { Container } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { NamedMixin } from "../../description/Named";
import { EmployedMixin } from "../Employed";
import type { Stuff } from "../../stuff/Stuff";
import { makeStuffAtPath, makeStuff, withRootContext, asSystem, asModule } from "../../security/__tests__/test-setup";
import { ModuleApi } from "../../../api/module";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { installBankingHarness, teardownBankingHarness } from "../../banking/__tests__/banking-test-harness";

const HOUSE = "/test/authority/idea/house";
const BAR = "/test/authority/place/bar";
const IFFY = "/platform/agent/Avatar/iffy";
const DAVE = "/test/authority/agent/dave";
const STRANGER = "/test/authority/agent/stranger";
const HOUR = 3_600;

class Room extends NamedMixin(ContainerMixin(Place)) {
  static _mixinName = "AuthorityRoom";
}
class Person extends EmployedMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea)))) {
  static _mixinName = "AuthorityPerson";
}

let now = 10 * HOUR;
let house: BusinessEntity;
let houseAccount: string;
let bar: Room;

const zm = (minor: number): Money => Money.of(minor, BankingApi.compactCurrency());

function person(path: string, name: string): Person {
  const p = makeStuffAtPath(() => {
    const made = new Person();
    made.setName(name);
    return made;
  }, path);
  ContainmentApi.move(p as never, bar as never);
  return p;
}

function seat(p: Person, positionKey: string, status: "employed" | "on-shift" = "employed", since: number | null = null): void {
  p.employments = [{ organizationPath: HOUSE, positionKey, status, hiredAt: 0, onShiftSince: since }] as never;
}

async function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "house-authority.test", () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

const PAYROLL = "/platform/idea/cmd/banking/house/HousePayrollController";

/** `house payroll`, given by `who` — the controller the Api admits, acting as them. */
async function payroll(who: Stuff, worker: Stuff, amountMinor: number): Promise<unknown> {
  class PayrollCaller extends Idea {}
  ModuleApi._stampForTest(PayrollCaller, PAYROLL);
  return withRootContext(makeStuff(() => new PayrollCaller()), "house-authority.test", () => {
    ExecutionContextApi.tagActingAuthor(who);
    return EmploymentApi.payroll(house, worker, amountMinor);
  });
}

function coinOn(holder: Stuff): number {
  return (holder as unknown as Stuff & Container)
    .getContents()
    .reduce((n, c) => n + (MixinApi.isCash(c) ? c.getValueMinor() : 0), 0);
}

beforeEach(async () => {
  installV1QuantityMarshallers();
  installBankingHarness();
  now = 10 * HOUR;
  vi.spyOn(WorldClockApi, "getNow").mockImplementation(() => Quantity.of(now, "s"));
  // A coin clone with no domain collection behind it (the issuance stamps it).
  vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
    makeStuffAtPath(() => new Coin(), path)) as never);
  // Iffy is a player (no account is ever opened for one); everyone else is not.
  vi.spyOn(PlayerApi, "isAvatarStuff").mockImplementation(
    ((s: Stuff | null | undefined) => s?.getTemplatePath?.() === IFFY) as never,
  );
  bar = makeStuffAtPath(() => {
    const r = new Room();
    r.setName("the bar");
    return r;
  }, BAR);
  house = makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.setName("Dave's Bar");
    b.banksAt = BankingApi.defaultCustodianBank();
    b.operatingLocations = [BAR];
    b.proprietorPath = DAVE;
    b.positions = [
      { key: "bartender", label: "tending bar", wageRate: 3 },
      { key: "buyer", label: "buying", wageRate: 0, purchases: true },
    ] as never;
    return b;
  }, HOUSE);
  houseAccount = await EmploymentApi.operatingAccountOf(house);
  await BankingApi.mint(houseAccount, zm(10_000), "harness");
});

afterEach(() => {
  vi.restoreAllMocks();
  teardownBankingHarness();
  StuffApi.clearAll();
});

describe("⭐ Q3 — house payroll: roster, wage, bound", () => {
  /** Dave, the proprietor — who keeps the house. */
  const dave = (): Person => (StuffApi.findByTemplatePath(DAVE) as Person | null) ?? person(DAVE, "Dave");

  it("finding 4: the Api admits only the payroll verb", async () => {
    const hand = person(STRANGER, "Iffy");
    seat(hand, "bartender");
    house.addPayrollArrear({ workerKey: STRANGER, amountMinor: 600, at: 0 });
    expect(() => asModule("/platform/idea/cmd/banking/bank/BankBorrowController", () =>
      EmploymentApi.payroll(house, hand, 400))).toThrow(/denied EmploymentApi\.payroll/);
    expect(asSystem(() => BankingApi.balanceOf(houseAccount)).minor).toBe(10_000);
  });

  it("finding 4: the house decides who keeps it — someone who does not keep it pays nothing", async () => {
    const hand = person(STRANGER, "Iffy");
    seat(hand, "bartender");
    house.addPayrollArrear({ workerKey: STRANGER, amountMinor: 600, at: 0 });
    const outsider = person("/test/authority/agent/outsider", "Moe");
    const refused = await payroll(outsider, hand, 400).catch((e: unknown) => e);
    expect(refused).toMatchObject({ reason: "not-keeper" });
    expect(asSystem(() => BankingApi.balanceOf(houseAccount)).minor).toBe(10_000);
  });

  it("refuses someone the house does not employ and owes nothing — Iffy doesn't work here", async () => {
    const stranger = person(STRANGER, "Iffy");
    const refused = await payroll(dave(), stranger, 50_000).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(Refusal);
    expect(refused).toMatchObject({ reason: "payroll-not-on-roster", facts: { worker: "Iffy" } });
    expect(asSystem(() => BankingApi.balanceOf(houseAccount)).minor).toBe(10_000);
  });

  it("refuses more than the house owes — Iffy is owed ⊙6.00 — and pays up to it, the rest still owed", async () => {
    const hand = person(STRANGER, "Iffy");
    seat(hand, "bartender");
    house.addPayrollArrear({ workerKey: STRANGER, amountMinor: 600, at: 0 });
    const over = await payroll(dave(), hand, 900).catch((e: unknown) => e);
    expect(over).toMatchObject({ reason: "payroll-over-owed", facts: { worker: "Iffy", owed: "⊙6.00" } });
    expect(house.arrearsOwedTo(STRANGER)?.amountMinor).toBe(600);
    const paid = await payroll(dave(), hand, 400);
    expect(paid).toMatchObject({ ok: true, paidMinor: 400 });
    expect(house.arrearsOwedTo(STRANGER)?.amountMinor).toBe(200);
    expect(asSystem(() => BankingApi.balanceOf(houseAccount)).minor).toBe(10_000 - 400);
  });

  it("a worker on the roster and owed nothing is owed ⊙0.00 — a bonus is the appointer's", async () => {
    const hand = person(STRANGER, "Iffy");
    seat(hand, "bartender");
    expect(await payroll(dave(), hand, 100).catch((e: unknown) => e)).toMatchObject({
      reason: "payroll-over-owed",
      facts: { owed: "⊙0.00" },
    });
  });
});

describe("⭐ Q3 — the house card pays only for who buys for the house", () => {
  function cardOn(holder: Stuff): void {
    const card = makeStuffAtPath(() => new PaymentCard(), `${holder.getTemplatePath()}/card`);
    const pay = card.ensureCredential("payment");
    pay.linkAccount(houseAccount);
    pay.setActiveAccount(houseAccount);
    ContainmentApi.move(card as never, holder as never);
  }
  const charge = (): Charge => ({ amount: zm(200), reason: "stock", presented: true, payeeAccountId: "acct-supplier", category: "terms" });

  it("the buyer's card pays; the same card in a stranger's hand (looted off a corpse) is declined and moves nothing", async () => {
    const buyer = person("/test/authority/agent/buyer", "the buyer");
    seat(buyer, "buyer");
    cardOn(buyer);
    await as(buyer, () => BankingApi.settle(charge(), { kind: "credential" }));
    expect(asSystem(() => BankingApi.balanceOf(houseAccount)).minor).toBe(10_000 - 200);

    const looter = person(STRANGER, "a looter");
    cardOn(looter);
    // ⭐ A refusal the looter reads (its row), not an engine error.
    await expect(as(looter, () => BankingApi.settle(charge(), { kind: "credential" }))).rejects.toMatchObject({
      constructor: Refusal,
      reason: "house-card-declined",
    });
    // ⭐ `any` does not reach for the card at all: it is not a leg that clears.
    expect(await as(looter, () => BankingApi.quoteSettle(looter, zm(200)))).toBeNull();
    expect(asSystem(() => BankingApi.balanceOf(houseAccount)).minor).toBe(10_000 - 200);
  });

  it("a hand who has left the seat holds a card that no longer pays", async () => {
    const hand = person("/test/authority/agent/hand", "a hand");
    seat(hand, "buyer");
    cardOn(hand);
    hand.employments = [{ organizationPath: HOUSE, positionKey: "buyer", status: "quit", hiredAt: 0, onShiftSince: null }] as never;
    await expect(as(hand, () => BankingApi.settle(charge(), { kind: "credential" }))).rejects.toBeInstanceOf(Refusal);
  });
});

describe("⭐ Q2/PG6 — the wage of a worker with no account is paid in coin", () => {
  it("clock off pays the wage into the worker's hands in coin, and says so in the result", async () => {
    const iffy = person(IFFY, "Iffy");
    seat(iffy, "bartender", "on-shift", now - 2 * HOUR);
    const off = await as(iffy, () => iffy.clockOff(HOUSE));
    expect(off).toMatchObject({ ok: true, paidInCoinMinor: 600 });
    expect(coinOn(iffy)).toBe(600);
    expect(await BankingApi.primaryAccountIdOf(IFFY)).toBeNull();
    expect(asSystem(() => BankingApi.balanceOf(houseAccount)).minor).toBe(10_000 - 600);
  });

  it("a wage in coin is a wage that landed: the Arrival Note discharges on it (Treasury Credit Act 3.1)", async () => {
    const landed = vi.spyOn(ContractApi, "onWageLanded").mockResolvedValue([]);
    const iffy = person(IFFY, "Iffy");
    seat(iffy, "bartender", "on-shift", now - 2 * HOUR);
    const off = await as(iffy, () => iffy.clockOff(HOUSE));
    expect(off).toMatchObject({ ok: true, paidInCoinMinor: 600 });
    expect(landed).toHaveBeenCalledWith(IFFY);
  });

  it("away when the wage settles: owed on the book, then paid in coin at the next clock on", async () => {
    const iffy = person(IFFY, "Iffy");
    const shift = { organizationPath: HOUSE, positionKey: "bartender", status: "on-shift", hiredAt: 0, onShiftSince: now - 2 * HOUR };
    iffy.employments = [{ ...shift, status: "employed", onShiftSince: null }] as never;
    // The roster tick's settlement, with nobody there to hand coin to.
    await EmploymentApi.settleShiftWage(house, IFFY, shift as never);
    expect(house.arrearsOwedTo(IFFY)?.amountMinor).toBe(600);
    expect(coinOn(iffy)).toBe(0);
    const on = await as(iffy, () => iffy.clockOn(HOUSE));
    expect(on).toMatchObject({ ok: true, paidInCoinMinor: 600 });
    expect(coinOn(iffy)).toBe(600);
    expect(house.arrearsOwedTo(IFFY)).toBeNull();
  });

  it("a banked worker's clock off settles to the account, and nothing is paid in coin", async () => {
    const hand = person("/test/authority/agent/banked", "a hand");
    seat(hand, "bartender", "on-shift", now - HOUR);
    const off = await as(hand, () => hand.clockOff(HOUSE));
    expect(off).toMatchObject({ ok: true, settledMinor: 300 });
    expect(off).not.toHaveProperty("paidInCoinMinor");
    expect(coinOn(hand)).toBe(0);
  });
});

describe("⭐ the house card is dealt only to a body still standing", () => {
  it("a buyer who dies while the house's account is found is dealt nothing, and the deal does not throw", async () => {
    const buyer = person("/test/authority/agent/doomed", "a doomed buyer");
    const issue = vi.spyOn(BankingApi, "issueCard");
    const ensure = BankingApi.ensureVenueAccount.bind(BankingApi);
    // The roster's deal awaits the house's account; the body dies (and is
    // replaced by its corpse) inside that await — the soak lane's
    // `getCarriedContents is not a function` on a destroyed body.
    vi.spyOn(BankingApi, "ensureVenueAccount").mockImplementation((async (...args: Parameters<typeof ensure>) => {
      const account = await ensure(...args);
      await asSystem(() => StuffApi.destruct(buyer as never));
      return account;
    }) as never);
    await expect(house.appoint(buyer as never, "buyer")).resolves.toBeDefined();
    expect(issue).not.toHaveBeenCalled();
  });

  /** The buyer's seat, rostered around the clock, so the hour pass deals its card. */
  const rostered = (path: string): void => {
    house.rosterSlots = [
      { positionKey: "buyer", assignee: path, shift: [{ days: [0, 1, 2, 3, 4, 5, 6], start: 0, end: 24 }] },
    ] as never;
  };
  const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

  it("⭐ the hour pass deals a rostered buyer the card, once", async () => {
    const path = "/test/authority/agent/kept-buyer";
    person(path, "a buyer");
    rostered(path);
    const issue = vi.spyOn(BankingApi, "issueCard").mockResolvedValue(null as never);
    EmploymentApi.tickRoster();
    await settled();
    expect(issue).toHaveBeenCalledTimes(1);
  });

  it("⭐ a buyer who has left the seat is dealt nothing by the hour pass (#392)", async () => {
    const path = "/test/authority/agent/gone-buyer";
    const buyer = person(path, "a buyer");
    seat(buyer, "buyer");
    rostered(path);
    await house.dismiss(buyer as never);
    expect(buyer.getEmployment(HOUSE)?.status).toBe("fired");
    const issue = vi.spyOn(BankingApi, "issueCard").mockResolvedValue(null as never);
    EmploymentApi.tickRoster();
    await settled();
    expect(issue).not.toHaveBeenCalled();
    expect(buyer.getEmployment(HOUSE)?.status).toBe("fired");
  });

  it("⭐ a buyer who leaves while the house's account is found is dealt nothing (#392)", async () => {
    const path = "/test/authority/agent/leaving-buyer";
    const buyer = person(path, "a buyer");
    seat(buyer, "buyer");
    rostered(path);
    const issue = vi.spyOn(BankingApi, "issueCard").mockResolvedValue(null as never);
    const ensure = BankingApi.ensureVenueAccount.bind(BankingApi);
    vi.spyOn(BankingApi, "ensureVenueAccount").mockImplementation((async (...args: Parameters<typeof ensure>) => {
      const account = await ensure(...args);
      seat(buyer, "buyer", "quit" as never);
      return account;
    }) as never);
    EmploymentApi.tickRoster();
    await settled();
    expect(issue).not.toHaveBeenCalled();
  });
});
