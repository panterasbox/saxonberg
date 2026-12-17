/**
 * ⭐ Who may pay a supplier from an account (money-sweep finalize, finding
 * 4): an NPC's brain runs as its agent, so the gate sees the NPC — and an
 * NPC pays only from its OWN account (the potash ash round's hand buys with
 * his own coin), never from an account somebody else holds.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi, Money } from "../../../api/banking";
import { ExecutionContextApi } from "../../../api/execution-context";
import { Idea } from "../../stuff/Idea";
import type { Stuff } from "../../stuff/Stuff";
import { makeStuffAtPath, withRootContext, asSystem } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { installBankingHarness, teardownBankingHarness } from "./banking-test-harness";

/** An NPC, as a gate sees one: it composes `BehavedMixin`. */
class Hand extends Idea {
  static _mixinName = "BehavedMixin";
}

const HAND = "/test/payterms/agent/hand";
const OTHER = "/test/payterms/agent/other";
const zm = (minor: number): Money => Money.of(minor, BankingApi.compactCurrency());

async function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(who, "payterms-gate.test", () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

async function accountOf(who: Stuff): Promise<string> {
  const id = await as(who, () =>
    BankingApi.openAccount(BankingApi.defaultCustodianBank(), "goodkin", BankingApi.compactCurrency()),
  );
  await BankingApi.mint(id, zm(1_000), "harness");
  return id;
}

describe("⭐ payTerms from an NPC: its own account only", () => {
  let hand: Hand;
  let other: Hand;
  let own: string;
  let theirs: string;

  beforeEach(async () => {
    installV1QuantityMarshallers();
    installBankingHarness();
    hand = makeStuffAtPath(() => new Hand(), HAND);
    other = makeStuffAtPath(() => new Hand(), OTHER);
    own = await accountOf(hand);
    theirs = await accountOf(other);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("pays from its own account", async () => {
    await as(hand, () => BankingApi.payTerms(own, theirs, zm(100), "ash round: a heap"));
    expect(asSystem(() => BankingApi.balanceOf(own)).minor).toBe(900);
  });

  it("is refused paying from an account somebody else holds — nothing moves", async () => {
    await expect(as(hand, () => BankingApi.payTerms(theirs, own, zm(100), "ash round: a heap"))).rejects.toThrow(
      /denied .*payTerms/,
    );
    expect(asSystem(() => BankingApi.balanceOf(theirs)).minor).toBe(1_000);
  });
});
