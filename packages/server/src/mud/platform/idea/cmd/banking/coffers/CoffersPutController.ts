/**
 * CoffersPutController — `coffers put <amount> "<why>"`: money of your own into
 * the coffers, from your bank or your hand. Anybody may.
 */

import { CoffersControllerBase, type CoffersModel } from "./CoffersControllerBase";
import type { CommandContext } from "../../../../../api/command";
import { BankingApi } from "../../../../../api/banking";

export default class CoffersPutController extends CoffersControllerBase {
  async execute(model: CoffersModel, context: CommandContext): Promise<void> {
    return this.answer(context, await BankingApi.coffersPut(this.here(context), this.asked(model)), "coffers-put");
  }
}
