/**
 * CoffersPayController — `coffers pay <person> <amount> "<why>"`: out of the
 * coffers, to a player. Whoever holds the ground may.
 */

import { CoffersControllerBase, type CoffersModel } from "./CoffersControllerBase";
import type { CommandContext } from "../../../../../api/command";
import { BankingApi } from "../../../../../api/banking";
import { PlayerApi } from "../../../../../api/player";

export default class CoffersPayController extends CoffersControllerBase {
  async execute(model: CoffersModel, context: CommandContext): Promise<void> {
    const payee = model.person?.stuff;
    // Only a player is paid out of coffers: everybody else's money is the ground's already.
    if (!payee || !PlayerApi.isAvatarStuff(payee)) {
      return this.refuse(context, { ok: false, reason: "coffers-no-such-person", facts: { word: model.person?.raw ?? "" } });
    }
    return this.answer(context, await BankingApi.coffersPay(this.here(context), payee, this.asked(model)), "coffers-paid");
  }
}
