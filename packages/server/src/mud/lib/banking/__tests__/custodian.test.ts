/**
 * The custodian rule (institution-keyed): every account names
 * a REAL custodian **bank** — an institution key (`goodkin`,
 * `central-bank`, a live branch's key), never `""`, never a path, never a
 * non-bank. The boot restamp migrates legacy rows idempotently (a
 * cache-field fill — balances untouched): pre-institution `bankPath`
 * branch paths map to institution keys, the `treasury` row goes to the
 * central bank, the raw `tpa` accumulator is re-owned to the TPA
 * Business.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Currency, BankingApi } from "../../../api/banking";
import { Money } from "../Money";
import { Account } from "../Account";
import AccountBalance from "../AccountBalance";
import BankCounter from "../../../platform/thing/BankCounter";
import CentralBank from "../../../platform/idea/CentralBank";
import SupplyAggregate from "../SupplyAggregate";
import { StuffApi } from "../../../api/stuff";
import { makeStuffAtPath } from "../../security/__tests__/test-setup";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../config/AppSettings";
import {
  installBankingHarness,
  teardownBankingHarness,
  col,
  asModule,
  DOOR_CALLERS,
} from "./banking-test-harness";
import { Collections } from "../../../../backend/PersistenceManager";

const LIVE_BANK_PATH = "/world/test/goodkin-bank";
const VENUE = "/world/lounge/idea/business";

function makeBank(path: string, corpoKey = "goodkin"): void {
  makeStuffAtPath(() => {
    const b = new BankCounter();
    // The corpo dictionary loads with the bank (D7); this suite never reads
    // the corpo, so the load is not waited for — only kept from leaking.
    b.setCorpoKey(corpoKey);
    return b;
  }, path);
}

/** Seed an AccountBalance row directly (legacy / pre-rule data). */
async function seedRow(fields: {
  accountId: string;
  owner: string;
  bank?: string;
  bankPath?: string;
  balance?: number;
  corpoKey?: string;
}): Promise<void> {
  const row = new AccountBalance();
  row.accountId = fields.accountId;
  row.owner = fields.owner;
  row.bank = fields.bank ?? "";
  row.bankPath = fields.bankPath ?? "";
  row.corpoKey = fields.corpoKey ?? "";
  row.isPrimary = true;
  row.isActive = true;
  row.balance = fields.balance ?? 0;
  await row.save();
  AccountBalance.putCached(fields.accountId, row.balance);
}

function storedRow(accountId: string): Record<string, unknown> | undefined {
  return [...col(Collections.BankAccounts).values()].find(
    (d) => d.accountId === accountId,
  );
}

describe("ensureVenueAccount — the custodian gate (institution keys)", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("throws on an empty custodian (an account held nowhere)", async () => {
    await expect(
      BankingApi.ensureVenueAccount(VENUE, "", "", BankingApi.compactCurrency()),
    ).rejects.toThrow(/not a real custodian/);
  });

  it("throws on a non-institution string (the retired self-custody shape)", async () => {
    // The old shape passed the owner's own path as the custodian — a path
    // is not an institution, and no branch of any such bank is live.
    await expect(
      BankingApi.ensureVenueAccount(VENUE, VENUE, "", BankingApi.compactCurrency()),
    ).rejects.toThrow(/not a real custodian/);
  });

  it("accepts the CB, the default custodian, and a live branch's institution", async () => {
    await expect(
      BankingApi.ensureVenueAccount(
        "treasury-owner",
        Account.CENTRAL_BANK_INSTITUTION,
        "", BankingApi.compactCurrency()),
    ).resolves.toBeTruthy();
    await expect(
      BankingApi.ensureVenueAccount(
        VENUE,
        BankingApi.defaultCustodianBank(),
        "", BankingApi.compactCurrency()),
    ).resolves.toBeTruthy();
    // An institution beyond the default is real iff one of its branches
    // is live (veshko's counter stands → veshko custody accepted).
    makeBank("/world/test/veshko-bank", "veshko");
    await expect(
      BankingApi.ensureVenueAccount("/world/test/other", "veshko", "veshko", BankingApi.compactCurrency()),
    ).resolves.toBeTruthy();
    // …and an institution with no live branch is refused.
    await expect(
      BankingApi.ensureVenueAccount("/world/test/other2", "hollis", "", BankingApi.compactCurrency()),
    ).rejects.toThrow(/not a real custodian/);
  });

  it("a re-pointed call site finds its existing account (no duplicate row)", async () => {
    // A legacy self-custodied row exists; the re-pointed call passes the
    // institution key and must land on the same account via `?? owned[0]`.
    await seedRow({ accountId: "acct-legacy", owner: VENUE, bankPath: VENUE });
    const found = await BankingApi.ensureVenueAccount(
      VENUE,
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());
    expect(found).toBe("acct-legacy");
    const rows = [...col(Collections.BankAccounts).values()].filter(
      (d) => d.owner === VENUE,
    );
    expect(rows).toHaveLength(1);
  });
});


