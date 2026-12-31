/**
 * DmController — direct messages, single- or multi-target, to people in the
 * world and to contacts who are signed out (the inbox build).
 *
 * Delegates to the person's `CommsMixin.tell` for both shapes — it
 * accepts a single `Stuff` or a readonly array and dispatches frames
 * accordingly. Several people here also share an ad-hoc Channel, so
 * subsequent `chat <handle> ...` posts route to the same cohort.
 *
 * The handle-case (`dm <ad-hoc-handle> ...` to post to a known ad-hoc
 * channel) is NOT shipped — users post to ad-hoc channels via
 * `chat <handle> ...`.
 *
 * ⭐ Comms is the person's (aether-devices D2): cohort state lives on
 * the person and is stamped by `tell`. Whether the message can leave now
 * — a tuner borne, Messages installed on it — is the person's answer
 * (`sendOrHold`, D8); this controller asks and renders.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { MixinApi } from '../../../../../api/mixin';
import type { MqlManyResult } from '../../../../../api/mql';
import { Mml } from '../../../../../api/mml';
import { Refusal } from '../../../../../lib/errors';

const DM_MAX_RECIPIENTS = 10;

interface DmModel extends CommandModel {
  /** From `dm.yaml` (type: objects + cardinality 1..10). */
  target: MqlManyResult;
  message?: string;
}

export default class DmController extends CommandController<DmModel> {
  async execute(model: DmModel, context: CommandContext): Promise<void> {
    const speaker = context.commandGiver;
    // ⭐ Comms is the person's (aether-devices D2); the person decides
    // whether a message can leave now (D8). This controller renders.
    if (!MixinApi.isComms(speaker)) {
      context.note({ kind: 'mixin-missing', mixin: 'CommsMixin' });
      return;
    }
    const comms = speaker;
    // ⭐ Who the words mean: whom the binder found, and a contact who is
    // signed out (the person decides). The view asks for no least number, so
    // nobody at all is refused here, by the binder's own policy, in its words.
    // Asked before anything else, as the binder is.
    const to = await comms.addressees(model.target.stuff, model.target.raw ?? '');
    if (to.count === 0) {
      const spec = context.command.args.find((a) => a.name === 'target');
      await CommandApi.applyCardinalityPolicy(
        { ...spec, type: 'objects', cardinality: { ...spec?.cardinality, min: 1 } },
        [],
        'target',
        context,
        model.target.raw ? { raw: model.target.raw } : {},
      );
      return;
    }
    // ⭐ The message may arrive on the `fields` side-channel (Chat mode's
    // composer, forums W8), so the view no longer requires it in the text.
    if (!(model.message ?? '').trim()) return this.refuse(context, new Refusal('message-required', {}));
    const refusal = comms.sendOrHold(context.commandText);
    if (refusal) return this.refuse(context, refusal);

    if (to.count > DM_MAX_RECIPIENTS) {
      MessageApi.scene(speaker)
        .topic('speech.comms')
        .toSelf(
          Mml.fromMarkup(
            `\nToo many recipients (${to.count}; max ${DM_MAX_RECIPIENTS}). ` +
            `Use a chat channel for groups this size — try \`subject make <name>\`, then \`chat on <name>\`.\n`,
          ),
        )
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'recipient-cap-exceeded',
        detail: `${to.count} > ${DM_MAX_RECIPIENTS}`,
      });
      return;
    }

    await comms.message(to, model.message!);
  }
}
