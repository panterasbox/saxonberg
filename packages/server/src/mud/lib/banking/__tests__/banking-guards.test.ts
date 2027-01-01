/**
 * The Phase-5 banking additions:
 *   - Terms (the fee/minimum schedule) read at the verb;
 *   - a fee is a conserved leg → branch + a corpo royalty to the treasury;
 *   - the withdrawal quota (common-pool till guard, per-account, derive-on-read);
 *   - till security (vault coin leaves only through the banking verbs).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Currency, BankingApi } from "../../../api/banking";
import { Terms } from "../Terms";
import BankCounter from "../../../platform/thing/BankCounter";
import { BankingLogic } from "../../../platform/idea/api/BankingLogic";
import Coin from "../../../platform/thing/Coin";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../config/AppSettings";
import { ContainmentApi } from "../../../api/containment";
import { StuffApi } from "../../../api/stuff";
import { ExecutionContextApi } from "../../../api/execution-context";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import type { Container } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { PropertiedMixin } from "../../stuff/Propertied";
import type { Stuff } from "../../stuff/Stuff";
import {
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "./banking-test-harness";

// Propertied (like a real Creature/Avatar) so Circle membership can ride a
// `<corpoKey>.circle` saved prop; a container so it can hold coin.
class TestAvatar extends ContainerMixin(ContainableMixin(PropertiedMixin(Idea))) {
  static _mixinName = "TestAvatar";
}

const BANK_PATH = "/world/test/goodkin-bank";
const ALICE = "/platform/agent/Avatar/alice";

function makeBank(terms?: Record<string, number>): InstanceType<typeof BankCounter> {
  return makeStuffAtPath(() => {
    const b = new BankCounter();
    // The corpo dictionary loads with the bank (D7); this suite never reads
    // the corpo, so the load is not waited for — only kept from leaking.
    b.setCorpoKey("goodkin");
    if (terms) b.terms = terms;
    return b;
  }, BANK_PATH);
}

function makeAvatar(path: string): TestAvatar {
  return makeStuffAtPath(() => new TestAvatar(), path);
}

function makeCoinsIn(holder: Stuff, qty: number): Coin {
  const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, "/platform/thing/issued/Coin");
  // Raw fixture state: `setQuantity` on a Coin is gated (only the stack
  // mechanics and the cash faucet may resize a money stack), so a test
  // building a starting stack writes the field, it does not mint.
  c._stampForTesting({ quantity: qty * 100 }); // `qty` zorkmids, in hundredth pieces (D5)
  ContainmentApi.move(c, holder as never);
  return c;
}

async function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "banking.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

/** AppSettings aren't warmed in the unit harness — stub the dials we read. */
function stubSettings(values: Partial<Record<string, string>>): void {
  vi.spyOn(AppApi, "setting").mockImplementation(
    (k: string) => values[k] ?? "",
  );
}

/** A partial withdraw splits a vault stack (clones /platform/thing/issued/Coin) — stub the clone. */
function stubCoinClone(): void {
  vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
    return makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, path);
  }) as unknown as typeof StuffApi.clone);
}

describe("Terms — the fee schedule value-object", () => {
  it("defaults every fee to zero (the fee-free baseline)", () => {
    const t = Terms.free();
    expect(t.isFeeFree()).toBe(true);
    expect(t.getTransactionFee()).toBe(0);
    expect(t.describe()).toMatch(/free/i);
  });

  it("reads authored fees and lists only non-zero lines", () => {
    const t = Terms.fromData({ crossCorpoFee: 3, transactionFee: 0 });
    expect(t.isFeeFree()).toBe(false);
    expect(t.getCrossCorpoFee()).toBe(300);
    expect(t.describe()).toMatch(/Cross-corpo/);
  });
});

describe("Till security — vault coin leaves only via the banking verbs", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    // Issuance and the till's receiving stacks clone the coin row (money-sweep D4).
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("vetoes a loose removal of vault coin, but withdraw dispenses it", async () => {
    const bank = makeBank();
    const alice = makeAvatar(ALICE);
    const coins = makeCoinsIn(alice, 100);
    await asOwner(alice, async () => {
      await BankingApi.openAccount(bank.getBank(), bank.getCorpoKey(), BankingApi.compactCurrency());
      await bank.deposit(coins);
    });
    // The vault now holds the coin. A loose grab is vetoed by till security.
    const vaultCoin = (bank as Stuff & Container).getContents().find(
      (s) => s instanceof Coin,
    ) as Coin;
    expect(vaultCoin).toBeTruthy();
    expect(() => ContainmentApi.move(vaultCoin as never, alice as never)).toThrow();
    // The coin stayed in the vault.
    expect(bank.getTillLiquidity().minor).toBe(10000);
    // But the banking verb opens the disbursement window and dispenses it.
    await asOwner(alice, () => bank.withdraw(BankingApi.money(100)));
    expect(bank.getTillLiquidity().minor).toBe(0);
  });
});

