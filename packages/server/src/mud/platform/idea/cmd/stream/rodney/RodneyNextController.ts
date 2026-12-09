/**
 * RodneyNextController — `rodney next`: tick the current agenda item and
 * move to the next (over {@link RodneyControllerBase}); on air the log
 * records the chapter for the item moved to (broadcast D1), and the line
 * names it — or says the agenda is done when it ticked the last.
 */

import type { CommandContext } from '../../../../../api/command';
import { RodneyControllerBase, type StreamModel } from './RodneyControllerBase';

export default class RodneyNextController extends RodneyControllerBase {
  execute(_model: StreamModel, context: CommandContext): void {
    const giver = this.recorder(context);
    if (!giver) return;
    const answer = giver.advanceStreamAgenda();
    if (!answer.ok) return this.answer(context, answer, '');
    const ticked = answer.ticked === null ? '✓' : `✓ ${answer.ticked}.`;
    const after = answer.last
      ? ' That was the last item — the agenda is done.'
      : answer.chapter
        ? ` ${this.chapterLine(answer.chapter)}`
        : '';
    return this.answer(context, answer, `${ticked}${after}`);
  }
}
