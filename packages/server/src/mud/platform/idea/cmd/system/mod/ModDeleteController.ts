/**
 * ModDeleteController — `mod delete <#>` — remove a line for everyone who saw it
 * (moderation-go-live W3, D13).
 *
 * Input and output only: it reads the gutter number on THIS screen (the
 * line's command — the gutter is per surface, so it is resolved here),
 * hands it with the rule to `ModerationApi.act`, and reports the entry.
 * With `--entry <#>` it hands a citation to `ModerationApi.amend`. Who may
 * delete, where, and the retraction itself — the record layer, the channel
 * history, every surface and overlay — are the record's; a refusal is
 * passed on unread and its row words it.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { ModerationApi } from '../../../../../api/moderation';
import { Refusal } from '../../../../../lib/errors';

interface DeleteModel extends CommandModel {
  line?: string;
  report?: string;
  rule?: string;
  entry?: string;
}

export default class ModDeleteController extends CommandController<DeleteModel> {
  async execute(model: DeleteModel, context: CommandContext): Promise<void> {
    if (model.entry !== undefined) {
      const answer = await ModerationApi.amend(Number(model.entry), {
        ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
      });
      if (answer instanceof Refusal) return this.refuse(context, answer);
      return this.say(context, `Entry ${answer.entry}: ${answer.publicLine}.`);
    }
    // By report: the line the report names (the record resolves it).
    const report = model.report !== undefined ? Number(model.report) : null;
    const commandId =
      model.line !== undefined
        ? (context.interactive?.resolveGutter(Number(model.line)) ?? null)
        : null;
    if (commandId === null && report === null) {
      return this.refuse(context, new Refusal('moderation-delete-needs-line', {}));
    }
    const answer = await ModerationApi.act({
      act: 'delete',
      ...(commandId !== null ? { line: { commandId } } : {}),
      ...(report !== null ? { report } : {}),
      ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
    });
    if (answer instanceof Refusal) return this.refuse(context, answer);
    return this.say(
      context,
      `You remove the line for everyone who saw it. Entry ${answer.entry}: ${answer.publicLine}.`,
    );
  }

  private say(context: CommandContext, line: string): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${line}\n`))
      .send();
  }
}
