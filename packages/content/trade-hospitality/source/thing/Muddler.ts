/**
 * Muddler — the bar tool that muddles: it affords `muddle`, and that is
 * the whole reason it is a class rather than a row over `Tool`.
 *
 * ⭐ A verb an object affords is a property of what the object IS, so it
 * is declared exactly once, on the class, as `static
 * commandContributions`. The row keeps what genuinely varies per
 * instance — the working this muddler performs (`technique: muddled`),
 * its material, its mass.
 *
 * ⭐ A `KitchenTool` (thing-rows W6): it touches what goes in a drink, so
 * a muddle leaves it greasy (`afterUse`) and it can be washed. ⚠ It does
 * NOT carry contamination from one build to the next: a craft dirties its
 * tools with what it worked (`CraftingLogic`'s `contaminateTools`), and a
 * manual build is not a craft — the step soils and wears its tool, and
 * that is all.
 *
 * Ships in the hospitality pack because `muddle` is a hospitality view:
 * each pack's classes name only its own verbs, so the kernel can never
 * name a trade's vocabulary.
 */

import KitchenTool from '@saxonberg/server/mud/platform/thing/KitchenTool';
import type { CommandContributions } from '@saxonberg/server/mud/api/command';

const MUDDLE = ['trade/hospitality/cmd/crafting/muddle.yaml'];

export default class Muddler extends KitchenTool {
  static commandContributions: CommandContributions = {
    environment: MUDDLE,
    peers: MUDDLE,
  };
}
