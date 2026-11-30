/**
 * ReportsDismissController — `reports dismiss <#>` — close a report or an
 * automod flag without an act (`--false-positive`: the flag was wrong)
 * (moderation-go-live W5).
 *
 * Input and output only: one `ModerationApi.resolve`. Who may, where, and
 * that an appeal is never dismissed are the record's.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { ModerationApi } from '../../../../api/moderation';
import { Refusal } from '../../../../lib/errors';

interface DismissModel extends CommandModel {
  entry?: string;
  falsePositive?: boolean;
}

export default class ReportsDismissController extends CommandController<DismissModel> {
  async execute(model: DismissModel, context: CommandContext): Promise<void> {
    const answer = await ModerationApi.resolve(
      Number(model.entry),
      model.falsePositive === true ? 'false-positive' : 'dismiss',
    );
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const how = answer.resolution === 'false-positive' ? 'marked a false positive' : 'dismissed';
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\nEntry ${answer.refers} is ${how} (entry ${answer.entry}).\n`))
      .send();
  }
}
