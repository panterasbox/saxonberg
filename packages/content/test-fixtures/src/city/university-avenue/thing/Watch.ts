/**
 * Watch — University Avenue's pocket watch: the kernel's `Watch` (the
 * hunter lid over a drifting, windable movement) carrying this locality's
 * two verbs, `wind` and `adjust`.
 *
 * ⭐ The mechanism is the kernel's (`platform/thing/Watch`) and the
 * vocabulary is the locality's, so the verbs are named HERE — the
 * `Whistle`/`CrossingLog` shape beside it — and a kernel class names no
 * pack's views. Gus's watch and the general store's both name this class.
 * The controllers' own `MechanicalMovementMixin` check stays the capability
 * gate, so `wind clock` declines intelligibly while you carry a watch.
 */

import WatchBase from '@saxonberg/server/mud/platform/thing/Watch';
import type { CommandContributions } from '@saxonberg/server/mud/api/command';

/**
 * The two verbs, named once. `inventory` because a watch is a thing you
 * carry and wind in your hand; `environment` because one lying on a table
 * is still windable. Not `peers` — a pocket watch is not something you
 * stand beside.
 */
const TIMEPIECE = [
  'world/terminus/city/university-avenue/cmd/wind.yaml',
  'world/terminus/city/university-avenue/cmd/adjust.yaml',
];

export default class Watch extends WatchBase {
  /** ⭐ The instrument affords the verb — a static on the class. */
  static commandContributions: CommandContributions = {
    self: [],
    inventory: TIMEPIECE,
    environment: TIMEPIECE,
    peers: [],
  };
}
