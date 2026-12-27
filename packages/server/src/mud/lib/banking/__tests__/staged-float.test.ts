/**
 * ⭐ The staged float (front-page D31; owner, 2026-12-23: "Seed the
 * treasury.") — the perpetual rule's term that holds with nobody active:
 *
 *   - a reset world's first treasury touch buys the float, one logged,
 *     law-cited `mint` through the perpetual lane, with no member active;
 *   - a second touch buys nothing;
 *   - a RESTART (the warmed caches dropped and re-read from the stored rows)
 *     buys nothing — the lane's outstanding is the ledger's;
 *   - the boot money audit still reads the world balanced.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi } from "../../../api/banking";
import type { BootAuditReport } from "../../../api/banking";
import { AppApi } from "../../../api/app";
import { PlayerApi } from "../../../api/player";
import { ExecutionContextApi } from "../../../api/execution-context";
import { AppSettingKeys } from "../../config/AppSettings";
import { Account } from "../Account";
import AccountBalance from "../AccountBalance";
import SupplyAggregate from "../SupplyAggregate";
import { Collections } from "../../../../backend/PersistenceManager";
import { asSystem } from "../../security/__tests__/test-setup";
import { col, installBankingHarness, teardownBankingHarness } from "./banking-test-harness";

const currency = (): string => BankingApi.compactCurrency();

/** Layer Schedule rows over the harness's setting stub. */
function withRows(rows: Record<string, string>): void {
  const current = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, "setting").mockImplementation((k: string) => rows[k] ?? current(k));
}

/** A restart, as far as money goes: the warmed mirrors dropped, re-read from what was stored. */
async function restart(): Promise<void> {
  AccountBalance._resetForTesting();
  SupplyAggregate._resetForTesting();
  await AccountBalance.warm();
  await SupplyAggregate.warm();
}

const audit = (): Promise<BootAuditReport[]> =>
  ExecutionContextApi.runRoot(null, "staged-float.test", () => BankingApi.bootAudit(), {
    acting: { system: "boot" },
  });

const floatMints = (): Record<string, unknown>[] =>
  [...col(Collections.BankLedger).values()].filter(
    (row) => row.kind === "mint" && row.category === "perpetual",
  );

describe("⭐ the staged float (front-page D31)", () => {
  beforeEach(() => {
    installBankingHarness();
    withRows({
      [AppSettingKeys.reserveMoneyPerActiveMember]: "10000",
      [AppSettingKeys.reserveStagedFloat]: "170",
    });
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(0);
  });
  afterEach(() => teardownBankingHarness());

  it("is bought once with nobody active, never again on a later touch or after a restart, and the audit balances", async () => {
    const first = await BankingApi.reconcilePerpetual(currency());
    // Whole zorkmids on the dial; minor on the ledger.
    expect(first.activeMembers).toBe(0);
    expect(first.minted).toBe(17000);
    const treasury = await BankingApi.treasuryAccountId(currency());
    expect(asSystem(() => BankingApi.balanceOf(treasury)).minor).toBe(17000);
    // One mint, through the perpetual lane, its memo naming the law.
    expect(floatMints()).toHaveLength(1);
    expect(floatMints()[0]).toMatchObject({ fromAccount: Account.ISSUANCE, toAccount: treasury, amount: 17000 });
    expect(String(floatMints()[0]!.memo)).toMatch(/staged float 170.*Money Act 3\.1/);

    // A second touch: nothing.
    expect((await BankingApi.reconcilePerpetual(currency())).minted).toBe(0);

    // A restart: the caches re-read from the stored rows — nothing is bought.
    await restart();
    const after = await BankingApi.reconcilePerpetual(currency());
    expect(after.minted).toBe(0);
    expect(after.outstanding).toBe(17000);
    expect(floatMints()).toHaveLength(1);
    expect(BankingApi.moneySupply(currency()).minor).toBe(17000);

    // The boot money audit still balances.
    const report = (await audit()).find((r) => r.currency === currency())!;
    expect(report.outcome).toBe("balanced");
    expect(BankingApi.reconcile(currency()).balanced).toBe(true);
  });

  it("sits beside the per-member rule: the first member buys only their own share", async () => {
    await BankingApi.reconcilePerpetual(currency());
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(1);
    const more = await BankingApi.reconcilePerpetual(currency());
    expect(more.minted).toBe(1000000);
    expect(more.outstanding).toBe(17000 + 1000000);
  });
});
