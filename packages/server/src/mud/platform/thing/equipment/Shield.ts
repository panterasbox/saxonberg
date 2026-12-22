/**
 * Shield — wielded protection: **armor you hold, not armor you wear**.
 *
 * The cross of {@link Garment} and {@link Weapon}: like a covering it carries an
 * *armor* `Construction` (a resist profile + a layer depth) so it turns blows
 * through the very same materials-response covering stack; like a weapon it is
 * `Wieldable` (it claims a hand slot via `slotClaims`, costing a hand you
 * could otherwise arm). There is no `ShieldMixin` — a shield is an emergent
 * composition, exactly as armor is (Settled 4).
 *
 * What makes it a *shield* rather than worn armor is purely how combat reads
 * it: `ConditionApi.inflict` folds a hand-held Constructed-armor item into the
 * covering stack as a **directional** front cover — strong facing one foe
 * (1v1), bypassed by a flanking blow under focus-fire (the `shieldFacing`
 * hint) — and combat grants its holder a large **guard** bonus (a raised
 * shield parries well). It composes {@link DurableMixin}, so a shield-bash or
 * a sunder wears its `condition` down and it can be broken.
 *
 * Seeded as content (e.g. `/stuff/thing/arms/shield`) with
 * `_materialPath`, an armor `constructionForm` (`plate` / `hide`), a `grade`,
 * and `slotClaims` (the off-hand).
 *
 * ⚠ It composes {@link CraftedMixin} rather than {@link GradedMixin}, and
 * `Crafted` composes `Graded` — so the grade surface is unchanged and the
 * shield gains the maker's mark it always should have had. Found by
 * making one makeable: `CraftingLogic.mintWorkpiece` requires a recipe's
 * output to be Crafted (it stamps a mark on it), so a shield recipe
 * threw. `Weapon` and `Garment` already composed it; the shield was the
 * odd one out among the three things a smith makes, for no reason
 * anybody had recorded.
 */

import Good from '../../../lib/stuff/Good';
import { ConstructedMixin } from '../../../lib/material/Constructed';
import { DurableMixin } from '../../../lib/material/Durable';
import { CraftedMixin } from '../../../lib/craft/Crafted';
import { AssembledMixin } from '../../../lib/craft/Assembled';
import { SlottableMixin } from '../../../lib/slot/Slottable';
import { WieldableMixin } from '../../../lib/slot/Wieldable';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Slotted } from '../../../lib/slot/Slotted';

/** The slot a slung shield lives in (the biped's `back`). */
const SLUNG_SLOT = 'back';

const ShieldBase = WieldableMixin(
  SlottableMixin(
    AssembledMixin(
      DurableMixin(
        CraftedMixin(
          ConstructedMixin(Good),
        ),
      ),
    ),
  ),
);

export default class Shield extends ShieldBase {
  /**
   * ⭐ A shield may be SLUNG (size and carrying D16, W6): it fits the body's
   * `back` slot as well as the hand its claim names. Not by widening
   * `slotClaims` — a claim is occupied WHOLE (`wield` seats every slot it
   * names), so `[hand:left, back]` would take the back every time the
   * shield is taken up. The back is where it may live, not where it is used.
   */
  public override fitsSlot(host: Stuff & Slotted, slot: string): boolean {
    if (slot === SLUNG_SLOT && host.getSlotNames().includes(SLUNG_SLOT)) return true;
    return super.fitsSlot(host, slot);
  }
}
