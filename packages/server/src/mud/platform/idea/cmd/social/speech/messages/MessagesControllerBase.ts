/** MessagesControllerBase — the Messages app's entries, each named by its sender (over {@link PhoneListControllerBase}). */

import { PhoneListControllerBase } from '../../../device/notifications/PhoneListControllerBase';
import type { CommandModel } from '../../../../../../api/command';
import type { HasLine } from '../../../../../../lib/augmentation/HasLine';
import type { AetherHosted } from '../../../../../../lib/augmentation/AetherHosted';
import type { Notice } from '../../../../../../lib/social/Notice';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type { Mml } from '../../../../../../api/mml';
import { TemplatePaths } from '../../../../../../lib/paths';

export abstract class MessagesControllerBase<M extends CommandModel> extends PhoneListControllerBase<M> {
  protected readonly noun = { one: 'message', many: 'messages' };

  protected appOn(line: HasLine): Stuff & AetherHosted {
    const app = line.getHostedApps().find((a) => a.getTemplatePath() === TemplatePaths.messagesApp);
    // The app affords the verb, so whoever typed it has it.
    if (app === undefined) throw new Error('messages: the line that gave this verb runs no Messages');
    return app;
  }

  protected from(entry: Notice, line: HasLine): string {
    return entry.getSender() ?? line.nameOf(entry.getApp() ?? '');
  }

  protected words(entry: Notice): Mml {
    return entry.line();
  }
}
