/**
 * TeleportBareController — bare `teleport` (first-hour W3): the act with no
 * stop named. `teleport` is only the act of going; it reads no board. A
 * travel node standing here may say how its own board is read
 * (`TravelNode.boardHint`) — the kernel names no network.
 */

import type { CommandContext } from '../../../../api/command';
import { TeleportControllerBase, type TeleportModel } from './TeleportControllerBase';

export default class TeleportBareController extends TeleportControllerBase {
  async execute(_model: TeleportModel, context: CommandContext): Promise<void> {
    const hint = this.nodeHere(context)?.boardHint() ?? null;
    return this.refuse(context, { ok: false, reason: 'teleport-where', facts: { hint: hint ?? '' } });
  }
}
