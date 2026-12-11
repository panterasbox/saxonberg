/**
 * CapitalWithdrawController — `capital withdraw`: the Receiver-General
 * withdraws the posted terms; nothing mints until a version is posted again.
 * Prints {@link StandingApi.withdraw}'s answer.
 */

import type { CommandContext } from '../../../../../api/command';
import { StandingApi } from '../../../../../api/standing';
import { CapitalControllerBase, type CapitalModel } from './CapitalControllerBase';

export default class CapitalWithdrawController extends CapitalControllerBase {
  async execute(_model: CapitalModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.withdraw());
  }
}
