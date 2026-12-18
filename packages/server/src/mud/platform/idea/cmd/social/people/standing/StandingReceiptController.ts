/**
 * StandingReceiptController — `standing receipt <#line>`: one line opened —
 * its parts, the acts behind them as counts, and its arithmetic (decay,
 * caps, debt, reversals, the meter) — printed, and as the `receipt` card,
 * which also names the commits its git credit was read at. Who may open
 * which line is the standing logic's (a Make award line is public; any
 * other only its holder's); this prints {@link StandingApi.receipt}'s
 * answer, or its refusal.
 */

import type { CommandContext } from '../../../../../../api/command';
import { CardApi } from '../../../../../../api/card';
import { StandingApi } from '../../../../../../api/standing';
import { Refusal } from '../../../../../../lib/errors';
import { StandingActControllerBase, type StandingActModel } from './StandingActControllerBase';

export default class StandingReceiptController extends StandingActControllerBase {
  async execute(model: StandingActModel, context: CommandContext): Promise<void> {
    const answer = await StandingApi.receipt(model.line ?? '');
    if (!answer.ok) return this.refuse(context, new Refusal(answer.reason, answer.facts));
    const { receipt } = answer;
    const lines = [receipt.heading, ...receipt.lines];
    // ⭐ One computation, two renderings: the card carries the frame the prose is.
    const opened = CardApi.open(context, 'receipt', { payload: { kind: 'receipt', receipt }, prose: this.bodyOf(lines) });
    this.sendLines(context, lines, opened);
  }
}
