/**
 * TpaBoardController — bare `tpa` (first-hour W2): read the departures board
 * of the terminal you stand at. The terminal affords the noun, so it is the
 * command source; anything else that affords `tpa` (a ticket window) has no
 * board, and says so in its row.
 *
 * ⭐ The board is a PUBLIC TIMETABLE: it renders for anyone, with or without
 * a pass — the node words what this reader lacks. Reading it is learning
 * something, so its stops land on the reader's map marked `publication`.
 */

import { CommandController } from "@saxonberg/server/mud/lib/command/CommandController";
import type { CommandContext, CommandModel } from "@saxonberg/server/mud/api/command";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { Mml } from "@saxonberg/server/mud/api/mml";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { Refusal } from "@saxonberg/server/mud/lib/errors";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import { FAST_TRAVEL_MIXIN, type FastTravel } from "../../../lib/FastTravel";

export default class TpaBoardController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const source = context.commandSource;
    if (!source || !MixinApi.isActive(source, FAST_TRAVEL_MIXIN) || !MixinApi.isSensor(giver)) {
      return this.refuse(context, new Refusal("/system/tpa/reasons/no-terminal"));
    }
    const node = source as Stuff & FastTravel;
    MessageApi.scene(giver)
      .topic("act.deed")
      // Plain words, escaped: the board's `<stop>` is text, not a tag.
      .toSelf(Mml.fromMarkup(Mml.escape(await node.renderDepartures(giver))))
      .send();
    // ⚠ After the render and never before it: nothing about recording what
    // somebody read may become a reason they could not read it.
    if (MixinApi.isPerceiver(giver)) giver.learnTimetable(await node.publishedStops());
  }
}
