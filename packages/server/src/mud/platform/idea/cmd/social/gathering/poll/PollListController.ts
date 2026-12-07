/**
 * PollListController — bare `poll` lists the open polls; `poll <#>` reads
 * one, open or closed (the court build; G6). Open to anyone.
 *
 * Input and output only: one `VoteApi` read — `list` with no number, `one`
 * with — worded by its rows. Which tallies are hidden is the poll's.
 */

import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { VoteApi } from '../../../../../../api/vote';
import { Refusal } from '../../../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../../../lib/command/CommandController';

interface PollListModel extends CommandModel {
  poll?: string;
}

export default class PollListController extends CommandController<PollListModel> {
  async execute(model: PollListModel, context: CommandContext): Promise<void> {
    if (model.poll !== undefined) return this.one(model.poll, context);
    const rows = await VoteApi.list();
    if (rows.length === 0) return this.sayRows(context, [{ reason: 'poll-none-open', facts: {} }]);
    const lines: ReasonLine[] = [{ reason: 'poll-list', facts: {} }];
    for (const r of rows) {
      lines.push({
        reason: 'poll-list-line',
        facts: { poll: r.poll, question: r.question, ...(r.tally !== null ? { tally: r.tally } : {}) },
      });
    }
    return this.sayRows(context, lines);
  }

  /** `poll <#>` — one poll. */
  private async one(which: string, context: CommandContext): Promise<void> {
    const row = await VoteApi.one(which);
    if (row instanceof Refusal) return this.refuse(context, row);
    return this.sayRows(context, [
      {
        reason: 'poll-one',
        facts: {
          poll: row.poll,
          question: row.question,
          state: row.state,
          ...(row.tally !== null ? { tally: row.tally } : {}),
          ...(row.numbered !== null ? { numbered: row.numbered } : {}),
        },
      },
    ]);
  }
}
