/**
 * ClockApp — the Clock, on a person's line: a timer, a stopwatch and an alarm.
 *
 * What is set is kept by the app, on the person's record, while it is
 * installed. Each entry keeps its own moment, so nothing is lost over a
 * restart or a night away: a moment that went by meanwhile is told when the
 * person can next be told anything, once.
 *
 * ⭐ It tells nobody itself. The person's line does (`HasLine.alert`), by
 * whatever they carry; while nothing can, the app goes on owing it and tries
 * again when they may be reachable (`onReached`).
 */

import App from './App';
import type { CommandContributions } from '../../api/command';
import { RemindingMixin, type AnyReminder } from '../../lib/time/Reminding';
import { StopwatchMixin } from '../../lib/time/Stopwatch';
import type { LineNotice } from '../../lib/augmentation/LineCarrier';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import type { Stuff } from '../../lib/stuff/Stuff';

const ClockAppBase = StopwatchMixin(RemindingMixin(App));

export default class ClockApp extends ClockAppBase {
  static commandContributions: CommandContributions = {
    self: [
      'platform/cmd/device/clock/timer.yaml',
      'platform/cmd/device/clock/stopwatch.yaml',
      'platform/cmd/device/clock/alarm.yaml',
    ],
    peers: [],
    environment: [],
  };

  /** The person whose line it is on, and nobody else. */
  override mayBeSetBy(actor: Stuff): boolean {
    const person = this.getHost();
    return person?.stuffId === actor.stuffId && person.hostsApp(this);
  }

  /** An alarm says its hour, and what it is for; a timer what it is for, or how long it was. */
  @CallSecurity(SecurityPolicies.AnyOf(SecurityPolicies.SelfOnly, SecurityPolicies.NobodyActing))
  override goOff(due: AnyReminder): boolean {
    const about =
      due.kind === 'hour'
        ? [due.at.format(), due.label].filter((w) => w !== '').join(', ')
        : due.label || GrammarApi.exactSpan(due.spanS);
    const notice: LineNotice = { kind: due.kind === 'hour' ? 'alarm' : 'timer', about };
    const person = this.getHost();
    return person !== null && MixinApi.isHasLine(person) && person.alert(notice);
  }

  override onRestored(): void {
    super.onRestored();
    this.settleReminders();
  }

  override async onReached(): Promise<void> {
    this.settleReminders();
    await super.onReached();
  }
}
