/**
 * PowerWithdrawController — `power withdraw` (power-utility S18): opt this
 * premises out of its utility's demand response. From then on, if the
 * feeder is short, the premises is shed whole, in the utility's order.
 */

import type { CommandContext } from '../../../../api/command';
import { PowerControllerBase, type PowerModel } from './PowerControllerBase';

export default class PowerWithdrawController extends PowerControllerBase {
  async execute(model: PowerModel, context: CommandContext): Promise<void> {
    const keeper = await this.keeper(context);
    if (keeper === null) return;
    const answer = await keeper.withdraw(context.commandGiver, this.whereOf(model, context));
    if (!answer.ok) return this.refuse(context, answer);
    const { premises, utility } = answer.facts;
    this.say(context, [
      `${this.capitalized(premises)} has left ${utility}'s demand response. ` +
        `If the feeder is short, it is shed whole, in ${utility}'s order.`,
    ]);
  }
}
