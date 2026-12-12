/**
 * StandingAwardController — `standing award make <who> <units> <reason…>`: the office keeping the chamber (Make: the Prime Minister) awards merit standing to a character, citing its reason. Prints {@link StandingApi.award}'s answer.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingAwardController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.award(model.chamber ?? '', model.who ?? '', model.units ?? '', model.reason ?? ''));
  }
}
