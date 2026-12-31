/**
 * ReplyController — send to the cohort of the last-inbound DM.
 *
 * Pronoun verb: no first-arg target. The cohort is the person's own
 * (`Comms.whoToAnswer` — comms lives on the person): the last one they were
 * sent, the newest that waited for them included. For a 1:1 inbound the
 * cohort is just the original speaker; for a multi-party inbound it's
 * everyone on the conversation.
 *
 * Default is reply-all. `--one` / `-o` narrows the reply to the
 * original sender and skips the rest of the cohort.
 *
 * Whether the message can leave now is the person's answer
 * (`sendOrHold`, aether-devices D8); this controller renders it.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
} from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { MixinApi } from '../../../../../api/mixin';
import { Mml } from '../../../../../api/mml';

interface ReplyModel extends CommandModel {
  message: string;
  one?: boolean;
}

export default class ReplyController extends CommandController<ReplyModel> {
  async execute(model: ReplyModel, context: CommandContext): Promise<void> {
    const speaker = context.commandGiver;
    // ⭐ Comms is the person's (aether-devices D2); the person decides
    // whether a message can leave now (D8). This controller renders.
    if (!MixinApi.isComms(speaker)) {
      return this.fail(context, 'You have no way to send a thought.', 'mixin-missing');
    }
    const comms = speaker;
    const refusal = comms.sendOrHold(context.commandText);
    if (refusal) return this.refuse(context, refusal);
    // ⭐ Whom it answers is the person's: whoever has since blocked them is
    // out of it (moderation-go-live D9), never named as a block, and nobody
    // left reads as nothing to reply to.
    const to = await comms.whoToAnswer(model.one === true);
    if (to.count === 0) {
      return this.fail(
        context,
        "You haven't received any DMs to reply to.",
        'no-inbound-cohort',
      );
    }
    await comms.message(to, model.message);
  }

  /** Resolve the operator's hosted comms update (commandSource, else the
   *  MQL `reachable` pool). */
  private fail(
    context: CommandContext,
    detail: string,
    reason: string,
  ): void {
    MessageApi.scene(context.commandGiver)
      .topic('speech.comms')
      .toSelf(Mml.fromMarkup(`\n${detail}\n`))
      .send();
    context.note({ kind: 'controller-rejected', reason, detail });
  }
}
