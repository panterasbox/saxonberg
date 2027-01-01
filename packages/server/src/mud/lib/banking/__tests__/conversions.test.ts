/**
 * ⭐⭐ Conversions whole or nothing; the write-off where coin dies
 * (money-sweep D4, W3).
 *
 * Every coin↔ledger conversion either moves the coin AND the ledger, or
 * neither: each is driven here with a forced failure of its posting (the
 * ledger's first row refuses to write), and the value in the world — coin
 * carried, coin in the till, balances — is the same afterwards as before
 * (drive steps 6 and 14). A coin destroyed with value posts its own
 * `shrinkage` drain; a coin already accounted for (a burn, a merge) posts
 * nothing. Two Arrival Notes asked at once issue one. Naming more of your
 * coin than you carry refuses in the one short-of-cash line.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi } from "../../../api/banking";
import { ContractApi } from "../../../api/contract";
import { StackableApi } from "../../../api/stackable";
import { AppApi } from "../../../api/app";
import { PlayerApi } from "../../../api/player";
import { AppSettingKeys } from "../../config/AppSettings";
import { ExecutionContextApi } from "../../../api/execution-context";
import { ContainmentApi } from "../../../api/containment";
import { MixinApi } from "../../../api/mixin";
import { StuffApi } from "../../../api/stuff";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import type { Container } from "../../spatial/Container";
import type { Stuff } from "../../stuff/Stuff";
import Coin from "../../../platform/thing/Coin";
import BankCounter from "../../../platform/thing/BankCounter";
import { Money } from "../Money";
import { Currency } from "../Currency";
import { Account } from "../Account";
import { Refusal } from "../../errors";
import {
  PersistenceManager,
  Collections,
} from "../../../../backend/PersistenceManager";
import {
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  col,
  installBankingHarness,
  teardownBankingHarness,
  asModule,
  DOOR_CALLERS,
} from "./banking-test-harness";

class Person extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = "ConversionsPerson";
}
class Floor extends ContainerMixin(Idea) {
  static _mixinName = "ConversionsFloor";
}

const ALICE = "/platform/agent/Avatar/alice";
const BANK_PATH = "/test/conversions/bank";
const zm = (minor: number): Money => Money.of(minor, BankingApi.compactCurrency());

async function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "conversions.test", () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

/** Σ value of the cash directly in `holder`. */
function cashIn(holder: Stuff): number {
  let total = 0;
  for (const c of (holder as Stuff & Container).getContents()) {
    if (MixinApi.isCash(c)) total += c.getValueMinor();
  }
  return total;
}

function balance(accountId: string): number {
  return asSystem(() => BankingApi.balanceOf(accountId)).minor;
}

/** The ledger's next row refuses to write — a posting that fails at its first leg. */
function failNextLedgerWrite(): void {
  const pm = PersistenceManager.get();
  const current = vi.mocked(pm.save).getMockImplementation()!;
  let armed = true;
  vi.mocked(pm.save).mockImplementation(async (c: string, doc: Record<string, unknown>) => {
    if (armed && c === Collections.BankLedger) {
      armed = false;
      throw new Error("forced: the ledger is unreachable");
    }
    return current(c, doc);
  });
}

/** Run `fn` as the ledger's next row is written — something that happens while a posting awaits. */
function onNextLedgerWrite(fn: () => void): void {
  const pm = PersistenceManager.get();
  const current = vi.mocked(pm.save).getMockImplementation()!;
  let armed = true;
  vi.mocked(pm.save).mockImplementation(async (c: string, doc: Record<string, unknown>) => {
    if (armed && c === Collections.BankLedger) {
      armed = false;
      fn();
    }
    return current(c, doc);
  });
}

/** Rows of one category on the ledger. */
function rowsOf(category: string): Array<Record<string, unknown>> {
  return [...col(Collections.BankLedger).values()].filter((r) => r.category === category);
}

/** A tick for the write-off's enqueued posting to land. */
async function settled(): Promise<void> {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
}

function makeBank(): BankCounter {
  return makeStuffAtPath(() => {
    const b = new BankCounter();
    b.setCorpoKey("goodkin");
    return b;
  }, BANK_PATH);
}

