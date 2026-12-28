/**
 * DietAddController — `diet add <food>`: they say they don't eat it, and are
 * told who can see that (food-and-drink D61). Nobody else is told anything.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { GrammarApi } from '../../../../../../api/grammar';
import { MessageApi } from '../../../../../../api/message';
import { MixinApi } from '../../../../../../api/mixin';
import { Mml } from '../../../../../../api/mml';

interface DietWordModel extends CommandModel {
  /** One food, or a list: commas or *and* between. */
  food: string[];
}

export default class DietAddController extends CommandController<DietWordModel> {
  async execute(model: DietWordModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isDietary(giver)) return;
    const said = await giver.declare(model.food);
    if (!said.ok) return this.refuse(context, said);
    const foods = GrammarApi.joinList(said.what, { word: 'or', serial: false });
    MessageApi.scene(giver).topic('shell.result').toSelf(Mml.compose`You don't eat ${foods}. Anyone with you can see that.`).send();
  }
}
