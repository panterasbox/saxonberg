/**
 * CookController — `cook <dish> [with <ingredient>, …] [on <fire>] [using <pan>, …]`.
 *
 * The cooking one-shot: the earned shorthand over the same craft-resolve
 * the by-hand path performs. Maker = the giver (`makerMode: 'self'`);
 * **deed-gated** on the `RecipeKnowledge` can-make deed (the shared
 * `CraftController` gate — the book/menu gives the claim, the hands earn the shorthand;
 * `order` stays ungated). What follows `with` is handed over as the binder found it;
 * whether the dish takes it is the recipe's to say (`Recipe.choose`).
 */

import { CraftController } from '@saxonberg/server/mud/platform/idea/cmd/crafting/CraftController';
import type { CommandContext, CommandModel } from '@saxonberg/server/mud/api/command';
import type { MqlManyResult, MqlOneResult } from '@saxonberg/server/mud/api/mql';
import { CraftingApi } from '@saxonberg/server/mud/api/crafting';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { Mml } from '@saxonberg/server/mud/api/mml';

const TOPIC = 'act.deed';

interface CookModel extends CommandModel {
  dish: string;
  ingredient?: MqlManyResult[];
  /** Which fire, when they say; the one that suits it when they don't. */
  fire?: MqlOneResult;
  /** Which of the cookware, when they say. */
  cookware?: MqlManyResult[];
}

export default class CookController extends CraftController<CookModel> {
  async execute(model: CookModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;

    if (this.unseenFire(context, model.fire)) return;

    // The knowledge gate: the book/menu gives the claim, the hands earn
    // the shorthand (the shared `requireDeed` gate).
    const dish = await this.recipeNamed(context, model.dish);
    if (dish === null) return;
    if (!(await this.requireDeed(context, dish, 'cook'))) return;

    const outcome = await CraftingApi.craft({
      recipeRef: dish,
      makerMode: 'self',
      chosen: this.namesListed(model.ingredient),
      ...(model.fire?.stuff ? { fire: model.fire.stuff } : {}),
      kit: this.namesListed(model.cookware),
      // The dish comes to hand — the Api lands, stamps and captures it.
      landing: 'hands',
    });
    // The recipe's own no, to what was asked for in it: its row words it.
    if (!outcome.ok && outcome.facts) {
      return this.refuse(context, { ok: false, reason: outcome.reason, facts: outcome.facts });
    }
    if (!outcome.ok) {
      this.declineToScene(giver, outcome, context);
      return;
    }

    const dished = CookController.dishIn(outcome.output) ?? Mml.thing(outcome.output);
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`You cook ${dished}.`)
      .toPeers(Mml.compose`${Mml.actor(giver)} cooks ${dished}.`)
      .send();
  }
}
