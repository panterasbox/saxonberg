/** TimerControllerBase — how a timer that is running is told: what it is for, and how long is left. */

import { GrammarApi } from '../../../../../api/grammar';
import type { ReasonLine } from '../../../../../lib/command/CommandController';
import type { RunningTimer, TimerEntry } from '../../../../../lib/time/Timer';
import { TimekeeperControllerBase, type TimekeeperModel } from './TimekeeperControllerBase';

export interface TimerModel extends TimekeeperModel {
  /** How long, real seconds. */
  span?: number;
  /** What it is for. */
  label?: string;
}

export abstract class TimerControllerBase extends TimekeeperControllerBase<TimerModel> {
  /** One line a timer, or that there are none. */
  protected listed(running: readonly RunningTimer[]): ReasonLine[] {
    if (running.length === 0) return [{ reason: 'timers-none', facts: {} }];
    return running.map((t) => ({ reason: 'timer-left', facts: { ...this.labelled(t), span: GrammarApi.exactSpan(t.leftS) } }));
  }

  protected labelled(t: TimerEntry): { label?: string } {
    return t.label === '' ? {} : { label: t.label };
  }
}
