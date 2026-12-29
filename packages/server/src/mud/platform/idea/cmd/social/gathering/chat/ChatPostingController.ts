/**
 * ChatPostingController — `chat posting <channel> open|holder`: who may post
 * there, every reader or only whoever holds it (over {@link ChatControllerBase}).
 * Who may make the call is the catalogue's question, asked with the actor.
 */

import type { CommandContext } from '../../../../../../api/command';
import { ChatApi } from '../../../../../../api/chat';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatPostingController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    // The view takes one of the two words and no other (type: enum).
    const posting = model.setting === 'holder' ? 'holder' : 'open';
    return this.answerLine(context, await ChatApi.setPosting(context.commandGiver, (model.name ?? '').trim(), posting));
  }
}
