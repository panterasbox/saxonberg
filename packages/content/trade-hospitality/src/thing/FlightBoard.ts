/**
 * FlightBoard — a paddle of wood that several small glasses are brought on
 * (food-and-drink D70).
 *
 * It is the one tool a flight's recipe names, and what the made glasses are set
 * down on. They stand on it as things stand on a shelf, so each is still its own
 * glass, poured by its own recipe, and whoever carries the board carries them.
 * What the board says of itself is read off the glasses, so it is never a board
 * of four drinks when three are left.
 */

import Tool from '@saxonberg/server/mud/platform/thing/Tool';
import { PlacingMixin } from '@saxonberg/server/mud/lib/spatial/Placing';
import { VesselKindMixin } from '@saxonberg/server/mud/lib/bulk/VesselKind';
import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import { CraftingApi } from '@saxonberg/server/mud/api/crafting';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Bulkable } from '@saxonberg/server/mud/lib/bulk/Bulkable';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';

/** What a board with drinks on it answers to; a bare one is only a board. */
const FLIGHT = ['flight', 'tasting flight'];

// mixin-order: diverges -- a subclass cannot reorder its base: Tool already
// composes Assembled, so this stack's Placing sits outside it.
export default class FlightBoard extends VesselKindMixin(PlacingMixin(Tool)) {
  /** ⭐ `flight` is the one somebody has poured, never the bare boards behind the bar. */
  override getKeywords(): string[] {
    return this.poured().length > 0 ? [...FLIGHT, ...super.getKeywords()] : super.getKeywords();
  }

  /** The glasses on it with something in them. */
  private poured(): (Stuff & Bulkable)[] {
    return this.getPlaced().filter((t): t is Stuff & Containable & Bulkable => MixinApi.isBulkable(t) && !t.isBulkEmpty('interior'));
  }

  /** The board's own look when it is bare; else the glasses on it, and what is in them. */
  override getLong(): string {
    const full = this.poured();
    if (full.length === 0) return super.getLong();
    const held = full.map((g) => CraftingApi.blendAppearance(g.getBulkPayload('interior'), g.getBulkMaterial('interior')));
    const listed = held.length > 1 ? `${held.slice(0, -1).join(', ')} and ${held[held.length - 1]!}` : held[0]!;
    const count = GrammarApi.cap(GrammarApi.inWords(full.length));
    return `${count} small ${full.length === 1 ? 'glass' : 'glasses'} on a board: ${listed}.`;
  }
}
