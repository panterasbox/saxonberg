/**
 * CoffersTakeController — `coffers take <amount> "<why>"`: out of the coffers, to
 * you. Whoever holds the ground may.
 */

import { CoffersControllerBase, type CoffersModel } from "./CoffersControllerBase";
import type { CommandContext } from "../../../../../api/command";
import { BankingApi } from "../../../../../api/banking";

export default class CoffersTakeController extends CoffersControllerBase {
  async execute(model: CoffersModel, context: CommandContext): Promise<void> {
    return this.answer(context, await BankingApi.coffersTake(this.here(context), this.asked(model)), "coffers-taken");
  }
}
