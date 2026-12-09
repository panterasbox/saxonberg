/**
 * PlayerCompactController — `player compact` — make the character you are
 * playing your account's Compact character (front-page-sources D3b, over
 * {@link PlayerControllerBase}).
 *
 * No argument: the character is the one giving the command. Every rule —
 * which characters are yours, the lock while seated or with a vote open,
 * keeping every live body of the account in agreement — is the Compact's
 * (`CompactApi.designateCompactCharacter`); a refusal is worded by its
 * reason row. The answer carries `{ compactPlayerId }` like the character-
 * select answer does.
 */

import type { CommandContext } from '../../../../../api/command';
import { CompactApi } from '../../../../../api/compact';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import type Avatar from '../../../../../lib/character/Avatar';
import { Refusal } from '../../../../../lib/errors';
import { PlayerControllerBase, type PlayerModel } from './PlayerControllerBase';

export default class PlayerCompactController extends PlayerControllerBase {
  async execute(_model: PlayerModel, context: CommandContext): Promise<void> {
    // requiresAvatar validator guarantees this cast.
    const avatar = context.commandGiver as Avatar;
    const answer = await CompactApi.designateCompactCharacter(
      avatar,
      avatar.getPlayerId()
    );
    if (answer instanceof Refusal) return this.refuse(context, answer);
    MessageApi.scene(avatar)
      .topic('shell.result')
      .toSelf(
        Mml.compose`\n${answer.name} is your Compact character now: your account's Make and Fund are shown here, and its vote is cast here.\n`
      )
      .payload({ compactPlayerId: answer.playerId })
      .send();
  }
}
