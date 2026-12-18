/**
 * IllustratePensController — `illustrate pens`: every pen, one line each —
 * its name, its attribution (*school of Art Deco*, *after John James
 * Audubon*, *original*) and what it draws. Anyone may read it. Tells the
 * lines `IllustrationApi.penListing()` lays out; nothing here decides.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { IllustrationApi } from '../../../../../api/illustration';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';

export default class IllustratePensController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const lines = await IllustrationApi.penListing();
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(body).send();
  }
}
