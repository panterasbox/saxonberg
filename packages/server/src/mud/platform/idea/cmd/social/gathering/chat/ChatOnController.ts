/**
 * ChatOnController — `chat on <subject>` — light a subject's chat; the pen
 * at its path, asked in the subject logic (the floor build, D21) (over
 * {@link ChatControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { ChatApi } from '../../../../../../api/chat';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatOnController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    if (model.ordered) {
      return this.fail(
        context,
        'The rules-of-order chat surface is not available yet.',
        'rules-deferred',
      );
    }
    const answer = await ChatApi.attachChat(context.commandGiver, (model.name ?? '').trim());
    if (!answer.ok) return this.refuse(context, answer);
    this.send(context, Mml.compose`\nAttached chat to '${answer.path}'.\n`);
  }
}
