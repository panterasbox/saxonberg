/**
 * InboxReadController — `inbox read [<#> | all]` (forums W3, G7, G8): mark
 * one entry read by the number the listing shows, or every unread one.
 * Bare `inbox read` is `all`. A number the listing does not show is refused
 * by the inbox's own answer.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { MessageApi } from '../../../../../../api/message';
import { MixinApi } from '../../../../../../api/mixin';
import { Mml } from '../../../../../../api/mml';
import { GrammarApi } from '../../../../../../api/grammar';

interface InboxReadModel extends CommandModel {
  which?: string;
}

export default class InboxReadController extends CommandController<InboxReadModel> {
  async execute(model: InboxReadModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const word = (model.which ?? '').trim();
    const all = word === '' || GrammarApi.nameAmong(word, [{ value: 'all', keywords: ['all'], title: 'all' }]).kind === 'one';
    if (!MixinApi.isSubjectSubscriber(giver)) {
      context.note({ kind: 'mixin-missing', mixin: 'SubjectSubscriberMixin' });
      return;
    }
    const answer = await giver.readInbox(all ? 'all' : word);
    if (!answer.ok) return this.refuse(context, answer);
    MessageApi.scene(giver)
      .topic('shell.result')
      .toSelf(Mml.compose`You mark ${String(answer.marked)} ${answer.marked === 1 ? 'entry' : 'entries'} read.`)
      .send();
  }
}
