/**
 * AetherImplant — Wave 1 implantable Stuff template.
 *
 * The default cybernetic implant every un-attuned Avatar bootstrap-
 * installs. Taps the aether so the bearer becomes **attuned** — able to
 * perceive aether transmissions — and, seated, shows its bearer's line
 * (their apps and credentials, which are the character's own).
 * Composes:
 *   - SlottableMixin → can be placed in a Slotted host's slot.
 *   - TangibleMixin → small physical object with mass + material.
 *   - AugmentMixin → confers `AetherMixin` (attunement) when installed.
 *
 * The implant carries no credential and hosts no app: both are the
 * person's (the Exchange build).
 *
 * Hardened (per the augmentation slate's Wave 1 framing): no power
 * state, no fuel, no failure modes, no removal procedure in v1. A
 * future medical-procedure subsystem unlocks install/remove; for
 * now `Avatar.onCreate` (via `installDefaultLoadout`) bootstraps
 * the implant into the cranial slot idempotently.
 *
 * Diegetically: a small, brass-and-silicon device the size of a
 * coin, hardened against impact and most field damage; the
 * universal default that lets Avatars send dms to one another.
 */

import Good from '../../lib/stuff/Good';
import { SlottableMixin } from '../../lib/slot/Slottable';
import { TangibleMixin } from '../../lib/material/Tangible';
import { AugmentMixin } from '../../lib/augmentation/Augment';
import { LineCarrierMixin, type CarrierRefusal } from '../../lib/augmentation/LineCarrier';
import type { Stuff } from '../../lib/stuff/Stuff';
import { TemplatePaths } from '../../lib/paths';

// ⭐ A line carrier (the Exchange build): seated, it shows its person's line
// — every app on it — straight to the mind (`manifestsAs: known`). It hosts
// nothing itself; the apps live on the line.
const AetherImplantBase = TangibleMixin(
  SlottableMixin(
    LineCarrierMixin(
      AugmentMixin(Good),
    ),
  ),
);

export default class AetherImplant extends AetherImplantBase {
  static readonly TEMPLATE_PATH = TemplatePaths.aetherImplant;

  protected override readonly grants: readonly string[] = ['AetherMixin'];

  /** It shows the line exactly when it tunes it. */
  override lineRefusalFor(bearer: Stuff, reader: Stuff | null): CarrierRefusal | null {
    return super.lineRefusalFor(bearer, reader) ?? this.conferralRefusal();
  }
}
