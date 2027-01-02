/**
 * TreasuryAppropriateController — `treasury appropriate <amount> to
 * <target> [--from <place>]` — an `appropriation` leg, treasury → where money
 * sent to the payee lands. `--from` exists to be refused: no other ground's
 * money is the Minister's (Money Act 1.3).
 * The Minister's act, and it names its destination; the supply does not
 * move when the Treasury spends, and the floor refuses a spend the
 * account cannot cover (over {@link BankingControllerBase}).
 */

import { BankingControllerBase } from "../bank/BankingControllerBase";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import { BankingApi } from "../../../../../api/banking";
import { MessageApi } from "../../../../../api/message";
import { Mml } from "../../../../../api/mml";
import { Refusal } from "../../../../../lib/errors";

const TOPIC = "act.deed";

interface TreasuryAppropriateModel extends CommandModel {
  amount?: string;
  to?: string;
  target?: string;
  /** Whose money to spend: only the treasury's. */
  from?: string;
}

export default class TreasuryAppropriateController extends BankingControllerBase<TreasuryAppropriateModel> {
  async execute(model: TreasuryAppropriateModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const units = Number(model.amount);
    if (!Number.isInteger(units) || units <= 0) {
      MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`Appropriate how much?`).send();
      context.note({ kind: "controller-rejected", reason: "bad-amount", detail: model.amount ?? "" });
      return;
    }
    // `to` is the view's own word (type: enum) — the binder held it.
    const target = await TreasuryAppropriateController.resolvePayee(model.target ?? "", context);
    if (!target) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`No business or member answers to "${model.target ?? ""}".`)
        .send();
      context.note({ kind: "controller-rejected", reason: "no-target", detail: model.target ?? "" });
      return;
    }
    const source = model.from === undefined ? null : await TreasuryAppropriateController.resolvePayee(model.from, context);
    if (model.from !== undefined && source === null) return this.refuse(context, new Refusal("reserve-no-target", { target: model.from }));
    const money = BankingApi.money(units);
    let into: string;
    try {
      const memo = `appropriation to ${target.label}`;
      into = (await BankingApi.appropriate(target.key, money, memo, source === null ? undefined : { from: source.key })) ?? target.label;
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      const why = err instanceof Error ? err.message : String(err);
      const short = /holds less than/.test(why);
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          short
            ? Mml.compose`The Treasury does not hold ${money.render()}; an appropriation cannot go below the floor.`
            : Mml.compose`${target.label} has no account to receive into.`,
        )
        .send();
      context.note({
        kind: "controller-rejected",
        reason: short ? "insufficient-funds" : "no-account",
        detail: target.key,
      });
      return;
    }
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`The Treasury appropriates ${money.render()} to ${into}. The supply is unchanged.`)
      .send();
  }
}
