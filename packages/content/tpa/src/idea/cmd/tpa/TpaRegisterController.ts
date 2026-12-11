/**
 * TpaRegisterController — `tpa register` (first-hour W2): write the stop you
 * are standing at onto your travel pass, so you can ride back to it from
 * anywhere on the network. The terminal decides (`registerFor`); this
 * controller passes its refusal on or says its one line.
 */

import { CommandController } from "@saxonberg/server/mud/lib/command/CommandController";
import type { CommandContext, CommandModel } from "@saxonberg/server/mud/api/command";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { Mml } from "@saxonberg/server/mud/api/mml";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { Refusal } from "@saxonberg/server/mud/lib/errors";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import { FAST_TRAVEL_MIXIN, type FastTravel } from "../../../lib/FastTravel";

export default class TpaRegisterController extends CommandController<CommandModel> {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const source = context.commandSource;
    if (!source || !MixinApi.isActive(source, FAST_TRAVEL_MIXIN)) {
      return this.refuse(context, new Refusal("/system/tpa/reasons/no-terminal"));
    }
    const node = source as Stuff & FastTravel;
    const out = await node.registerFor(context.commandGiver);
    if (!out.ok) return this.refuse(context, out);
    MessageApi.scene(context.commandGiver)
      .topic("act.deed")
      .toSelf(Mml.escape(node.passLine(out.facts)))
      .send();
  }
}
