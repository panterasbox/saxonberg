/**
 * CapitalReverseController — `capital reverse <line> <reference> <reason…>`:
 * the Receiver-General files a reversing line for a refund or chargeback a
 * platform did not send. Prints {@link StandingApi.reverse}'s answer.
 */

import type { CommandContext } from '../../../../../api/command';
import { StandingApi } from '../../../../../api/standing';
import { CapitalControllerBase, type CapitalModel } from './CapitalControllerBase';

export default class CapitalReverseController extends CapitalControllerBase {
  async execute(model: CapitalModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.reverse(model.line ?? '', model.reference ?? '', model.reason ?? ''));
  }
}
