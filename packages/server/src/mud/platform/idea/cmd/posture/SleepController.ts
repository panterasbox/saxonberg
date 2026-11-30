/**
 * SleepController — `sleep`: fall asleep where you lie or sit (sleep N12).
 *
 * ⭐ IO only (P5): the body decides (`Vitals.fallAsleep` — refused standing,
 * mounted, already asleep, or by a species that does not sleep) and narrates;
 * this controller refuses with its answer.
 *
 * Validation surface (from `posture/sleep.yaml`): requiresAnimate,
 * requiresConscious.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MixinApi } from '../../../../api/mixin';

export default class SleepController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isVitals(giver)) {
      throw new Error(`SleepController: the view's affordance is Vitals' — ${giver.stuffId} has none`);
    }
    const answer = giver.fallAsleep();
    if (!answer.ok) return this.refuse(context, answer);
  }
}
