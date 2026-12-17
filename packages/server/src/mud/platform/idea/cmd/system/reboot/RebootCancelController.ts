/**
 * RebootCancelController — `reboot cancel`: call off the scheduled reboot.
 * The Prime Minister's; with nothing scheduled, *No reboot is scheduled.*
 */

import type { CommandContext } from '../../../../../api/command';
import { AppApi } from '../../../../../api/app';
import { RebootControllerBase, type RebootModel } from './RebootControllerBase';

export default class RebootCancelController extends RebootControllerBase {
  async execute(_model: RebootModel, context: CommandContext): Promise<void> {
    const answer = await AppApi.cancelReboot();
    if (!answer.ok) return this.refuse(context, answer);
    this.say(context, answer.line);
  }
}
