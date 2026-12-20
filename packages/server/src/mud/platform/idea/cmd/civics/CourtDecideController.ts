/**
 * CourtDecideController — `court decide <#> uphold | lift | vary <duration>`
 * — the jury pool's verdict (the court build).
 *
 * Input and output only: one `CourtApi.decide` with the words as typed —
 * who may decide (the jury pool), which verdicts exist and what each enters
 * are the court's — worded by its row.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { CourtApi } from '../../../../api/court';
import { Refusal } from '../../../../lib/errors';
import { CommandController } from '../../../../lib/command/CommandController';

interface DecideModel extends CommandModel {
  case?: string;
  verdict?: string;
  duration?: string;
  in?: string;
}

export default class CourtDecideController extends CommandController<DecideModel> {
  async execute(model: DecideModel, context: CommandContext): Promise<void> {
    const answer = await CourtApi.decide(model.case ?? '', model.verdict ?? '', model.duration, model.in);
    if (answer instanceof Refusal) return this.refuse(context, answer);
    return this.sayRows(context, [
      {
        reason: 'court-decided',
        facts: { case: answer.case, verdict: answer.verdict, ...(answer.advice !== null ? { advice: answer.advice } : {}) },
      },
    ]);
  }
}
