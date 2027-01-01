/**
 * The credential risk ladder + recourse. Covers:
 *   - a per-credential spend cap rejects an over-cap charge (AC#13 cap);
 *   - a card spends up to its cap until frozen; freeze revokes it WITHOUT
 *     touching the account balance; a reissued card works;
 *   - the payment link is the person's own (the line is the character's),
 *     a card the carryable one.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Currency, BankingApi, Money } from "../../../api/banking";
import type { Charge } from "../../../api/banking";
import PaymentCard from "../../../platform/thing/PaymentCard";
import { HasLineMixin } from "../../augmentation/HasLine";
import { AetherHostMixin } from "../../augmentation/AetherHost";
import { CredentialWalletMixin } from "../../credential/CredentialWallet";
import { MixinApi } from "../../../api/mixin";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { ContainmentApi } from "../../../api/containment";
import { StuffApi } from "../../../api/stuff";
import { ExecutionContextApi } from "../../../api/execution-context";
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
const MERCHANT = "merchant-acct";

function avatar(path: string): TestAvatar {
  return makeStuffAtPath(() => new TestAvatar(), path);
}

async function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "banking.test", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

function charge(amount: number): Charge {
  return {
    amount: Money.of(amount, BankingApi.compactCurrency()),
    reason: "a purchase",
    presented: true,
    payeeAccountId: MERCHANT,
    category: "sales",
  };
}

/** alice carrying a capped card over a funded account. Returns the card + id. */
async function pocket(
  cap: number,
  funds: number
): Promise<{ alice: TestAvatar; card: PaymentCard; accountId: string }> {
  const alice = avatar("/platform/agent/Avatar/alice");
  const card = makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
  ContainmentApi.move(card, alice as never);
  const accountId = await asOwner(alice, () =>
    BankingApi.openAccount(BANK_A, "goodkin", BankingApi.compactCurrency())
  ); // auto-links + active on the carried card
  await BankingApi.mint(accountId, Money.of(funds, BankingApi.compactCurrency()));
  card.getCredential("payment")!.setSpendCap(cap);
  return { alice, card, accountId };
}

describe("Credential risk ladder", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("spends within the cap, rejects over the cap", async () => {
    const { alice, accountId } = await pocket(100, 1000);

    await asOwner(alice, () =>
      BankingApi.settle(charge(50), { kind: "credential" })
    );
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(950);

    await expect(
      asOwner(alice, () => BankingApi.settle(charge(150), { kind: "credential" }))
    ).rejects.toThrow(/cap|declined/);
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(950); // unchanged
  });

  it("freeze revokes the card without touching the balance; reissue works", async () => {
    const { alice, card, accountId } = await pocket(1000, 1000);

    await asOwner(alice, () =>
      BankingApi.settle(charge(100), { kind: "credential" })
    );
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(900);

    // report-lost → frozen; the account/balance are untouched
    card.getCredential("payment")!.setFrozen(true);
    expect(card.getCredential("payment")!.isFrozen()).toBe(true);
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(900);

    // a frozen card can no longer spend (no usable credential reachable)
    await expect(
      asOwner(alice, () => BankingApi.settle(charge(50), { kind: "credential" }))
    ).rejects.toThrow();
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(900);

    // reissue a fresh card for the same account → spends again
    vi.spyOn(StuffApi, "clone").mockImplementation((async () => {
      return makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
    }) as unknown as typeof StuffApi.clone);
    await asOwner(alice, () => BankingApi.issueCard(accountId, 1000));
    await asOwner(alice, () =>
      BankingApi.settle(charge(50), { kind: "credential" })
    );
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(850);
  });

  it("⭐ a card is reissued only on an account that is the asker's own", async () => {
    const { accountId } = await pocket(1000, 1000);
    const bea = avatar("/platform/agent/Avatar/bea");
    const clone = vi.spyOn(StuffApi, "clone");
    await expect(asOwner(bea, () => BankingApi.issueCard(accountId, 1000))).rejects.toThrow(/house-card-declined/);
    await expect(asOwner(bea, () => BankingApi.issueCard("no-such-account", 1000))).rejects.toThrow(/house-card-declined/);
    expect(clone).not.toHaveBeenCalled();
  });

  it("the person holds the payment link as their own state; a card is the carryable one (the Exchange build)", () => {
    class Person extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(Idea))) {}
    const person = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/ladder");
    const card = makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
    expect(MixinApi.isContainable(card)).toBe(true);
    expect(MixinApi.isCredentialWallet(person)).toBe(true);
    expect(person.hasCredential("payment")).toBe(true);
  });
});
