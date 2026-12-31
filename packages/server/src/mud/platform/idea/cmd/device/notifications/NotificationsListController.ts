/** NotificationsListController — bare `notifications`: what your apps told you, newest first, numbered. */

import { NotificationsControllerBase } from './NotificationsControllerBase';
import { CardApi } from '../../../../../api/card';
import { MixinApi } from '../../../../../api/mixin';
import type { Mml } from '../../../../../api/mml';
import type { CommandContext, CommandModel } from '../../../../../api/command';

export default class NotificationsListController extends NotificationsControllerBase<CommandModel> {
  /** The phone's screen, on the card's own tab: with nothing to show it, the card says so too. */
  private async openScreen(context: CommandContext, printed: Mml | null): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isSubjectSubscriber(giver)) return;
    const answer = await giver.notificationsCard('phone');
    CardApi.open(context, 'notifications', {
      key: 'notifications',
      title: 'Notifications',
      ...(printed === null ? {} : { prose: printed }),
      payload: { kind: 'notifications', answer },
      params: { shows: answer.shows },
    });
  }

  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    await this.openScreen(context, await this.list(context));
  }
}
