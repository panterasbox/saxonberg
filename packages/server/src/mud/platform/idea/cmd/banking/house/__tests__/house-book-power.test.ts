/**
 * `house book` lists a utility's power legs (power-utility, owner ruling
 * 2026-12-03) — ⭐ the operator reads its side of each leg in its own words.
 *
 * Over the REAL banking ledger (the banking harness's in-memory store): the
 * settle's five kinds of leg are posted the way `PowerLedger` posts them —
 * a premises' bill and the credit back as `payTerms` legs worded from both
 * sides, the import as a `drain`, a source in another pen and a locality's
 * street lighting as `payTerms` — and the book prints exactly the
 * transcript's five lines, signed from the house's side, for the most
 * recent settle only.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import HouseBookController from "../HouseBookController";
import { BankingApi } from "../../../../../../api/banking";
import { ContractApi } from "../../../../../../api/contract";
import { MessageApi } from "../../../../../../api/message";
import { WorldClockApi } from "../../../../../../api/worldclock";
import type { CommandContext } from "../../../../../../api/command";
import type { Stuff } from "../../../../../../lib/stuff/Stuff";
import { makeStuff, makeStuffAtPath, withRootContext, asSystem } from "../../../../../../lib/security/__tests__/test-setup";
import AccountBalance from "../../../../../../lib/banking/AccountBalance";
import { ExecutionContextApi } from "../../../../../../api/execution-context";
import { TestHarnessApi } from "../../../../../../api/test-harness";
import { CommandGiverMixin } from "../../../../../../lib/command/CommandGiver";
import { NamedMixin } from "../../../../../../lib/description/Named";
import { Idea } from "../../../../../../lib/stuff/Idea";
import { OrganizationMixin } from "../../../../../../lib/employment/Organization";
import { installV1QuantityMarshallers } from "../../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  rewarmAccounts,
  teardownBankingHarness,
  asModule,
  DOOR_CALLERS,
} from "../../../../../../lib/banking/__tests__/banking-test-harness";

const DAY = 86_400;
const HOUSE_KEY = "/test/power/idea/grid/power";
const POWER = "acct:power";
const ALICE = "acct:alice";
const MILLER = "acct:miller";
const TREASURY = "acct:treasury";

let now = 0;
let captured: string[] = [];

const house = {
  getAccountPath: () => HOUSE_KEY,
  getPayrollArrears: () => [],
  getOperatingLocations: () => [],
};

class Operator extends CommandGiverMixin(NamedMixin(Idea)) {}

/**
 * The utility, standing at its key. `houseKept` is stubbed (the giver's
 * seat is its question, answered yes), so the house's own answer to *who
 * reads my books* is yes too (privacy-holes D6's seat leg).
 */
class Utility extends OrganizationMixin(NamedMixin(Idea)) {
  public override async opensBooksTo(): Promise<boolean> {
    return true;
  }
}

async function run(): Promise<string> {
  const giver = makeStuff(() => new Operator()) as unknown as Stuff;
  vi.spyOn(HouseBookController.prototype as never as { houseKept: () => Promise<unknown> }, "houseKept").mockResolvedValue(house);
  vi.spyOn(HouseBookController.prototype as never as { creditFinance: () => void }, "creditFinance").mockImplementation(() => {});
  const ctrl = makeStuff(() => new HouseBookController());
  const context = { commandGiver: giver, note: vi.fn() } as unknown as CommandContext;
  await withRootContext(null, "house-book-power.test", () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return TestHarnessApi.actAs(giver, () => ctrl.execute({} as never, context));
  });
  return captured.join("\n");
}

/** The settle's legs, worded as `PowerLedger` words them. */
async function settle(): Promise<void> {
  await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms(
    ALICE,
    POWER,
    BankingApi.money(2.06),
    "12.4 kWh at the general store",
    "utility",
  ));
  await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms(
    POWER,
    ALICE,
    BankingApi.money(0.06),
    "demand response, 0.3 kWh shed at the general store",
    "utility",
  ));
  await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.drain(
    POWER,
    BankingApi.money(0.88),
    "11.0 kWh imported through the up-country intertie",
    "utility",
  ));
  await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms(POWER, MILLER, BankingApi.money(0.3), "10.0 kWh from the mill", "utility"));
  await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms(
    TREASURY,
    POWER,
    BankingApi.money(0.24),
    "street lighting, 1.6 kWh, Wharfside",
    "utility",
  ));
}

