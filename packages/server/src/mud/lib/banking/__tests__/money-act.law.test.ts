/**
 * The Money Act 2.1 — money is conserved (standing W8, the probe's first
 * clause test). What the world does: a sale moves the price from the
 * buyer's account to the seller's, and the money in the world is the same
 * before and after — nothing made, nothing lost. Bound on
 * `BankingLogic.settle`, the primitive every sale settles through.
 */

import "../../../../test-bootstrap";
import { describe, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi, Money } from "../../../api/banking";
import type { Charge } from "../../../api/banking";
import PaymentCard from "../../../platform/thing/PaymentCard";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { ContainmentApi } from "../../../api/containment";
import { ExecutionContextApi } from "../../../api/execution-context";
import type { Stuff } from "../../stuff/Stuff";
import { makeStuffAtPath, withRootContext, asSystem } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { installBankingHarness, teardownBankingHarness } from "./banking-test-harness";
import { lawTest } from "../../governance/__tests__/law-test";
import { LawClause } from "../../governance/LawBinding";

class Patron extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = "Patron";
}

async function asOwner<T>(owner: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "money-act.law", () => {
    ExecutionContextApi.tagActingAuthor(owner);
    return fn();
  });
}

describe("the Money Act 2.1 — money is conserved", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  lawTest(LawClause.MoneyConserved, "a sale moves the price from buyer to seller and makes no money", async (play) => {
    const zm = BankingApi.compactCurrency();
    const buyer = makeStuffAtPath(() => new Patron(), "/platform/agent/Avatar/buyer");
    const card = makeStuffAtPath(() => new PaymentCard(), "/platform/thing/issued/PaymentCard");
    ContainmentApi.move(card, buyer as never);
    const buyerAcct = await asOwner(buyer, () => BankingApi.openAccount("/test/bank-a", "goodkin", zm));
    await BankingApi.mint(buyerAcct, Money.of(500, zm));
    const seller = makeStuffAtPath(() => new Patron(), "/platform/agent/Avatar/seller");
    const sellerAcct = await asOwner(seller, () => BankingApi.openAccount("/test/bank-b", "vionne", zm));
    const before = asSystem(() => BankingApi.moneySupply(zm)).minor;

    const charge: Charge = { amount: Money.of(300, zm), reason: "a pint", presented: true, payeeAccountId: sellerAcct, category: "sales" };
    await play.as(buyer, () => {
      ExecutionContextApi.tagActingAuthor(buyer);
      return BankingApi.settle(charge, { kind: "credential" });
    });

    expect(asSystem(() => BankingApi.balanceOf(buyerAcct)).minor).toBe(200);
    expect(asSystem(() => BankingApi.balanceOf(sellerAcct)).minor).toBe(300);
    expect(asSystem(() => BankingApi.moneySupply(zm)).minor).toBe(before);
  });
});
