/**
 * PowerOrderController — `power order` (power-utility S18): the order your
 * premises' posted loads are shed in, first to go first.
 *
 * By arity, never a silent default: bare lists the posted order (*1 the
 * shop lights · 2 the charger*, or *No posted order.*); `power order
 * <appliance> <position>` puts an appliance at a place — a number, or
 * `off` to take it out so it is never shed alone. Both arguments are plain
 * strings: a meter's lines include appliances in places that are not
 * loaded, which MQL cannot find, and the keeper matches the word against
 * the names its appliances posted. An appliance with no place given is the
 * keeper's refusal (*Give a place as a number, or "off".*).
 */

import type { CommandContext } from '../../../../api/command';
import type { MeterOrderFacts } from '../../../../lib/supply/MeterKeeper';
import { PowerControllerBase, type PowerModel } from './PowerControllerBase';

export default class PowerOrderController extends PowerControllerBase {
  async execute(model: PowerModel, context: CommandContext): Promise<void> {
    const keeper = await this.keeper(context);
    if (keeper === null) return;
    const giver = context.commandGiver;
    const place = this.whereOf(model, context);
    if (model.appliance === undefined) {
      const answer = await keeper.meterFor(giver, place);
      if (!answer.ok) return this.refuse(context, answer);
      const order = answer.facts.order;
      this.say(context, [order.length > 0 ? this.orderList(order) : 'No posted order.']);
      return;
    }
    const answer = await keeper.placeInOrder(giver, place, model.appliance, model.position ?? '');
    if (!answer.ok) return this.refuse(context, answer);
    this.say(context, [this.placed(answer.facts)]);
  }

  /**
   * *The shop lights are first in your order.* · *The charger is second in
   * your order: 1 the shop lights · 2 the charger.* · *The cold room is out
   * of your order; the utility won't shed it alone.*
   */
  private placed(facts: MeterOrderFacts): string {
    const name = this.capitalized(facts.label);
    const is = facts.plural ? 'are' : 'is';
    if (facts.position === null) {
      return `${name} ${is} out of your order; the utility won't shed ${facts.plural ? 'them' : 'it'} alone.`;
    }
    const others = facts.order.filter((label) => label !== facts.label);
    return others.length > 0
      ? `${name} ${is} ${facts.ordinal} in your order: ${this.orderList(facts.order)}.`
      : `${name} ${is} ${facts.ordinal} in your order.`;
  }
}
