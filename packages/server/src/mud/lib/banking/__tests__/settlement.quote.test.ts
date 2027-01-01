/**
 * The settlement quote (first-hour W0).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { AccessApi } from "../../../api/access";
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

const BANK_A = "/test/bank-a";
const BANK_B = "/test/bank-b";
const TREASURY = "/test/treasury";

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


const TILL = "/test/till";

/**
 * ⭐ The settlement quote (first-hour W0): `quoteSettle` answers which leg
 * `settle` would clear by and what it takes — read without acting — and is
 * non-null exactly when the settlement clears.
 */
describe("quoteSettle — what settle would take, asked first", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  /** Settle `amount` to a fresh till account the way a fare does: card first, then coin. */
  async function payLikeAFare(payer: Stuff, amount: Money): Promise<"credential" | "cash" | null> {
    const till = avatar(TILL);
    const tillAcct = await asOwner(till, () =>
      BankingApi.openAccount(BANK_B, "vionne", BankingApi.compactCurrency())
    );
    const charge: Charge = { amount, reason: "a fare", presented: true, payeeAccountId: tillAcct };
    for (const kind of ["credential", "cash"] as const) {
      try {
        const r = await asOwner(payer, () => BankingApi.settle(charge, { kind }));
        return r.method;
      } catch {
        // the next leg, as the fare tries it
      }
    }
    return null;
  }

  it("a funded card quotes the credential leg for the exact amount, and settle takes it", async () => {
    const { who, accountId } = await fundedPayer("/platform/agent/Avatar/alice", 1000);
    const amount = Money.of(250, BankingApi.compactCurrency());
    const quote = await asOwner(who, () => BankingApi.quoteSettle(who, amount));
    expect(quote).toEqual({ by: "credential", pays: amount });
    expect(await payLikeAFare(who, amount)).toBe("credential");
    expect(asSystem(() => BankingApi.balanceOf(accountId)).minor).toBe(750);
  });

  it("short on the card with coin in hand quotes the cash leg, exactly", async () => {
    stubCoinClone();
    const { who } = await fundedPayer("/platform/agent/Avatar/alice", 10);
    coinsIn(who, 50);
    const amount = BankingApi.money(12);
    const quote = await asOwner(who, () => BankingApi.quoteSettle(who, amount));
    expect(quote?.by).toBe("cash");
    expect(quote?.pays.minor).toBe(amount.minor);
    expect(await payLikeAFare(who, amount)).toBe("cash");
  });

  it("⭐ #260: another person's purse is private — a quote for a player who is not acting is null", async () => {
    const { who } = await fundedPayer("/platform/agent/Avatar/alice", 1000);
    const { who: bob } = await fundedPayer("/platform/agent/Avatar/bob", 10);
    const amount = Money.of(250, BankingApi.compactCurrency());
    // Bob reads a board priced for Alice: nothing of Alice's is read.
    expect(await asOwner(bob, () => BankingApi.quoteSettle(who, amount))).toBeNull();
    expect((await asOwner(who, () => BankingApi.quoteSettle(who, amount)))?.by).toBe("credential");
  });

  it("neither enough on the card nor in coin quotes null, and settle clears nothing", async () => {
    const { who } = await fundedPayer("/platform/agent/Avatar/alice", 10);
    const amount = BankingApi.money(12);
    expect(await asOwner(who, () => BankingApi.quoteSettle(who, amount))).toBeNull();
    expect(await asOwner(who, async () => BankingApi.canSettle(amount))).toBe(false);
    expect(await payLikeAFare(who, amount)).toBeNull();
  });

  it("a card over its cap falls to coin, as settle does", async () => {
    stubCoinClone();
    const { who } = await fundedPayer("/platform/agent/Avatar/alice", 100_000);
    const card = (who as Stuff & Container).getContents().find((s) => s instanceof PaymentCard) as PaymentCard;
    const cred = card.presentCredential("payment", null)!;
    cred.setSpendCap(1);
    coinsIn(who, 50);
    const amount = BankingApi.money(12);
    expect((await asOwner(who, () => BankingApi.quoteSettle(who, amount)))?.by).toBe("cash");
    expect(await payLikeAFare(who, amount)).toBe("cash");
  });

  it("cashOnHand counts a holder's coin; another player's refuses", async () => {
    const alice = avatar("/platform/agent/Avatar/alice");
    const bob = avatar("/platform/agent/Avatar/bob");
    coinsIn(alice, 7);
    expect(await asOwner(alice, async () => BankingApi.cashOnHand(alice))).toEqual(BankingApi.money(7));
    vi.spyOn(AccessApi, "requireReader").mockImplementation(() => {
      throw new Error("accounts-not-yours");
    });
    await expect(asOwner(bob, async () => BankingApi.cashOnHand(alice))).rejects.toThrow("accounts-not-yours");
  });
});
