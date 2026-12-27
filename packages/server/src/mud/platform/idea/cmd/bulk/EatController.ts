/**
 * EatController — `eat X`.
 *
 * The solid analog of `drink`: it reads the request, and the ACT is the
 * eater's (`EatingMixin.eat`) — a portion off a solid food, whose rest stays
 * with the bite mark, or a portion out of a served dish. It words what came
 * back. ⭐ All or nothing: too full for the portion, and nothing is eaten. Sitting
 * down to it, it is a meal: this says how it starts and what it tastes of, and the
 * meal says how it ends.
 */

import MouthfulController from "./MouthfulController";
import type { Stuff } from "../../../../lib/stuff/Stuff";
import type { CommandContext, CommandModel } from "../../../../api/command";
import type { MqlManyResult, MqlOneResult } from "../../../../api/mql";
import { MessageApi } from "../../../../api/message";
import { MixinApi } from "../../../../api/mixin";
import { Mml } from "../../../../api/mml";
import { UTENSIL_PHRASE } from "../../../../lib/bulk/Cutlery";

const TOPIC = "act.deed";

interface EatModel extends CommandModel {
  target: MqlOneResult;
  with?: MqlManyResult;
  quick?: boolean;
}

export default class EatController extends MouthfulController<EatModel> {
  async execute(model: EatModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const target = model.target.stuff;
    if (!target) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You don't see any '${model.target.raw}' to eat.`)
        .send();
      context.note({ kind: "empty-result", field: "target", query: model.target.raw });
      return;
    }
    if (!MixinApi.isEating(giver)) {
      return this.refuse(context, { ok: false, reason: "not-an-eater" });
    }
    // ⭐ The ACT is the eater's (`Eating.eat`): the edibility, the
    // portion, the dish arm, the utensil, the crumbs. This verb only reads
    // the request and words what happened.
    const outcome = await giver.eat(target, model.with?.stuff ?? [], {
      quick: model.quick === true,
      askedWith: model.with !== undefined && model.with.defaulted !== true,
    });
    if (!outcome.ok) {
      if (outcome.reason === "already-eating" || outcome.reason === "not-an-eater") {
        return this.refuse(context, outcome);
      }
      if (outcome.reason === "airway") {
        // The body's own words for why (under the water, you would breathe it in).
        return this.decline(context, Mml.compose`${outcome.line}`, "airway");
      }
      if (outcome.reason === "too-full") return this.refuse(context, { ...outcome, facts: { food: target } });
      return this.decline(context, Mml.compose`You can't eat ${Mml.thing(target)}.`, "not-edible");
    }
    const wentDown = EatController.wentDownLine(outcome.savor, outcome.hungerHelped === true);
    if (outcome.meal) {
      // ⭐ They sat down to it: how it ends is the meal's to say (`MealEngagement`).
      context.note(outcome.meal);
      const reading = `${EatController.tastesLine(outcome.savor)}${wentDown}`.trim();
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You settle in with ${outcome.what}.${reading ? `\n${reading}` : ""}`)
        .toPeers(Mml.compose`${Mml.actor(giver)} sits down to ${outcome.what}.`)
        .send();
      return;
    }
    const withIt = outcome.utensil ? ` ${UTENSIL_PHRASE[outcome.utensil]}` : " with your fingers";
    const peersWith = outcome.utensil ? ` ${UTENSIL_PHRASE[outcome.utensil]}` : " with their fingers";
    const burnt = outcome.burnt ? `\nYou hurry a mouthful of the ${outcome.burnt}, and it burns your tongue.` : "";
    const self = Mml.compose`You eat ${outcome.what}${withIt}.${wentDown}${burnt}`;
    const peers = outcome.fromDish
      ? Mml.compose`${Mml.actor(giver)} eats from ${Mml.thing(target)}${peersWith}.`
      : Mml.compose`${Mml.actor(giver)} eats ${outcome.foodName}${peersWith}.`;
    MessageApi.scene(giver).topic(TOPIC).toSelf(self).toPeers(peers).send();
  }

  private decline(
    context: CommandContext,
    line: ReturnType<typeof Mml.compose>,
    reason: string,
  ): void {
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(line).send();
    context.note({ kind: "controller-rejected", reason, detail: reason });
  }
}
