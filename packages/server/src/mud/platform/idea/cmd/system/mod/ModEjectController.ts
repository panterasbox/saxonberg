/**
 * ModEjectController — `mod eject [who]` — put someone out of a place, a channel
 * or the realm, once, now (moderation-go-live W4, D6, D8).
 *
 * Input and output only: it binds the way in (`--msg <#>`, resolved on
 * THIS screen, or a name), the node (`--at` / `--in` / `--realm`) and the
 * rule, and hands them to `ModerationApi.act`; `--entry <#> --rule <n>`
 * cites afterwards through `ModerationApi.amend`. Where the body goes, the
 * channel it stops following and the session that ends are the record's
 * to do; a refusal is passed on unread and its row words it.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { ModerationApi } from '../../../../../api/moderation';
import { Refusal } from '../../../../../lib/errors';

interface EjectModel extends CommandModel {
  who?: string;
  msg?: string;
  report?: string;
  entry?: string;
  channel?: string;
  place?: string;
  realm?: boolean;
  rule?: string;
}

export default class ModEjectController extends CommandController<EjectModel> {
  async execute(model: EjectModel, context: CommandContext): Promise<void> {
    if (model.entry !== undefined) {
      const answer = await ModerationApi.amend(Number(model.entry), {
        ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
      });
      if (answer instanceof Refusal) return this.refuse(context, answer);
      return this.say(context, `Entry ${answer.entry}: ${answer.publicLine}.`);
    }
    let commandId: string | null = null;
    if (model.msg !== undefined) {
      commandId = context.interactive?.resolveGutter(Number(model.msg)) ?? null;
      if (commandId === null) return this.refuse(context, new Refusal('moderation-no-such-line', {}));
    }
    const answer = await ModerationApi.act({
      act: 'eject',
      ...(model.who !== undefined ? { who: model.who } : {}),
      ...(commandId !== null ? { line: { commandId } } : {}),
      ...(model.report !== undefined ? { report: Number(model.report) } : {}),
      ...(model.realm === true ? { node: 'realm' } : {}),
      ...(model.channel !== undefined ? { channel: model.channel } : {}),
      ...(model.place !== undefined ? { place: model.place } : {}),
      ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
    });
    if (answer instanceof Refusal) return this.refuse(context, answer);
    return this.say(context, `You put ${answer.name ?? 'them'} out. Entry ${answer.entry}: ${answer.publicLine}.`);
  }

  private say(context: CommandContext, line: string): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${line}\n`))
      .send();
  }
}
