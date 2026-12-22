/**
 * CourtDocketController — bare `court` — the docket: every open case,
 * soonest hold end first (the court build). Open to anyone.
 *
 * Input and output only: one `CourtApi.docket` read, worded by its rows.
 * Who a row names and which cases lapsed first are the court's.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { CourtApi } from '../../../../api/court';
import { Refusal } from '../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../lib/command/CommandController';

interface DocketModel extends CommandModel {
  in?: string;
}

export default class CourtDocketController extends CommandController<DocketModel> {
  async execute(model: DocketModel, context: CommandContext): Promise<void> {
    const rows = await CourtApi.docket(model.in);
    if (rows instanceof Refusal) return this.refuse(context, rows);
    if (rows.length === 0) return this.sayRows(context, [{ reason: 'court-no-cases', facts: {} }]);
    const lines: ReasonLine[] = [{ reason: 'court-docket', facts: { count: rows.length } }];
    for (const r of rows) {
      lines.push({
        reason: 'court-docket-line',
        facts: {
          case: r.case,
          who: r.who,
          what: r.what,
          rule: r.rule,
          state: r.state,
          ...(r.proposed !== null ? { proposed: r.proposed } : {}),
          ...(r.ends !== null ? { ends: r.ends } : {}),
        },
      });
    }
    return this.sayRows(context, lines);
  }
}
