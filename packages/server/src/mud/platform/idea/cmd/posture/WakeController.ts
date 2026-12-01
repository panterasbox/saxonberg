/**
 * WakeController — `wake [target]`: wake yourself, or shake a sleeper
 * awake (sleep N12).
 *
 * ⭐ IO only (P5): the body decides (`Vitals.wake` — refused when the target
 * is not asleep, or the shaker is not awake) and narrates; this controller
 * picks self or the named target and refuses with the answer.
 *
 * Validation surface (from `posture/wake.yaml`): requiresAnimate; the
 * optional `target` requires VitalsMixin. ⚠ The target has no default —
 * bare `wake` reaches here with none, and means yourself.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import { MixinApi } from '../../../../api/mixin';

interface WakeModel extends CommandModel {
  target?: MqlOneResult;
}

export default class WakeController extends CommandController<WakeModel> {
  async execute(model: WakeModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const target = model.target?.stuff ?? null;
    if (target === null || target === giver) {
      if (!MixinApi.isVitals(giver)) {
        throw new Error(`WakeController: the view's affordance is Vitals' — ${giver.stuffId} has none`);
      }
      const answer = giver.wake('self');
      if (!answer.ok) return this.refuse(context, answer);
      return;
    }
    if (!MixinApi.isVitals(target)) {
      throw new Error(`WakeController: requires: VitalsMixin should have caught ${target.stuffId}`);
    }
    const answer = target.wake('shaken', giver);
    if (!answer.ok) return this.refuse(context, answer);
  }
}
