/**
 * The reconciliation invariant (the conservation audit). Across a mixed
 * sequence of issueCash / deposit / withdraw / mint / transfer / wage /
 * drain, top-down supply always equals bottom-up (Σ account balances + Σ
 * circulating coins outside vaults). Also the money-supply query
 * (Σ mints − Σ drains).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Currency, BankingApi } from "../../../api/banking";
import Coin from "../../../platform/thing/Coin";
import BankCounter from "../../../platform/thing/BankCounter";
import PaymentCard from "../../../platform/thing/PaymentCard";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { ContainmentApi } from "../../../api/containment";
import { StuffApi } from "../../../api/stuff";
import { ExecutionContextApi } from "../../../api/execution-context";
import { Quantity } from "../../quantity";
import type { Stuff } from "../../stuff/Stuff";
import type { Stackable } from "../../stuff/Stackable";
import {
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  teardownBankingHarness,
  asModule,
  DOOR_CALLERS,
} from "./banking-test-harness";

class TestAvatar extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = "TestAvatar";
}

const BANK = "/world/test/goodkin-bank";

function avatar(path: string): TestAvatar {
  return makeStuffAtPath(() => new TestAvatar(), path);
}

async function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "banking.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

function stubCoinClone(): void {
  vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
    const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, path);
    c.setMass(Quantity.of(0.008, "kg"));
    return c;
  }) as unknown as typeof StuffApi.clone);
}

describe("Reconciliation invariant", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    stubCoinClone();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("supply == Σ balances + Σ circulating coin across a mixed sequence", async () => {
    const bank = makeStuffAtPath(() => {
      const b = new BankCounter();
      b.setCorpoKey("goodkin");
      return b;
    }, BANK);
    const alice = avatar("/platform/agent/Avatar/alice");
    const card = makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
    ContainmentApi.move(card, alice as never);
    const worker = avatar("/platform/agent/Avatar/wenna");

    const expectBalanced = (supply: number) => {
      const r = BankingApi.reconcile(BankingApi.compactCurrency());
      expect(r.balanced).toBe(true);
      expect(r.supply).toBe(supply);
      expect(r.accountTotal + r.circulatingCoin).toBe(supply);
    };

    // Amounts are whole zorkmids via BankingApi.money; balances are minor.
    // 1. issue cash into Alice's hand → circulating
    const cash = (await asOwner(alice, () =>
      BankingApi.issueCash(alice as never, BankingApi.money(500))
    )) as Stuff & Stackable;
    expectBalanced(50000);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).circulatingCoin).toBe(50000);

    // 2. open an account + deposit the whole stack → coin into the vault
    const aliceAcct = await asOwner(alice, () =>
      BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency())
    );
    await asOwner(alice, () => bank.deposit(cash));
    expect(asSystem(() => BankingApi.balanceOf(aliceAcct)).minor).toBe(50000);
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).circulatingCoin).toBe(0); // all in the vault
    expectBalanced(50000);

    // 3. withdraw 200 → coin back into circulation
    await asOwner(alice, () => bank.withdraw(BankingApi.money(200)));
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).circulatingCoin).toBe(20000);
    expectBalanced(50000);

    // 4. CB mints 1000 to a merchant account
    await BankingApi.mint("merchant", BankingApi.money(1000));
    expectBalanced(150000);

    // 5. a transfer + a wage (balance-neutral to supply)
    await asOwner(alice, () =>
      BankingApi.transfer(aliceAcct, "merchant", BankingApi.money(100))
    );
    await asOwner(worker, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
    await BankingApi.payWage("merchant", "/platform/agent/Avatar/wenna", BankingApi.money(50));
    expectBalanced(150000);

    // 6. drain 100 from the merchant → supply shrinks
    await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.drain("merchant", BankingApi.money(100)));
    expectBalanced(140000);

    // money supply query
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(140000);
  });
});
