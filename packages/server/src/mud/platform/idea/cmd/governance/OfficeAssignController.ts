/**
 * OfficeAssignController — `office assign <player> <office>` — seat a
 * character in an executive office (over {@link OfficeControllerBase}).
 * Who may is the Compact's decision; a refusal is passed on.
 */

import type { CommandContext } from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import { Mml } from '../../../../api/mml';
import { CompactApi } from '../../../../api/compact';
import { PlayerApi } from '../../../../api/player';
import { OfficeControllerBase, type OfficeModel } from './OfficeControllerBase';

export default class OfficeAssignController extends OfficeControllerBase {
  async execute(model: OfficeModel, context: CommandContext): Promise<void> {
    const resolved =
      model.target && typeof model.target === 'object'
        ? (model.target as MqlOneResult)
        : null;
    const target = resolved?.stuff ?? null;
    if (!target) {
      return this.fail(context, 'No such player.', 'no-target');
    }
    if (!PlayerApi.isAvatarStuff(target)) {
      return this.fail(context, 'Targets must be players.', 'avatar-required');
    }
    const playerId = target.getPlayerId();
    if (!playerId) {
      return this.fail(
        context,
        'That player has no durable identity to seat.',
        'no-player-id',
      );
    }
    const office = await this.officeNamed(context, model.office ?? '', model.in);
    if (!office) return;

    const result = await CompactApi.assignOffice(playerId, office.getPath());
    // Refused by the Compact — an elected seat, not the appointer, two
    // hands, not its account's Compact character — and worded by the row.
    if (!result.ok) return this.refuse(context, result);
    if (!result.changed) {
      return this.fail(
        context,
        `${target.getPresentation()} already holds ${office.getDisplayName()}.`,
        'no-change',
      );
    }

    // Only an appointed seat gets here: the Compact refuses an elected one,
    // and names the office the seat was filled through — another body's
    // office, the body (paths D10).
    if (result.body !== undefined) {
      return this.send(
        context,
        Mml.compose`\n${target.getPresentation()} is now the ${office.getDisplayName()} of the ${result.body}.\n`,
      );
    }
    this.send(
      context,
      Mml.compose`\n${target.getPresentation()} is now the ${office.getDisplayName()}, appointed by the ${result.appointer ?? ''}.\n`,
    );
  }
}
