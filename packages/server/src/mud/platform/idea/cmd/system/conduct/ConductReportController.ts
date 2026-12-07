/**
 * ConductReportController — `conduct report [who]` — tell the realm's seats about a
 * person or a line (moderation-go-live W5, D14).
 *
 * Input and output only: it reads the gutter number on THIS screen (the
 * line's command — the gutter is per surface), hands it, or the name typed,
 * with the rule and the note to `ModerationApi.report`, and words the answer
 * by its row. Which lines become evidence and who is told what are the
 * record's; the reporter is told it was filed and nothing more.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { ModerationApi } from '../../../../../api/moderation';
import { Refusal } from '../../../../../lib/errors';

interface ReportModel extends CommandModel {
  who?: string;
  msg?: string;
  rule?: string;
  note?: string;
}

export default class ConductReportController extends CommandController<ReportModel> {
  async execute(model: ReportModel, context: CommandContext): Promise<void> {
    let commandId: string | null = null;
    if (model.msg !== undefined) {
      commandId = context.interactive?.resolveGutter(Number(model.msg)) ?? null;
      if (commandId === null) return this.refuse(context, new Refusal('moderation-no-such-line', {}));
    }
    const answer = await ModerationApi.report({
      ...(model.who !== undefined ? { who: model.who } : {}),
      ...(commandId !== null ? { line: { commandId } } : {}),
      ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
      ...(model.note !== undefined ? { note: model.note } : {}),
    });
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const worded = await CommandApi.wordReason('report-filed', { entry: answer.entry });
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(worded?.line ?? Mml.text(`Your report is filed (entry ${answer.entry}).`))
      .send();
  }
}
