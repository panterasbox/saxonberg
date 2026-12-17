/**
 * `payTerms` carries a P&L category, `terms` by default (power-utility S12).
 * The arrears rows themselves are tested in the energy pack
 * (`Arrears.test.ts`): `ContractApi.writeArrears` admits only its ledger.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { BankingApi } from "../../../api/banking";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  teardownBankingHarness,
  asModule,
  DOOR_CALLERS,
} from "../../banking/__tests__/banking-test-harness";
import { asSystem } from '../../security/__tests__/test-setup';

beforeEach(() => {
  installV1QuantityMarshallers();
  installBankingHarness();
});
afterEach(() => {
  teardownBankingHarness();
});

describe("⭐ payTerms carries a P&L category (S12)", () => {
  it("`terms` by default, `utility` when asked — the rung-1 gate counts only the first", async () => {
    await BankingApi.mint("acct:shop", BankingApi.money(10));
    await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms("acct:shop", "acct:supplier", BankingApi.money(1), "a crate sold"));
    await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms("acct:shop", "acct:power", BankingApi.money(2.06), "12.4 kWh at the general store", "utility"));
    const pnl = await asSystem(() => BankingApi.profitAndLoss("acct:shop"));
    expect(pnl.lines.utility).toBe(-206);
    expect((await asSystem(() => BankingApi.entriesFor("acct:power")))[0]!.category).toBe("utility");
    expect((await asSystem(() => BankingApi.entriesFor("acct:supplier")))[0]!.category).toBe("terms");
  });
});
