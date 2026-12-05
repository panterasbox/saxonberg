/**
 * CourtDocketController — bare `court` — the docket: every open case,
 * soonest hold end first (the court build). Open to anyone.
 *
 * Input and output only: one `CourtApi.docket` read, worded by its rows.
 * Who a row names and which cases lapsed first are the court's.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { CourtApi } from '../../../../api/court';
import { CommandController, type ReasonLine } from '../../../../lib/command/CommandController';

export default class CourtDocketController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const rows = await CourtApi.docket();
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
