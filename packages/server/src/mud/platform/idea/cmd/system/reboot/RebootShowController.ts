/**
 * RebootShowController — bare `reboot`: when the world next reboots, and
 * why, or that no reboot is scheduled. A read; the verb comes with the
 * authoring surface every player character carries.
 */

import type { CommandContext } from '../../../../../api/command';
import { AppApi } from '../../../../../api/app';
import { RebootControllerBase, type RebootModel } from './RebootControllerBase';

export default class RebootShowController extends RebootControllerBase {
  async execute(_model: RebootModel, context: CommandContext): Promise<void> {
    const line = await this.scheduleLine(AppApi.scheduledReboot());
    if (line !== null) this.say(context, line);
  }
}
