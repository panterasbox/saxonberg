/**
 * The tariff indemnity, shut for the alpha (money-sweep W10; owner,
 * 2026-12-16: "6 off"). A house's posted cover for a thing it ruined is
 * paid through `BankingApi.indemnify`; with `banking.indemnityOpen` at 0
 * (the shipped row, and an unset row) it pays NOTHING and answers `shut`,
 * which the verb words. Opened (1), the door pays as it always did — the
 * switch is data, so turning it back on is not a rewrite.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi, Money } from "../../../api/banking";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../config/AppSettings";
import { asSystem } from "../../security/__tests__/test-setup";
import { installBankingHarness, teardownBankingHarness } from "./banking-test-harness";

const HOUSE = "/test/indemnity/idea/laundry";
const PAYEE = "/platform/agent/Avatar/customer";
const zm = (n: number) => Money.of(n, BankingApi.compactCurrency());

function withRows(rows: Record<string, string>): void {
  const current = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, "setting").mockImplementation((k: string) => rows[k] ?? current(k));
}

async function accounts(): Promise<{ house: string; payee: string }> {
  const bank = BankingApi.defaultCustodianBank();
  const currency = BankingApi.compactCurrency();
  const house = await BankingApi.ensureVenueAccount(HOUSE, bank, "", currency);
  const payee = await BankingApi.ensureVenueAccount(PAYEE, bank, "", currency);
  await BankingApi.mint(house, zm(1000), "harness");
  return { house, payee };
}

describe("the tariff indemnity (money-sweep W10)", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("⭐ shut (the alpha's row): the house pays nothing and the answer says why", async () => {
    withRows({ [AppSettingKeys.bankingIndemnityOpen]: "0" });
    const { house, payee } = await accounts();
    const paid = await BankingApi.indemnify({ houseAccountId: house, housePath: HOUSE, payeeKey: PAYEE, amount: zm(300), memo: "cover: a jumper" });
    expect(paid).toEqual({ ok: false, reason: "cover-shut" });
    expect(asSystem(() => BankingApi.balanceOf(house)).minor).toBe(1000);
    expect(asSystem(() => BankingApi.balanceOf(payee)).minor).toBe(0);
  });

  it("unset reads shut — the door fails closed", async () => {
    const { house } = await accounts();
    const paid = await BankingApi.indemnify({ houseAccountId: house, housePath: HOUSE, payeeKey: PAYEE, amount: zm(300), memo: "cover: a jumper" });
    expect(paid).toEqual({ ok: false, reason: "cover-shut" });
  });

  it("opened, the house pays its cover as before", async () => {
    withRows({ [AppSettingKeys.bankingIndemnityOpen]: "1" });
    const { house, payee } = await accounts();
    const paid = await BankingApi.indemnify({ houseAccountId: house, housePath: HOUSE, payeeKey: PAYEE, amount: zm(300), memo: "cover: a jumper" });
    expect(paid).toEqual({ ok: true });
    expect(asSystem(() => BankingApi.balanceOf(house)).minor).toBe(700);
    expect(asSystem(() => BankingApi.balanceOf(payee)).minor).toBe(300);
  });
});
