/**
 * StandingLinesController — `standing lines <who>`: a chamber's office lists one holder's lines in the chambers it keeps, with their ids and the total, so a reversal can name its line. Prints {@link StandingApi.lines}'s answer.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingLinesController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.lines(model.who ?? ''));
  }
}
