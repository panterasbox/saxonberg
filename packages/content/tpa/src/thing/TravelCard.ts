/**
 * TravelCard — a carryable Teleport Authority travel card: **the cheapest
 * carrier there is** (the Exchange build, aether-devices-slate § 12).
 *
 * A line carrier (`LineCarrierMixin`) with no battery that does one thing:
 * borne, it shows its bearer's line at the Exchange to a TPA terminal — tap
 * to ride — and to nothing else (`manifestsAs: none`). So a player whose
 * phone is dead, lost or stolen can still ride home, and Tootie hands out a
 * replacement free.
 *
 * It holds nothing. Clearance is on the line of whoever bears the card: a
 * card handed to someone else rides on THEIR clearance, never yours.
 *
 * Affords no verbs: `register` is afforded by the terminal you're standing
 * at, `teleport` is a general verb.
 */

import Good from "@saxonberg/server/mud/lib/stuff/Good";
import {
  LineCarrierMixin,
  type CarrierRefusal,
} from "@saxonberg/server/mud/lib/augmentation/LineCarrier";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";

export default class TravelCard extends LineCarrierMixin(Good) {
  /**
   * It shows the line to a travel node, and to nothing else.
   *
   * @nothing a travel node reads it: nothing stops the card.
   */
  override lineRefusalFor(_bearer: Stuff, reader: Stuff | null): CarrierRefusal | null {
    return reader !== null && MixinApi.isTravelNode(reader) ? null : "card-only";
  }
}
