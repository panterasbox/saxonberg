/**
 * InboxReadController — `inbox read [<#> | all]` (forums W3, G7, G8): mark
 * one entry read by the number the listing shows, or every unread one.
 * Bare `inbox read` is `all`. A number the listing does not show is refused
 * by the inbox's own answer. An entry with a longer text prints it; a security
 * alert is never read by `all`, which says how many are left.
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
    const { marked, alertsLeft: left, full } = answer;
    const said: Mml[] = [];
    if (full !== undefined) {
      said.push(full.line, Mml.fromMarkup(`  ${full.text.toString().trim().replace(/\n/g, '\n  ')}`));
    }
    if (marked !== null) said.push(Mml.compose`You mark ${String(marked)} ${marked === 1 ? 'entry' : 'entries'} read.`);
    if (left !== undefined) {
      said.push(
        left === 1
          ? Mml.compose`1 security alert is still unread. Read it by its number.`
          : Mml.compose`${String(left)} security alerts are still unread. Read each by its number.`,
      );
    }
    MessageApi.scene(giver)
      .topic('shell.result')
      .tags([MessageApi.Tags.Privacy.Private])
      .toSelf(Mml.fromMarkup(said.map((l) => l.toString()).join('\n')))
      .send();
  }
}
