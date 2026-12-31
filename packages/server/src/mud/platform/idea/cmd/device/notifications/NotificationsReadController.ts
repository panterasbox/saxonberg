/** NotificationsReadController — `notifications read [<#> | all]`: print one and mark it read, or mark them all. */

import { NotificationsControllerBase } from './NotificationsControllerBase';
import type { PhoneReadModel } from './PhoneListControllerBase';
import type { CommandContext } from '../../../../../api/command';

export default class NotificationsReadController extends NotificationsControllerBase<PhoneReadModel> {
  async execute(model: PhoneReadModel, context: CommandContext): Promise<void> {
    await this.read(model.which, context);
  }
}
