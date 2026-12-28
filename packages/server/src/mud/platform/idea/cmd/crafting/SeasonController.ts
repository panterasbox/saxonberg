/**
 * SeasonController — `season <food> with <seasoning>`: a pinch, a spoonful or a
 * splash (food-and-drink D32).
 *
 * ⭐ Dumb: it binds the food and everything in reach that answers to each
 * seasoning's name, reads how much was said of it, asks, and words what came back. How much a hand takes is
 * the seasoning's own; a refusal's words are its reason's row; and *too much*
 * is nobody's to say here, because the tongue says it.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlManyResult, MqlOneResult, MqlNamed } from '../../../../api/mql';
import type { PinchAsked } from '../../../../lib/craft/Pinch';
import { Quantity } from '../../../../lib/quantity';
import { CraftingApi } from '../../../../api/crafting';
import { GrammarApi } from '../../../../api/grammar';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { QuantityApi } from '../../../../api/quantity';

const TOPIC = 'act.deed';

interface SeasonModel extends CommandModel {
  food?: MqlOneResult;
  seasoning?: MqlManyResult;
  /** `--amount 5g`: how much of each that has no count of its own. */
  amount?: string;
}

export default class SeasonController extends CommandController<SeasonModel> {
  async execute(model: SeasonModel, context: CommandContext): Promise<void> {
    const food = model.food?.stuff ?? null;
    if (food === null) {
      return this.refuse(context, { ok: false, reason: 'nothing-named-to-season' });
    }
    const measure = model.amount === undefined ? null : QuantityApi.measureOf(model.amount);
    if (model.amount !== undefined && measure === null) {
      return this.refuse(context, { ok: false, reason: 'not-a-measure', facts: { what: model.amount } });
    }
    const seasonings = (model.seasoning?.names ?? []).map((name) => {
      const asked = SeasonController.askedOf(name) ?? (measure ? { kind: 'measure' as const, measure } : undefined);
      return { word: name.word, stuff: name.stuff, ...(asked ? { asked } : {}) };
    });
    const outcome = await CraftingApi.season({ food, seasonings });
    if (!outcome.ok) return this.refuse(context, outcome);
    const { added, food: what } = outcome.facts;
    const amounts = GrammarApi.joinList(added.map(({ amount, seasoning }) => `${amount} of ${seasoning}`), { serial: false });
    const names = GrammarApi.joinList(added.map(({ seasoning }) => seasoning), { serial: false });
    const giver = context.commandGiver;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`You add ${amounts} to ${what}.`)
      .toPeers(Mml.compose`${Mml.actor(giver)} adds ${names} to ${what}.`)
      .send();
  }

  /** `3 pinches of salt`, `5 g of salt`, `all salt`. */
  private static askedOf({ quantity }: MqlNamed): PinchAsked | null {
    const said = quantity?.value;
    if (!said) return null;
    if (said.kind === 'measure') return { kind: 'measure', measure: Quantity.of(said.value, said.unit) };
    return { kind: 'count', n: said.kind === 'all' ? Infinity : said.n };
  }
}
