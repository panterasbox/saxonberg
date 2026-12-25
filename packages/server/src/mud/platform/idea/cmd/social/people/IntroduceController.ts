/**
 * IntroduceController — the recognition instance-axis trigger.
 *
 * `introduce` (self) or `introduce <subject>` (third-party) emits a
 * public scene line and, in the same perception range, writes each
 * recipient's recognition record so they learn the introducee's name.
 * After "Tolla introduces herself as Tolla", everyone who perceived it
 * renders Tolla's record by name thereafter.
 *
 * **Modality-neutral.** Introduction is a social act, not an acoustic
 * one — afforded by `AcquaintanceMixin` (on every Character), not `VocalMixin`.
 * You can introduce yourself by speech, sign, or gesture; the scene
 * routes by perception, so the controller doesn't gate on speech.
 *
 * ⭐ **IO only**: yourself is `AcquaintanceMixin.introduceSelf`; a person you
 * know is `AcquaintanceMixin.introduceOther`, which writes each listener's `told`
 * record through the one `learnIdentityOf` sink. The controller binds,
 * calls one of the two, and renders a refusal. ⭐ People only (the
 * 2026-12-17 ruling): who someone IS is social; what a creature is is
 * knowledge, and that is `point`.
 *
 * Constraints honored:
 *  - **No content hook in the messaging substrate.** The body owns the
 *    write — it iterates the scene's own recipient set and calls the
 *    single `learnIdentityOf` sink. The substrate stays a dumb channel.
 *  - **Whole-audience write** (everyone who perceives it learns →
 *    "knowing is knowing"). The `--to` audience is addressing flavor,
 *    not a privacy scope (v1 decision).
 *  - **Third-party requires recognition.** You can only introduce someone
 *    whose name you already know (the actor's own recognition record).
 *    Same gate the viewer-relative targeting layer enforces; here direct.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MixinApi } from '../../../../../api/mixin';
import type { MqlOneResult } from '../../../../../api/mql';
import { Refusal } from '../../../../../lib/errors';

interface IntroduceModel extends CommandModel {
  /** Positional: who to introduce. Omit ⇒ self. */
  subject?: MqlOneResult;
  /** `--to <target>`: the addressed audience (room still hears). */
  audience?: MqlOneResult;
}

export default class IntroduceController extends CommandController<IntroduceModel> {
  async execute(
    model: IntroduceModel,
    context: CommandContext,
  ): Promise<void> {
    const actor = context.commandGiver;
    if (!MixinApi.isAcquaintance(actor)) return;
    const subject = model.subject?.stuff ?? null;
    if (subject === null || subject.stuffId === actor.stuffId) {
      if (!actor.introduceSelf()) return this.refuse(context, new Refusal('introduce-no-name', {}));
    } else {
      const answer = actor.introduceOther(subject);
      if (!answer.ok) return this.refuse(context, answer);
    }

    // First-introduce deed — category-first via `recordOnce`, so repeat
    // `introduce`s don't duplicate. (A future "met <specific NPC>" deed
    // would instead be event-singular off recognition's first-encounter —
    // no key. Not built here.)
    if (!MixinApi.isPersona(actor)) return;
    await actor.recordChronicleOnce('first-introduce', {
      kind: 'deed',
      template: 'Made your first introduction.',
      tags: ['social', 'introduce'],
    });
  }
}
