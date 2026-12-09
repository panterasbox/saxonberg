/**
 * RodneyLiveController — `rodney live` / `rodney back`: the desktop on
 * the air, from Starting Soon or back from Away (over {@link
 * RodneyControllerBase}). On the broadcast's first live the log records
 * chapter 1 (broadcast D1), and the line names it.
 */

import type { CommandContext } from '../../../../../api/command';
import { RodneyControllerBase, type StreamModel } from './RodneyControllerBase';

export default class RodneyLiveController extends RodneyControllerBase {
  execute(_model: StreamModel, context: CommandContext): void {
    const giver = this.recorder(context);
    if (!giver) return;
    const answer = giver.goLive();
    const line = answer.ok && answer.chapter ? `Live. ${this.chapterLine(answer.chapter)}` : 'live — the desktop is on air';
    return this.answer(context, answer, line);
  }
}
