/**
 * TicketWindow — where Teleport Authority tickets are sold (first-hour W4):
 * a fixture in a ticket office, naming the gates it sells rides from. It
 * affords `tpa ticket` to whoever stands in its room, as a bank's counter
 * affords banking — a capability a room confers lives on a fixture in it.
 *
 * ⭐ Who sells is the seat's data (D19): someone on shift in a seat whose
 * house marks it `fulfills`, standing where that house operates — the
 * window is one of its operating locations. A player hired into the seat
 * sells; nobody on shift, nobody sells. The price and the money are the
 * GATE's (`FastTravel.sellTicket`): the window finds the gate and the hand.
 *
 * A second office anywhere is rows: a window naming its gates, in a place
 * the house operates, and a seat that serves there.
 */

import Thing from "@saxonberg/server/mud/platform/thing/Thing";
import type { FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { CommandContributions } from "@saxonberg/server/mud/api/command";
import { EmploymentApi, type BusinessStuff } from "@saxonberg/server/mud/api/employment";
import { CraftingApi } from "@saxonberg/server/mud/api/crafting";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { AccessApi } from "@saxonberg/server/mud/api/access";
import type { ActOutcome, ActRefusal } from "@saxonberg/server/mud/lib/craft/ActPlan";
import type { CantCover, FastTravel, TicketSold } from "../lib/FastTravel";

/** Why the window sells nothing — each a reason row. */
export type TicketRefusal =
  | ActRefusal<"/system/tpa/reasons/nobody-selling">
  | ActRefusal<"/system/tpa/reasons/no-such-stop", { stop: string }>
  | CantCover;

export default class TicketWindow extends Thing {
  /** `tpa ticket` to whoever stands here (and the board's row, which says there is no terminal). */
  static commandContributions: CommandContributions = {
    peers: ["system/tpa/cmd/tpa/tpa.yaml"],
    environment: ["system/tpa/cmd/tpa/tpa.yaml"],
  };

  static fieldMeta: FieldMeta = {
    gates: { persistent: true, authorable: true },
  };

  /** The departure gates this window sells rides from (their identity paths), in order. */
  public gates: string[] = [];

  public getGates(): readonly string[] {
    return this.gates;
  }

  /** The house this window is an operating location of. */
  public async house(): Promise<BusinessStuff | null> {
    const at = (this as unknown as Stuff).getIdentityPath() ?? (this as unknown as Stuff).getTemplatePath();
    return at ? EmploymentApi.ensureOperatorAt(at) : null;
  }

  /**
   * ⭐ Sell `buyer` a ticket to `stop` (first-hour D18): somebody must be
   * serving here; the first of this window's gates that runs to the stop
   * prices it and sells it.
   */
  public async ticketFor(
    buyer: Stuff,
    stop: string,
  ): Promise<ActOutcome<TicketSold & { seller: Stuff }> | TicketRefusal> {
    AccessApi.requireActor(buyer);
    const seller = await CraftingApi.fulfillingHand(buyer, this);
    if (!seller) return { ok: false, reason: "/system/tpa/reasons/nobody-selling" };
    for (const path of this.gates) {
      const gate = await StuffApi.singleton<Stuff & FastTravel>(path);
      const res = await gate.resolveRouteByKeyword(stop);
      if (!res.route) continue;
      const sold = await gate.sellTicket(buyer, res.route.ref, this as unknown as Stuff);
      if (!sold.ok) return sold;
      return { ok: true, facts: { ...sold.facts, seller } };
    }
    return { ok: false, reason: "/system/tpa/reasons/no-such-stop", facts: { stop } };
  }
}
