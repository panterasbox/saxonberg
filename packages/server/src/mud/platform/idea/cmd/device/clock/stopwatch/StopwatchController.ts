/** StopwatchController — bare `stopwatch`: how long it has run. */

import type { CommandContext } from '../../../../../../api/command';
import type { TimekeeperModel } from '../TimekeeperControllerBase';
import { StopwatchControllerBase } from './StopwatchControllerBase';

export default class StopwatchController extends StopwatchControllerBase {
  async execute(model: TimekeeperModel, context: CommandContext): Promise<void> {
    const it = this.stopwatch(model, context);
    if (it !== null) return this.sayRows(context, [this.reading(it)]);
  }
}