describe("Withdrawal quota — the common-pool till guard", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    // Issuance and the till's receiving stacks clone the coin row (money-sweep D4).
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("refuses an over-cap cash withdrawal (per-account, derive-on-read)", async () => {
    stubSettings({ [AppSettingKeys.bankingWithdrawalDailyCap]: "60" });
    stubCoinClone();
    const bank = makeBank();
    const alice = makeAvatar(ALICE);
    const coins = makeCoinsIn(alice, 100);
    const acct = await asOwner(alice, async () => {
      const id = await BankingApi.openAccount(bank.getBank(), bank.getCorpoKey(), BankingApi.compactCurrency());
      await bank.deposit(coins);
      return id;
    });
    // First 50 is under the 60 cap.
    await asOwner(alice, () => bank.withdraw(BankingApi.money(50)));
    expect(asSystem(() => BankingApi.balanceOf(acct)).minor).toBe(5000);
    // A further 25 would breach the cap (50 already drawn + 25 > 60) → refused
    // (the quota derives the day's withdrawals over the ledger).
    await expect(
      asOwner(alice, () => bank.withdraw(BankingApi.money(25))),
    ).rejects.toThrow(/limit/);
    // The balance is untouched by the refusal.
    expect(asSystem(() => BankingApi.balanceOf(acct)).minor).toBe(5000);
  });

  it("a Circle member gets the raised cap", async () => {
    stubSettings({
      [AppSettingKeys.bankingWithdrawalDailyCap]: "60",
      [AppSettingKeys.bankingWithdrawalDailyCapCircle]: "500",
    });
    stubCoinClone();
    const bank = makeBank();
    const alice = makeAvatar(ALICE);
    const coins = makeCoinsIn(alice, 100);
    const acct = await asOwner(alice, async () => {
      const id = await BankingApi.openAccount(bank.getBank(), bank.getCorpoKey(), BankingApi.compactCurrency());
      await bank.deposit(coins);
      return id;
    });
    // Enroll Alice into the Circle (the real enrollment write) → raised cap.
    expect(await BankingApi.enrollCircle(ALICE, "goodkin")).toBe(true);
    // 90 would breach the stranger cap (60) but is under the Circle cap (500).
    await asOwner(alice, () => bank.withdraw(BankingApi.money(90)));
    expect(asSystem(() => BankingApi.balanceOf(acct)).minor).toBe(1000);
  });
});

describe("Fees + corpo royalty — conserved, split to the treasury", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    // Issuance and the till's receiving stacks clone the coin row (money-sweep D4).
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("a transaction fee splits a royalty to the corpo treasury (conserved)", async () => {
    stubSettings({ [AppSettingKeys.bankingCorpoRoyaltyRate]: "0.5" });
    const bank = makeBank({ transactionFee: 10 });
    const alice = makeAvatar(ALICE);
    const coins = makeCoinsIn(alice, 100);
    const acct = await asOwner(alice, async () => {
      const id = await BankingApi.openAccount(bank.getBank(), bank.getCorpoKey(), BankingApi.compactCurrency());
      await bank.deposit(coins); // credits 100, then a 10 fee
      return id;
    });
    // Customer paid the 10 fee out of the 100 deposited.
    expect(asSystem(() => BankingApi.balanceOf(acct)).minor).toBe(9000);
    // 50% royalty → the Goodkin treasury; the rest → the branch account.
    const treasury = await BankingApi.ensureCorpoTreasury("goodkin", "goodkin", BankingApi.compactCurrency());
    const branch = await BankingApi.ensureVenueAccount(BANK_PATH, "goodkin", "goodkin", BankingApi.compactCurrency());
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(500);
    expect(asSystem(() => BankingApi.balanceOf(branch)).minor).toBe(500);
    // The fee split conserves: customer −10, branch +5, treasury +5.
    expect(
      asSystem(() => BankingApi.balanceOf(acct)).minor +
        asSystem(() => BankingApi.balanceOf(treasury)).minor +
        asSystem(() => BankingApi.balanceOf(branch)).minor,
    ).toBe(10000);
  });
});

describe("the bank face is anchored on the counter, not its marker (D25)", () => {
  /** Declares the marker and composes nothing. The spoof the gate refuses. */
  class ForgedBank extends Idea {
    static _mixinName = "BankMixin";
  }

  it("refuses a class that merely declares `BankMixin`, acting as itself", async () => {
    const logic = StuffApi.singletonSync(
      "/platform/idea/api/banking",
      () => new BankingLogic(),
    );
    const forged = makeStuffAtPath(() => new ForgedBank(), "/forged/bank");
    // As itself, and about itself: the self-subject alone would admit it.
    await expect(
      withRootContext(forged, "deposit", async () =>
        logic.deposit(forged as never, {} as never),
      ),
    ).rejects.toThrow(/BankCounter/);
  });
});
