/**
 * Uniform settlement — the `pay` primitive at the Api level. Covers:
 *   - cash clears off-ledger (coin handed over, no account touched);
 *   - credential clears on-ledger (debit/credit routed via the account);
 *   - a presented charge and a stated transfer both clear through the one
 *     primitive by either method;
 *   - the remittance-split seam routes a cut to a third account, conserving.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Currency, BankingApi, Money } from "../../../api/banking";
import type { Charge } from "../../../api/banking";
import PaymentCard from "../../../platform/thing/PaymentCard";
import Coin from "../../../platform/thing/Coin";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import type { Container } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { ContainmentApi } from "../../../api/containment";
import { StuffApi } from "../../../api/stuff";
import { ExecutionContextApi } from "../../../api/execution-context";
import { Quantity } from "../../quantity";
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

class TestAvatar extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = "TestAvatar";
}

const BANK_A = "/world/test/bank-a";
const BANK_B = "/world/test/bank-b";
const TREASURY = "/world/test/treasury";

function avatar(path: string): TestAvatar {
  return makeStuffAtPath(() => new TestAvatar(), path);
}

/** A funded payer: avatar carrying a wallet card, account at BANK_A funded. */
async function fundedPayer(
  path: string,
  funds: number
): Promise<{ who: TestAvatar; accountId: string }> {
  const who = avatar(path);
  const card = makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
  ContainmentApi.move(card, who as never);
  const accountId = await asOwner(who, () =>
    BankingApi.openAccount(BANK_A, "goodkin", BankingApi.compactCurrency())
  );
  await BankingApi.mint(accountId, Money.of(funds, BankingApi.compactCurrency()));
  return { who, accountId };
}

function coinsIn(holder: Stuff, qty: number): Coin {
  const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, "/platform/thing/issued/Coin");
  c.setMass(Quantity.of(0.01, "kg"));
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

/** Stub clone so partial coin-stack splits work without a domain collection. */
function stubCoinClone(): void {
  vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
    const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, path);
    c.setMass(Quantity.of(0.01, "kg"));
    return c;
  }) as unknown as typeof StuffApi.clone);
}

describe("Settlement — cash (off-ledger) vs credential (on-ledger)", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("cash clears by coin handover; no account is touched", async () => {
    stubCoinClone();
    const alice = avatar("/platform/agent/Avatar/alice");
    const bob = avatar("/platform/agent/Avatar/bob");
    coinsIn(alice, 100);
    const supplyBefore = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;

    const charge: Charge = {
      amount: BankingApi.money(40),
      reason: "drinks",
      presented: false,
      payeeAccountId: "",
      payeeContainer: bob as never,
    };
    const receipt = await asOwner(alice, () =>
      BankingApi.settle(charge, { kind: "cash" })
    );
    expect(receipt.method).toBe("cash");

    const bobCoins = (bob as Stuff & Container).getContents().filter(
      (s) => s instanceof Coin
    ) as Coin[];
    expect(bobCoins.reduce((n, c) => n + c.getValueMinor(), 0) / 100).toBe(40);
    // off-ledger: total supply unchanged (coin only moved)
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supplyBefore);
  });

  it("credential clears on-ledger via the routed account", async () => {
    const { who: alice, accountId: aliceAcct } = await fundedPayer(
      "/platform/agent/Avatar/alice",
      1000
    );
    const bob = avatar("/platform/agent/Avatar/bob");
    const bobAcct = await asOwner(bob, () =>
      BankingApi.openAccount(BANK_B, "vionne", BankingApi.compactCurrency())
    );

    const charge: Charge = {
      amount: Money.of(200, BankingApi.compactCurrency()),
      reason: "a round",
      presented: true, // the bar priced it
      payeeAccountId: bobAcct,
      category: "sales",
    };
    const receipt = await asOwner(alice, () =>
      BankingApi.settle(charge, { kind: "credential" })
    );
    expect(receipt.method).toBe("credential");
    expect(receipt.accountId).toBe(aliceAcct);
    expect(asSystem(() => BankingApi.balanceOf(aliceAcct)).minor).toBe(800);
    expect(asSystem(() => BankingApi.balanceOf(bobAcct)).minor).toBe(200);
  });

  it("one primitive settles a stated transfer by both methods", async () => {
    stubCoinClone();
    const { who: alice, accountId: aliceAcct } = await fundedPayer(
      "/platform/agent/Avatar/alice",
      500
    );
    coinsIn(alice, 100);
    const bob = avatar("/platform/agent/Avatar/bob");
    const bobAcct = await asOwner(bob, () =>
      BankingApi.openAccount(BANK_B, "vionne", BankingApi.compactCurrency())
    );

    // stated transfer by credential
    await asOwner(alice, () =>
      BankingApi.settle(
        {
          amount: Money.of(150, BankingApi.compactCurrency()),
          reason: "gift",
          presented: false,
          payeeAccountId: bobAcct,
          category: "transfer",
        },
        { kind: "credential" }
      )
    );
    expect(asSystem(() => BankingApi.balanceOf(aliceAcct)).minor).toBe(350);

    // stated transfer by cash (coins to bob)
    await asOwner(alice, () =>
      BankingApi.settle(
        {
          amount: BankingApi.money(30),
          reason: "cash gift",
          presented: false,
          payeeAccountId: bobAcct,
          payeeContainer: bob as never,
        },
        { kind: "cash" }
      )
    );
    expect(asSystem(() => BankingApi.balanceOf(bobAcct)).minor).toBe(150); // unchanged by cash
    const bobCoins = (bob as Stuff & Container).getContents().filter(
      (s) => s instanceof Coin
    ) as Coin[];
    expect(bobCoins.reduce((n, c) => n + c.getValueMinor(), 0) / 100).toBe(30);
  });

  it("routes a remittance split to a third account, conserving", async () => {
    const { who: alice, accountId: aliceAcct } = await fundedPayer(
      "/platform/agent/Avatar/alice",
      1000
    );
    const bob = avatar("/platform/agent/Avatar/bob");
    const bobAcct = await asOwner(bob, () =>
      BankingApi.openAccount(BANK_B, "vionne", BankingApi.compactCurrency())
    );
    // the treasury account row is created on first credit by postTransaction

    await asOwner(alice, () =>
      BankingApi.settle(
        {
          amount: Money.of(100, BankingApi.compactCurrency()),
          reason: "taxed sale",
          presented: true,
          payeeAccountId: bobAcct,
          category: "sales",
          splits: [{ accountId: TREASURY, amount: Money.of(10, BankingApi.compactCurrency()), category: "tax" }],
        },
        { kind: "credential" }
      )
    );
    expect(asSystem(() => BankingApi.balanceOf(aliceAcct)).minor).toBe(900); // −100
    expect(asSystem(() => BankingApi.balanceOf(bobAcct)).minor).toBe(90); // +90 (main)
    expect(asSystem(() => BankingApi.balanceOf(TREASURY)).minor).toBe(10); // +10 (split)
  });
});

