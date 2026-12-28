/** StopwatchStopController — `stopwatch stop`: and what it stands at. */

import type { CommandContext } from '../../../../../../api/command';
import type { TimekeeperModel } from '../TimekeeperControllerBase';
import { StopwatchControllerBase } from './StopwatchControllerBase';

export default class StopwatchStopController extends StopwatchControllerBase {
  async execute(model: TimekeeperModel, context: CommandContext): Promise<void> {
    const it = this.stopwatch(model, context);
    if (it === null) return;
    it.stopStopwatch();
    return this.sayRows(context, [this.reading(it)]);
  }
}