describe("⭐⭐ conversions whole or nothing (money-sweep D4)", () => {
  let alice: Person;
  let bank: BankCounter;
  let account: string;

  beforeEach(async () => {
    installV1QuantityMarshallers();
    installBankingHarness();
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
    alice = makeStuffAtPath(() => new Person(), ALICE);
    bank = makeBank();
    account = await as(alice, () =>
      BankingApi.openAccount(bank.getBank(), bank.getCorpoKey(), BankingApi.compactCurrency()),
    );
    await BankingApi.issueCash(alice as never, zm(2000)); // ⊙20.00 in hand
    await BankingApi.mint(account, zm(5000)); // ⊙50.00 banked
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
    Currency._resetForTesting();
  });

  it("drive 6: a cash fare across the bridge with a failed posting burns no coin and credits nothing", async () => {
    await BankingApi.mint("acct:tpa", zm(1));
    const before = { coin: cashIn(alice), tpa: balance("acct:tpa") };
    failNextLedgerWrite();
    await expect(
      as(alice, () =>
        BankingApi.settle(
          { amount: zm(250), reason: "a fare", presented: true, payeeAccountId: "acct:tpa" },
          { kind: "cash" },
        ),
      ),
    ).rejects.toThrow(/forced/);
    expect(cashIn(alice)).toBe(before.coin);
    expect(balance("acct:tpa")).toBe(before.tpa);
    // …and the same fare, posted, is whole: ⊙2.50 left the purse, ⊙2.50 landed.
    await as(alice, () =>
      BankingApi.settle(
        { amount: zm(250), reason: "a fare", presented: true, payeeAccountId: "acct:tpa" },
        { kind: "cash" },
      ),
    );
    expect(cashIn(alice)).toBe(before.coin - 250);
    expect(balance("acct:tpa")).toBe(before.tpa + 250);
  });

  it("the whole purse spent across the bridge with a failed posting is back, still one stack", async () => {
    failNextLedgerWrite();
    await expect(
      as(alice, () =>
        BankingApi.settle(
          { amount: zm(2000), reason: "everything", presented: true, payeeAccountId: account },
          { kind: "cash" },
        ),
      ),
    ).rejects.toThrow(/forced/);
    expect(cashIn(alice)).toBe(2000);
    expect(alice.getContents().filter((c) => MixinApi.isCash(c))).toHaveLength(1);
  });

  it("disburse with a failed posting leaves no coin and the balance whole", async () => {
    failNextLedgerWrite();
    await expect(
      asModule(DOOR_CALLERS.contractLogic, () =>
        BankingApi.disburse(account, alice as never, zm(700), "arrival"),
      ),
    ).rejects.toThrow(/forced/);
    expect(cashIn(alice)).toBe(2000);
    expect(balance(account)).toBe(5000);
    // No worthless stack left behind in the purse.
    expect(alice.getContents().filter((c) => MixinApi.isCash(c))).toHaveLength(1);
  });

  it("issueCash with a failed posting makes no coin", async () => {
    const supply = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;
    failNextLedgerWrite();
    await expect(BankingApi.issueCash(alice as never, zm(300))).rejects.toThrow(/forced/);
    expect(cashIn(alice)).toBe(2000);
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supply);
  });

  it("drive 14: a deposit with a failed posting leaves the purse and the till as they were", async () => {
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    failNextLedgerWrite();
    await expect(as(alice, () => bank.deposit(purse as never, 5))).rejects.toThrow(/forced/);
    expect(cashIn(alice)).toBe(2000);
    expect(cashIn(bank)).toBe(0);
    expect(balance(account)).toBe(5000);
    // Posted: ⊙5.00 from the purse to the till, ⊙5.00 credited.
    await as(alice, () => bank.deposit(purse as never, 5));
    expect(cashIn(alice)).toBe(1500);
    expect(cashIn(bank)).toBe(500);
    expect(balance(account)).toBe(5500);
  });

  it("drive 14: a withdrawal with a failed posting leaves the till, the hand and the balance as they were", async () => {
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    await as(alice, () => bank.deposit(purse as never, 10)); // the till holds ⊙10.00
    const before = { hand: cashIn(alice), till: cashIn(bank), bal: balance(account) };
    failNextLedgerWrite();
    await expect(as(alice, () => bank.withdraw(zm(400)))).rejects.toThrow(/forced/);
    expect({ hand: cashIn(alice), till: cashIn(bank), bal: balance(account) }).toEqual(before);
  });

  it("drive 14: two withdrawals at once against a till that covers one — never debited without the coin", async () => {
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    await as(alice, () => bank.deposit(purse as never, 6)); // the till holds ⊙6.00
    const before = { hand: cashIn(alice), bal: balance(account) };
    const results = await Promise.allSettled([
      as(alice, () => bank.withdraw(zm(500))),
      as(alice, () => bank.withdraw(zm(500))),
    ]);
    const handed = cashIn(alice) - before.hand;
    const debited = before.bal - balance(account);
    expect(handed).toBe(debited);
    expect(results.filter((r) => r.status === "fulfilled").length * 500).toBe(handed);
  });

  it("finding 3: a withdrawal whose receiver leaves while it posts is undone — never debited without the coin", async () => {
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    await as(alice, () => bank.deposit(purse as never, 10)); // the till holds ⊙10.00
    const before = { till: cashIn(bank), bal: balance(account) };
    onNextLedgerWrite(() => StuffApi.destruct(alice)); // a sign-out mid-posting
    await expect(as(alice, () => bank.withdraw(zm(400)))).rejects.toThrow(/undone/);
    await settled();
    expect({ till: cashIn(bank), bal: balance(account) }).toEqual(before);
  });

  it("finding 3: a deposit whose vault goes while it posts is undone — the coin back, nothing credited", async () => {
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    onNextLedgerWrite(() => {
      for (const c of bank.getContents()) if (MixinApi.isCash(c) && c.getQuantity() === 0) StuffApi.destruct(c);
    });
    await expect(as(alice, () => bank.deposit(purse as never, 5))).rejects.toThrow(/undone/);
    expect(cashIn(alice)).toBe(2000);
    expect(balance(account)).toBe(5000);
  });

  it("finding 3: a disbursement whose receiver leaves while it posts is undone — the balance whole", async () => {
    onNextLedgerWrite(() => StuffApi.destruct(alice));
    await expect(
      asModule(DOOR_CALLERS.contractLogic, () =>
        BankingApi.disburse(account, alice as never, zm(700), "arrival"),
      ),
    ).rejects.toThrow(/undone/);
    await settled();
    expect(balance(account)).toBe(5000);
  });

  it("finding 7: the minimum balance is asked inside the posting — two withdrawals at once cannot both pass it", async () => {
    bank.terms = { minBalance: 55 };
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    await as(alice, () => bank.deposit(purse as never, 20)); // till ⊙20.00, balance ⊙70.00
    const results = await Promise.allSettled([
      as(alice, () => bank.withdraw(zm(1000))),
      as(alice, () => bank.withdraw(zm(1000))),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(balance(account)).toBe(6000);
  });

  it("finding 7: the withdrawal fee is posted in the withdrawal's own transaction, with the coin", async () => {
    bank.terms = { transactionFee: 1 };
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    await as(alice, () => bank.deposit(purse as never, 10));
    const rows = () => [...col(Collections.BankLedger).values()];
    const before = rows().length;
    await as(alice, () => bank.withdraw(zm(500)));
    const posted = rows().slice(before);
    const coin = posted.find((r) => r.kind === "withdraw" && r.category === "withdraw");
    const fee = posted.filter((r) => r.category === "fee");
    expect(fee.length).toBeGreaterThan(0);
    for (const r of fee) {
      expect(r.kind).toBe("withdraw");
      expect(r.txId).toBe(coin!.txId);
    }
  });

  it("drive 14: foreign coin is refused in the currency's own words", async () => {
    vi.spyOn(BankingApi, "compactCurrency").mockReturnValue("zorkmid");
    Currency._registerForTesting({
      key: "dollar",
      unit: "dollar",
      plural: "dollars",
      sign: "$",
      issuer: "test-mint",
      governorOffice: "test-mint-governor",
      minorPerUnit: 100,
      denominations: [{ valueMinor: 1, massKg: 0.00002 }],
      coinRow: "/platform/thing/issued/Coin",
    });
    const dollars = makeStuffAtPath(() => {
      const c = new Coin();
      c._stampForTesting({ currency: "dollar", quantity: 500 });
      return c;
    }, "/platform/thing/issued/Coin");
    ContainmentApi.move(dollars as never, alice as never);
    const refused = await as(alice, () => bank.deposit(dollars as never)).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(Refusal);
    expect((refused as Refusal).reason).toBe("foreign-coin");
    expect((refused as Refusal).facts).toMatchObject({ unit: "zorkmid", plural: "zorkmids" });
    expect(balance(account)).toBe(5000);
  });

  it("drive 14: coin not in hand is refused, and nothing moves", async () => {
    const floor = makeStuffAtPath(() => new Floor(), "/test/conversions/floor");
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    ContainmentApi.move(purse as never, floor as never);
    const refused = await as(alice, () => bank.deposit(purse as never, 5)).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(Refusal);
    expect((refused as Refusal).reason).toBe("coin-not-in-hand");
    expect(cashIn(floor)).toBe(2000);
    expect(balance(account)).toBe(5000);
  });

  it("a deposit of more than the purse holds refuses short of cash", async () => {
    const purse = alice.getContents().find((c) => MixinApi.isCash(c))!;
    const refused = await as(alice, () => bank.deposit(purse as never, 50)).catch((e: unknown) => e);
    expect((refused as Refusal).reason).toBe("insufficient-coin");
    expect((refused as Refusal).facts).toEqual({ amount: "⊙50.00", have: "⊙20.00" });
    expect(cashIn(alice)).toBe(2000);
  });
});

describe("⭐⭐ the write-off where coin dies (money-sweep D4)", () => {
  let alice: Person;

  beforeEach(async () => {
    installV1QuantityMarshallers();
    installBankingHarness();
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
    alice = makeStuffAtPath(() => new Person(), ALICE);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("destroying a ⊙3.00 stack posts one ⊙3.00 shrinkage drain", async () => {
    const purse = await BankingApi.issueCash(alice as never, zm(300));
    const supply = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;
    StuffApi.destruct(purse);
    await settled();
    const rows = rowsOf("shrinkage");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "drain", amount: 300, fromAccount: Account.CASH_BRIDGE, toAccount: Account.ISSUANCE });
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supply - 300);
  });

  it("a banking burn (coin spent across the bridge) posts none", async () => {
    await BankingApi.issueCash(alice as never, zm(300));
    await as(alice, () =>
      BankingApi.settle(
        { amount: zm(300), reason: "all of it", presented: true, payeeAccountId: "acct:shop" },
        { kind: "cash" },
      ),
    );
    await settled();
    expect(alice.getContents().filter((c) => MixinApi.isCash(c))).toHaveLength(0);
    expect(rowsOf("shrinkage")).toHaveLength(0);
  });

  it("a merge posts none", async () => {
    const floor = makeStuffAtPath(() => new Floor(), "/test/writeoff/floor");
    const one = await BankingApi.issueCash(floor as never, zm(100));
    const two = await BankingApi.issueCash(alice as never, zm(200));
    ContainmentApi.move(two as never, floor as never); // folds into `one` on arrival
    await settled();
    expect(two.isDestroyed()).toBe(true);
    expect(cashIn(floor)).toBe(300);
    expect(one.isDestroyed()).toBe(false);
    expect(rowsOf("shrinkage")).toHaveLength(0);
  });

  it("coin with no currency posts none", async () => {
    const blank = makeStuffAtPath(() => new Coin(), "/platform/thing/issued/Coin");
    StuffApi.destruct(blank);
    await settled();
    expect(rowsOf("shrinkage")).toHaveLength(0);
  });
});

