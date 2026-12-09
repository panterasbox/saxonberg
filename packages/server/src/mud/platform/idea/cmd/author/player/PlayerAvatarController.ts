/**
 * `player avatar <key>` / `player avatar --clear` — the image that stands
 * for this character out of the fiction (the front page's masthead first).
 * The act and its rule are `PersonaMixin.chooseAvatarImage`'s; this
 * controller only routes the words and says what happened.
 */
import type { CommandContext } from '../../../../../api/command';
import { Mml } from '../../../../../api/mml';
import type Avatar from '../../../../../lib/character/Avatar';
import { Refusal } from '../../../../../lib/errors';
import { PlayerControllerBase, type PlayerModel } from './PlayerControllerBase';

export default class PlayerAvatarController extends PlayerControllerBase {
  execute(model: PlayerModel, context: CommandContext): void {
    const avatar = context.commandGiver as Avatar;
    if (!model.clear && !model.key) {
      return this.refuse(context, new Refusal('avatar-needs-key', {}));
    }
    const answer = avatar.chooseAvatarImage(model.clear ? null : (model.key ?? null));
    if (!answer.ok) return this.refuse(context, answer);
    const key = answer.facts.key;
    PlayerControllerBase.send(
      context,
      key === null
        ? Mml.fromMarkup('\nYou have no avatar image now.\n')
        : Mml.compose`\nYour avatar image is ${key} now.\n`,
      'act.deed.change'
    );
  }
}
