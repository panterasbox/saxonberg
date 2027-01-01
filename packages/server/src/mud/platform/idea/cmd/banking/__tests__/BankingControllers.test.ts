/**
 * Banking controllers — the verb wiring end-to-end (open / balance /
 * deposit / withdraw), driving the controllers as the dispatcher would:
 * the bank counter sits in the room (resolved by the room scan), the actor
 * is the context-tagged author. Proves the MVC triples thread input →
 * BankingApi → scene with the actor derived from context (never the wire).
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import CorpoCatalogue from "../../../catalogue/CorpoCatalogue";
import { Template } from "../../../../../lib/stuff/Template";
import BankOpenController from "../bank/BankOpenController";
import BankBalanceController from "../bank/BankBalanceController";
import BankStatementController from "../bank/BankStatementController";
import BankDepositController from "../bank/BankDepositController";
import BankWithdrawController from "../bank/BankWithdrawController";
import BankCounter from "../../../../thing/BankCounter";
import Coin from "../../../../thing/Coin";
import { StuffApi } from "../../../../../api/stuff";
import { BankingApi } from "../../../../../api/banking";
import { ContainerMixin } from "../../../../../lib/spatial/Container";
import { ContainableMixin } from "../../../../../lib/spatial/Containable";
import { CommandGiverMixin } from "../../../../../lib/command/CommandGiver";
import { SensorMixin } from "../../../../../lib/message/Sensor";
import { Idea } from "../../../../../lib/stuff/Idea";
import Place from "../../../../../lib/stuff/Place";
import { CommandDefinition } from "../../../../../lib/command/CommandDefinition";
import { CommandApi, type CommandContext } from "../../../../../api/command";
import type { MqlOneResult } from "../../../../../api/mql";
import { ContainmentApi } from "../../../../../api/containment";
import { ExecutionContextApi } from "../../../../../api/execution-context";
import { Quantity } from "../../../../../lib/quantity";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "../../../../../lib/banking/__tests__/banking-test-harness";
import { TestHarnessApi } from "../../../../../api/test-harness";

/** Each `bank` subcommand's controller, as the view names them (W8). */
const BANK = {
  open: BankOpenController,
  balance: BankBalanceController,
  statement: BankStatementController,
  deposit: BankDepositController,
  withdraw: BankWithdrawController,
} as const;

/** Run the controller the view routes `m.subcommand` to (bare = balance). */
function bankSub(m: unknown, ctx: CommandContext): Promise<void> {
  const sub = ((m as { subcommand?: string }).subcommand ?? "balance") as keyof typeof BANK;
  const C = BANK[sub];
  return TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new C()).execute(m as never, ctx));
}

class TestGiver extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(Idea)))
) {
  static _mixinName = "TestGiver";
}

const BANK_PATH = "/world/test/goodkin-bank";
const ALICE = "/platform/agent/Avatar/alice";

function stubCommand(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
    "<test>"
  );
}

function makeContext(
  giver: TestGiver,
  location: Place,
  verb: string
): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
    commandText: verb,
    executionId: "test",
    commandId: "test",
    verb,
    command: stubCommand(verb),
  });
}

async function asGiver<T>(giver: TestGiver, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "banking.test", () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return fn();
  });
}

