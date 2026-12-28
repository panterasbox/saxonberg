/** StopwatchLapController — `stopwatch lap`: how long it had run, and it runs on; one that is stopped says so. */

import type { CommandContext } from '../../../../../../api/command';
import { GrammarApi } from '../../../../../../api/grammar';
import type { TimekeeperModel } from '../TimekeeperControllerBase';
import { StopwatchControllerBase } from './StopwatchControllerBase';

export default class StopwatchLapController extends StopwatchControllerBase {
  async execute(model: TimekeeperModel, context: CommandContext): Promise<void> {
    const it = this.stopwatch(model, context);
    if (it === null) return;
    const lapS = it.lapStopwatch();
    return this.sayRows(context, [
      lapS === null ? this.reading(it) : { reason: 'stopwatch-lap', facts: { span: GrammarApi.exactSpan(lapS) } },
    ]);
  }
}
