/**
 * Arrears (power-utility D12, S12, S13): a utility bill the debtor's account
 * could not cover is a `contracts` row — issuer the debtor, holder the
 * utility, `origin` the premises extent — with no rate, no security, no
 * default horizon, and never a repayment share. An unpaid day ADDS to the
 * open row for that premises, so it is collected whole; clearing is the
 * shipped `recordRepayment`. Both parties read it in the books' words.
 * And `payTerms` carries a P&L category, `terms` by default.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { BankingApi } from "../../../api/banking";
import { ContractApi } from "../../../api/contract";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  seedRow,
  teardownBankingHarness,
} from "../../banking/__tests__/banking-test-harness";

const ALICE = "/platform/agent/Avatar/alice";
const UTILITY = "/test/power/idea/Utility/power";
const STORE = "/test/power/store";
const MILL = "/test/power/mill";

const spec = (amountMinor: number, origin = STORE) => ({
  debtorKey: ALICE,
  debtorKind: "player" as const,
  creditorKey: UTILITY,
  origin,
  amountMinor,
});

beforeEach(() => {
  installV1QuantityMarshallers();
  installBankingHarness();
  // ⭐ The premises is a zone with a name: the row's lines name it from its
  // origin when read (nothing about it is stored on the row).
  seedRow({ path: STORE, class: "/platform/idea/FolderZone", data: { name: "The General Store" } });
});
afterEach(() => {
  teardownBankingHarness();
});

describe("⭐ arrears — a contracts instrument (D12)", () => {
  it("⭐ written, read by origin, and in the books' words on both sides", async () => {
    const id = await ContractApi.writeArrears(spec(206));
    expect(id).toEqual(expect.any(String));
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toEqual({ contractId: id, owedMinor: 206 });
    expect(await ContractApi.arrearsOwed(ALICE, MILL)).toBeNull();
    const owes = (await ContractApi.instrumentsOf(ALICE)).filter((l) => l.role === "owes");
    expect(owes.map((l) => [l.kind, l.words])).toEqual([["arrears", "arrears: the general store, 2.06"]]);
    const holds = (await ContractApi.instrumentsOf(UTILITY)).filter((l) => l.role === "holds");
    expect(holds.map((l) => l.words)).toEqual(["arrears: the general store, 2.06"]);
  });

  it("⭐ a row runs either way: a credit the utility could not pay, the utility the debtor", async () => {
    const id = await ContractApi.writeArrears({
      debtorKey: UTILITY,
      debtorKind: "business",
      creditorKey: ALICE,
      creditorKind: "player",
      origin: STORE,
      amountMinor: 6,
    });
    expect(await ContractApi.arrearsOwed(UTILITY, STORE)).toEqual({ contractId: id, owedMinor: 6 });
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toBeNull();
    const holds = (await ContractApi.instrumentsOf(ALICE)).filter((l) => l.role === "holds");
    expect(holds.map((l) => l.words)).toEqual(["arrears: the general store, 0.06"]);
  });

  it("an origin nothing stands at is named by its leaf", async () => {
    await ContractApi.writeArrears(spec(100, MILL));
    const owes = (await ContractApi.instrumentsOf(ALICE)).filter((l) => l.role === "owes");
    expect(owes.map((l) => l.words)).toEqual(["arrears: mill, 1.00"]);
  });

  it("⭐ an unpaid day adds to the open row for that premises — one row, collected whole", async () => {
    const first = await ContractApi.writeArrears(spec(206));
    const second = await ContractApi.writeArrears(spec(94));
    expect(second).toBe(first);
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toEqual({ contractId: first, owedMinor: 300 });
    // Another premises is another row.
    const mill = await ContractApi.writeArrears(spec(50, MILL, "the mill"));
    expect(mill).not.toBe(first);
  });

  it("⭐ cleared by the shipped recordRepayment", async () => {
    const id = (await ContractApi.writeArrears(spec(206)))!;
    await ContractApi.recordRepayment(id, 206, "tx:paid");
    expect(await ContractApi.arrearsOwed(ALICE, STORE)).toBeNull();
    expect(await ContractApi.instrumentsOf(ALICE)).toEqual([]);
  });

  it("⚠ never a repayment share of an inflow — collected whole, by its creditor, or not at all", async () => {
    await ContractApi.writeArrears(spec(206));
    expect(await ContractApi.repaymentSplitsFor("acct:alice", 10_000)).toEqual([]);
  });
});

describe("⭐ payTerms carries a P&L category (S12)", () => {
  it("`terms` by default, `utility` when asked — the rung-1 gate counts only the first", async () => {
    await BankingApi.mint("acct:shop", BankingApi.money(10));
    await BankingApi.payTerms("acct:shop", "acct:supplier", BankingApi.money(1), "a crate sold");
    await BankingApi.payTerms("acct:shop", "acct:power", BankingApi.money(2.06), "Terminus Power: 12.4 kWh at the general store", "utility");
    const pnl = await BankingApi.profitAndLoss("acct:shop");
    expect(pnl.lines.utility).toBe(-206);
    expect((await BankingApi.entriesFor("acct:power"))[0]!.category).toBe("utility");
    expect((await BankingApi.entriesFor("acct:supplier"))[0]!.category).toBe("terms");
  });
});
