/**
 * HandSign — a handheld octagonal STOP paddle (a sign on a stick).
 *
 * Composition: `Wieldable` (held in a hand slot — the only body-side
 * affordance it needs), `Slottable` (so it can be wielded), `Detailed`
 * (the STOP face + the crazed retroreflective sheeting — purely visual,
 * NOT wired into LightApi) over a `Thing` (molded plastic, via
 * `Tangible`).
 *
 * The class is `HandSign` — the reusable kind is "a sign-on-a-stick";
 * STOP-only is Gus's instance's content. It carries no command and no
 * movement gate: raising it is theatrical, never a barrier. The soft-wall
 * down the avenue is Gus's dialogue, not this object.
 */

import Good from '../../lib/stuff/Good';
import { WieldableMixin } from '../../lib/slot/Wieldable';
import { SlottableMixin } from '../../lib/slot/Slottable';

const HandSignBase = WieldableMixin(SlottableMixin(Good));

export default class HandSign extends HandSignBase {}
