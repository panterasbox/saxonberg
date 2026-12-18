/**
 * IllustrateApproveController — `illustrate approve <thing> <draft>`
 * (images plan § The command layer): hang a draft on its subject. Who may,
 * and whether that draft exists and can hang, are
 * `IllustrationApi.approve`'s, asked at the act — nothing here decides.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { IllustrationApi } from '../../../../../api/illustration';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';

interface IllustrateApproveModel extends CommandModel {
  thing?: MqlOneResult;
  draft?: string | number;
}

export default class IllustrateApproveController extends CommandController<IllustrateApproveModel> {
  async execute(model: IllustrateApproveModel, context: CommandContext): Promise<void> {
    const answer = await IllustrationApi.approve(
      model.thing?.stuff?.getTemplatePath() ?? model.thing?.raw ?? '',
      Number(model.draft),
    );
    if (!answer.ok) return this.refuse(context, answer);
    const lines = answer.lines;
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(body).send();
  }
}
