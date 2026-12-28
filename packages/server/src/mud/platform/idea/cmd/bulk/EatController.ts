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
import { GrammarApi } from "../../../../api/grammar";
import { QuantityApi } from "../../../../api/quantity";
import { UTENSIL_PHRASE } from "../../../../lib/bulk/Cutlery";
import { Quantity } from "../../../../lib/quantity";
import type { HelpingAsked } from "../../../../lib/metabolism/Helping";

const TOPIC = "act.deed";

interface EatModel extends CommandModel {
  target: MqlOneResult;
  /** `from <whole>`: what the portions named come off. */
  source?: MqlOneResult;
  with?: MqlManyResult;
  quick?: boolean;
  /** `--amount 100g`: how much of it, by weight or by volume. */
  amount?: string;
}

export default class EatController extends MouthfulController<EatModel> {
  async execute(model: EatModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const source = model.source?.stuff ?? null;
    if (model.source && !source) return this.notSeen(context, "source", model.source.raw, "here");
    // ⭐ *Two slices* are not things until they are taken: the pizza answers
    // for them, as it does for a hand (`get 2 slices from pizza`).
    const portions = source && MixinApi.isPortioned(source) ? source.portionsAsked(model.target.raw, model.target.quantity) : null;
    if (source && portions === null) {
      const line = Mml.compose`You don't find any '${model.target.raw}' in ${Mml.thing(source)}.`;
      MessageApi.scene(giver).topic("sense.survey").toSelf(line).send();
      context.note({ kind: "empty-result", field: "target", query: model.target.raw });
      return;
    }
    const target = source ?? model.target.stuff;
    if (!target) return this.notSeen(context, "target", model.target.raw, "to eat");
    const measure = model.amount === undefined ? null : QuantityApi.measureOf(model.amount);
    if (model.amount !== undefined && measure === null) {
      return this.refuse(context, { ok: false, reason: "not-a-measure", facts: { what: model.amount } });
    }
    const said = model.target.quantity?.value;
    const several = portions !== null ? 1 : said?.kind === "all" ? Infinity : said?.kind === "count" ? said.n : 1;
    if (several > 1 && !measure && MixinApi.isBulkable(target) && target.holdsFood()) {
      // *Three stews* are no amount of what is in a bowl.
      return this.refuse(context, { ok: false, reason: "not-a-measure", facts: { what: EatController.counted(model.target.raw) } });
    }
    const much: HelpingAsked | undefined = measure
      ? { kind: "measure", measure }
      : portions !== null
        ? { kind: "portions", count: portions }
        : said?.kind === "measure"
          ? { kind: "measure", measure: Quantity.of(said.value, said.unit) }
          : several > 1
            ? { kind: "several", count: several, others: model.target.others ?? [] }
            : undefined;
    // ⭐ `with fingers` is a word, unless something in reach goes by it.
    const asked = model.with !== undefined && model.with.defaulted !== true;
    const cutlery = model.with?.stuff ?? [];
    if (asked && cutlery.length === 0 && !EatController.saysFingers(model.with!.raw)) {
      return this.notSeen(context, "with", model.with!.raw, "here");
    }
    if (!MixinApi.isEating(giver)) {
      return this.refuse(context, { ok: false, reason: "not-an-eater" });
    }
    // ⭐ The ACT is the eater's (`Eating.eat`): the edibility, the
    // portion, the dish arm, the utensil, the crumbs. This verb only reads
    // the request and words what happened.
    const outcome = await giver.eat(target, cutlery, {
      quick: model.quick === true,
      askedWith: asked,
      ...(much ? { much } : {}),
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

  /** The count they typed: *3* of `3 stews`. */
  private static counted(raw: string): string {
    return raw.trim().split(/\s+/)[0]!;
  }

  private static saysFingers(raw: string): boolean {
    const fingers = { value: true, keywords: ["fingers"], title: "fingers" };
    return GrammarApi.nameAmong(raw, [fingers]).kind === "one";
  }

  private notSeen(context: CommandContext, field: string, raw: string, where: "here" | "to eat"): void {
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(Mml.compose`You don't see any '${raw}' ${where}.`).send();
    context.note({ kind: "empty-result", field, query: raw });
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
