/**
 * ConductAppealController — `conduct appeal <#>` — ask for an act on you to be reviewed
 * (moderation-go-live W5; moderation-slate § 14).
 *
 * Input and output only: it hands the entry number and the note to
 * `ModerationApi.file`, which decides whether the act is yours to appeal,
 * and words the answer by its row. Also afforded at the sign-in screen,
 * where an account ban leaves the person.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { CommandApi } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { ModerationApi } from '../../../../api/moderation';
import { Refusal } from '../../../../lib/errors';

interface AppealModel extends CommandModel {
  entry?: string;
  note?: string;
}

export default class ConductAppealController extends CommandController<AppealModel> {
  async execute(model: AppealModel, context: CommandContext): Promise<void> {
    const answer = await ModerationApi.file('appeal', {
      entry: Number(model.entry),
      ...(model.note !== undefined ? { note: model.note } : {}),
    });
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const facts = { entry: answer.refers ?? 0, appeal: answer.entry };
    const worded = await CommandApi.wordReason('appeal-filed', facts);
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(worded?.line ?? Mml.text(`Your appeal is filed as entry ${answer.entry}.`))
      .send();
  }
}
