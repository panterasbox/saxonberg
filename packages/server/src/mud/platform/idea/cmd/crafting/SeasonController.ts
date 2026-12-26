/**
 * SeasonController — `season <food> with <seasoning>`: a pinch, a spoonful or a
 * splash (food-and-drink D32).
 *
 * ⭐ Dumb: it binds the food and everything in reach that answers to the
 * seasoning's name, asks, and words what came back. How much a hand takes is
 * the seasoning's own; a refusal's words are its reason's row; and *too much*
 * is nobody's to say here, because the tongue says it.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlManyResult, MqlOneResult } from '../../../../api/mql';
import { CraftingApi } from '../../../../api/crafting';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';

const TOPIC = 'act.deed';

interface SeasonModel extends CommandModel {
  food?: MqlOneResult;
  seasoning?: MqlManyResult;
}

export default class SeasonController extends CommandController<SeasonModel> {
  async execute(model: SeasonModel, context: CommandContext): Promise<void> {
    const food = model.food?.stuff ?? null;
    if (food === null) {
      return this.refuse(context, { ok: false, reason: 'nothing-named-to-season' });
    }
    const outcome = await CraftingApi.season({
      food,
      seasoning: { word: model.seasoning?.raw ?? '', stuff: model.seasoning?.stuff ?? [] },
    });
    if (!outcome.ok) return this.refuse(context, outcome);
    const { measure, seasoning, food: what } = outcome.facts;
    const giver = context.commandGiver;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`You add a ${measure} of ${seasoning} to ${what}.`)
      .toPeers(Mml.compose`${Mml.actor(giver)} adds ${seasoning} to ${what}.`)
      .send();
  }
}
