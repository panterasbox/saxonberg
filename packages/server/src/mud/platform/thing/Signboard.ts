/**
 * Signboard — a sign you can mark: a notice nailed to a fingerpost, a board
 * lettered in paint and hung, a plaque, a dotted slate.
 *
 * It bears marks (`MarkedMixin`): `read` it, and `write … on board with pot`
 * letters it — the two axes that govern reading being `markForm` (which
 * senses reach the marks) and `markScript` (whether you know the system).
 * And like every good's, its coat weathers where the weather reaches it
 * (`FacedMixin`, on `Good`): hung out of doors the coat — and the words
 * lettered in it — thin and fade, and when the weather has taken the coat
 * the words go with it (paint D10).
 *
 * ⭐ One class for every sign (thing-rows W7): it absorbs the kernel's
 * `Signpost` (the first non-magic consumer of `MarkedMixin`, a plain thing
 * that bears marks) and painting's `SignBoard`. It lives in the kernel
 * because a fingerpost notice, a braille slate and a painter's board have
 * no common pack. Lit signs (`NeonSign`, `OnAirSign`) are not marked and
 * are not this.
 */

import Good from './Good';
import { MarkedMixin } from '../../lib/description/Marked';

export default class Signboard extends MarkedMixin(Good) {}
