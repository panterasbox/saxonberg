/**
 * ChatHushController — `chat hush <name>` — stop hearing a channel you stay in (over {@link ChatControllerBase}).
 */

import type { CommandContext } from '../../../../api/command';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatHushController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    return this.mute(model, context, true);
  }
}
