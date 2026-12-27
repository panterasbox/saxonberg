/**
 * DietAddController — `diet add <food>`: they say they don't eat it, and are
 * told who can see that (food-and-drink D61). Nobody else is told anything.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { MessageApi } from '../../../../../../api/message';
import { MixinApi } from '../../../../../../api/mixin';
import { Mml } from '../../../../../../api/mml';

interface DietWordModel extends CommandModel {
  food: string;
}

export default class DietAddController extends CommandController<DietWordModel> {
  async execute(model: DietWordModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isDietary(giver)) return;
    const said = await giver.declare(model.food);
    if (!said.ok) return this.refuse(context, said);
    MessageApi.scene(giver).topic('shell.result').toSelf(Mml.compose`You don't eat ${said.what}. Anyone with you can see that.`).send();
  }
}
