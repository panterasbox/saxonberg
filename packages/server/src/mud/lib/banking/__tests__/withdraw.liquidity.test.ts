/**
 * Withdrawal is bounded by the branch's physical till (AC#13): a branch can
 * run low on coin even when the account is solvent — a diegetic limit, not an
 * arbitrary gate. The till binds precisely when a balance was credited
 * without backing cash (a central-bank mint to the account, no vault coin).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Currency, BankingApi } from "../../../api/banking";
import { Money } from "../Money";
import BankCounter from "../../../platform/thing/BankCounter";
import Coin from "../../../platform/thing/Coin";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { ContainmentApi } from "../../../api/containment";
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

const BANK_PATH = "/world/test/bank";
const ALICE = "/platform/agent/Avatar/alice";

function makeBank(): InstanceType<typeof BankCounter> {
  return makeStuffAtPath(() => {
    const b = new BankCounter();
    b.setCorpoKey("goodkin");
    return b;
  }, BANK_PATH);
}

async function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "banking.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

describe("Withdraw — till-liquidity bound (AC#13)", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
  });
  afterEach(() => teardownBankingHarness());

  it("refuses a withdrawal the branch can't cover in cash, even when solvent", async () => {
    const bank = makeBank();
    const alice = makeStuffAtPath(() => new TestAvatar(), ALICE);

    const accountId = await asOwner(alice, () =>
      BankingApi.openAccount(bank.getBank(), bank.getCorpoKey(), BankingApi.compactCurrency())
    );
    // Credit the balance WITHOUT backing cash (a CB mint to the account) —
    // the account is solvent, but the till holds no coin.
    await BankingApi.mint(accountId, Money.of(1000, BankingApi.compactCurrency()));
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(1000);
    expect(bank.getTillLiquidity().minor).toBe(0);

    await expect(
      asOwner(alice, () => bank.withdraw(Money.of(100, BankingApi.compactCurrency())))
    ).rejects.toThrow(/till low/);
    // balance untouched by the refused withdrawal
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(1000);
  });

  it("honors a withdrawal up to the till, refuses beyond it", async () => {
    const bank = makeBank();
    const alice = makeStuffAtPath(() => new TestAvatar(), ALICE);

    const accountId = await asOwner(alice, () =>
      BankingApi.openAccount(bank.getBank(), bank.getCorpoKey(), BankingApi.compactCurrency())
    );
    // Float the branch with 50 physical coins (the till) ...
    const float = makeStuffAtPath(() => {
    const coin = new Coin();
    coin.currency = "zorkmid";
    coin.denomination = 1;
    return coin;
  }, "/stuff/thing/Coin");
    float.setMass(Quantity.of(0.01, "kg"));
    // Raw fixture state: `setQuantity` on a Coin is gated (only the stack
    // mechanics and the cash faucet may resize a money stack), so a test
    // building a starting stack writes the field, it does not mint.
    float.quantity = 50;
    ContainmentApi.move(float, bank as never);
    // ... and credit a larger balance with no further cash.
    await BankingApi.mint(accountId, BankingApi.money(1000));

    expect(bank.getTillLiquidity().minor).toBe(5000);
    // 50 is coverable; 51 is not (till bound, not balance).
    await asOwner(alice, () => bank.withdraw(BankingApi.money(50)));
    expect(bank.getTillLiquidity().minor).toBe(0);
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(95000);

    await expect(
      asOwner(alice, () => bank.withdraw(BankingApi.money(1)))
    ).rejects.toThrow(/till low/);
  });
});

describe("⭐ cash is whole zorkmids — refused before the ledger moves (power-utility drive)", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
  });
  afterEach(() => teardownBankingHarness());

  it("disburse refuses a fraction and leaves the account untouched", async () => {
    const bank = makeBank();
    await BankingApi.mint("acct:branch", Money.of(761, BankingApi.compactCurrency()));
    await expect(
      BankingApi.disburse("acct:branch", bank as never, Money.of(761, BankingApi.compactCurrency()), "float"),
    ).rejects.toThrow(/cash is whole zorkmids/);
    expect(asSystem(() => BankingApi.balanceOf("acct:branch")).minor).toBe(761);
  });
});
