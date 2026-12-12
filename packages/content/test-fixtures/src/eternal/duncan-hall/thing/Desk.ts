/**
 * Desk — a dorm's work surface. A university-owned in-room fixture
 * (invariant, respawned from template), seeded into each `DormRoom` via its `props:` data (the spine's
 * seed-once). A work surface; no `Named`.
 *
 *   Placing → Detailed → Thing
 */

import Fitting from '@saxonberg/server/mud/platform/thing/Fitting';
import type { CommandContributions } from '@saxonberg/server/mud/api/command';
import type { FieldMeta } from '@saxonberg/server/mud/lib/mixin';

// ⭐ A `Fitting` (thing-rows W7): a work surface that is part of the room —
// fixed in place, as every fitting is. Same composition as before
// (`PlacingMixin(Good)`), so a live dorm record restores unchanged (D4).
export default class Desk extends Fitting {
  static fieldMeta: FieldMeta = {};

  /**
   * The desk carries the room's personalization surface: while you're in
   * your dorm (with your desk), `remodel` lights up. The commit
   * is lease-gated in the controller; a fixture is the affordance carrier
   * (a container doesn't afford its own verbs to occupants — a co-located
   * sibling does), the Menu-in-the-room precedent.
   */
  static commandContributions: CommandContributions = {
    self: [],
    peers: ['world/terminus/eternal/duncan-hall/cmd/remodel.yaml'],
    environment: [],
  };
}
