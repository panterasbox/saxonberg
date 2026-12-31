/** MessagesListController — bare `messages`: only your messages, newest first, numbered. */

import { MessagesControllerBase } from './MessagesControllerBase';
import type { CommandContext, CommandModel } from '../../../../../../api/command';

export default class MessagesListController extends MessagesControllerBase<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    await this.list(context);
  }
}
