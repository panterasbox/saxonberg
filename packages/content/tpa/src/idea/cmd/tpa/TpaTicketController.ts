/**
 * TpaTicketController — `tpa ticket <stop>` (first-hour W4): buy a ticket for
 * one ride, at a ticket window, from whoever is serving there. The window
 * finds the hand and the gate; the gate prices and sells (`ticketFor`). This
 * controller passes a refusal on, or says the sale.
 */

import { CommandController } from "@saxonberg/server/mud/lib/command/CommandController";
import type { CommandContext, CommandModel } from "@saxonberg/server/mud/api/command";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { Mml } from "@saxonberg/server/mud/api/mml";
import { Refusal } from "@saxonberg/server/mud/lib/errors";
import TicketWindow from "../../../thing/TicketWindow";

export interface TpaTicketModel extends CommandModel {
  /** The stop, as a word the gate's routes answer to. */
  stop?: string;
}

export default class TpaTicketController extends CommandController<TpaTicketModel> {
  async execute(model: TpaTicketModel, context: CommandContext): Promise<void> {
    const source = context.commandSource;
    if (!(source instanceof TicketWindow)) {
      return this.refuse(context, new Refusal("/system/tpa/reasons/no-ticket-office"));
    }
    const buyer = context.commandGiver;
    const out = await source.ticketFor(buyer, model.stop ?? "");
    if (!out.ok) return this.refuse(context, out);
    const { seller, stop, gate, fare } = out.facts;
    MessageApi.scene(buyer)
      .topic("act.deed")
      .toSelf(Mml.compose`${Mml.actor(seller)} prints you a ticket to ${stop} from ${gate} for ${fare}.`)
      .toPeers(Mml.compose`${Mml.actor(seller)} prints ${Mml.actor(buyer)} a ticket.`)
      .send();
  }
}
