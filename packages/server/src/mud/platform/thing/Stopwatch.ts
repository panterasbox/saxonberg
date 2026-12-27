/**
 * Stopwatch — a mechanical one: a button that starts a hand, stops it and
 * marks a lap. It knows how long, and never what time it is.
 */

import type { CommandContributions } from '../../api/command';
import Good from '../../lib/stuff/Good';
import { StopwatchMixin } from '../../lib/time/Stopwatch';

export default class Stopwatch extends StopwatchMixin(Good) {
  static commandContributions: CommandContributions = {
    self: [],
    inventory: ['platform/cmd/device/clock/stopwatch.yaml'],
    environment: ['platform/cmd/device/clock/stopwatch.yaml'],
    peers: [],
  };
}