/**
 * Drive the boot restamp the way production does since the boot()
 * retirement: `CentralBank.onCreate` (warms the two caches, then
 * runs the gate-widened `BankingLogic.restampCustodians`).
 */
async function runBootRestamp(): Promise<void> {
  // This suite targets the RESTAMP pass over deliberately-legacy
  // fixture rows (no currency); the two cache warms would refuse such
  // rows and have their own suites, so stub them out of the drive.
  vi.spyOn(AccountBalance, "warm").mockResolvedValue(undefined as never);
  vi.spyOn(SupplyAggregate, "warm").mockResolvedValue(undefined as never);
  const cb =
    StuffApi.findByTemplatePath<CentralBank>("/platform/idea/CentralBank") ??
    makeStuffAtPath(() => new CentralBank(), "/platform/idea/CentralBank");
  await cb.onCreate();
}

describe("the boot restamp pass (legacy → institution keys)", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("migrates legacy bankPath rows to institutions, treasury to the CB, idempotently", async () => {
    makeBank(LIVE_BANK_PATH);
    const custodian = BankingApi.defaultCustodianBank();
    // Legacy shapes: the bare treasury, a self-custodied venue, an
    // empty-bankPath worker, a customer whose bankPath names a LIVE branch
    // (maps to its institution), a corpo treasury likewise.
    await seedRow({ accountId: "treasury", owner: "/compact/executive/organization/treasury", bankPath: "", balance: 80 });
    await seedRow({ accountId: "acct-venue", owner: VENUE, bankPath: VENUE, balance: 500 });
    await seedRow({ accountId: "acct-worker", owner: "/platform/agent/Avatar/wenna", bankPath: "", balance: 25 });
    await seedRow({ accountId: "acct-cust", owner: "/platform/agent/Avatar/alice", bankPath: LIVE_BANK_PATH, balance: 90, corpoKey: "goodkin" });
    await seedRow({ accountId: "acct-corpo", owner: "corpo:goodkin", bankPath: LIVE_BANK_PATH, balance: 40, corpoKey: "goodkin" });
    await BankingApi.mint("acct-sink", Money.of(735, BankingApi.compactCurrency()));
    await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.drain("acct-sink", Money.of(735, BankingApi.compactCurrency())));
    const supplyBefore = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;

    await runBootRestamp();

    expect(storedRow("treasury")?.bank).toBe(Account.CENTRAL_BANK_INSTITUTION);
    expect(storedRow("acct-venue")?.bank).toBe(custodian);
    expect(storedRow("acct-worker")?.bank).toBe(custodian);
    // The live branch's path mapped to its institution key.
    expect(storedRow("acct-cust")?.bank).toBe("goodkin");
    expect(storedRow("acct-corpo")?.bank).toBe("goodkin");
    // The legacy carrier is cleared on migration.
    expect(storedRow("acct-cust")?.bankPath).toBe("");
    // A cache-field fill, never a money movement.
    expect(storedRow("treasury")?.balance).toBe(80);
    expect(storedRow("acct-venue")?.balance).toBe(500);
    expect(storedRow("acct-worker")?.balance).toBe(25);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supplyBefore);

    // Idempotent — a second boot changes nothing.
    await runBootRestamp();
    expect(storedRow("treasury")?.bank).toBe(Account.CENTRAL_BANK_INSTITUTION);
    expect(storedRow("acct-venue")?.bank).toBe(custodian);
  });

  it("⭐ does NOT know the Teleport Authority exists any more", async () => {
    // The restamp used to re-own a legacy raw `tpa` accumulator to the
    // TPA Business — the ONE piece of TPA knowledge left in the kernel.
    // The TPA reform DELETED it rather than moving it: the branch was
    // self-described migration, there are no users and no data, and a
    // banking restamp has no business knowing what a Teleport Authority
    // is.
    //
    // An unowned row now falls through to the generic last-resort rule
    // (the default custodian), which is the honest answer for a row
    // whose owner nothing can derive.
    vi.spyOn(AppApi, "setting").mockImplementation((k: string) =>
      k === AppSettingKeys.bankingDefaultCustodianBank ? "goodkin" : "",
    );
    await seedRow({ accountId: "tpa", owner: "", balance: 30 });
    await runBootRestamp();
    const row = storedRow("tpa");
    expect(row?.owner).toBe("");
    expect(row?.bank).toBe(BankingApi.defaultCustodianBank());
    expect(row?.balance).toBe(30); // a cache-field fill, never a movement
  });
});
