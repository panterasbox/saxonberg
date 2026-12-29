/**
 * ChatPostingController — `chat posting <channel> open|holder`: who may post
 * there, every reader or only whoever holds it (over {@link ChatControllerBase}).
 * Who may make the call is the catalogue's question, asked with the actor.
 */

import type { CommandContext } from '../../../../../../api/command';
import { ChatApi } from '../../../../../../api/chat';
import type { ChannelPosting } from '../../../../../../lib/forum/Subject';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

interface ChatPostingModel extends ChatModel {
  /** The view takes one of the channel's own two words and no other (type: enum). */
  setting: ChannelPosting;
}

export default class ChatPostingController extends ChatControllerBase {
  async execute(model: ChatPostingModel, context: CommandContext): Promise<void> {
    return this.answerLine(context, await ChatApi.setPosting(context.commandGiver, (model.name ?? '').trim(), model.setting));
  }
}
