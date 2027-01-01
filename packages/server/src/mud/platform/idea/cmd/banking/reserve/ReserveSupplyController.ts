/**
 * ReserveSupplyController — `reserve supply` — the money supply and the
 * conservation audit, one block per registered currency, from the
 * COMPLETE audit — supply against every reservoir, including vault float
 * and coin captured in `holder_snapshots` (over {@link
 * BankingControllerBase}).
 *
 * ⭐ It opens with where every one is, in four sums, and whether they add up to
 * what was put in (alpha-money D12). That is said HERE and not by bare
 * `reserve`: a signed-out player's coin is only in their saved record, so the
 * sums take a read of every record in the world.
 *
 * ⚠ It never sums across currencies. There is no rate, so a combined total
 * would be a number nobody can justify — and asking for one is the first
 * step toward an exchange this design deliberately refuses.
 */

import { BankingControllerBase } from "../bank/BankingControllerBase";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import { Currency, BankingApi, Money } from "../../../../../api/banking";
import type { BootAuditReport, FullReconcileResult } from "../../../../../api/banking";
import { MessageApi } from "../../../../../api/message";
import { Mml } from "../../../../../api/mml";

const TOPIC = "act.deed";

export default class ReserveSupplyController extends BankingControllerBase<CommandModel> {
  /**
   * ⭐ The balance lines (money-sweep D9, the surface's words): the live
   * read — *In balance.*, or a surplus as the alarm it is — then what the
   * last boot audit did. A surplus the boot audit found and the live read
   * no longer shows is still said: it was never posted, and it is a bug.
   */
  private balanceLines(r: FullReconcileResult, boot: BootAuditReport | null): string[] {
    const sign = (minor: number): string => Money.of(minor, r.currency).renderSign();
    const fixed = (minor: number): string => Money.of(minor, r.currency).renderSignFixed();
    const alarm = (minor: number): string =>
      `⚠ OUT OF BALANCE: ${sign(minor)} more in the world than was ever issued. Not posted — this is a bug.`;
    const lines: string[] = [];
    if (r.fullyBalanced) lines.push("In balance.");
    else if (r.surplus) lines.push(alarm(r.surplus));
    else lines.push("  reconciliation: OUT OF BALANCE");
    if (boot === null) return lines;
    const when = new Date(boot.at);
    const hhmm = `${String(when.getHours()).padStart(2, "0")}:${String(when.getMinutes()).padStart(2, "0")}`;
    switch (boot.outcome) {
      case "incomplete":
        lines.push(`Last boot audit (${hhmm}): incomplete — nothing written off.`);
        break;
      case "surplus":
        if (!r.surplus) lines.push(alarm(boot.surplus));
        break;
      default:
        lines.push(
          `Last boot audit (${hhmm}): ${fixed(boot.attributed.sum + boot.residual)} written off — ` +
            `${boot.attributed.count} attributed (destroyed coin), ${fixed(boot.residual)} residual.`,
        );
    }
    return lines;
  }

  /**
   * The four sums, in the approved words. A count that could not be finished
   * has none, and nothing is said of it here: the logic logs it.
   */
  private sumsLine(r: FullReconcileResult): string[] {
    const n = (minor: number): string => Money.of(minor, r.currency).renderFigure();
    switch (r.outcome) {
      case "agrees": {
        const { coffers, players, jobs, elsewhere } = r.places;
        return [
          `Coffers ${n(coffers)} · with players ${n(players)} · held for jobs ${n(jobs)} · elsewhere ${n(elsewhere)}. ` +
            `Put in: ${n(r.supply)}. They agree.`,
        ];
      }
      case "missing":
        return [`⚠ THEY DO NOT AGREE: ${n(r.supply)} put in, ${n(r.found)} found. ${n(r.missing)} is missing.`];
      // ⚠ The owner has still to approve these words.
      case "surplus":
        return [`⚠ THEY DO NOT AGREE: ${n(r.supply)} put in, ${n(r.found)} found. ${n(r.surplus)} too many.`];
      case "unproved":
        return [];
    }
  }

  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const blocks: string[] = [];
    for (const record of Currency.all()) {
      const c = record.key;
      const r = await BankingApi.fullReconcile(c);
      const amount = (minor: number): string => Money.of(minor, c).render();
      // ⭐ The overdraft line is only printed when there IS one — and since
      // the floor (economic bootstrap D3) it is expected to read zero; a
      // non-zero line is a defect report, not a policy.
      const overdraft =
        r.overdraft > 0
          ? `\n  of which overdraft: ${amount(r.overdraft)} (unissued credit — THE FLOOR IS BREACHED)`
          : "";
      blocks.push(
        this.sumsLine(r)
          .map((line) => `${line}\n`)
          .join("") +
          `Money supply (${record.plural}): ${amount(r.supply)}\n` +
          `  in accounts:       ${amount(r.accountTotal)}${overdraft}\n` +
          `  in circulation:    ${amount(r.circulatingCoin)}\n` +
          `  in bank vaults:    ${amount(r.vaultCoin)} (backed on-ledger)\n` +
          `  held offline:      ${amount(r.snapshotCoin)}\n` +
          `  cash in existence: ${amount(r.cashInExistence)}\n` +
          this.balanceLines(r, BankingApi.lastBootAudit(c)).join("\n"),
      );
    }
    const body = blocks.join("\n\n");
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(Mml.compose`${body}`).send();
  }
}
