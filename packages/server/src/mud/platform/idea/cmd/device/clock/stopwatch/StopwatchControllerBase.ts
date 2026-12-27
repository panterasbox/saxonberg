/** StopwatchControllerBase — the one a `stopwatch` line is about, and how it reads. */

import type { CommandContext } from '../../../../../../api/command';
import { GrammarApi } from '../../../../../../api/grammar';
import { MixinApi } from '../../../../../../api/mixin';
import type { ReasonLine } from '../../../../../../lib/command/CommandController';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type { Stopwatch } from '../../../../../../lib/time/Stopwatch';
import { TimekeeperControllerBase, type TimekeeperModel } from '../TimekeeperControllerBase';

export abstract class StopwatchControllerBase extends TimekeeperControllerBase<TimekeeperModel> {
  /** The one that is running, else the most exact; refuses and answers `null` with none. */
  protected stopwatch(model: TimekeeperModel, context: CommandContext): (Stuff & Stopwatch) | null {
    const found = this.timekeepers(model, context, (it) => MixinApi.isStopwatch(it));
    const it = found.find((s) => s.isStopwatchRunning()) ?? found[0];
    if (it === undefined) this.nothingToKeepTimeWith(context);
    return it ?? null;
  }

  protected reading(it: Stopwatch): ReasonLine {
    if (it.isStopwatchAtZero()) return { reason: 'stopwatch-zero', facts: {} };
    const facts = { span: GrammarApi.exactSpan(it.stopwatchSeconds()) };
    return { reason: it.isStopwatchRunning() ? 'stopwatch-reads' : 'stopwatch-stopped', facts };
  }
}
