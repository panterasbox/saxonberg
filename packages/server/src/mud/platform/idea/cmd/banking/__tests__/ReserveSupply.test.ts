/**
 * `reserve supply` speaks the boot audit's lines exactly as the surface
 * wrote them (money-sweep D9): *In balance.*, the last audit's write-off
 * with its attributed and residual tiers, the surplus alarm (never posted),
 * and an incomplete audit that wrote nothing off.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import ReserveSupplyController from "../reserve/ReserveSupplyController";
import { BankingApi } from "../../../../../api/banking";
import type { BootAuditReport, FullReconcileResult } from "../../../../../api/banking";
import { Mml } from "../../../../../api/mml";
import { MessageApi } from "../../../../../api/message";
import { makeStuff } from "../../../../../lib/security/__tests__/test-setup";
import type { CommandContext } from "../../../../../api/command";
import { TestHarnessApi } from "../../../../../api/test-harness";

/** 06:00 on the day of the audit, local time — what the line prints. */
const SIX_AM = new Date(2026, 11, 13, 6, 0).getTime();

function reconcile(over: Partial<FullReconcileResult> = {}): FullReconcileResult {
  return {
    currency: "zorkmid",
    supply: 100_000,
    accountTotal: 90_000,
    circulatingCoin: 10_000,
    cashInExistence: 10_000,
    overdraft: 0,
    balanced: true,
    vaultCoin: 0,
    snapshotCoin: 0,
    fullyBalanced: true,
    surplus: 0,
    places: { coffers: 90_000, players: 10_000, jobs: 0, elsewhere: 0 },
    found: 100_000,
    missing: 0,
    outcome: "agrees",
    unproved: null,
    ...over,
  };
}

function boot(over: Partial<BootAuditReport>): BootAuditReport {
  return {
    currency: "zorkmid",
    at: SIX_AM,
    outcome: "balanced",
    residual: 0,
    surplus: 0,
    attributed: { count: 0, sum: 0 },
    repaired: 0,
    reason: null,
    ...over,
  };
}

let said: string;

async function supply(r: FullReconcileResult, b: BootAuditReport | null): Promise<string[]> {
  vi.spyOn(BankingApi, "fullReconcile").mockResolvedValue(r);
  vi.spyOn(BankingApi, "lastBootAudit").mockReturnValue(b);
  const ctrl = makeStuff(() => new ReserveSupplyController());
  const ctx = { commandGiver: { governor: true } } as unknown as CommandContext;
  await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute({} as never, ctx));
  return said.split("\n");
}

beforeEach(() => {
  said = "";
  vi.spyOn(Mml, "compose").mockImplementation(((_s: TemplateStringsArray, body: unknown) => {
    said = String(body);
    return body;
  }) as never);
  vi.spyOn(MessageApi, "scene").mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = () => b;
    b.send = () => {};
    return b as never;
  });
});
afterEach(() => vi.restoreAllMocks());

describe("reserve supply — the boot audit's lines (money-sweep D9)", () => {
  it("in balance, and the last audit's write-off by tier", async () => {
    const lines = await supply(
      reconcile(),
      boot({ outcome: "written-off", residual: 25, attributed: { count: 3, sum: 1375 } }),
    );
    expect(lines).toContain("In balance.");
    expect(lines).toContain("Last boot audit (06:00): ⊙14.00 written off — 3 attributed (destroyed coin), ⊙0.25 residual.");
  });

  it("a surplus the boot audit found is the alarm, never posted", async () => {
    const lines = await supply(reconcile(), boot({ outcome: "surplus", surplus: 4000 }));
    expect(lines).toContain("⚠ OUT OF BALANCE: ⊙40 more in the world than was ever issued. Not posted — this is a bug.");
  });

  it("a surplus read live is the same alarm, said once", async () => {
    const lines = await supply(
      reconcile({ circulatingCoin: 14_000, fullyBalanced: false, balanced: false, surplus: 4000 }),
      boot({ outcome: "surplus", surplus: 4000 }),
    );
    const alarms = lines.filter((l) => l.startsWith("⚠ OUT OF BALANCE"));
    expect(alarms).toEqual(["⚠ OUT OF BALANCE: ⊙40 more in the world than was ever issued. Not posted — this is a bug."]);
    expect(lines).not.toContain("In balance.");
  });

  it("an incomplete audit wrote nothing off, and says so", async () => {
    const lines = await supply(reconcile(), boot({ outcome: "incomplete", reason: "unreadable" }));
    expect(lines).toContain("Last boot audit (06:00): incomplete — nothing written off.");
  });

  it("before any audit has run, only the live read", async () => {
    const lines = await supply(reconcile(), null);
    expect(lines).toContain("In balance.");
    expect(lines.some((l) => l.startsWith("Last boot audit"))).toBe(false);
  });
});

describe("reserve supply — where every one is, in the approved words (alpha-money D12)", () => {
  const places = { coffers: 595_300, players: 4_700, jobs: 0, elsewhere: 0 };
  const sums = (lines: string[]): string[] => lines.filter((l) => /^Coffers |AGREE/.test(l));

  it("⭐ they agree", async () => {
    const lines = await supply(reconcile({ supply: 600_000, found: 600_000, places }), null);
    expect(lines[0]).toBe("Coffers 5,953 · with players 47 · held for jobs 0 · elsewhere 0. Put in: 6,000. They agree.");
  });

  it("an amount that is not whole is said to the hundredth", async () => {
    const lines = await supply(
      reconcile({ supply: 600_000, found: 600_000, places: { ...places, coffers: 595_276, elsewhere: 24 } }),
      null,
    );
    expect(lines[0]).toBe("Coffers 5,952.76 · with players 47 · held for jobs 0 · elsewhere 0.24. Put in: 6,000. They agree.");
  });

  it("⭐ they do not", async () => {
    const lines = await supply(
      reconcile({ supply: 600_000, found: 599_000, missing: 1_000, outcome: "missing", fullyBalanced: false, places }),
      null,
    );
    expect(sums(lines)).toEqual(["⚠ THEY DO NOT AGREE: 6,000 put in, 5,990 found. 10 is missing."]);
    expect(lines).not.toContain("In balance.");
  });

  it("⭐ nor with too much, which is the alarm besides", async () => {
    const much = await supply(reconcile({ supply: 600_000, found: 601_000, surplus: 1_000, outcome: "surplus", fullyBalanced: false }), null);
    expect(sums(much)).toEqual(["⚠ THEY DO NOT AGREE: 6,000 put in, 6,010 found. 10 too many."]);
    expect(much).toContain("⚠ OUT OF BALANCE: ⊙10 more in the world than was ever issued. Not posted — this is a bug.");
  });

  it("⛔ a count nobody finished is never told as agreeing or not", async () => {
    expect(sums(await supply(reconcile({ outcome: "unproved", unproved: "a record with no state" }), null))).toEqual([]);
  });
});
