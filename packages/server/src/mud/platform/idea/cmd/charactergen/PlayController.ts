/**
 * PlayController — the `play <playerId>` verb, available only to a
 * `Login` in the character-select phase. `--watch <program> --<carrier>`
 * arrives watching that program (stream arrival D4); `--compact` makes the
 * character the account's Compact character first (front-page-sources
 * D3b). Hands off to the chosen
 * character (validates ownership, transfers the Interactive, starts the
 * avatar's session, destructs Login). The selection logic lives on
 * `Login.playCharacter`; this is the thin command surface over it.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type Login from '../../Login';
import { Refusal } from '../../../../lib/errors';
import { CompactApi } from '../../../../api/compact';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';

interface PlayModel extends CommandModel {
  playerId?: string;
  compact?: boolean;
  watch?: string;
  twitch?: boolean;
  youtube?: boolean;
  kick?: boolean;
}

export default class PlayController extends CommandController<PlayModel> {
  async execute(model: PlayModel, context: CommandContext): Promise<void> {
    const login = context.commandGiver as unknown as Login;
    const playerId = (model.playerId ?? '').trim();
    if (!playerId) {
      context.note({
        kind: 'controller-rejected',
        reason: 'play-needs-id',
        detail: 'Usage: play <playerId>',
      });
      return;
    }
    // ⭐ A realm ban on the account or on this character (D8): refused at
    // the roster, with the notice — `conduct appeal` still works from here.
    const barred = await login.entryRefusal(playerId);
    if (barred) return this.refuse(context, barred);
    // `--watch <program> --<carrier>` (stream arrival D4): refused here,
    // before the hand-off, so the player stays at the roster.
    const watching = await login.readWatching(model);
    if (watching instanceof Refusal) return this.refuse(context, watching);
    // `--compact` (D3b): designated BEFORE the hand-off, so a refusal keeps
    // the player at the roster, told why. Already the Compact character is
    // the state asked for, not a refusal — the player enters.
    if (model.compact === true) {
      const answer = await CompactApi.designateCompactCharacter(login, playerId);
      if (answer instanceof Refusal) {
        if (answer.reason !== 'compact-unchanged') return this.refuse(context, answer);
      } else {
        MessageApi.scene(login)
          .topic('shell.result')
          .toSelf(
            Mml.compose`\n${answer.name} is your Compact character now: your account's Make and Fund are shown there, and its vote is cast there.\n`,
          )
          .payload({ compactPlayerId: answer.playerId })
          .send();
      }
    }
    const ok = await login.playCharacter(playerId, { watching });
    if (!ok) {
      context.note({
        kind: 'controller-rejected',
        reason: 'unknown-character',
        detail: playerId,
      });
    }
  }
}