describe("Settlement — `any`: the leg is chosen once, before anything posts (money-sweep W4)", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  function sale(payeeAccountId: string, units: number): Charge {
    return { amount: BankingApi.money(units), reason: "a drink", presented: true, payeeAccountId, category: "sales" };
  }

  it("⭐ clears by the card when it would clear; coin is left alone", async () => {
    stubCoinClone();
    const { who: alice, accountId } = await fundedPayer("/platform/agent/Avatar/alice", 5000);
    const coin = coinsIn(alice, 20);
    const shop = await fundedPayer("/platform/agent/Avatar/shop", 1);
    const receipt = await asOwner(alice, () => BankingApi.settle(sale(shop.accountId, 2), { kind: "any" }));
    expect(receipt.method).toBe("credential");
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(4800);
    expect(coin.getValueMinor()).toBe(2000);
  });

  it("⭐ with no card that clears, pays in coin; with neither, refuses short of coin and moves nothing", async () => {
    stubCoinClone();
    const alice = avatar("/platform/agent/Avatar/alice");
    const coin = coinsIn(alice, 1);
    const shop = await fundedPayer("/platform/agent/Avatar/shop", 1);
    await expect(
      asOwner(alice, () => BankingApi.settle(sale(shop.accountId, 2), { kind: "any" })),
    ).rejects.toMatchObject({ reason: "insufficient-coin" });
    expect(coin.getValueMinor()).toBe(100);
    const paid = await asOwner(alice, () => BankingApi.settle(sale(shop.accountId, 1), { kind: "any" }));
    expect(paid.method).toBe("cash");
    expect(asSystem(() => BankingApi.balanceOf(shop.accountId)).minor).toBe(101);
  });

  it("⭐⭐ a card posting that throws AFTER it posted is never followed by a cash charge", async () => {
    stubCoinClone();
    const { who: alice, accountId } = await fundedPayer("/platform/agent/Avatar/alice", 5000);
    const coin = coinsIn(alice, 20);
    const shop = await fundedPayer("/platform/agent/Avatar/shop", 1);
    const lender = await fundedPayer("/platform/agent/Avatar/lender", 1);
    // A creditor's share rides the sale, and recording it fails — after the
    // posting landed.
    const { ContractApi } = await import("../../../api/contract");
    vi.spyOn(ContractApi, "repaymentSplitsFor").mockResolvedValue([
      { contractId: "loan-1", accountId: lender.accountId, amount: Money.of(50, BankingApi.compactCurrency()), category: "repayment" },
    ] as never);
    vi.spyOn(ContractApi, "recordRepayment").mockRejectedValue(new Error("the loan row could not be written"));
    await expect(
      asOwner(alice, () => BankingApi.settle(sale(shop.accountId, 2), { kind: "any" })),
    ).rejects.toThrow(/could not be written/);
    // Charged once, on the card — and not a hundredth of coin.
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(4800);
    expect(coin.getValueMinor()).toBe(2000);
    // The ledger agrees with itself (the fixture's coin was laid, not issued).
    const books = BankingApi.reconcile(BankingApi.compactCurrency());
    expect(books.accountTotal).toBe(books.supply);
  });
});
