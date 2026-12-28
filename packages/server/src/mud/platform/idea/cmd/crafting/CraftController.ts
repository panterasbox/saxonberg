/**
 * CraftController — shared base for the maker verbs (`order`/`serve`/`mix`/
 * `forge`/`cook`/`bake`).
 *
 * Holds the two pieces of logic the family shares: turning a
 * `CraftOutcome` decline into a diegetic scene + a `controller-rejected`
 * note (`declineToScene`), and the can-make deed gate the earned
 * one-shots run (`requireDeed`). Not referenced by any YAML (controllers
 * load by their YAML `controller:` field), so it's never dispatched as a
 * command itself — just a base class.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import {
  CraftingApi,
  type CraftFailure,
  type RecipeView,
  type RepairFailure,
  type SalvageFailure,
} from '../../../../api/crafting';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { RecipeKnowledge } from '../../../../lib/craft/RecipeKnowledge';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { MixinApi } from '../../../../api/mixin';
import { BulkableApi } from '../../../../api/bulk';
import type { MqlOneResult } from '../../../../api/mql';
import {
  CraftingDecline,
  type CraftingFailure,
} from '../../../../lib/craft/CraftingDecline';

const TOPIC = 'act.deed';


export abstract class CraftController<
  M extends CommandModel,
> extends CommandController<M> {
  /**
   * ⭐⭐ The recipe a player's words name (naming overhaul D-C5 rule 3) —
   * its id, its name or a keyword, by the one rule: article, plural, word
   * start; two recipes that share the word are ASKED between (a script is
   * refused). Returns the recipe's id, or null after refusing.
   */
  protected async recipeNamed(context: CommandContext, text: string): Promise<string | null> {
    const pick = await this.named(context, CraftingApi.recipes().recipeNamed(text), 'recipe', text);
    return pick ? pick.getRecipeId() : null;
  }

  /**
   * The knowledge gate shared by the earned one-shots (`forge`/`cook`/
   * `mix`/`serve`/`bake`): a **catalogue** recipe declines until the
   * can-make deed exists — the first time you MADE it, by any crafting act
   * (a hand build, a carve, a fit, a grind; `recordCraftEvidence`).
   * Reading the recipe is only a claim. A ref naming no catalogue recipe
   * passes; `order` never calls this — the served path stays open. Returns
   * true when the craft may proceed; false after narrating + noting the
   * decline.
   */
  protected async requireDeed(
    context: CommandContext,
    recipeRef: string,
    verb: string,
  ): Promise<boolean> {
    const giver = context.commandGiver;
    const view = await CraftingApi.lookupRecipe(recipeRef);
    if (!view) return true;
    // ⭐ ONE read, shared with the served path. This used to be the chronicle
    // deed alone, inline — so `order` (which never called this) and the
    // one-shots answered two different questions about the same person. An NPC never
    // types these verbs and a player has no seeded band, so nothing
    // observable changes for a player here; what changes is that there is
    // now one definition of "can make it".
    if (await CraftingApi.canMake(recipeRef)) return true;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.compose`You've heard of ${view.name}, but you've never made one — the hands have to learn it before you can ${verb} it in one go.`,
      )
      .send();
    context.note({
      kind: 'controller-rejected',
      reason: 'not-learned',
      detail: recipeRef,
    });
    return false;
  }

  /** They named a fire (`on`, `at`) and nothing here goes by it: said, and the making is off. */
  protected unseenFire(context: CommandContext, fire: MqlOneResult | undefined): boolean {
    if (!fire || fire.defaulted === true || fire.stuff !== null) return false;
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(Mml.compose`You don't see any '${fire.raw}' here.`).send();
    context.note({ kind: 'empty-result', field: 'fire', query: fire.raw });
    return true;
  }

  /** What a bowl was filled with (*a hearty stew with red wine*); null for a thing that is itself the dish. */
  protected static dishIn(output: Stuff): string | null {
    const slot = BulkableApi.slotFor(output, undefined);
    if (slot === null || slot.isEmpty()) return null;
    const payload = slot.getPayload();
    // A substance with a name of its own (tallow, syrup) is not a dish.
    if (!payload?.recipeId) return CraftingApi.blendName(payload, slot.getMaterial()).toLowerCase();
    return CraftingApi.recipes().getRecipe(payload.recipeId)?.asDish(payload.choices) ?? null;
  }

  /**
   * What the hands have just learned, and the command that makes it in one go:
   * the trade's own (`bake lean-loaf`), or `fallback` where its trade names none.
   */
  protected static learnedLine(view: RecipeView, fallback: string): ReturnType<typeof Mml.compose> {
    const verb = view.verb || fallback;
    return Mml.compose`You've worked out how to ${verb} ${view.name} — the recipe is yours now (try \`${verb} ${view.recipeId}\`).`;
  }

  /** Render a craft decline as a diegetic scene + a rejection note. */
  protected declineToScene(
    giver: Stuff,
    failure: CraftingFailure,
    context: CommandContext,
  ): void {
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`${CraftingDecline.messageFor(failure)}`)
      .send();
    context.note({
      kind: 'controller-rejected',
      reason: failure.reason,
      detail: failure.detail ?? '',
    });
  }

}

