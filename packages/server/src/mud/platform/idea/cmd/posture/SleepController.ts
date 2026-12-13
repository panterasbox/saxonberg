/**
 * SleepController — `sleep [--for <duration>]`: fall asleep where you lie
 * or sit (sleep N12); with `--for`, a nap that ends itself (one-clock D3).
 *
 * ⭐ IO only (P5): the body decides (`Vitals.fallAsleep` — refused standing,
 * mounted, already asleep, or by a species that does not sleep; given a
 * length, the body's sleep layer begins a bout of it and wakes itself at the
 * end) and narrates; this controller passes the length on, refuses with the
 * answer, and says the nap's row.
 *
 * Validation surface (from `posture/sleep.yaml`): requiresConscious (no
 * requiresAnimate: an unpowered construct is told it does not sleep); `--for`
 * is a duration of at least a minute (a bad one is the `bad-duration` row).
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MixinApi } from '../../../../api/mixin';
import { GrammarApi } from '../../../../api/grammar';
import type { SleepAnswer } from '../../../../lib/vitals/Vitals';

interface SleepModel extends CommandModel {
  /** `--for`: the nap's length, game seconds. */
  for?: number;
}

export default class SleepController extends CommandController<SleepModel> {
  async execute(model: SleepModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const forS = model.for;
    // A giver with no body to sleep (no vitals) does not sleep.
    const answer: SleepAnswer = MixinApi.isVitals(giver)
      ? giver.fallAsleep(forS)
      : { ok: false, reason: 'does-not-sleep', facts: {} };
    if (!answer.ok) return this.refuse(context, answer);
    if (forS !== undefined) {
      await this.sayRows(context, [{ reason: 'nap-begins', facts: { span: GrammarApi.spanInWords(forS) } }]);
    }
  }
}
