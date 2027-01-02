/**
 * TravelTicket — a Teleport Authority ticket (first-hour W4): printed paper
 * for ONE ride, from a named gate to a named stop, paid in full when it was
 * bought. A bearer ticket: whoever holds it may ride on it, and may give it
 * away. Taken at boarding only when the stop is not already on the rider's
 * pass; arriving on it records the stop.
 *
 * ⭐ A `Sheet` with a trip stamped on it — the kernel's coat-check `Ticket`
 * is the shape (a sheet with a stamped claim and one setter); this is its
 * sibling, not it (that one is a place in a service order, reaped on idle).
 * Not a bound edition, as a warehouse receipt is: the Authority holds
 * nothing of the buyer's to check against — the fare was settled at the
 * sale, and what is owed is one ride, which the paper itself is (D17).
 *
 * What keeps it honest is here: `setTrip` answers only a network node; a ticket rides only if it is the Authority's own row and whole —
 * so a torn half, a sheet some other row stamps and a hand-written one ride
 * nothing.
 */

import Sheet from "@saxonberg/server/mud/platform/thing/Sheet";
import type { FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import { CallSecurity } from "@saxonberg/server/mud/lib/security/decorators";
import { SecurityPolicies } from "@saxonberg/server/mud/lib/security/SecurityPolicies";
import { TpaPaths } from "../lib/paths";

export default class TravelTicket extends Sheet {
  /** The trip, stamped at the sale; never authored. Two tickets for one trip stack. */
  static fieldMeta: FieldMeta = {
    gateRef: { persistent: true, stackIdentity: true },
    stopRef: { persistent: true, stackIdentity: true },
    gateName: { persistent: true },
  };

  /** The departure gate it rides from (that terminal's identity path). */
  public gateRef = "";
  /** The stop it rides to (that terminal's identity path). */
  public stopRef = "";
  /** That gate's name, as it is printed on the paper (*Gate A*). */
  public gateName = "";

  public getGate(): string {
    return this.gateRef;
  }

  public getGateName(): string {
    return this.gateName;
  }

  public getStop(): string {
    return this.stopRef;
  }

  /**
   * Stamp the trip and print its words — once, by the gate that was just
   * paid (`FastTravel.sellTicket`): only a node of the network may call it.
   */
  @CallSecurity(SecurityPolicies.FromMixin("FastTravelMixin"))
  public setTrip(gateRef: string, stopRef: string, names: { gate: string; stop: string }): void {
    const words = `${names.gate} → ${names.stop}`;
    this.gateRef = gateRef;
    this.stopRef = stopRef;
    this.gateName = names.gate;
    this.setMarkText(words);
    // Named by its trip, as `i` shows it: *a TPA ticket (Gate A → Hinkley Hills)*.
    this.setShortDescription(`TPA ticket (${words})`);
  }

  /** Does this ticket ride from `gateRef` to `stopRef`? The Authority's own paper, whole, stamped for that trip. */
  public ridesFrom(gateRef: string, stopRef: string): boolean {
    return (
      this.getTemplatePath() === TpaPaths.travelTicket &&
      !this.torn &&
      this.gateRef !== "" &&
      this.gateRef === gateRef &&
      this.stopRef === stopRef
    );
  }

  /** Is this a ticket for `stopRef` from some other gate? (*That ticket is for Gate A.*) */
  public ridesElsewhereTo(stopRef: string): boolean {
    return this.getTemplatePath() === TpaPaths.travelTicket && !this.torn && this.stopRef === stopRef;
  }
}
