/**
 * RebootInController — `reboot in <duration> [--reason <text>]`: schedule
 * a reboot this long from now, or move the one scheduled. The Prime
 * Minister's — the write refuses anyone else, and anything under a minute.
 */

import type { CommandContext } from '../../../../../api/command';
import { AppApi } from '../../../../../api/app';
import { RebootControllerBase, type RebootModel } from './RebootControllerBase';

export default class RebootInController extends RebootControllerBase {
  async execute(model: RebootModel, context: CommandContext): Promise<void> {
    const answer = await AppApi.scheduleReboot({ kind: 'in', seconds: model.duration ?? 0 }, model.reason);
    if (!answer.ok) return this.refuse(context, answer);
    this.say(context, answer.line);
  }
}
