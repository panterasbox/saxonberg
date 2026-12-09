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

import { CommandController } from '../../../../../lib/command/CommandController';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { ModerationApi, type ActAnswer, type ActRequest } from '../../../../../api/moderation';
import { Refusal } from '../../../../../lib/errors';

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

  /**
   * The record's answer, in the seat's own words — or its refusal, passed
   * on — and, when it asked the court, the case (its row's line). A change
   * to an entry (`--entry <#>`) answers this way for every act.
   */
  protected async reportAct(context: CommandContext, answer: ActAnswer, head: string): Promise<void> {
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const lines = [`${head}. Entry ${answer.entry}: ${answer.publicLine}.`];
    if (answer.clamped) {
      lines.push('Cut to the two-week backstop: a longer sentence needs a jury.');
    }
    if (answer.class === 'sentence') lines.push('Recorded as a sentence.');
    if (answer.twitch) lines.push(this.twitchLine(answer.twitch));
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${lines.join('\n')}\n`))
      .send();
    if (answer.case) await this.sayCase(context, answer.case);
  }

  /** What Twitch said, in the seat's words. */
  protected twitchLine(twitch: { called: boolean; ok: boolean }): string {
    return twitch.ok
      ? 'Also on Twitch: entered in Twitch chat, under your own Twitch name.'
      : 'Also on Twitch: Twitch refused it — the act stands in the game only.';
  }
}
