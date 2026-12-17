/**
 * PointController — `point <creature>`: tell the people around you what
 * a creature is (species W6, D15; the 2026-12-17 ruling).
 *
 * Introducing a person (who someone IS) is social and is `introduce`;
 * telling what a creature is, is knowledge — two verbs, one belief sink
 * (`learnIdentityOf(… { learned: 'told' })`) underneath.
 *
 * ⭐ **IO only**: `AcquaintanceMixin.pointOut` says what this body believes the
 * creature is and writes each person's `told` record; the controller
 * binds, calls it, and renders a refusal. The `--to` audience is
 * addressing flavor, as `introduce`'s is — everyone nearby still hears.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MixinApi } from '../../../../api/mixin';
import type { MqlOneResult } from '../../../../api/mql';

interface PointModel extends CommandModel {
  /** Positional: the creature to point out. */
  subject: MqlOneResult;
  /** `--to <person>`: the addressed audience (the room still hears). */
  audience?: MqlOneResult;
}

export default class PointController extends CommandController<PointModel> {
  execute(model: PointModel, context: CommandContext): void {
    const actor = context.commandGiver;
    const subject = model.subject.stuff;
    if (!MixinApi.isAcquaintance(actor) || subject === null) return;
    const answer = actor.pointOut(subject);
    if (!answer.ok) return this.refuse(context, answer);
  }
}
