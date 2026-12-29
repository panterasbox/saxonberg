/**
 * BakeController — `bake [<recipe>]`.
 *
 * `CraftController`'s ordinary shape (the 27-line `cook` exemplar) with
 * one difference that is the whole point of the verb existing:
 *
 * ⭐⭐ **The loaf is minted INTO THE OVEN, not into your hands.**
 *
 * Everything else in the crafting system hands you the thing you made.
 * Bread is the first output whose relationship with the fire does not
 * end at the mint: it is minted `done` (the working was as long as it
 * needed) and then it *keeps accruing dose* while it sits in a 500 K
 * chamber. Leave it there and it goes `overdone`, then `burnt`, and its
 * grade is written down to `poor`.
 *
 * So the loaf goes where a loaf goes, and taking it out at the right
 * moment is a thing you do rather than a thing the verb does for you.
 * That is only possible because W0 made an `Oven` a `Container` and gave
 * `ThermalMixin` the furnace couple — before this build, putting a loaf
 * in an oven was not expressible.
 *
 * ⚠ A furnace that is not a chamber (a campfire) hands the output to the
 * baker exactly as `cook` does. You cannot leave a loaf inside a fire.
 */

import { CraftController } from '@saxonberg/server/mud/platform/idea/cmd/crafting/CraftController';
import type {
  CommandContext,
  CommandModel,
} from '@saxonberg/server/mud/api/command';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { MqlManyResult, MqlOneResult } from '@saxonberg/server/mud/api/mql';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { CraftingApi } from '@saxonberg/server/mud/api/crafting';

const TOPIC = 'act.deed';

interface BakeModel extends CommandModel {
  loaf?: string;
  /** ⭐ The fire, resolved by the BINDER off the view's arg. */
  oven?: MqlOneResult;
  /** `using <sheet>, …`: which of the kit, when they say. */
  cookware?: MqlManyResult[];
}

export default class BakeController extends CraftController<BakeModel> {
  async execute(model: BakeModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (this.unseenFire(context, model.oven)) return;
    const recipeRef = await this.recipeNamed(context, model.loaf ?? 'lean-loaf');
    if (recipeRef === null) return;

    if (!(await this.requireDeed(context, recipeRef, 'bake'))) return;

    // ⭐ Into the oven, if the fire is a chamber you can put something
    // in. A campfire is not, and then the loaf comes to hand. Decided
    // BEFORE the craft, because the Api is what lands the output.
    //
    // ⚠ The FIRE is read off the model — the binder resolved it, so a
    // bakehouse with two ovens is addressable. What is still decided
    // here is whether that fire is usable: `lit`, fuelled, and a
    // Container. A mixin predicate cannot express "lit", and pretending
    // the arg could would be a worse lie than this narrowing.
    //
    // ⚠ And only what the fire bakes goes in it. A dough is made in the trough,
    // and the trough stays where it stands.
    const baked = CraftingApi.recipes().getRecipe(recipeRef)?.needsFire() === true;
    const oven = baked ? this.usableChamber(model.oven?.stuff ?? null) : null;
    const outcome = await CraftingApi.craft({
      recipeRef,
      makerMode: 'self',
      // ⭐ An oven they named is where it is baked, fit for it or not.
      ...(model.oven?.stuff && model.oven.defaulted !== true ? { fire: model.oven.stuff } : {}),
      kit: this.namesListed(model.cookware),
      landing: oven !== null ? { into: oven } : baked ? 'hands' : 'none',
    });
    if (!outcome.ok && outcome.facts) {
      return this.refuse(context, { ok: false, reason: outcome.reason, facts: outcome.facts });
    }
    if (!outcome.ok) {
      this.declineToScene(giver, outcome, context);
      return;
    }
    const output = outcome.output;
    if (output === null) return;

    if (oven !== null) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          Mml.compose`You slide ${Mml.thing(output)} onto the oven floor and close it up. ⚠ It will not wait for you — bread left in a hot oven burns.`,
        )
        .toPeers(
          Mml.compose`${Mml.actor(giver)} sets a loaf in ${Mml.thing(oven as unknown as Stuff)}.`,
        )
        .send();
      return;
    }
    if (!baked) {
      // The words of a dough coming together under the hands, by hand or not.
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`It comes together and turns silky under your hands. You round it up and leave it in the trough.`)
        .toPeers(Mml.compose`${Mml.actor(giver)} works a dough in ${Mml.thing(output)}.`)
        .send();
      return;
    }
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`You bake ${Mml.thing(output)}.`)
      .toPeers(Mml.compose`${Mml.actor(giver)} bakes ${Mml.thing(output)}.`)
      .send();
  }

  /**
   * Is this fire an oven you can put a loaf in — lit, fuelled, and a
   * chamber? `null` for a campfire, a dead grate, or nothing at all.
   */
  private usableChamber(fire: Stuff | null): (Stuff & Container) | null {
    if (fire === null) return null;
    if (!MixinApi.isBurner(fire) || !MixinApi.isContainer(fire)) return null;
    if (!fire.isLit() || fire.fuelRemaining() <= 0) return null;
    return fire as Stuff & Container;
  }
}
