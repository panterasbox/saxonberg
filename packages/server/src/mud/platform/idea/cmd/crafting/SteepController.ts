/**
 * SteepController — `steep <solute> in <vessel>` (the
 * general infusion verb, moved to platform in the clinical-medicine
 * review). An engaged `hands` step: the vessel must hold a little of a
 * SOLVENT (v1 = water, i.e. a Material tagged `solvent`); the solute is
 * consumed and the solvent becomes the extract the solute `steepsInto`
 * (payload cleared). A solute that names no extract is asked of the recipes:
 * barley laid in a malting floor's water is *Steep barley*, by the one mint. A narrowing over a bare `any` arg — the binder
 * cannot ask whether a thing is steepable, so the controller narrows on
 * `MixinApi.isSteepable`. Credits `medicine easy`.
 *
 * ⚠ v1 is water-only: the solvent TYPE does not yet change the extract
 * (water-tea vs alcohol-tincture vs infused oil), and there is no
 * extraction efficiency or heat kinetics — the solute fixes the output.
 * That chemistry is a deferred cooking/infusion build; the substrate
 * (`SteepableMixin`) generalizes now.
 */

import { CommandController } from "../../../../lib/command/CommandController";
import { MessageApi } from "../../../../api/message";
import { MixinApi } from "../../../../api/mixin";
import { Mml } from "../../../../api/mml";
import { Quantity } from "../../../../lib/quantity";
import { StuffApi } from "../../../../api/stuff";
import { BulkableApi } from "../../../../api/bulk";
import { CraftingApi } from "../../../../api/crafting";
import { CommandApi } from "../../../../api/command";
import { PerceptionApi } from "../../../../api/perception";
import { SchedulerApi } from "../../../../api/scheduler";
import type { BulkSlot } from "../../../../lib/bulk/Bulkable";
import { Refusal } from "../../../../lib/errors";
import { ManualBuildStep } from "../../../../lib/craft/ManualBuildStep";
import type {
  CommandContext,
  CommandModel,
} from "../../../../api/command";
import type { MqlOneResult } from "../../../../api/mql";
import type { Stuff } from "../../../../lib/stuff/Stuff";
import type Material from "../../../../lib/material/Material";
import { MaterialApi } from "../../../../api/material";

const TOPIC = "act.deed";
const SOLVENT_TAG = "solvent";
const STEEP_MS = 60_000;
const MIN_SOLVENT_L = 0.2;
const NO_SOLVENT = "It needs a little water to steep in.";

interface SteepModel extends CommandModel {
  solute?: MqlOneResult;
  vessel?: MqlOneResult;
}

