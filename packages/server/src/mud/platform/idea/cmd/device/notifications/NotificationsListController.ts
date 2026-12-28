/** NotificationsListController — bare `notifications`: what your apps told you, newest first, numbered. */

import { NotificationsControllerBase } from './NotificationsControllerBase';
import type { CommandContext, CommandModel } from '../../../../../api/command';

export default class NotificationsListController extends NotificationsControllerBase<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    await this.list(context);
  }
}
