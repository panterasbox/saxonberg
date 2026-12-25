/**
 * ChatWhoController — `chat who <name>` — the channel's audience (over {@link ChatControllerBase}).
 */

import { MixinApi } from '../../../../../../api/mixin';
import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { ChatApi } from '../../../../../../api/chat';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatWhoController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    const name = (model.name ?? '').trim();
    const named = await ChatApi.resolveFor(context.commandGiver, name);
    if (!named.ok) return this.refuse(context, named);
    const cat = await ChatApi.catalogue();
    const audience = await cat.audienceFor(named.channel);
    if (audience.length === 0) {
      this.send(context, Mml.fromMarkup(`\nNo one in ${name}.\n`));
      return;
    }
    const lines = [`In ${name}:`];
    for (const a of audience) {
      lines.push(`  ${MixinApi.isNamed(a) && a.getName() ? a.getNameInFull() : a.getPresentation()}`);
    }
    this.send(context, Mml.fromMarkup(`\n${lines.join('\n')}\n`));
  }
}
