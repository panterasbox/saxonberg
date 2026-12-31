/** MessagesReadController — `messages read [<#> | all]`: print one and mark it read, or mark them all. */

import { MessagesControllerBase } from './MessagesControllerBase';
import type { PhoneReadModel } from '../../../device/notifications/PhoneListControllerBase';
import type { CommandContext } from '../../../../../../api/command';

export default class MessagesReadController extends MessagesControllerBase<PhoneReadModel> {
  async execute(model: PhoneReadModel, context: CommandContext): Promise<void> {
    await this.read(model.which, context);
  }
}
