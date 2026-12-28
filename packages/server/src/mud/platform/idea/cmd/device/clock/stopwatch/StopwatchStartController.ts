/** StopwatchStartController — `stopwatch start`: from zero; one already running runs on. */

import type { CommandContext } from '../../../../../../api/command';
import type { TimekeeperModel } from '../TimekeeperControllerBase';
import { StopwatchControllerBase } from './StopwatchControllerBase';

export default class StopwatchStartController extends StopwatchControllerBase {
  async execute(model: TimekeeperModel, context: CommandContext): Promise<void> {
    const it = this.stopwatch(model, context);
    if (it === null) return;
    if (!it.isStopwatchRunning()) it.startStopwatch();
    return this.sayRows(context, [{ reason: 'stopwatch-started', facts: {} }]);
  }
}
