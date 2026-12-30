/** NotificationsControllerBase — every app's entries, each named by its app (over {@link PhoneListControllerBase}). */

import { PhoneListControllerBase } from './PhoneListControllerBase';
import type { CommandModel } from '../../../../../api/command';
import type { HasLine } from '../../../../../lib/augmentation/HasLine';
import type { Notice } from '../../../../../lib/social/Notice';
import type { Mml } from '../../../../../api/mml';

export abstract class NotificationsControllerBase<M extends CommandModel> extends PhoneListControllerBase<M> {
  protected readonly noun = { one: 'notification', many: 'notifications' };

  protected appOn(): null {
    return null;
  }

  protected from(entry: Notice, line: HasLine): string {
    return line.nameOf(entry.getApp() ?? '');
  }

  protected words(entry: Notice): Mml {
    return entry.signedLine();
  }
}
