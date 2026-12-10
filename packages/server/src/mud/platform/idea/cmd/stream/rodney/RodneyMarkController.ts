/**
 * RodneyMarkController — `rodney mark [label…]`: mark a clippable moment
 * (broadcast D1–D3; over {@link RodneyControllerBase}). The body records
 * the window on both clocks; this line names the stream time, the
 * recording time when there is one, the window and the segment — and,
 * with no recording time, why: OBS not recording, or Rodney not
 * connected to OBS.
 */

import type { CommandContext } from '../../../../../api/command';
import type { MarkFacts } from '../../../../../lib/livestream/BroadcastRecord';
import { RodneyControllerBase, type StreamModel } from './RodneyControllerBase';

/** Why a mark has no recording time, by what the body knows of OBS. */
const NO_RECORDING: Readonly<Record<MarkFacts['obs'], string>> = {
  recording: '',
  'not-recording':
    " OBS isn't recording, so this mark has no recording time — the clip will have to come from the stream's own VOD.",
  'not-connected':
    " Rodney isn't connected to OBS, so this mark has no recording time — the clip will have to come from the stream's own VOD.",
};

export default class RodneyMarkController extends RodneyControllerBase {
  async execute(model: StreamModel, context: CommandContext): Promise<void> {
    const giver = this.recorder(context);
    if (!giver) return;
    const answer = await giver.markMoment('mark', model.label ?? null);
    if (!answer.ok) return this.refuse(context, answer);
    const f = answer.facts;
    if (!f) return;
    const head = f.label
      ? `Marked ${f.at} "${f.label}" — ${f.from} to ${f.to}`
      : `Marked ${f.at}${f.rec ? ` (recording ${f.rec})` : ''} — the window ${f.from} to ${f.to}`;
    const segment = f.topic ? `, in "${f.topic}"` : '';
    return this.tell(context, `${head}${segment}.${NO_RECORDING[f.obs]}`);
  }
}
