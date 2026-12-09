/**
 * BroadcastDesk — a broadcaster's desk (stream arrival D18): standing at it,
 * you reach your installed Rodney with no carrier — where you steer when
 * your phone is dead. ⭐ It only REACHES an installed Rodney (the owner's
 * G1, broadcast W7): the stream is the app's, so a person without the app
 * has no `rodney` or `program` here either (`requiresRodney`).
 *
 * ⭐ It affords through `peers` — the `JobBoard` precedent: *at the desk* is
 * *in its place* (and, as for every station in the game, one PASSABLE exit
 * away; a shut door stops it). It grants nothing the Rodney app does
 * not, and decides nothing about whose program you may run: the program's
 * pen does (`requiresProgram`), wherever you stand.
 *
 * A fixture: fixed in place by the class, propped by the room.
 */

import Thing from '../../lib/stuff/Thing';
import type { CommandContributions } from '../../api/command';

export default class BroadcastDesk extends Thing {
  public override fixedInPlace = true;

  /** The two views, to whoever is at the desk (D18). */
  static commandContributions: CommandContributions = {
    self: [],
    peers: ['platform/cmd/stream/rodney.yaml', 'platform/cmd/stream/program.yaml'],
    environment: [],
  };
}