describe("⭐ the Arrival Note — two asks at once issue one (money-sweep D4)", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(2);
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
    const current = AppApi.setting.bind(AppApi);
    const rows: Record<string, string> = {
      [AppSettingKeys.reserveMoneyPerActiveMember]: "1000",
      [AppSettingKeys.treasuryArrivalPrincipal]: "20",
      [AppSettingKeys.treasuryNoteDischargeGameDays]: "30",
    };
    vi.spyOn(AppApi, "setting").mockImplementation((k: string) => rows[k] ?? current(k));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("issues one note and one purse of ⊙20.00", async () => {
    const newbie = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/newbie");
    const [a, b] = await Promise.all([
      as(newbie, () => ContractApi.issueNote("/platform/agent/Avatar/newbie")),
      as(newbie, () => ContractApi.issueNote("/platform/agent/Avatar/newbie")),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const refused = a.ok ? b : a;
    expect(refused.ok === false && refused.reason).toBe("already-issued");
    expect(cashIn(newbie)).toBe(2000);
  });
});

describe("⭐ coin is spent by value, never clamped (money-sweep PG4(e))", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("`give 50 zorkmids to iffy` with ⊙20 refuses: That's ⊙50.00 — you have ⊙20.00.", async () => {
    const dave = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/dave");
    const purse = await BankingApi.issueCash(dave as never, zm(2000));
    const action = vi.fn(async (operand: Stuff) => ({ ok: true as const, payload: operand }));
    for (const mode of ["lenient", "strict"] as const) {
      const refused = await as(dave, () =>
        StackableApi.applyQuantity([purse], { value: { kind: "count", n: 50 }, mode }, action, { field: "item" }),
      ).catch((e: unknown) => e);
      expect(refused).toBeInstanceOf(Refusal);
      expect((refused as Refusal).reason).toBe("insufficient-coin");
      expect((refused as Refusal).facts).toEqual({ amount: "⊙50.00", have: "⊙20.00" });
    }
    expect(action).not.toHaveBeenCalled();
    expect(cashIn(dave)).toBe(2000);
  });

  it("coin that is not yours speaks value in a strict shortfall, never pieces", async () => {
    const floor = makeStuffAtPath(() => new Floor(), "/test/value/floor");
    const purse = await BankingApi.issueCash(floor as never, zm(2000));
    const dave = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/dave");
    const result = await as(dave, () =>
      StackableApi.applyQuantity([purse], { value: { kind: "count", n: 50 }, mode: "strict" }, async (o) => ({ ok: true as const, payload: o }), { field: "item" }),
    );
    expect(result.ok).toBe(false);
    expect(result.notes[0]).toMatchObject({ kind: "quantity-clamped-rejected", requested: 50, available: 20 });
  });
});
