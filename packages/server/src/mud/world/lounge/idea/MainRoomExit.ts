/**
 * MainRoomExit — the way up from the lounge's restroom, into whichever room is
 * the lounge's main one now.
 *
 * The lounge has many rooms of one row, and the main one is a role that moves
 * (`LoungeWarren`), so no row names the one you come up into: only the warren
 * can say, and an `exits:` entry of this kind states no `destination:`.
 * Everything else about it is an ordinary way. Nobody makes the restroom to hang this on it, and
 * nobody makes a lounge to look at it: each waits to be gone to (lazy places).
 */

import Exit from '../../../lib/boundary/Exit';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import { StuffApi } from '../../../api/stuff';
import LoungeWarren from './LoungeWarren';

export default class MainRoomExit extends Exit {
  /** The kind of room it opens on: what the lounge's main room is made from. */
  public override async destinationRow(): Promise<string | null> {
    return (await MainRoomExit.warren()).getRoomKinds()[0] ?? null;
  }

  private static warren(): Promise<LoungeWarren> {
    return StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
  }

  /** The main room as it is now, or `null` when no lounge stands. Makes none. */
  public override peekDestination(): (Stuff & Container) | null {
    return StuffApi.findByTemplatePath<LoungeWarren>(LoungeWarren.WARREN_PATH)?.getCurrentHost() ?? null;
  }

  public override getDestination(): Stuff & Container {
    const room = this.peekDestination();
    if (room === null) throw new Error('MainRoomExit: the lounge does not stand; await resolveDestination() first');
    return room;
  }

  public override async resolveDestination(): Promise<Stuff & Container> {
    return (await MainRoomExit.warren()).getHost();
  }
}
