/**
 * Move — ⭐ **one change of place, described** (alpha-places W9): who moved,
 * from where, to where, by which way, at what pace, and what moved them.
 * The value the movement lines are BUILT FROM.
 *
 * Whatever moves something — a walker's crossing, a teleport, a booth's
 * show-out, moderation's put-out, a river, a fall — builds one of these and
 * hands it to `LocomotionApi.announceDeparture` before the move and
 * `LocomotionApi.announceArrival` after it. The lines are not the mover's to
 * compose: the movement mixin is one caller among many.
 *
 * Who words the line, most specific first (each a ROW, the last derived):
 *
 *   1. the **cause** — `cause.out` / `cause.in`, what moved them;
 *   2. the **way** — the exit's `messageOut` / `messageIn`;
 *   3. the **place** — the room's own `messageOut` / `messageIn` (a move
 *      by a way only);
 *   4. the **mover's kind** — a species' own verb for the mode;
 *   5. the derived default — *Wren walks north.*, *Wren is gone.*,
 *      *Tolla leaves.*
 *
 * ⭐ **The mover reads no line saying that they moved** — the new room's
 * look says it. `cause.self` is the one exception, and only for what the
 * look cannot show (a fall's harm, the first jump's teaching line).
 */

import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type Exit from '../boundary/Exit';
import type { Mml } from '../../api/mml';

/**
 * The words a CAUSE gives its own move. `out` and `in` are Liquid
 * templates over the same pieces every tier gets (`mover`, `verb`, `way`,
 * `direction`, `with`, and `by` — who moved them, viewer-bound); `self` is
 * the one line the mover reads.
 */
export interface MoveWords {
  /** What the room LEFT reads, in place of every other tier. */
  out?: string;
  /** What the room ENTERED reads, in place of every other tier. */
  in?: string;
  /**
   * What the MOVER reads — only what the new room's look cannot show
   * (the fall's harm, the first jump). Said with the departure, or with
   * the arrival when there was nowhere to leave.
   */
  self?: Mml;
}

/**
 * How the body got there, for the derived default: by a `way` (an exit —
 * *walks north*), by a `jump` with no way (a spell, a gate — *is gone* /
 * *is suddenly here*), or on an `errand` whose walk the world skips (an
 * NPC sent to work, home, the cellar — *leaves* / *arrives*).
 */
export type MoveKind = 'way' | 'jump' | 'errand';

/** The facts a {@link Move} is built from. */
export interface MoveFacts {
  /** The body that moved. A mount's rider is named by the party, not here. */
  mover: Stuff;
  /** Where it stood, when it stood anywhere. */
  from?: (Stuff & Container) | null;
  /** Where it went; `null` when it left the narrative. */
  to?: (Stuff & Container) | null;
  /** The exit it crossed, when it crossed one. */
  way?: Exit | null;
  /** The locomotion mode it moved under (`walk`, `swim`, …). */
  mode?: string | null;
  /** An errand whose walk is skipped. Ignored when there is a `way`. */
  errand?: boolean;
  /** What moved them, in its own words. */
  cause?: MoveWords;
  /**
   * Who moved them, when somebody did (the one who threw them out) — the
   * cause's words name them as `{{ by }}`, as each viewer knows them.
   */
  by?: Stuff | null;
}

/** One change of place — see the module header. */
export class Move {
  public readonly mover: Stuff;
  public readonly from: (Stuff & Container) | null;
  public readonly to: (Stuff & Container) | null;
  public readonly way: Exit | null;
  public readonly mode: string | null;
  public readonly kind: MoveKind;
  public readonly cause: MoveWords;
  public readonly by: Stuff | null;

  constructor(facts: MoveFacts) {
    this.mover = facts.mover;
    this.from = facts.from ?? null;
    this.to = facts.to ?? null;
    this.way = facts.way ?? null;
    this.mode = facts.mode ?? null;
    this.kind = this.way !== null ? 'way' : facts.errand === true ? 'errand' : 'jump';
    this.cause = facts.cause ?? {};
    this.by = facts.by ?? null;
  }
}
