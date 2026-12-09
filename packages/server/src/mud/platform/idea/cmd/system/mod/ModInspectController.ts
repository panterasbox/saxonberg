/**
 * ModInspectController — `mod inspect <name> "<cause>"` — open one member's
 * home to the acting seat's organization, with a stated cause, for a time;
 * or `mod inspect --entry <#> --lift` to close it early (privacy-holes D12).
 *
 * Input and output only: it binds who (or `--report <#>`), the cause, the
 * length and the rule and hands them to `ModerationApi.act`; with `--entry`
 * it hands the change to `ModerationApi.amend`. Who may inspect, where the
 * act holds (the member's home), whether a cause was given, the length and
 * the backstop are the record's to decide; a refusal is passed on unread
 * and its row words it. The answer is worded by rows: the opened line, then
 * whether the member was told now or will be at their next sign-in.
 */

import { ModControllerBase } from './ModControllerBase';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { ModerationApi, type AmendChange } from '../../../../../api/moderation';
import { Refusal } from '../../../../../lib/errors';

interface InspectModel extends CommandModel {
  who?: string;
  cause?: string;
  report?: string;
  entry?: string;
  duration?: string;
  rule?: string;
  lift?: boolean;
}

export default class ModInspectController extends ModControllerBase<InspectModel> {
  async execute(model: InspectModel, context: CommandContext): Promise<void> {
    if (model.entry !== undefined) {
      const change: AmendChange = {
        ...(model.lift === true ? { lift: true as const } : {}),
        ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
        ...(model.duration !== undefined ? { span: model.duration } : {}),
      };
      // A change to an entry answers as `mod mute --entry` does — every act's one shape.
      return this.reportAct(context, await ModerationApi.amend(Number(model.entry), change), `Entry ${model.entry} is changed`);
    }
    const answer = await ModerationApi.act({
      act: 'inspect',
      ...(model.who !== undefined ? { who: model.who } : {}),
      ...(model.report !== undefined ? { report: Number(model.report) } : {}),
      ...(model.duration !== undefined ? { duration: model.duration } : {}),
      ...(model.rule !== undefined ? { rule: Number(model.rule) } : {}),
      ...(model.cause !== undefined ? { note: model.cause } : {}),
    });
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const name = answer.name ?? 'someone';
    return this.sayRows(context, [
      {
        reason: 'moderation-inspect-opened',
        facts: { name, seat: answer.seat, span: answer.length, cause: model.cause?.trim() ?? '', entry: answer.entry },
      },
      { reason: answer.told ? 'moderation-told' : 'moderation-told-at-sign-in', facts: { name } },
    ]);
  }
}
