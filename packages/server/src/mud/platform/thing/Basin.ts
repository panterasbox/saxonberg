/**
 * Basin — ⭐ **a wash basin that gets dirty** (sanitation N6, D11): a
 * `WaterFixture` with a surface of its own. Every wash at it leaves a little
 * film — skin's grease, with nobody's name on it — so a basin nobody cleans
 * marks in time, and `wash basin` (the cleaner's round) has something to
 * take off.
 *
 * Thin on purpose: the water, the supply, the valve and the verbs it
 * affords are all `WaterFixture`'s. Taps, standpipes and the tub stay plain
 * fixtures — nothing washes at a standpipe's surface.
 */

import WaterFixture from './WaterFixture';
import { SoilableMixin } from '../../lib/cleanliness/Soilable';
import { DirtKinds } from '../../lib/cleanliness/DirtKind';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { WaterDrawAnswer } from '../../lib/bulk/WaterDrawable';

/** The film one wash leaves: thirty-odd washes mark a basin. */
const WASH_FILM = 0.003;

export default class Basin extends SoilableMixin(WaterFixture) {
  /** @hook Water for a wash — and the wash leaves its film (D11). */
  public override async drawWaterFor(actor: Stuff): Promise<WaterDrawAnswer> {
    const answer = await super.drawWaterFor(actor);
    if (answer.ok) this.soil(DirtKinds.GREASE, WASH_FILM, null);
    return answer;
  }
}
