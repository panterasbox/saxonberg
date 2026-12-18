/**
 * StandingAwardsController — `standing awards [--week <date>]`: the award
 * log — every Make award line minted in a standing week (the current one,
 * or the one the date falls in): provision, act, recipient, amount. Public.
 * Prints {@link StandingApi.awards}'s answer.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingAwardsController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.awards(model.week));
  }
}
