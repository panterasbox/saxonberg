/**
 * Lounge — the lounge room. The ONE room template every live lounge
 * instance is a clone of. "Host" and "satellite" are runtime *roles* the
 * LoungeWarren assigns; there is no separate class for either. Every live
 * lounge room — the commons and every satellite — is a clone of this.
 *
 * ⭐⭐ **A grid cell, because every location plots on some coordinate
 * system.** This was authored as a deliberately non-coordinate,
 * zone-less social pocket — but the Warren's star topology was spatial
 * all along (`attachmentFor` reserves a compass direction off the host),
 * so the rooms had positions and simply never stamped them. A satellite
 * budded at runtime is now placed in `/world/lounge`'s grid at the
 * host's cell plus that direction's offset, which is exactly the
 * warren-manages-them-dynamically case: the ROW declares no coords
 * because the warren assigns them.
 *
 * Composition — the member-side mixins plus coordinates and the usual
 * description/exit surface:
 *   Lounge(Mixin) → WarrenMember → Location
 *
 * Still no `SingletonMixin`: repeated clones are the whole point.
 */

import Room from '../../../platform/place/Room';
import { WarrenMemberMixin } from '../../../lib/place/WarrenMember';
import { LoungeMixin } from '../Lounge';
import type { FieldMeta } from '../../../lib/mixin';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';

// ⭐ `PerceptibleMixin` — a room is addressable by keyword. ⚠ Composed
// per class because `Place` does NOT carry it (only
// `Location` does), so every room class built directly on
// `Place` has to remember. These rows were authoring `primaryKeyword`
// into a void until 2026-09-11; `lint:presentation` clause (d) found it.
const LoungeBase = LoungeMixin(WarrenMemberMixin(Room));

export default class Lounge extends LoungeBase {
  static fieldMeta: FieldMeta = {};

  /**
   * ⭐ The lounge is named for the GAME, not the platform: "The <game.name>
   * Lounge", read live off the `game.name` app setting (Saxonberg is the
   * platform; a deployment names its game — here "Pantera's Box"). Every
   * reader of the room's name — `look`'s title, `presentationPhrase`, the
   * map — asks this method, so the setting reaches them all; an operator's
   * `config` reaches the room with no content edit. "The" is part of the
   * name (the row's register is `proper`, so no article is added).
   * Unset or empty, the row's own `shortDescription` ("The Lounge") stands.
   */
  override getShortDescription(): string {
    const game = AppApi.setting(AppSettingKeys.gameName).trim();
    return game ? `The ${game} Lounge` : super.getShortDescription();
  }

  // onCreate inherited: `Location.onCreate` wires the inverse exit
  // pointers. onDestruct inherited: ExitableMixin (exit teardown) → Place
  // (zone detach) → … → Stuff terminal. WarrenMember's static
  // cleanupOnDestruct unhooks from the Warren's set on the destruct walk.
}