export default class SteepController extends CommandController<SteepModel> {
  async execute(model: SteepModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const solute = model.solute?.stuff as Stuff | undefined;
    const vessel = model.vessel?.stuff as Stuff | undefined;

    if (!solute || !MixinApi.isSteepable(solute)) {
      return this.fail(
        context,
        "That is not something you can steep.",
        "not-steepable",
      );
    }
    // ⭐ Two things a steeping can come to: an infusion, which the solute names;
    // or the thing itself, soaked (barley on a malting floor), which a recipe
    // does. So a trade's steep is learned by doing it.
    const steepsInto = solute.getSteepsInto();
    const soaks =
      steepsInto === "" && MixinApi.isTangible(solute)
        ? await CraftingApi.recipeTaking("", solute)
        : null;
    if (steepsInto === "" && soaks === null) {
      return this.fail(
        context,
        "That is not something you can steep.",
        "not-steepable",
      );
    }
    if (!vessel || !MixinApi.isBulkable(vessel)) {
      return this.fail(
        context,
        "You need a vessel of solvent to steep in.",
        "no-vessel",
      );
    }
    const slot = BulkableApi.slotFor(vessel, undefined);
    if (!slot || !SteepController.isSolvent(slot)) {
      return this.fail(context, NO_SOLVENT, "no-solvent");
    }

    const makerPath = giver.getIdentityPath() ?? "";
    // Named now: by the time it is missed there may be nothing to name.
    const things = [solute, vessel].map((thing) => ({ thing, word: thing.presentationPhrase().stem }));
    const onComplete = (): void => {
      if (giver.isDestroyed()) return;
      // ⚠ A minute has gone by: somebody may have taken either away, or drunk the
      // water. Nothing comes of what is not there, and nothing is taken out of
      // anybody else's hands.
      const gone = things.find(({ thing }) => thing.isDestroyed() || !PerceptionApi.canReach(giver, thing));
      if (gone) {
        const are = /[^s]s$/i.test(gone.word) ? "are" : "is";
        SteepController.tell(context, new Refusal("none-in-reach", { what: gone.word, are }));
        return;
      }
      if (!SteepController.isSolvent(slot)) {
        MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`${NO_SOLVENT}`).send();
        return;
      }
      if (soaks !== null) {
        SteepController.soak(giver, solute, vessel, makerPath).catch((err: unknown) => SteepController.tell(context, err));
        return;
      }
      const extract = MaterialApi.materials().peek(steepsInto);
      const liters = slot.getAmount().rawValue();
      if (extract) slot.setMaterial(extract);
      slot.setAmount(Quantity.of(liters, "L"));
      slot.setPayload(null);
      // Narrate BEFORE the solute is destroyed — the message names it.
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          Mml.compose`The water darkens as ${Mml.thing(solute)} gives up its virtue. The infusion is ready.`,
        )
        .send();
      void StuffApi.destruct(solute);
    };

    if (!MixinApi.isEngaged(giver)) {
      onComplete();
      return;
    }
    const step = new ManualBuildStep({
      actor: giver,
      slots: ["hands"],
      durationMs: STEEP_MS,
      onComplete,
      onAbort: () => {},
    });
    const result = SchedulerApi.start(step);
    if (result.ok && (result.status === "started" || result.status === "replaced")) {
      context.note(result.note);
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          Mml.compose`You set ${Mml.thing(solute)} to steep in ${Mml.thing(vessel)}.`,
        )
        .send();
      return;
    }
    if (result.ok && result.status === "completed-sync") return;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`Your hands are busy just now.`)
      .send();
    context.note({
      kind: "controller-rejected",
      reason: "engagement-conflict",
      detail: "busy",
    });
  }

  /** Enough water in it, or whatever else a thing gives itself up to. */
  private static isSolvent(slot: BulkSlot): boolean {
    return (
      !slot.isEmpty() &&
      slot.getMaterial()?.hasTag(SOLVENT_TAG) === true &&
      slot.getAmount().rawValue() >= MIN_SOLVENT_L
    );
  }

  /**
   * ⚠ Said a minute after the command's own answer went, so it is told by itself
   * (`CommandController.engagePlan`): on the context for a script, which stops on it
   * and says it once, and to a player who typed it now.
   */
  private static tell(context: CommandContext, err: unknown): void {
    if (err instanceof Refusal) context.refuse(err);
    if (err instanceof Refusal && context.scriptLine !== undefined) return;
    CommandApi.reportFailure(err).catch((why: unknown) => console.error("SteepController: a failure went unsaid", why));
  }

  /**
   * The thing itself, soaked: what its recipe makes of it and the water. ⚠ A
   * static: the minute is up long after the command's controller is gone.
   */
  private static async soak(giver: Stuff, solute: Stuff, vessel: Stuff, makerPath: string): Promise<void> {
    const what = solute.presentationPhrase().definite();
    const minted = await CraftingApi.mintFromBuild({ vessel, steep: solute, makerPath });
    if (!minted.ok) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`There isn't enough water there to steep ${what}.`)
        .send();
      return;
    }
    const slot = BulkableApi.slotFor(vessel, undefined);
    const bed = CraftingApi.blendAppearance(slot?.getPayload() ?? null, slot?.getMaterial() ?? null);
    const view = minted.learned === true ? await CraftingApi.lookupRecipe(minted.recipeId) : null;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        view
          ? Mml.compose`The water soaks in, and ${Mml.thing(vessel)} holds ${bed}. You've worked out how to make ${view.name} — the recipe is yours now.`
          : Mml.compose`The water soaks in, and ${Mml.thing(vessel)} holds ${bed}.`,
      )
      .send();
  }

  private fail(context: CommandContext, line: string, reason: string): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.fromMarkup(Mml.escape(line)))
      .send();
    context.note({ kind: "controller-rejected", reason, detail: line });
  }
}
