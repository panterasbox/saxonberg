/**
 * StandingReverseController — `standing reverse <line> <reference> <reason…>`: the office keeping the line's chamber files a reversing line — a refund or chargeback a platform did not send, or an award's correction. Prints {@link StandingApi.reverse}'s answer.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingReverseController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.reverse(model.line ?? '', model.reference ?? '', model.reason ?? ''));
  }
}
