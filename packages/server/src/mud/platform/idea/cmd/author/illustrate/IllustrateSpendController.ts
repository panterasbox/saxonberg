/**
 * IllustrateSpendController — `illustrate spend [--since <date>]` (images
 * plan § The command layer): the image budget line, the state's books —
 * anyone may read it. Tells the lines `IllustrationApi.spend` lays out, or
 * passes on a `--since` that is not a day.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { IllustrationApi } from '../../../../../api/illustration';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';

interface IllustrateSpendModel extends CommandModel {
  since?: string;
}

export default class IllustrateSpendController extends CommandController<IllustrateSpendModel> {
  async execute(model: IllustrateSpendModel, context: CommandContext): Promise<void> {
    const answer = await IllustrationApi.spend(model.since);
    if (!answer.ok) return this.refuse(context, answer);
    const lines = answer.spend.lines;
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(body).send();
  }
}
