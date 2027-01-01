/**
 * CoffersControllerBase — what the `coffers` subcommands share (alpha-money
 * W5): which ground is meant, which is the one you stand on, and the sum as it
 * was typed. `BankingApi` finds whose coffers that ground pays from and who may
 * touch them; every line, and every no, is a reason row's.
 */

import { CommandController, type ReasonLine } from "../../../../../lib/command/CommandController";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import type { MqlOneResult } from "../../../../../api/mql";
import type { CoffersAct, CoffersAsked, CoffersBook, CoffersLine } from "../../../../../api/banking";

/** How wide the first column stands; the row puts the gap after it. */
const ENTRY_WIDTH = 28;

export interface CoffersModel extends CommandModel {
  amount?: string;
  why?: string;
  /** `pay`: to whom. */
  person?: MqlOneResult;
}

export abstract class CoffersControllerBase extends CommandController<CoffersModel> {
  /** The ground the giver stands on, by path. */
  protected here(context: CommandContext): string {
    return context.location?.getIdentityPath() ?? context.location?.getTemplatePath() ?? "";
  }

  protected asked(model: CoffersModel): CoffersAsked {
    return { amount: model.amount ?? "", why: model.why ?? "" };
  }

  /** What was done, on the row that says it, or why it was not. */
  protected async answer(context: CommandContext, done: CoffersAct, reason: string): Promise<void> {
    if (!done.ok) return this.refuse(context, done);
    return this.sayRows(context, [{ reason, facts: done.facts }]);
  }

  /** What coffers hold, whose they are first where the ground has none of its own, then `lines`. */
  protected async sayHolding(context: CommandContext, book: CoffersBook, lines: readonly ReasonLine[]): Promise<void> {
    const { ground, back } = book;
    return this.sayRows(context, [
      ...(book.elsewhere ? [{ reason: "coffers-elsewhere", facts: { ground, member: "yes" } }] : []),
      { reason: "coffers-holding", facts: { ground, holds: book.holds.renderInFull() } },
      ...lines,
      ...(back.amount === "" ? [] : [{ reason: "coffers-straight-back", facts: { amount: back.amount, for: back.for.join(", ") } }]),
    ]);
  }

  /** Each line's `who, what for` and its amount, in two columns. */
  protected static columns(lines: readonly CoffersLine[]): { entry: string; amount: string }[] {
    return lines.map((l) => ({ entry: [l.who, l.why].filter((w) => w !== "").join(", ").padEnd(ENTRY_WIDTH), amount: l.amount }));
  }
}
