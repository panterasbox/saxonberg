/**
 * BankWithdrawController — `bank withdraw <amount>`: cash across the
 * counter, till-bounded (the refusal is the logic's).
 */

import { BankControllerBase, TOPIC, type BankModel, type BankAt } from "./BankControllerBase";
import type { CommandContext } from "../../../../../api/command";
import { BankingApi } from "../../../../../api/banking";
import { MessageApi } from "../../../../../api/message";
import { Mml } from "../../../../../api/mml";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import type { Bank } from "../../../../../lib/banking/Bank";
import { Refusal } from "../../../../../lib/errors";

export default class BankWithdrawController extends BankControllerBase {
  protected async atBank(at: BankAt, model: BankModel, context: CommandContext): Promise<void> {
    const bank = this.counterOf(at, context);
    if (!bank) return;
    const giver = context.commandGiver;
    const units = Number(model.amount);
    if (!Number.isInteger(units) || units <= 0) {
      return this.badAmount(context, model.amount);
    }
    try {
      await bank.withdraw(BankingApi.money(units));
    } catch (err) {
      // A refusal is worded by its row; anything else is the logic's message.
      if (err instanceof Refusal) return this.refuse(context, err);
      return this.declineScene(context, "withdraw-refused", err);
    }
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(this.voiced(at, Mml.compose`You withdraw ${BankingApi.money(units).render()} in cash.`))
      .toPeers(Mml.compose`${Mml.actor(giver)} makes a withdrawal.`)
      .send();
  }
}
