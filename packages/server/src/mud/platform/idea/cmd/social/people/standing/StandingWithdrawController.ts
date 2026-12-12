/**
 * StandingWithdrawController — `standing withdraw fund`: the chamber's office withdraws its posted terms; nothing mints until a version is posted again. Prints {@link StandingApi.withdraw}'s answer.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingWithdrawController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.withdraw(model.chamber ?? ''));
  }
}
