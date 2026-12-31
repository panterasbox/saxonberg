/**
 * InboxListController — bare `inbox` (forums W3, G8): what waits on you, then
 * what you were told, newest first, numbered, the unread ones marked `●`. The
 * person's own inbox only
 * — `SubjectSubscriberMixin.inbox` asks of the giver, of themselves.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { CardApi } from '../../../../../../api/card';
import { MessageApi } from '../../../../../../api/message';
import { MixinApi } from '../../../../../../api/mixin';
import { Mml } from '../../../../../../api/mml';

export default class InboxListController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isSubjectSubscriber(giver)) return context.note({ kind: 'mixin-missing', mixin: 'SubjectSubscriberMixin' });
    const { waiting, entries: notices } = await giver.inbox();
    // The same list as a card, on its inbox tab.
    const answer = await giver.notificationsCard('inbox');
    const say = (body: Mml): void => {
      MessageApi.scene(giver).topic('shell.result').tags([MessageApi.Tags.Privacy.Private]).toSelf(body).send();
      CardApi.open(context, 'notifications', {
        key: 'notifications',
        title: 'Notifications',
        prose: body,
        payload: { kind: 'notifications', answer },
        params: { shows: answer.shows },
      });
    };
    if (waiting.length + notices.length === 0) return say(Mml.compose`Your inbox is empty.`);
    const parts: string[] = [];
    if (waiting.length > 0) parts.push('Waiting on you', ...waiting.map((w) => `  ${w.line.toString().replace(/\n/g, '\n  ')}`));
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
    if (lines.length > 0) parts.push(`Inbox — ${String(unread)} unread`, ...lines);
    say(Mml.compose`\n${Mml.fromMarkup(parts.join('\n'))}\n`);
  }
}
