/**
 * IllustrateController — `illustrate <thing>` and `illustrate --set <path>`
 * (images plan § The command layer): a subject's label, or every subject
 * under a path captioned. Anyone may read either. The thing is named the
 * way every verb names one, or by its path; the label and the set are
 * `IllustrationApi`'s, laid out there — nothing here decides.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { IllustrationApi } from '../../../../../api/illustration';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';

interface IllustrateModel extends CommandModel {
  thing?: MqlOneResult;
  set?: string;
}

export default class IllustrateController extends CommandController<IllustrateModel> {
  async execute(model: IllustrateModel, context: CommandContext): Promise<void> {
    const lines = model.set
      ? (await IllustrationApi.setUnder(model.set)).lines
      : (await IllustrationApi.labelOf(model.thing?.stuff?.getTemplatePath() ?? model.thing?.raw ?? '')).lines;
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(body).send();
  }
}
