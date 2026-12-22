/**
 * RebootAtController — `reboot at <time> [--reason <text>]`: schedule a
 * reboot at a clock time today, Pacific (`3:00`), or `at quiet` for the
 * quiet hour — or move the one scheduled. The Prime Minister's; a time
 * that has passed is refused.
 */

import type { CommandContext } from '../../../../../api/command';
import { AppApi } from '../../../../../api/app';
import { RebootControllerBase, type RebootModel } from './RebootControllerBase';

export default class RebootAtController extends RebootControllerBase {
  async execute(model: RebootModel, context: CommandContext): Promise<void> {
    const answer = await AppApi.scheduleReboot({ kind: 'at', time: model.time ?? '' }, model.reason);
    if (!answer.ok) return this.refuse(context, answer);
    this.say(context, answer.line);
  }
}
