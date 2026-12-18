/**
 * StandingPledgesController — `standing pledges [<body>]`: the pledge book —
 * Make each body has promised and not yet minted, beside its ceiling and
 * this week's mint (public). Prints {@link StandingApi.pledges}'s answer.
 */

import type { CommandContext } from '../../../../../../api/command';
import { StandingApi } from '../../../../../../api/standing';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingPledgesController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    this.answer(context, await StandingApi.pledges(model.body));
  }
}
