/**
 * `house draw` (HouseDrawController) — the proprietor's take-home through the verb path: a
 * `draw` leg business → proprietor's primary; a non-proprietor is refused
 * by the structural participant gate (the business resolves from the
 * actor, no parameter to spoof); short funds refused; reconcile green.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import HouseDrawController from "../HouseDrawController";
import BusinessEntity from "../../../../Business";
import { Currency, BankingApi } from "../../../../../../api/banking";
import { MessageApi } from "../../../../../../api/message";
import { ExecutionContextApi } from "../../../../../../api/execution-context";
import { Idea } from "../../../../../../lib/stuff/Idea";
import type { CommandContext } from "../../../../../../api/command";
import type { Stuff } from "../../../../../../lib/stuff/Stuff";
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from "../../../../../../lib/security/__tests__/test-setup";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "../../../../../../lib/banking/__tests__/banking-test-harness";
import { EmploymentApi } from "../../../../../../api/employment";
import { HouseControllerBase } from "../HouseControllerBase";
import HouseBookController from "../HouseBookController";
import HousePayrollController from "../HousePayrollController";
import HousePnlController from "../HousePnlController";
import { TestHarnessApi } from "../../../../../../api/test-harness";

const BUSINESS = "/world/test/business";
const DAVE = "/world/test/npc/dave";
const TOLLA = "/world/test/npc/tolla";

class Person extends Idea {
  static _mixinName = "Person";
}

function muteScenes(): void {
  vi.spyOn(MessageApi, "scene").mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = () => b;
    b.send = () => {};
    return b as never;
  });
}

function ctx(giver: Stuff): CommandContext & { note: ReturnType<typeof vi.fn> } {
  return {
    commandGiver: giver,
    note: vi.fn(),
  } as unknown as CommandContext & { note: ReturnType<typeof vi.fn> };
}

async function asGiver<T>(giver: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, "draw-verb.test", () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return fn();
  });
}

describe("house draw", () => {
  let biz: BusinessEntity;
  let dave: Person;
  let tolla: Person;
  let bizAcct: string;
  let daveAcct: string;

  beforeEach(async () => {
    installBankingHarness();
    muteScenes();
    biz = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
    biz.proprietorPath = DAVE;
    biz.banksAt = BankingApi.defaultCustodianBank();
    dave = makeStuffAtPath(() => new Person(), DAVE);
    tolla = makeStuffAtPath(() => new Person(), TOLLA);
    bizAcct = await BankingApi.ensureVenueAccount(
      biz.getAccountPath(),
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());
    daveAcct = await BankingApi.ensureVenueAccount(
      DAVE,
      BankingApi.defaultCustodianBank(),
      "", BankingApi.compactCurrency());
    await BankingApi.mint(bizAcct, BankingApi.money(200)); // whole zorkmids; balances below are minor
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  function draw(): HouseDrawController {
    return makeStuff(() => new HouseDrawController());
  }

  it("a proprietor draws: a draw leg, business debited, primary credited", async () => {
    const c = ctx(dave);
    await asGiver(dave, () => TestHarnessApi.actAs(c.commandGiver, () => draw().execute({ amount: 80 } as never, c)));
    expect(c.note).not.toHaveBeenCalled();
    expect(asSystem(() => BankingApi.balanceOf(bizAcct)).minor).toBe(12000);
    expect(asSystem(() => BankingApi.balanceOf(daveAcct)).minor).toBe(8000);
    const rows = await asSystem(() => BankingApi.entriesFor(daveAcct));
    const leg = rows.find((r) => r.kind === "draw");
    expect(leg?.category).toBe("draw");
    expect(BankingApi.reconcile(BankingApi.compactCurrency()).balanced).toBe(true);
  });

  it("a non-proprietor is refused by the participant gate", async () => {
    const c = ctx(tolla);
    await asGiver(tolla, () => TestHarnessApi.actAs(c.commandGiver, () => draw().execute({ amount: 10 } as never, c)));
    expect(c.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "not-proprietor" }),
    );
    expect(asSystem(() => BankingApi.balanceOf(bizAcct)).minor).toBe(20000);
  });

  it("⭐ a house with no bank of its own sends whoever asks to its coffers, its keeper or not (alpha-money D15)", async () => {
    biz.banksAt = "";
    biz.setName("Dave's Bar");
    vi.spyOn(EmploymentApi, "operatorsAt").mockReturnValue([biz]);
    const words = { house: biz.label() };
    for (const giver of [dave, tolla]) {
      for (const [make, model] of [
        [() => new HouseDrawController(), { amount: 80 }],
        [() => new HouseBookController(), {}],
        [() => new HousePnlController(), {}],
        [() => new HousePayrollController(), { amount: "x" }],
      ] as const) {
        const c = ctx(giver);
        const controller = makeStuff<HouseControllerBase>(make);
        const refuse = vi.spyOn(HouseControllerBase.prototype as never, "refuse" as never).mockImplementation((() => undefined) as never);
        await asGiver(giver, () => TestHarnessApi.actAs(c.commandGiver, async () => controller.execute(model as never, c)));
        expect(refuse).toHaveBeenCalledWith(c, expect.objectContaining({ reason: "house-on-coffers", facts: words }));
        refuse.mockRestore();
      }
    }
    expect(asSystem(() => BankingApi.balanceOf(bizAcct)).minor).toBe(20000);
  });

  it("short funds refused (solvency-checked, unlike the wage)", async () => {
    const c = ctx(dave);
    await asGiver(dave, () => TestHarnessApi.actAs(c.commandGiver, () => draw().execute({ amount: 500 } as never, c)));
    expect(c.note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "draw-refused" }),
    );
    expect(asSystem(() => BankingApi.balanceOf(bizAcct)).minor).toBe(20000);
    expect(asSystem(() => BankingApi.balanceOf(daveAcct)).minor).toBe(0);
  });
});
