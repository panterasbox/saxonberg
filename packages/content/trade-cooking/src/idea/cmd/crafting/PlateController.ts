/**
 * PlateController — `plate [<pot>] into <dish>` (the cooking terminal
 * mint — the strain of the cookhouse).
 *
 * At completion it hands the pot's accumulated buffer (+ its latched
 * heat) to `CraftingApi.mintFromBuild`, which reverse-matches it to a
 * recipe and fills the supplied dish with the authored food Material at
 * the portion (the generic pot-luck for an off-spec build), stamped with
 * the maker's mark. The first making of a recipe mints the can-make
 * deed (`CraftingLogic.recordCraftEvidence`), and the scene says so.
 */

import { ManualBuildController } from '@saxonberg/server/mud/platform/idea/cmd/crafting/ManualBuildController';
import type { CommandContext, CommandModel } from '@saxonberg/server/mud/api/command';
import type { MqlOneResult } from '@saxonberg/server/mud/api/mql';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Builds } from '@saxonberg/server/mud/lib/craft/ManualBuild';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { CraftingApi } from '@saxonberg/server/mud/api/crafting';
import { PerceptionApi } from '@saxonberg/server/mud/api/perception';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';

const TOPIC = 'act.deed';
const PLATE_MS = 2500;

interface PlateModel extends CommandModel {
  vessel?: MqlOneResult;
  dish?: MqlOneResult;
}

export default class PlateController extends ManualBuildController<PlateModel> {
  async execute(model: PlateModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;

    const vessel: Stuff | null =
      model.vessel?.stuff ?? null;
    if (!vessel || !MixinApi.isBuildVessel(vessel)) {
      this.declineStep(
        context,
        Mml.compose`Plate what? You need a pot you've been cooking in.`,
        'no-vessel',
      );
      return;
    }
    if (!(await vessel.readyToFinish())) {
      this.declineStep(
        context,
        Mml.compose`${Mml.thing(vessel)} is empty — there's nothing to plate.`,
        'empty-build',
      );
      return;
    }
    // ⭐ A build that comes to a thing you hold (a loaf, a cured cut) asks for no
    // dish. Which it is, the mint says: only it matches the build to a recipe.
    const dish = model.dish?.stuff ?? null;

    const makerPath =
      (ExecutionContextApi.getActingAuthor() as Stuff | null)?.getIdentityPath() ??
      '';
    const built: Stuff & Builds = vessel;
    const into = dish;

    this.engageStep(context, {
      durationMs: this.paceMs(PLATE_MS, vessel, ['pot']),
      effortW: 200,
      beginSelf: into
        ? Mml.compose`You begin plating ${Mml.thing(vessel)} onto ${Mml.thing(into)}.`
        : Mml.compose`You begin turning out what is in ${Mml.thing(vessel)}.`,
      onComplete: () => {
        void (async (): Promise<void> => {
          // ⚠ Either may be gone by now, or in somebody else's hands.
          if ([built, ...(into ? [into] : [])].some((t) => t.isDestroyed() || !PerceptionApi.canReach(giver, t))) {
            MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`The plating goes wrong, and nothing comes together.`).send();
            return;
          }
          const outcome = await CraftingApi.mintFromBuild({
            ...(into ? { vessel: into } : {}),
            contributions: [...built.getContributions()],
            heatedToK: built.getHeatedToK(),
            heats: built.getHeats(),
            makerPath,
          });
          if (!outcome.ok && outcome.reason === 'no-output' && !into) {
            // ⚠ Never `this`: the command's controller is gone by now.
            MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`Plate it onto what? You need a dish.`).send();
            return;
          }
          if (!outcome.ok) {
            MessageApi.scene(giver)
              .topic(TOPIC)
              .toSelf(Mml.compose`The plating goes wrong, and nothing comes together.`)
              .send();
            return;
          }
          const recipeId = outcome.recipeId;
          built.clearBuild();
          const dished = PlateController.dishIn(outcome.output) ?? Mml.thing(outcome.output);
          MessageApi.scene(giver)
            .topic(TOPIC)
            .toSelf(Mml.compose`You plate up ${dished}.`)
            .toPeers(Mml.compose`${Mml.actor(giver)} plates up ${dished}.`)
            .send();

          // ⭐ The knowledge ladder: crafting records the first making and
          // says so on the outcome — no script is written behind your back.
          if (outcome.learned === true && recipeId.length > 0) {
            const view = await CraftingApi.lookupRecipe(recipeId);
            if (view) MessageApi.scene(giver).topic(TOPIC).toSelf(PlateController.learnedLine(view, 'cook')).send();
          }
        })().catch((err: unknown) => {
          console.error('PlateController: mint failed', err);
        });
      },
    });
  }
}
