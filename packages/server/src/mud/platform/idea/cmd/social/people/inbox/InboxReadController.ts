/**
 * InboxReadController — `inbox read [<#> | all]` (forums W3, G7, G8): mark
 * one notice read by the number the listing shows, or every unread one.
 * Bare `inbox read` is `all`. A number the listing does not show marks
 * nothing, and says so.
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
    const which: number | 'all' | null = all ? 'all' : /^[1-9]\d*$/.test(word) ? Number(word) : null;
    const marked = which !== null && MixinApi.isSubjectSubscriber(giver) ? await giver.readInbox(which) : 0;
    MessageApi.scene(giver)
      .topic('shell.result')
      .toSelf(Mml.compose`You mark ${String(marked)} ${marked === 1 ? 'entry' : 'entries'} read.`)
      .send();
  }
}