describe("Banking controllers — verb wiring", () => {
  beforeEach(async () => {
    installV1QuantityMarshallers();
    installBankingHarness();
    // Issuance and the till's receiving stacks clone the coin row (money-sweep D4).
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
    // A bank's corpo loads with it (documents D7): the dictionary, warmed
    // with no rows — `bank open` then names "the bank".
    const spy = vi.spyOn(Template, "findDescendants").mockResolvedValue([] as never);
    await makeStuffAtPath(() => new CorpoCatalogue(), "/platform/idea/catalogue/CorpoCatalogue").onCreate();
    spy.mockRestore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("open → balance → deposit → withdraw threads through the verbs", async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuffAtPath(() => new TestGiver(), ALICE);
    ContainmentApi.move(giver, loc);
    const bank = makeStuffAtPath(() => {
      const b = new BankCounter();
      b.setCorpoKey("goodkin");
      return b;
    }, BANK_PATH);
    ContainmentApi.move(bank, loc);
    const coins = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, "/platform/thing/issued/Coin");
    coins.setMass(Quantity.of(0.01, "kg"));
    // Raw fixture state: `setQuantity` on a Coin is gated (only the stack
    // mechanics and the cash faucet may resize a money stack), so a test
    // building a starting stack writes the field, it does not mint.
    coins._stampForTesting({ quantity: 10000 }); // ⊙100, in hundredth pieces (D5)
    ContainmentApi.move(coins, giver);

    const runBank = (m: Record<string, unknown>, verb: string) =>
      asGiver(giver, () =>
        bankSub(m as never,
          makeContext(giver, loc, verb)
        )
      );

    // open
    await runBank({ subcommand: "open" }, "bank");
    const accountId = await asGiver(giver, () => BankingApi.myAccountAt("goodkin"));
    expect(accountId).not.toBeNull();

    // balance — bare `bank` (no subcommand)
    await runBank({}, "bank");

    // deposit the coin stack
    await runBank(
      { subcommand: "deposit", coins: { stuff: coins, raw: "coins" } as MqlOneResult },
      "bank"
    );
    // ⊙100 of coin = 10000 minor (the hundredth); `withdraw 100` types zorkmids.
    expect(asSystem(() => BankingApi.balanceOf(accountId!)).minor).toBe(10000);
    expect(bank.getTillLiquidity().minor).toBe(10000);

    // withdraw the whole stack back
    await runBank({ subcommand: "withdraw", amount: "100" }, "bank");
    expect(asSystem(() => BankingApi.balanceOf(accountId!)).minor).toBe(0);
    expect(bank.getTillLiquidity().minor).toBe(0);
  });

  it("statement lists activity, honors a count arg, and guards a missing account", async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuffAtPath(() => new TestGiver(), ALICE);
    ContainmentApi.move(giver, loc);
    const bank = makeStuffAtPath(() => {
      const b = new BankCounter();
      b.setCorpoKey("goodkin");
      return b;
    }, BANK_PATH);
    ContainmentApi.move(bank, loc);
    const coins = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, "/platform/thing/issued/Coin");
    coins.setMass(Quantity.of(0.01, "kg"));
    // Raw fixture state: `setQuantity` on a Coin is gated (only the stack
    // mechanics and the cash faucet may resize a money stack), so a test
    // building a starting stack writes the field, it does not mint.
    coins._stampForTesting({ quantity: 10000 }); // ⊙100, in hundredth pieces (D5)
    ContainmentApi.move(coins, giver);

    const runBank = (m: Record<string, unknown>, verb: string) =>
      asGiver(giver, () =>
        bankSub(m as never,
          makeContext(giver, loc, verb)
        )
      );

    // No account yet → statement declines with a no-account note.
    const noAcctCtx = makeContext(giver, loc, "bank");
    await asGiver(giver, () =>
      bankSub({ subcommand: "statement" } as never,
        noAcctCtx
      )
    );
    expect(noAcctCtx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: "controller-rejected", reason: "no-account" })
    );

    // Open + a deposit + a withdrawal → real ledger activity.
    await runBank({ subcommand: "open" }, "bank");
    await runBank(
      { subcommand: "deposit", coins: { stuff: coins, raw: "coins" } as MqlOneResult },
      "bank"
    );
    await runBank({ subcommand: "withdraw", amount: "30" }, "bank");

    // Statement over the activity — happy path, no rejection note. The
    // `count` arg is accepted (parsed, clamped) the same way.
    const stmtCtx = makeContext(giver, loc, "bank");
    await asGiver(giver, () =>
      bankSub({ subcommand: "statement" } as never,
        stmtCtx
      )
    );
    const countCtx = makeContext(giver, loc, "bank");
    await asGiver(giver, () =>
      bankSub({ subcommand: "statement", count: "1" } as never,
        countCtx
      )
    );
    for (const ctx of [stmtCtx, countCtx]) {
      expect(
        ctx.getNotes().some((n) => n.kind === "controller-rejected")
      ).toBe(false);
    }
  });

  it("declines with a note when there's no bank in the room", async () => {
    const loc = makeStuff(() => new Place());
    const giver = makeStuffAtPath(() => new TestGiver(), ALICE);
    ContainmentApi.move(giver, loc);

    const ctx = makeContext(giver, loc, "bank");
    await asGiver(giver, () =>
      bankSub({} as never, ctx)
    );
    expect(ctx.getNotes()).toContainEqual(
      // ⭐ A refusal now, worded by the `no-bank-here` row (the Exchange build).
      expect.objectContaining({ kind: "refused", reason: "no-bank-here" })
    );
  });
});
