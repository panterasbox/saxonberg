/**
 * CourtContestController — `court contest <#> <statement>` ·
 * `court contest --entry <#> <statement>` — the accused contests a case, or
 * a plain hold on their account by its entry (the court build). Open to the
 * accused, in the game or at the sign-in screen.
 *
 * Input and output only: one `CourtApi.contest` with the words as typed —
 * which word is the case and which the statement, whose hold it is and
 * whether it files a case are the court's — worded by its row.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { CourtApi } from '../../../../api/court';
import { Refusal } from '../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../lib/command/CommandController';

interface ContestModel extends CommandModel {
  words?: string;
  entry?: number;
  in?: string;
}

export default class CourtContestController extends CommandController<ContestModel> {
  async execute(model: ContestModel, context: CommandContext): Promise<void> {
    const answer = await CourtApi.contest({
      words: model.words ?? '',
      ...(model.entry !== undefined ? { entry: model.entry } : {}),
      ...(model.in !== undefined ? { in: model.in } : {}),
    });
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const line: ReasonLine =
      answer.entry !== null
        ? { reason: 'court-contested-entry', facts: { entry: answer.entry, case: answer.case } }
        : { reason: 'court-contested', facts: { case: answer.case } };
    return this.sayRows(context, [line]);
  }
}
