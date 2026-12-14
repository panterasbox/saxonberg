/**
 * ChatPromoteController — `chat promote <handle> <name>` — a group DM
 * becomes a subject in your home with its chat on, readable by the
 * conversation's members (the floor build, D23) (over
 * {@link ChatControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { ChatApi } from '../../../../../../api/chat';
import { ChatControllerBase, type ChatModel } from './ChatControllerBase';

export default class ChatPromoteController extends ChatControllerBase {
  async execute(model: ChatModel, context: CommandContext): Promise<void> {
    const answer = await ChatApi.promoteAdHoc(
      (model.handle ?? '').trim(),
      (model.new_name ?? '').trim(),
      context.commandGiver,
    );
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [{ reason: answer.reason, facts: answer.facts }]);
  }
}
