/**
 * ConductLogController — `conduct log` and `conduct mine` — the record
 * read the public's way (every act, naming the seat and never the person)
 * or your own way (the acts on your account), newest first
 * (moderation-go-live W5). Open to anyone.
 *
 * Input and output only: one `ModerationApi.history` read, laid out. The
 * subcommand chooses the view; the projection — what a row may carry — is
 * the record's. Under the public log, each seat's reversal rate (court
 * D12), worded by its row: the court's read, which carries no person.
 */

import { CommandController, type ReasonLine } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { Mml } from '../../../../api/mml';
import { ModerationApi } from '../../../../api/moderation';
import { CourtApi, type SeatRate } from '../../../../api/court';

interface LogModel extends CommandModel {
  before?: number;
}

export default class ConductLogController extends CommandController<LogModel> {
  /** Which read this subcommand is. */
  protected view(): 'public' | 'mine' {
    return 'public';
  }

  /** The seats' reversal rates shown under this read: the public log's (court D12). */
  protected rates(): Promise<SeatRate[]> {
    return CourtApi.reversalRates();
  }

  async execute(model: LogModel, context: CommandContext): Promise<void> {
    const view = this.view();
    // `--before <#>`: the entries older than one already shown.
    const rows = await ModerationApi.history(view, 0, model.before);
    const lines: string[] = [];
    if (rows.length === 0) {
      lines.push(view === 'mine' ? 'Nothing in the record is about you.' : 'The moderation log is empty.');
    } else {
      lines.push(
        view === 'mine'
          ? 'The acts on your account, newest first — `court contest --entry <#> <your statement>` to contest a hold; `--before <#>` for older:'
          : 'The moderation log, newest first — `--before <#>` for older:',
      );
      for (const r of rows) {
        // The day as the log's sentence form says it (`5 Dec`, UTC — privacy-holes requirements' transcript).
        const day = new Date(r.at);
        const month = day.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
        lines.push(`#${r.entry} · ${day.getUTCDate()} ${month} · ${r.line}`);
      }
    }
    const rates: ReasonLine[] = (await this.rates()).map((r) => ({
      reason: 'court-seat-rate',
      facts: { seat: r.seat, taken: r.taken, reversed: r.reversed },
    }));
    return this.sayRows(context, rates, Mml.text(`\n${lines.join('\n')}`));
  }
}
