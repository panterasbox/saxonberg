/**
 * Gus — the Crossing Authority. A bespoke NPC whose only divergence from
 * the plain `/lib/npc/NPC` archetype is that he boots **already equipped**:
 * wearing his faded hi-vis vest and referee's whistle, wielding the STOP
 * paddle, and carrying the crossing-log and the thermos he never opens.
 *
 * ⭐ **It `extends Cast` now** (the base-class narrowing, 2026-09-30). It
 * re-composed `CastMixin(NPC)` by hand beside `platform/agent/Cast`,
 * which IS that chain — behaviour-identical either way, since `hasMixin`
 * reads the chain, but the composition panel's by-class listing now
 * shows honest lineage instead of a fourth spelling of one thing.
 *
 * ⚠⚠ **And the paragraph below is STALE — it is kept because it explains
 * 111 lines of code that are still here.** `props:` is no longer
 * rooms-only: `StagedMixin` composes on any `Container`
 * (`Staged.ts:243`), and Katie's master ring is props-seeded. So the
 * declarative path this class says does not exist has existed for some
 * time, and `Gus` is now the fourth consumer of a shared chain
 * (`CastMixin(StagedMixin(NPC))` — Katie, Walter, Realtor) written out
 * as bespoke equip code. ⭐ The honest fix is a superclass meaning *a
 * person who boots with a loadout*, and it is blocked on a kernel split:
 * `StagedMixin` bundles `props:` WITH `cast:`, so composing it on a
 * person claims that person contains a cast. ⭐ **That split LANDED**
 * (`PropsMixin`, the storage-and-ice sweep, 2026-10-18): every `NPC` now
 * takes `props:` alone. Gus and the four loadout classes becoming ROWS is
 * the follow-up (base-class-narrowing-slate).
 *
 * WHY A CLASS (and not pure seed data), as of when this was written:
 * there was no declarative seed path to
 * put gear on a creature. `props:` is composed only on rooms
 * (`Location`), not on `Creature`/`Character`/`NPC`, and worn/
 * wielded occupancy is deliberately runtime-only (never persisted, never
 * seedable — see `lib/slot/Slotted.ts`). So a fresh NPC clone always boots
 * with empty hands and empty slots. The supported pattern is the one
 * `Avatar.installDefaultLoadout` uses: a `onCreate` hook that clones the
 * gear and equips it programmatically on standup. `onCreate` re-runs on
 * every clone/reboot, so Gus re-equips himself each boot — exactly the model
 * we want (the world re-inits; Gus dresses for his shift again).
 *
 * The loadout PATHS are content (templates under his own zone); this class
 * only carries the equip *mechanism*. He never *uses* the gear as intended
 * (never sits, never opens the thermos) — that is
 * behaviour authored on the seed, not code here.
 */

import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { Containable } from "@saxonberg/server/mud/lib/spatial/Containable";
import type { Slottable } from "@saxonberg/server/mud/lib/slot/Slottable";
import type { Slotted } from "@saxonberg/server/mud/lib/slot/Slotted";
import { Cast } from "@saxonberg/server/mud/platform/agent/Cast";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { SpeciesApi } from "@saxonberg/server/mud/api/species";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";

/** The branch Gus's gear templates live under — all of them Things. */
const ROOT = '/world/terminus/city/university-avenue/thing';

/**
 * Worn/wielded gear — each item resolves its OWN body-plan slot claim
 * (`getSlotClaim`), so this class never hard-codes a slot name. The vest
 * claims `torso`, the whistle `neck`, the paddle `hand:right` (all authored
 * on their seeds). Carried gear just lands in inventory.
 */
const WORN_OR_WIELDED = [`${ROOT}/vest`, `${ROOT}/whistle`, `${ROOT}/paddle`];
const CARRIED = [
  `${ROOT}/crossing-log`,
  `${ROOT}/thermos`,
];

/** The slot-claim shape read off a Wearable/Wieldable clone. */
interface SlotClaimer {
  getSlotClaim(bodyPlanPath: string): readonly string[];
}

export default class Gus extends Cast {
  /**
   * @hook Standup: chain `super.onCreate` (so `Behaved` still wires the
   *   `behaviors:` list) then dress for the shift.
   */
  override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    await this.equipLoadout();
  }

  /**
   * Clone + equip Gus's loadout. Defensive (mirrors
   * `Avatar.installDefaultLoadout`): a fresh dev DB / test store missing the
   * species, body plan, or a gear template must not crash the clone cascade
   * — a failure logs and Gus stands up under-dressed rather than not at all.
   */
  private async equipLoadout(): Promise<void> {
    try {
      // Ensure species + body plan are resolved so slot claims can be read
      // and the body-plan slots exist to occupy.
      await SpeciesApi.preloadAnatomy(this);

      const self = this as unknown as Stuff & Container;
      // Worn/wielded gear needs a body plan to resolve its slot claim.
      const bodyPlanPath = SpeciesApi.tryGetBodyPlanPath(this);
      if (bodyPlanPath && MixinApi.isSlotted(this)) {
        const slottedSelf = this as unknown as Stuff & Slotted;
        for (const path of WORN_OR_WIELDED) {
          const item = await StuffApi.clone<Stuff & Containable>(path);
          // Issued clothes fit: cut to him before they go on.
          if (MixinApi.isWearable(item)) await item.cutToWearer(this);
          // A worn/wielded item lives in inventory AND a slot (the
          // EquipController contract): received into its claim.
          const slots = (item as unknown as SlotClaimer).getSlotClaim(bodyPlanPath);
          slottedSelf.seatInSlots(item as unknown as Stuff & Containable & Slottable, slots);
        }
      }
      // Carried gear AFTER he is dressed (the flip, W7): the body places it,
      // and he puts it away — the vest's pockets first, the hand only for
      // what fits nowhere. Nothing loose on a body.
      for (const path of CARRIED) {
        const item = await StuffApi.clone<Stuff & Containable>(path);
        ContainmentApi.move(item, self);
        if (MixinApi.isCarrying(self) && self.tierOf(item) === 'hand') self.stow(item);
      }
    } catch (err) {
      console.warn(
        `Gus.equipLoadout skipped for ${this.stuffId}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }
}
