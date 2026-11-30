/**
 * SleepController — `sleep`: fall asleep where you lie or sit (sleep N12).
 *
 * ⭐ IO only (P5): the body decides (`Vitals.fallAsleep` — refused standing,
 * mounted, already asleep, or by a species that does not sleep) and narrates;
 * this controller refuses with its answer.
 *
 * Validation surface (from `posture/sleep.yaml`): requiresConscious (no
 * requiresAnimate: an unpowered construct is told it does not sleep).
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MixinApi } from '../../../../api/mixin';
import type { SleepAnswer } from '../../../../lib/vitals/Vitals';

export default class SleepController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    // A giver with no body to sleep (no vitals) does not sleep.
    const answer: SleepAnswer = MixinApi.isVitals(giver)
      ? giver.fallAsleep()
      : { ok: false, reason: 'does-not-sleep', facts: {} };
    if (!answer.ok) return this.refuse(context, answer);
  }
}
