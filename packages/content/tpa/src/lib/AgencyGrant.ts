/**
 * AgencyGrant — **one agency on the Teleport Authority's record**
 * (fast-travel-slate § Ticket agencies; alpha-places W11): an agent may hand
 * out tickets from one departure gate to the stops it names, to the people
 * it names. A `tpa-agency` document, one per agent, at
 * `/system/tpa/agencies<agentIdentityPath>` — shipped by the realm pack that
 * wants the agency, under the Authority's pen (`/system/tpa`), so an agent
 * cannot grant itself a stop.
 *
 * `to` says who, one of two ways:
 * - `{ list: <venue-list path> }` — the people on a house's list; an NPC of
 *   the house hands the ticket over BY HAND (Dave's Bar → its runners);
 * - `{ seat: <positionKey> }` — whoever is hired into that seat of the
 *   agent; the Authority issues it ON JOINING (the Moderators' Guild → its
 *   members).
 *
 * A value object, parsed once from the document's data: a malformed grant
 * THROWS (an authoring error), never reads as an empty one.
 */

export class AgencyGrant {
  /** The document's path — `/system/tpa/agencies<agent>`. */
  public readonly path: string;
  /** The departure gate the tickets ride from. */
  public readonly from: string;
  /** The stops the agent may issue to. */
  public readonly stops: readonly string[];
  /** `to: { list }` — the house's list a by-hand agency issues to, or null. */
  public readonly list: string | null;
  /** `to: { seat }` — the seat an on-joining agency issues to, or null. */
  public readonly seat: string | null;

  constructor(path: string, data: Readonly<Record<string, unknown>>) {
    const fail = (why: string): never => {
      throw new Error(`tpa-agency ${path}: ${why} (got ${JSON.stringify(data)})`);
    };
    const isPath = (v: unknown): v is string => typeof v === "string" && v.startsWith("/");
    if (!isPath(data.from)) fail("'from' must be a departure gate's path");
    if (!Array.isArray(data.stops) || data.stops.length === 0 || !data.stops.every(isPath)) {
      fail("'stops' must be a non-empty list of stops' paths");
    }
    const to = (data.to ?? null) as Record<string, unknown> | null;
    if (to === null || typeof to !== "object" || Object.keys(to).length !== 1) {
      fail("'to' must be exactly one of { list: <path> } or { seat: <key> }");
    }
    const list = isPath(to!.list) ? to!.list : null;
    const seat = typeof to!.seat === "string" && to!.seat !== "" ? to!.seat : null;
    if (list === null && seat === null) fail("'to' must be { list: <a list's path> } or { seat: <a seat's key> }");
    this.path = path;
    this.from = data.from as string;
    this.stops = [...(data.stops as string[])];
    this.list = list;
    this.seat = seat;
  }

  /** Does this grant let its agent issue a ticket from `gate` to `stop`? */
  public covers(gate: string, stop: string): boolean {
    return gate === this.from && this.stops.includes(stop);
  }
}
