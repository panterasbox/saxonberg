/**
 * RentController — `rent <boat> [for <n> days] [at <book>]` (the hire
 * book).
 *
 * A boat let by the day: the shed's hire book prices her kind
 * (`HireBook.rates`), the hirer pays `n × rate` to the house up front (the
 * book is the venue), and she is put on hire to them — in their custody,
 * never their title. ⭐ Her hire is the one record: it names the book that
 * let her, and the book writes nothing. The hire ends when she is put down
 * on the landing she was let from (`Boat.onMoved`), so nothing here
 * schedules anything.
 *
 * ⭐ IO only (P5, money-sweep W4): the boat decides the let
 * (`HirableMixin.hireOut` — every refusal before any money moves, the hire
 * claimed before it settles) and this says what she answered.
 */

import { CommandController } from "../../../../lib/command/CommandController";
import type { CommandContext, CommandModel } from "../../../../api/command";
import HireBook from "../../../thing/HireBook";
import { MixinApi } from "../../../../api/mixin";
import { MessageApi } from "../../../../api/message";
import { Mml } from "../../../../api/mml";
import type { MqlOneResult } from "../../../../api/mql";
import type { SaleOutcome } from "../../../../lib/retail/ForSale";

const TOPIC = "act.deed";

/** A world day, seconds — what a hire is let by. */
const DAY_S = 86_400;

interface RentModel extends CommandModel {
  boat?: MqlOneResult;
  /** The hire in game seconds, whole days (`type: duration`, `granularity: day`). */
  span?: number;
  book?: MqlOneResult;
}

export default class RentController extends CommandController<RentModel> {
  async execute(model: RentModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const boat = model.boat?.stuff ?? null;
    if (boat === null || !MixinApi.isHirable(boat)) {
      // As `buy` says of a thing nobody sells: nothing here to let.
      MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`That is not something anybody lets by the day.`).send();
      context.note({ kind: "empty-result", field: "boat", query: model.boat?.raw ?? "" });
      return;
    }
    const bound = model.book?.stuff ?? null;
    // ⭐ Whole days, read by the view's one duration slot (D-C6).
    const days = Math.round((model.span ?? DAY_S) / DAY_S);
    this.say(context, await boat.hireOut(giver, days, bound instanceof HireBook ? bound : null));
  }

  /** Say what the let answered: the hire to the hirer and the room, or the refusal to the hirer. */
  private say(context: CommandContext, out: SaleOutcome): void {
    const giver = context.commandGiver;
    if (out.ok) {
      MessageApi.scene(giver).topic(TOPIC).toSelf(out.self).toPeers(out.peers).send();
      return;
    }
    MessageApi.scene(giver).topic(TOPIC).toSelf(out.line).send();
    context.note(out.note);
  }

}
