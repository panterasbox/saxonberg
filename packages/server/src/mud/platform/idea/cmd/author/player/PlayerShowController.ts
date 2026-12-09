/**
 * PlayerShowController — `player show` — print your character's current
 * settings (over {@link PlayerControllerBase}): name, pronouns, and whether
 * this is your account's Compact character (front-page-sources D3b).
 */

import type { CommandContext } from '../../../../../api/command';
import { CompactApi } from '../../../../../api/compact';
import { Mml } from '../../../../../api/mml';
import type Avatar from '../../../../../lib/character/Avatar';
import { PlayerControllerBase, type PlayerModel } from './PlayerControllerBase';

export default class PlayerShowController extends PlayerControllerBase {
  async execute(_model: PlayerModel, context: CommandContext): Promise<void> {
    // requiresAvatar validator guarantees this cast.
    const avatar = context.commandGiver as Avatar;
    const compact = await CompactApi.compactCharacterOf(avatar);
    const lines = [
      '',
      'Player Character Settings:',
      '',
      `  Name:     ${avatar.getFullName()}`,
      `  Pronouns: ${avatar.getPronouns()}`,
    ];
    if (compact !== null) {
      lines.push(
        compact.playerId === avatar.getPlayerId()
          ? '  Compact:  this is your Compact character'
          : `  Compact:  no — ${compact.name} is your Compact character`,
        '',
        "  Your Compact character is the one your account takes part in the",
        "  Compact through: it shows your account's Make and Fund, casts its",
        '  vote, and alone may hold a Compact office. `player compact` makes',
        '  this character the one.',
      );
    }
    lines.push('');
    // Plain text, escaped: a stored character name is never markup.
    PlayerControllerBase.send(context, Mml.compose`${lines.join('\n')}`);
  }
}
