/**
 * InboxListController — bare `inbox` (forums W3, G8): what you were told, newest
 * first, numbered, the unread ones marked `●`. The person's own inbox only
 * — `SubjectSubscriberMixin.inbox` asks of the giver, of themselves.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { MessageApi } from '../../../../../../api/message';
import { MixinApi } from '../../../../../../api/mixin';
import { Mml } from '../../../../../../api/mml';

export default class InboxListController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const notices = MixinApi.isSubjectSubscriber(giver) ? await giver.inbox() : [];
    const say = (body: Mml): void => {
      MessageApi.scene(giver).topic('shell.result').toSelf(body).send();
    };
    if (notices.length === 0) return say(Mml.compose`Your inbox is empty.`);
    const now = Date.now();
    const unread = notices.filter((n) => n.isUnread()).length;
    const lines = notices.map((n, i) => {
      // ⭐ A forwarded entry says which app it came from.
      const app = n.getApp();
      const line =
        app === null ? n.line() : Mml.compose`${MixinApi.isHasLine(giver) ? giver.nameOf(app) : app}, from your phone: ${n.signedLine()}`;
      const excerpt = n.getExcerpt();
      const tail = excerpt === null ? '' : `      "${excerpt}"`;
      return Mml.compose`${String(i + 1)} ${n.isUnread() ? '●' : ' '} ${line} · ${n.age(now)}${tail}`.toString();
    });
    say(Mml.compose`\nInbox — ${String(unread)} unread\n${Mml.fromMarkup(lines.join('\n'))}\n`);
  }
}