beforeEach(async () => {
  installV1QuantityMarshallers();
  installBankingHarness();
  // The utility's house account is the utility's; the utility is named.
  const row = new AccountBalance();
  row.accountId = POWER;
  row.owner = HOUSE_KEY;
  row.bank = "central-bank";
  row.balance = 0;
  row.currency = BankingApi.compactCurrency();
  await row.save();
  await rewarmAccounts();
  makeStuffAtPath(() => new Utility(), HOUSE_KEY).setName("Terminus Power");
  captured = [];
  now = 5 * DAY + 10;
  vi.spyOn(WorldClockApi, "getNow").mockImplementation(() => ({ rawValue: () => now }) as never);
  vi.spyOn(BankingApi, "primaryAccountIdOf").mockImplementation(async (key: string) =>
    key === HOUSE_KEY ? POWER : null,
  );
  vi.spyOn(ContractApi, "reconcileLoans").mockResolvedValue(undefined as never);
  vi.spyOn(ContractApi, "instrumentsOf").mockResolvedValue([]);
  vi.spyOn(MessageApi, "scene").mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: { toString(): string }) => {
      captured.push(String(body));
      return b;
    };
    b.send = () => {};
    return b as never;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  teardownBankingHarness();
});

describe("⭐ house book — the utility's power legs", () => {
  it("⭐ prints the transcript's five lines, signed from the house's side", async () => {
    await BankingApi.mint(POWER, BankingApi.money(10));
    await BankingApi.mint(ALICE, BankingApi.money(10));
    await BankingApi.mint(TREASURY, BankingApi.money(10));
    await settle();
    const out = await run();
    // Legs posted in one millisecond have no order between them to keep.
    const power = out.split("\n").filter((l) => l.includes("power:")).sort();
    expect(power).toEqual([
      "+0.24  power: street lighting, 1.6 kWh, Wharfside",
      "+2.06  power: 12.4 kWh at the general store",
      "-0.06  power: demand response, 0.3 kWh shed at the general store",
      "-0.30  power: 10.0 kWh from the mill",
      "-0.88  power: 11.0 kWh imported through the up-country intertie",
    ]);
    // No heading of its own: the lines follow the book's sections.
    expect(out).not.toMatch(/^Power/m);
  });

  it("⭐ only the most recent settle — an earlier day's legs are not listed", async () => {
    await BankingApi.mint(POWER, BankingApi.money(10));
    await BankingApi.mint(ALICE, BankingApi.money(10));
    await BankingApi.mint(TREASURY, BankingApi.money(10));
    now = 4 * DAY + 10;
    await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms(ALICE, POWER, BankingApi.money(1), "6.0 kWh at the general store", "utility"));
    now = 5 * DAY + 10;
    await settle();
    const out = await run();
    expect(out).not.toContain("6.0 kWh");
    expect(out).toContain("+2.06  power: 12.4 kWh at the general store");
  });

  it("⭐ the customer's statement keeps its own wording of the same legs", async () => {
    await BankingApi.mint(POWER, BankingApi.money(10));
    await BankingApi.mint(ALICE, BankingApi.money(10));
    await BankingApi.mint(TREASURY, BankingApi.money(10));
    await settle();
    const memos = await Promise.all(
      (await asSystem(() => BankingApi.entriesFor(ALICE))).filter((e) => e.kind !== "mint").map((e) => e.memoFor(ALICE)),
    );
    // ⭐ One neutral body per leg, the counterparty's name before it on this side.
    expect(memos.sort()).toEqual([
      "Terminus Power: 12.4 kWh at the general store",
      "Terminus Power: demand response, 0.3 kWh shed at the general store",
    ]);
  });

  it("⭐ a house with no power legs prints none", async () => {
    const out = await run();
    expect(out).not.toContain("power:");
  });
});
