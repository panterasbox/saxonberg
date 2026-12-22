/**
 * ChatEditController — `chat edit <#> <message>` — the line's author
 * replaces its message (forums D17, D18). Input and output only: the gutter
 * number is read on this screen, the edit is the catalogue's, and the reply
 * is the giver's own line as it now reads.
 */

import type { CommandContext } from '../../../../../../api/command';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatEditController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    const person = this.subscriber(context);
    if (person === null) return this.fail(context, 'Only a person edits a chat line.', 'avatar-required');
    return this.answerLine(context, await person.editChatLine(this.lineRef(model, context), model.message ?? ''));
  }
}
