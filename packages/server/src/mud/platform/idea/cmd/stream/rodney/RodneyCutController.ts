/**
 * RodneyCutController — `rodney cut [label…]`: mark something to REMOVE
 * from the VOD, with the same window as a mark (broadcast D1; over {@link
 * RodneyControllerBase}).
 */

import type { CommandContext } from '../../../../../api/command';
import { RodneyControllerBase, type StreamModel } from './RodneyControllerBase';

export default class RodneyCutController extends RodneyControllerBase {
  async execute(model: StreamModel, context: CommandContext): Promise<void> {
    const giver = this.recorder(context);
    if (!giver) return;
    const answer = await giver.markMoment('cut', model.label ?? null);
    if (!answer.ok) return this.refuse(context, answer);
    const f = answer.facts;
    if (!f) return;
    const label = f.label ? ` "${f.label}"` : '';
    return this.tell(context, `Cut ${f.at}${label} — ${f.from} to ${f.to} comes out of the VOD.`);
  }
}
