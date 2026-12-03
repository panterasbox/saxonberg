/**
 * HouseBookController — `house book` — what the house owes and to whom
 * (economic bootstrap D11/D18): every open loan with its creditor and
 * balance (default revealed on the read), supplier terms payable per
 * supplier, wages in arrears by worker, and — when it holds any — its
 * receivables (a utility's arrears, a lender's paper). `finance` is credited for
 * reading it (over {@link HouseControllerBase}).
 *
 * ⭐ A house that bills or buys power (power-utility, owner ruling
 * 2026-12-03) lists its `utility` legs of the most recent settle — every
 * such leg on the game day of its latest one — in its own words
 * (`+2.06  power: 12.4 kWh at the general store`): the takings, the credits
 * paid, the imports and what its sources were paid.
 */

import { HouseControllerBase } from "./HouseControllerBase";
import type { CommandContext, CommandModel } from "../../../../api/command";
import { BankingApi, Currency, Money } from "../../../../api/banking";
import type { Business } from "../../../../api/employment";
import { MessageApi } from "../../../../api/message";
import { ContractApi } from "../../../../api/contract";
import { Mml } from "../../../../api/mml";
import type { Stuff } from "../../../../lib/stuff/Stuff";
import { StuffApi } from "../../../../api/stuff";
import { MixinApi } from "../../../../api/mixin";

const TOPIC = "act.deed";

/** Seconds in a game day — the settle's day, which the power legs are read by. */
const SECONDS_PER_DAY = 86_400;

export default class HouseBookController extends HouseControllerBase<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const house = await this.houseKept(context);
    if (!house) return;
    const key = house.getAccountPath();
    await ContractApi.reconcileLoans(key);
    const lines: string[] = [];
    const instruments = await ContractApi.instrumentsOf(key);
    const owed = instruments.filter((l) => l.role === "owes");
    lines.push("Loans:");
    if (owed.length === 0) lines.push("  none");
    for (const l of owed) lines.push(`  ${l.words}`);
    const terms = await this.termsPayable(house);
    lines.push("Supplier terms payable:");
    if (terms.length === 0) lines.push("  none");
    for (const t of terms) lines.push(`  owed to ${t.supplier}: ${Money.of(t.minor, BankingApi.compactCurrency()).render()} on ${t.count} unsold`);
    const arrears = house.getPayrollArrears();
    lines.push("Wages in arrears:");
    if (arrears.length === 0) lines.push("  none");
    for (const a of arrears) {
      const who = StuffApi.findByTemplatePath(a.workerKey)?.getPresentation() ?? a.workerKey;
      lines.push(`  ${who}: ${Money.of(a.amountMinor, BankingApi.compactCurrency()).render()}`);
    }
    // ⭐ What is owed TO the house (power-utility D12) — a utility's arrears
    // (`arrears: the general store, 2.06`), a lender's paper. Only a house
    // that holds something has the section.
    const held = instruments.filter((l) => l.role === "holds");
    if (held.length > 0) {
      lines.push("Receivables:");
      for (const l of held) lines.push(`  ${l.words}`);
    }
    lines.push(...(await this.powerLegs(key)));
    MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`${lines.join("\n")}`).send();
    this.creditFinance(giver);
  }

  /**
   * ⭐ The house's power legs of the most recent settle — its `utility`
   * ledger legs on the game day of the latest one, oldest first, each signed
   * from the house's side and worded as the house reads it.
   */
  private async powerLegs(accountKey: string): Promise<string[]> {
    const account = await BankingApi.primaryAccountIdOf(accountKey);
    if (!account) return [];
    const legs = (await BankingApi.entriesFor(account)).filter((e) => e.category === "utility");
    if (legs.length === 0) return [];
    const day = (at: number): number => Math.floor(at / SECONDS_PER_DAY);
    const latest = Math.max(...legs.map((e) => day(e.at)));
    const per = Currency.of(BankingApi.compactCurrency()).minorPerUnit;
    const digits = String(per - 1).length;
    return legs
      .filter((e) => day(e.at) === latest)
      .sort((a, b) => (a.realAt || 0) - (b.realAt || 0) || (a.at || 0) - (b.at || 0))
      .map((e) => {
        const sign = e.toAccount === account ? "+" : "-";
        return `${sign}${(e.amount / per).toFixed(digits)}  ${e.memoFor(account)}`;
      });
  }

  /**
   * Supplier terms payable: Σ `askMinor` over unsold `terms` listings on
   * the house's counters, by consignor (economic bootstrap D11). Nothing
   * is owed until sale; a supplier may reclaim an unsold crate.
   */
  private async termsPayable(house: Stuff & Business): Promise<Array<{ supplier: string; minor: number; count: number }>> {
    const byConsignor = new Map<string, { minor: number; count: number }>();
    for (const path of house.getOperatingLocations()) {
      const counter = StuffApi.findByTemplatePath(path);
      if (!counter || !MixinApi.isConsignmentShelf(counter)) continue;
      for (const listing of counter.allListings()) {
        if (listing.basis !== "terms") continue;
        const cur = byConsignor.get(listing.consignorKey) ?? { minor: 0, count: 0 };
        cur.minor += listing.askMinor;
        cur.count += 1;
        byConsignor.set(listing.consignorKey, cur);
      }
    }
    return [...byConsignor].map(([consignorKey, v]) => ({
      supplier: StuffApi.findByTemplatePath(consignorKey)?.getPresentation() ?? consignorKey,
      ...v,
    }));
  }
}
