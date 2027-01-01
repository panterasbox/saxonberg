/**
 * DropInDoor — ⭐ **a door whose far side is minted per door** (sanitation
 * N9, D13; requirements pattern 4): the restroom door a café authors as one
 * `exits:` entry — `restroom: { kind: /goods/furniture/idea/exits/restroom-door }` —
 * with no room behind it.
 *
 * A `DeferredDestinationExit`: eager on its face (its destination is its
 * warren's room row, so `look` and a map name it without minting anything)
 * and its room faulted in on the first traverse through its warren
 * (`DropInWarren.admitThrough`) — one room per door, the same one while it
 * stands, a clean one after it empties.
 *
 * ⭐ **Staged or drop-in is the row's choice.** An entry that authors a
 * `destination:` is an ordinary way to an authored room (a home's bathroom
 * behind its restroom door), and the room is the authored one. Either way
 * the premises names the door as where you go from the place (an
 * `amenitiesAt:` entry on its title claim — `{ restroom: { via: <the
 * entry's name> } }`); the way carries no such word.
 *
 * The kind row says the rest: its keywords (`go restroom`), the words the
 * place reads (*Ann goes into the restroom.*) and `warren:`.
 */

import DeferredDestinationExit from "@saxonberg/server/mud/lib/boundary/DeferredDestinationExit";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import type DropInWarren from "./DropInWarren";

export default class DropInDoor extends DeferredDestinationExit {
  static fieldMeta: FieldMeta = {
    warren: { persistent: true, authorable: true },
  };

  /** The warren row that mints this door's room — the kind row's. */
  public warren: string = "";

  public getWarren(): string {
    return this.warren;
  }
  public setWarren(value: string): void {
    this.warren = value;
  }

  private async warrenOf(): Promise<DropInWarren> {
    if (this.warren === "") {
      throw new Error(`DropInDoor '${this.getTemplatePath() ?? "?"}' names no warren`);
    }
    return StuffApi.singleton<DropInWarren>(this.warren);
  }

  /**
   * ⭐ The far side if THIS door's room stands, or `null`. Every drop-in of
   * the kind shares one room row, so the base read of that path would
   * answer whichever restroom stands anywhere (somebody else's).
   */
  public override peekDestination(): Stuff | null {
    return this.liveDestination();
  }

  /** The far side the kind knows: its warren's room row. */
  public override async destinationRow(): Promise<string | null> {
    return (await this.warrenOf()).getRoom();
  }

  /**
   * ⭐ Staged — the entry authored a room — goes to that room; a drop-in
   * mints its own through its warren.
   */
  protected override async computeDestination(): Promise<Stuff & Container> {
    const warren = await this.warrenOf();
    const path = this.getDestinationTemplatePath();
    if (path !== null && path !== warren.getRoom()) {
      return StuffApi.singleton<Stuff & Container>(path);
    }
    return warren.admitThrough(this);
  }
}
