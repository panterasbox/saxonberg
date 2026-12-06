/**
 * PrivacyController — `privacy` · `privacy <kind> <value>` (privacy-holes
 * W5, N10): what others can see about you, and setting who may.
 *
 * Input and output only (P5). Bare `privacy` (or a kind with no value)
 * asks the person's `privacyChoices()` and words the list; with a value it
 * passes the choice to `choosePrivacy`, which decides — the guest, a value
 * that is none of the kind's words, a list that does not exist — and writes
 * through `setSetting`, so `settings set privacy.history public` is the
 * same write. Every line is a `privacy-*` row; this controller only picks
 * which.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MixinApi } from '../../../../api/mixin';
import type { PrivacyChoiceKind } from '../../../../lib/social/Privacy';

interface PrivacyModel extends CommandModel {
  kind?: PrivacyChoiceKind;
  value?: string;
}

export default class PrivacyController extends CommandController<PrivacyModel> {
  async execute(model: PrivacyModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isPrivacy(giver)) {
      throw new Error('PrivacyController: `privacy` is afforded only by PrivacyMixin');
    }
    if (model.kind === undefined || model.value === undefined) {
      const listed = giver.privacyChoices();
      if (!listed.ok) return this.refuse(context, listed);
      return this.sayRows(context, [{ reason: 'privacy-list', facts: { ...listed.facts } }]);
    }
    const answer = giver.choosePrivacy(model.kind, model.value);
    if (!answer.ok) return this.refuse(context, answer);
    const { kind, audience, list } = answer.facts;
    return this.sayRows(context, [
      { reason: `privacy-set-${audience}`, facts: list !== undefined ? { kind, list } : { kind } },
    ]);
  }
}
