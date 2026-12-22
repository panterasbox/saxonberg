/**
 * ChatUnpinController — `chat unpin <#>` — the channel's holder or a
 * moderator whose seat reaches it takes a pin down (forums D17, D19).
 */

import type { CommandContext } from '../../../../../../api/command';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatUnpinController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    const person = this.subscriber(context);
    if (person === null) return this.fail(context, 'Only a person unpins a chat line.', 'avatar-required');
    return this.answerLine(context, await person.pinChatLine(this.lineRef(model, context), false));
  }
}
