/**
 * CourtPleadController — `court plead <#>` — the accused accepts the
 * proposed sentence (the court build). Open to the accused, in the game or
 * at the sign-in screen an account ban leaves them at.
 *
 * Input and output only: one `CourtApi.plead`, worded by its row. Whose
 * case it is, whether it can still be pleaded and what is entered are the
 * court's.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { CourtApi } from '../../../../api/court';
import { Refusal } from '../../../../lib/errors';
import { CommandController } from '../../../../lib/command/CommandController';

interface PleadModel extends CommandModel {
  case?: string;
  in?: string;
}

export default class CourtPleadController extends CommandController<PleadModel> {
  async execute(model: PleadModel, context: CommandContext): Promise<void> {
    const answer = await CourtApi.plead(model.case ?? '', model.in);
    if (answer instanceof Refusal) return this.refuse(context, answer);
    return this.sayRows(context, [{ reason: 'court-pleaded', facts: { case: answer.case, sentence: answer.sentence } }]);
  }
}
