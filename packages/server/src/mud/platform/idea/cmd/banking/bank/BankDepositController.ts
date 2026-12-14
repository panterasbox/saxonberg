/**
 * BankDepositController — `bank deposit <coins>`: coin across the counter
 * into the giver's account.
 */

import { BankControllerBase, TOPIC, type BankModel, type BankAt } from "./BankControllerBase";
import type { CommandContext } from "../../../../../api/command";
import { MessageApi } from "../../../../../api/message";
import { MixinApi } from "../../../../../api/mixin";
import { Mml } from "../../../../../api/mml";
import { Refusal } from "../../../../../lib/errors";
import { BankingApi } from "../../../../../api/banking";

export default class BankDepositController extends BankControllerBase {
  protected async atBank(at: BankAt, model: BankModel, context: CommandContext): Promise<void> {
    const bank = this.counterOf(at, context);
    if (!bank) return;
    const giver = context.commandGiver;
    const coins = model.coins?.stuff;
    if (!coins || !MixinApi.isStackable(coins)) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You don't have any '${model.coins?.raw ?? ""}' to deposit.`)
        .send();
      context.note({ kind: "empty-result", field: "coins", query: model.coins?.raw ?? "" });
      return;
    }
    // ⭐ An amount (`bank deposit 5 zorkmids`): coin is named by VALUE
    // (money-sweep PG2), and the bank takes that much off the stack in one
    // step — whole or nothing, never a stack split in two on a refusal.
    const value = model.coins?.quantity?.value;
    const units = value?.kind === "count" ? value.n : undefined;
    // ⚠⚠ Read the stack's NAME AS TEXT before banking it: `deposit()` may
    // CONSUME the stack, and `Mml.thing()` would resolve a destructed object
    // at render time (a `controller-error` on a deposit that had already
    // moved the money — found by driving the world). A clickable ref to a
    // Stuff that no longer exists is worth nothing anyway.
    const deposited = units === undefined ? coins.getPresentation() : null;
    try {
      await bank.deposit(coins, units);
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      return this.declineScene(context, "deposit-failed", err, "coins");
    }
    // An amount reads as the coin lines do (`You pay ⊙2.00 in coin.`).
    const what = deposited ?? `${BankingApi.money(units ?? 0).renderSignFixed()} in coin`;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(this.voiced(at, Mml.compose`You deposit ${what}.`))
      .toPeers(Mml.compose`${Mml.actor(giver)} makes a deposit.`)
      .send();
  }
}
