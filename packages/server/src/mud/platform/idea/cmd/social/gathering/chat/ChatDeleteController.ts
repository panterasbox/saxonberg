/**
 * ChatDeleteController — `chat delete <#>` — the line's author retracts it
 * (forums D17, D18): replaced for everyone who holds it, as `mod delete`
 * replaces a line for a moderator.
 */

import type { CommandContext } from '../../../../../../api/command';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatDeleteController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    const person = this.subscriber(context);
    if (person === null) return this.fail(context, 'Only a person retracts a chat line.', 'avatar-required');
    return this.answerLine(context, await person.retractChatLine(this.lineRef(model, context)));
  }
}
