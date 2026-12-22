/**
 * IllustrateCommissionController — `illustrate commission <thing> [--pen]
 * [--count] [--statement]` (images plan § The command layer): draft new
 * images of a subject. Who may (the Prime Minister's seat), how many, which
 * pen and what the subject is drawn from are `IllustrationApi.commission`'s,
 * asked at the act — nothing here decides. Tells the line it answers, or
 * passes its refusal on.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { IllustrationApi } from '../../../../../api/illustration';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';

interface IllustrateCommissionModel extends CommandModel {
  thing?: MqlOneResult;
  pen?: string;
  count?: string | number;
  statement?: string;
}

export default class IllustrateCommissionController extends CommandController<IllustrateCommissionModel> {
  async execute(model: IllustrateCommissionModel, context: CommandContext): Promise<void> {
    const answer = await IllustrationApi.commission(model.thing?.stuff?.getIdentityPath() ?? model.thing?.raw ?? '', {
      ...(model.pen !== undefined ? { pen: model.pen } : {}),
      ...(model.count !== undefined && model.count !== '' ? { count: Number(model.count) } : {}),
      ...(model.statement !== undefined ? { statement: model.statement } : {}),
    });
    if (!answer.ok) return this.refuse(context, answer);
    const lines = answer.lines;
    const body = lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${Mml.text(line)}`, Mml.text(lines[0] ?? ''));
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(body).send();
  }
}
