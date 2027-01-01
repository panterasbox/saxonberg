/**
 * Wheel — a wheel of cheese: what curd sets into in a hoop, and the thing
 * that ripens on a cold shelf (dairy D9, D10).
 *
 * ⭐ ONE row, authoring no material of its own: the set stamps the curd's
 * `becomes` (`soft-cheese` or `hard-cheese`), so one hoop and one wheel
 * row give every cheese the milk, the curd and the press can make. What
 * the cheese was made FROM rides in from the vat (`madeFrom`) and the
 * taste names it — *made from ewe's milk* — because the species reaches the
 * cheese through the milk, not through a list of cheeses.
 *
 * It ripens (`RipeningMixin` — the kernel's discrete twin of maturation):
 * young, coming on, ripe, and — for a soft one — over; kept too warm, the
 * rind dies. And it divides, as every whole food does (`PortionedMixin`):
 * `cut wheel` makes wedges of it where it stands, a recipe that wants *one
 * cheese* draws one, and `get wedge from wheel` takes one to market. ⚠ A
 * wedge does not ripen: the ripening is the wheel's.
 */
import Provision from '@saxonberg/server/mud/platform/thing/Provision';
import { RipeningMixin } from '@saxonberg/server/mud/lib/maturation/Ripening';
import { CuttableMixin } from '@saxonberg/server/mud/lib/craft/Cuttable';
import { PortionedMixin } from '@saxonberg/server/mud/lib/craft/Portioned';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { MarkupAugmenter } from '@saxonberg/server/mud/api/mml';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { MaterialApi } from '@saxonberg/server/mud/api/material';

/**
 * ⭐ The taste names the milk — words, no digit. Taste only: a look reads
 * the ripeness (the mixin's line), and the milk is something you taste.
 */
function madeFromAugmenter(
  text: string,
  host: Stuff,
  _viewer: Stuff,
  opts?: { filter?: readonly string[] },
): string {
  if (!opts?.filter?.includes('taste')) return text;
  const from = MixinApi.isCrafted(host) ? host.getMadeFrom() : '';
  if (!from) return text;
  const milk = MaterialApi.materials().peek(from);
  if (!milk) return text;
  // "made from goat's milk" reads right for every milk, including the cow's,
  // whose material is plain "milk" ("a milk cheese" did not — the drive).
  const line = `It is made from ${milk.getName()}, and tastes of it.`;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

export default class Wheel extends RipeningMixin(PortionedMixin(CuttableMixin(Provision))) {
  static markupAugmenters: MarkupAugmenter[] = [madeFromAugmenter];

  public override portions = 8;
  public override portionNoun = 'wedge';
}
