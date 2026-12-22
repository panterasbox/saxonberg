/**
 * ChatPinController — `chat pin <#>` — the channel's holder or a moderator
 * whose seat reaches it pins a line (forums D17, D19).
 */

import type { CommandContext } from '../../../../../../api/command';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatPinController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    const person = this.subscriber(context);
    if (person === null) return this.fail(context, 'Only a person pins a chat line.', 'avatar-required');
    return this.answerLine(context, await person.pinChatLine(this.lineRef(model, context), true));
  }
}
