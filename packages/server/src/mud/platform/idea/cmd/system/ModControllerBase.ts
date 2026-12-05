/**
 * ModControllerBase — what the `mod` acts that may also land on Twitch
 * share (`mod mute`, `mod ban`; moderation-go-live D10, D25): asking the
 * seat whether to enter the act on Twitch too when the record offers it,
 * and saying what Twitch answered.
 *
 * Input and output only: whether *also on Twitch* stands is
 * `ModerationApi.twitchOffer`'s answer; this only asks it and words it.
 * And the line a mute or ban that asked the court (`--propose`) adds: the
 * case, worded by its row (court D4).
 */

import { CommandController } from '../../../../lib/command/CommandController';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { ModerationApi, type ActRequest } from '../../../../api/moderation';

export abstract class ModControllerBase<M extends CommandModel> extends CommandController<M> {
  /**
   * Ask the seat whether to enter the act on Twitch too, when it is offered
   * (D10). No screen to ask on — a script — is a no.
   */
  protected async alsoOnTwitch(request: ActRequest, context: CommandContext): Promise<boolean> {
    const offer = await ModerationApi.twitchOffer(request);
    if (offer === null || !context.interactive) return false;
    return context.interactive
      .promptConfirm(`Also on Twitch — ${offer.as === 'ban' ? 'ban them from' : 'time them out in'} #${offer.channel}?`, 'no')
      .catch(() => false);
  }

  /**
   * ⭐ The act asked the court (`--propose`, court D4): the seat's second
   * line — *Asked the court for 30 days: case 7.* — by its row.
   */
  protected async sayCase(context: CommandContext, filed: { number: number; proposed: string }): Promise<void> {
    const worded = await CommandApi.wordReason('court-filed', { proposed: filed.proposed, case: filed.number });
    if (worded === null) throw new Error("mod: the row 'court-filed' did not word");
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(worded.line).send();
  }

  /** What Twitch said, in the seat's words. */
  protected twitchLine(twitch: { called: boolean; ok: boolean }): string {
    return twitch.ok
      ? 'Also on Twitch: entered in Twitch chat, under your own Twitch name.'
      : 'Also on Twitch: Twitch refused it — the act stands in the game only.';
  }
}
