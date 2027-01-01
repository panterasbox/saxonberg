/**
 * TeleportAuthority — **the network's operator, and the keeper of its
 * agencies** (fast-travel-slate § Ticket agencies; alpha-places W11). A
 * Business like any other — the network fee lands on its operating account
 * (`fasttravel.tpaBusinessPath`), it banks at its authored `banksAt`, and it
 * governs itself (the committee over `/system/tpa`) — plus the two things
 * only the Authority does:
 *
 * - **its agencies are on its record**: one `tpa-agency` document per agent
 *   at `/system/tpa/agencies<agent>`, under its own pen, read by
 *   {@link agencyOf} (a gate asks it before an agent's NPC hands a ticket);
 * - **it issues on joining**: a seat that names it in `issuedBy` (the
 *   Moderators' Guild's `member`) is asked at every hire, and when the
 *   seat's organization holds an agency `to: { seat }` for that seat, the
 *   Authority has the grant's gate print the new holder a ticket to each
 *   stop — through the gate's own door, so `printTicket` stays the only
 *   mint.
 *
 * A ticket, not a registration: the first ride registers the stop for good,
 * and a member who leaves keeps the paper (bearer paper, G-W11b).
 */

import Business from "@saxonberg/server/mud/platform/idea/Business";
import { SeatIssuerMixin } from "@saxonberg/server/mud/lib/employment/SeatIssuer";
import type { Organization } from "@saxonberg/server/mud/lib/employment/Organization";
import { CallSecurity } from "@saxonberg/server/mud/lib/security/decorators";
import { SecurityPolicies } from "@saxonberg/server/mud/lib/security/SecurityPolicies";
import { ContentError } from "@saxonberg/server/mud/lib/errors";
import { CommandApi } from "@saxonberg/server/mud/api/command";
import { DocumentApi } from "@saxonberg/server/mud/api/document";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import type { Mml } from "@saxonberg/server/mud/api/mml";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import { AgencyGrant } from "../lib/AgencyGrant";
import { TpaPaths } from "../lib/paths";
import { FAST_TRAVEL_MIXIN, type FastTravel } from "../lib/FastTravel";

/** Only employment asks an issuer to issue — the protocol's gate, kept on the override. */
const FromEmployment = SecurityPolicies.FromModule("/platform/idea/api/EmploymentLogic#EmploymentLogic");

/** The line told to a holder an agency's ticket was issued to on joining (G-W11a). */
const JOINED_REASON = "/system/tpa/reasons/agency-joined";

export default class TeleportAuthority extends SeatIssuerMixin(Business) {
  /**
   * The agency the Authority holds for `agentKey` (an agent's identity
   * path), or null when it holds none. A malformed document throws.
   */
  public async agencyOf(agentKey: string): Promise<AgencyGrant | null> {
    if (agentKey === "") return null;
    const path = `${TpaPaths.agencies}${agentKey}`;
    const doc = await DocumentApi.read(path);
    return doc === null ? null : new AgencyGrant(path, doc.getData());
  }

  /**
   * @hook Issue a new holder of `organization`'s `positionKey` the tickets
   * the organization's agency grants that seat: one per stop, printed by
   * the grant's gate. Throws (a content error employment records) when the
   * organization holds no agency for this seat, its gate is not a TPA
   * terminal, or the gate refuses any stop (then nothing is printed — the
   * gate checks every stop first); answers the line the holder is told, or null when the holder
   * already has every stop (on the pass, or a ticket in hand).
   */
  @CallSecurity(FromEmployment)
  public override async issueOnJoining(
    holder: Stuff,
    organization: Stuff & Organization,
    positionKey: string,
  ): Promise<Mml | null> {
    const orgPath = organization.getOrganizationPath();
    const grant = await this.agencyOf(organization.getIdentityPath() ?? "");
    if (grant === null || grant.seat !== positionKey) {
      throw new ContentError(orgPath, "issuedBy", `the Authority holds no agency for its '${positionKey}' seat`);
    }
    if (!MixinApi.isEmployed(holder) || !(await organization.seatsOf(holder)).some((p) => p.key === positionKey)) {
      throw new Error(`${orgPath}: the holder does not hold its '${positionKey}' seat`);
    }
    const found = await StuffApi.singleton<Stuff>(grant.from);
    if (!MixinApi.isActive(found, FAST_TRAVEL_MIXIN)) {
      throw new ContentError(grant.path, "from", `'${grant.from}' is not a TPA terminal`);
    }
    const gate = found as Stuff & FastTravel;
    // The gate checks every stop before it prints any (all or nothing).
    const issued = await gate.issueOnJoining(grant, holder);
    if (!issued.ok) {
      throw new ContentError(grant.path, "stops", `${issued.reason} (${JSON.stringify(issued.facts ?? {})})`);
    }
    const stops = issued.facts.stops;
    if (stops.length === 0) return null;
    const worded = await CommandApi.wordReason(JOINED_REASON, { stop: stops.join(", ") });
    return worded?.line ?? null;
  }
}
