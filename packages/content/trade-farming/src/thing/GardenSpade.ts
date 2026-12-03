/**
 * GardenSpade — the farming trade's own digging tool, and ⭐ **the instrument
 * that affords the whole ground-work surface**.
 *
 * A verb affordance is a STATIC ON A CLASS (a row's
 * `commandContributions:` is dead, silently), and the affordance here is
 * the instrument rather than the ground: the same relationship
 * `SurveyInstrument` has to `measure` in the mining trade.
 *
 * ⚠ Deliberately NOT the mine's shovel. A shovel moves what you already
 * broke and has a short handle because a long one has nowhere to go in a
 * drift; a spade cuts a clean face in soil and is worked with a foot.
 * Same `digging` capability, different tool, different trade — which is
 * the shipped rule that code is shared and **content is copied**.
 *
 * ⭐ **Since the extraction build this extends the KERNEL's `Spade`**, which
 * affords `dig` — because you dig a quarry floor, a peat bank and a wood
 * with the same tool and none of them is a field. What stays farming's is
 * the survey channels. (`plot` rode here until the tracts build retired
 * it: no verb makes a tract.)
 */

import KernelSpade from '@saxonberg/server/mud/platform/thing/Spade';
import type { CommandContributions } from '@saxonberg/server/mud/api/command';

export default class GardenSpade extends KernelSpade {
  /**
   * ⭐ A spade in your hands affords `dig`, re-listed beside the kernel's
   * (see below).
   */
  static commandContributions: CommandContributions = {
    // ⚠⚠ **`dig` is RE-LISTED, and it has to be.** A class's own
    // `commandContributions` is collected beside every mixin in its chain,
    // but a SUBCLASS's static SHADOWS its base's — so extending the kernel
    // `Spade` and declaring `environment` here would silently drop `dig`, and
    // every test would pass because the affordance is a static nothing
    // type-checks. This is the `Panel` precedent, one class over.
    // ⚠ `environment` — to whoever HOLDS it (the verb takes the spade from
    // your hands). `plot` rode here too until the tracts build retired it:
    // no verb makes a tract — every tract comes from a holding's layout.
    environment: [
      'platform/cmd/ground/dig.yaml',
    ],
    // ⚠⚠ **It used to light `measure` up too, and that history is worth
    // keeping.** For a while it did not — the doc comment above cited the
    // right rule and then wired only `plot`, so `measure texture` answered
    // *"I don't understand 'measure'"* to a player standing in a field
    // with a spade in their hands: two of the survey ladder's four rungs
    // unreachable, every test green, because a controller test calls the
    // controller.
    //
    // ⭐ The instrumentation ladder settles it a rung higher up: the
    // VERB is the Avatar's and always exists, and what the spade
    // supplies is the `digging` capability the `texture` channel names.
    // So `measure texture` with no spade now says *"you would need
    // something to open the ground with"* — which is what the
    // affordance was trying to buy, bought where it cannot be
    // forgotten.
  };
}
