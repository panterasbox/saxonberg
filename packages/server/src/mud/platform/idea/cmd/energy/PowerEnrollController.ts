/**
 * PowerEnrollController — `power enroll` (power-utility S18): opt this
 * premises into its utility's demand response. Opting in is an option the
 * holder takes; nothing enrolls a premises by default. *Already enrolled*
 * and *not served by a utility* are the keeper's refusals.
 */

import type { CommandContext } from '../../../../api/command';
import { PowerControllerBase, type PowerModel } from './PowerControllerBase';

export default class PowerEnrollController extends PowerControllerBase {
  async execute(model: PowerModel, context: CommandContext): Promise<void> {
    const keeper = await this.keeper(context);
    if (keeper === null) return;
    const answer = await keeper.enroll(context.commandGiver, this.whereOf(model, context));
    if (!answer.ok) return this.refuse(context, answer);
    const { premises, utility } = answer.facts;
    this.say(context, [
      `${this.capitalized(premises)} is enrolled in ${utility}'s demand response. ` +
        `When the feeder runs short, it may switch off your posted loads, first choices first, ` +
        `and credits each kWh at the rate then in force.`,
    ]);
  }
}
