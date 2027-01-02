/**
 * Ticket agencies (fast-travel-slate § Ticket agencies; eternal-city W5;
 * documents since alpha-places W11): a house the Authority holds an agency
 * for hands a ticket to someone on its list, through the gate's own paper —
 * free while the hop is free; and the Authority's issue on joining, which
 * hands one to a seat's new holder with no hand at all.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, vi, afterEach } from "vitest";
import TpaTerminal from "../thing/TpaTerminal";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { AccessApi } from "@saxonberg/server/mud/api/access";
import { DocumentApi } from "@saxonberg/server/mud/api/document";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { DiagnosticApi } from "@saxonberg/server/mud/api/diagnostics";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import TeleportAuthority from "../idea/TeleportAuthority";
import { AgencyGrant } from "../lib/AgencyGrant";
import { TpaPaths } from "../lib/paths";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";

afterEach(() => vi.restoreAllMocks());

const BAR = "/world/lounge/idea/business";
const STREET = "/world/eternal-city/thing/tpa-console";
const RUNNERS = "/world/lounge/idea/business/records/runners";
const GATE = "/world/lounge/thing/terminal";
const GRANT_DATA = { from: GATE, stops: [STREET], to: { list: RUNNERS } };
const GRANT = new AgencyGrant(`${TpaPaths.agencies}${BAR}`, GRANT_DATA);

const bar = { stuffId: "bar" } as unknown as Stuff;
const dave = { stuffId: "dave", getContainer: () => bar } as unknown as Stuff;
const runner = {
  stuffId: "r",
  getIdentityPath: () => "/platform/agent/Avatar/r",
  getContainer: () => bar,
} as unknown as Stuff;
function house(staff: Stuff[] = [dave], key = BAR): never {
  return {
    employs: (s: Stuff) => staff.includes(s),
    hasProprietor: async () => false,
    getIdentityPath: () => key,
  } as never;
}

interface Stage {
  gate: TpaTerminal;
  moves: Array<[unknown, unknown]>;
  ticket: { setTrip: ReturnType<typeof vi.fn> };
}

/** The Authority, holding `grant` for whoever asks (or nothing). */
function authorityHolding(grant: AgencyGrant | null): TeleportAuthority {
  const authority = Object.create(TeleportAuthority.prototype) as TeleportAuthority;
  vi.spyOn(authority, "agencyOf").mockImplementation(async (key: string) => (key === BAR ? grant : null));
  return authority;
}

/** The Authority's record, as the gate reads it: the agency documents, and the house's list. */
function records(grant: Record<string, unknown> | null, listed: string[]): void {
  vi.spyOn(DocumentApi, "read").mockImplementation((async (path: string) => {
    if (path.startsWith(`${TpaPaths.agencies}/`)) return path === GRANT.path && grant !== null ? { getData: () => grant } : null;
    return { getData: () => ({ subjects: listed }) };
  }) as never);
}

function stage(opts: { grant?: Record<string, unknown> | null; listed?: string[]; total?: number } = {}): Stage {
  const gate = Object.create(TpaTerminal.prototype) as TpaTerminal;
  vi.spyOn(gate, "getTemplatePath").mockReturnValue(GATE);
  vi.spyOn(gate, "hasRoute").mockImplementation((r: string) => r === STREET);
  vi.spyOn(gate as never as { stopLabel(ref: string): string }, "stopLabel").mockReturnValue("Market Street");
  vi.spyOn(gate, "getBoardLabel").mockReturnValue("The Lounge");
  vi.spyOn(gate, "priceRide").mockResolvedValue({ places: [{ total: opts.total ?? 0 }] } as never);
  vi.spyOn(AccessApi, "requireActor").mockImplementation(() => {});
  vi.spyOn(MixinApi, "isContainable").mockReturnValue(true);
  records(opts.grant === undefined ? GRANT_DATA : opts.grant, opts.listed ?? ["/platform/agent/Avatar/r"]);
  // The gate asks the Authority (the one reader of its record, real here — the record is mocked above).
  const authority = Object.create(TeleportAuthority.prototype) as TeleportAuthority;
  vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) =>
    p === TpaPaths.authority ? authority : null) as never);
  const ticket = { setTrip: vi.fn() };
  vi.spyOn(StuffApi, "clone").mockResolvedValue(ticket as never);
  const moves: Array<[unknown, unknown]> = [];
  vi.spyOn(ContainmentApi, "move").mockImplementation(((t: unknown, to: unknown) => {
    moves.push([t, to]);
  }) as never);
  return { gate, moves, ticket };
}

describe("FastTravel.issueTicket", () => {
  it("hands a listed runner the gate's own ticket, through the issuer's hand", async () => {
    const s = stage();
    const out = await s.gate.issueTicket(house(), dave, runner, STREET);
    expect(out).toEqual({ ok: true, facts: { stop: "Market Street", gate: "The Lounge" } });
    expect(s.ticket.setTrip).toHaveBeenCalledWith(GATE, STREET, { gate: "The Lounge", stop: "Market Street" });
    expect(s.moves).toEqual([[s.ticket, dave], [s.ticket, runner]]);
  });

  it("refuses someone not on the grant's list", async () => {
    const s = stage({ listed: ["/platform/agent/Avatar/someone-else"] });
    const out = await s.gate.issueTicket(house(), dave, runner, STREET);
    expect(out).toEqual({ ok: false, reason: "/system/tpa/reasons/no-agency", facts: { stop: "Market Street" } });
    expect(s.moves).toEqual([]);
  });

  it("refuses a house the Authority granted nothing, a gate the grant does not name, or another house", async () => {
    const s = stage({ grant: null });
    expect((await s.gate.issueTicket(house(), dave, runner, STREET)).ok).toBe(false);
    const t = stage();
    const out = await t.gate.issueTicket(house([dave], "/some/other/house"), dave, runner, STREET);
    expect(out).toMatchObject({ ok: false, reason: "/system/tpa/reasons/no-agency" });
    expect(t.moves).toEqual([]);
    const u = stage({ grant: { ...GRANT_DATA, from: "/some/other/gate" } });
    expect(await u.gate.issueTicket(house(), dave, runner, STREET)).toMatchObject({ ok: false, reason: "/system/tpa/reasons/no-agency" });
    // A seat's agency is issued on joining, never by hand.
    const v = stage({ grant: { ...GRANT_DATA, to: { seat: "member" } } });
    expect(await v.gate.issueTicket(house(), dave, runner, STREET)).toMatchObject({ ok: false, reason: "/system/tpa/reasons/no-agency" });
  });

  it("refuses a hand that does not work for the house", async () => {
    const s = stage();
    const out = await s.gate.issueTicket(house([]), dave, runner, STREET);
    expect(out).toEqual({ ok: false, reason: "/system/tpa/reasons/not-an-agent" });
  });

  it("gives only a free ride: a priced hop is refused and nothing is printed", async () => {
    const s = stage({ total: 300 });
    const out = await s.gate.issueTicket(house(), dave, runner, STREET);
    expect(out).toMatchObject({ ok: false, reason: "/system/tpa/reasons/agency-priced" });
    expect(s.ticket.setTrip).not.toHaveBeenCalled();
  });
});

describe("issueTicket: the hand and the list", () => {
  it("throws for a holder not standing beside the issuer", async () => {
    const s = stage();
    const away = { ...runner, getContainer: () => ({ stuffId: "street" }) } as unknown as Stuff;
    await expect(s.gate.issueTicket(house(), dave, away, STREET)).rejects.toThrow(/beside/);
    expect(s.moves).toEqual([]);
  });

  it("issues to someone joining the grant's list in the same act, and only that list", async () => {
    const s = stage({ listed: [] });
    expect((await s.gate.issueTicket(house(), dave, runner, STREET, { joining: RUNNERS })).ok).toBe(true);
    const t = stage({ listed: [] });
    const out = await t.gate.issueTicket(house(), dave, runner, STREET, { joining: "/some/other/list" });
    expect(out).toMatchObject({ ok: false, reason: "/system/tpa/reasons/no-agency" });
  });
});

describe("the tpa-ticket dialogue effect", () => {
  const effect = { verb: "tpa-ticket", stop: STREET, agent: BAR };

  it("validates its two paths and an optional list — the gate is the grant's, never the effect's", () => {
    expect(TpaTerminal.TICKET_EFFECT.validate!({ agent: "/a" })).toHaveLength(1);
    expect(TpaTerminal.TICKET_EFFECT.validate!(effect)).toEqual([]);
    expect(TpaTerminal.TICKET_EFFECT.validate!({ ...effect, joins: RUNNERS })).toEqual([]);
    expect(TpaTerminal.TICKET_EFFECT.validate!({ ...effect, joins: "" })).toHaveLength(1);
    expect(TpaTerminal.TICKET_EFFECT.validate!({ ...effect, gate: GATE })).toHaveLength(1);
  });

  it("has the grant's gate issue for the agent, the NPC handing it to the player", async () => {
    const gate = Object.create(TpaTerminal.prototype) as TpaTerminal;
    const issue = vi.spyOn(gate, "issueTicket").mockResolvedValue({ ok: true, facts: { stop: "s", gate: "g" } });
    const theHouse = house();
    const authority = authorityHolding(GRANT);
    const paths: Record<string, unknown> = { [BAR]: theHouse, [GATE]: gate, [TpaPaths.authority]: authority };
    vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) => paths[p]) as never);
    vi.spyOn(MixinApi, "isBusiness").mockReturnValue(true);
    const npc = { getTemplatePath: () => "/world/lounge/agent/dave" } as unknown as Stuff;
    await TpaTerminal.TICKET_EFFECT.apply({ npc, player: runner, effect });
    expect(issue).toHaveBeenCalledWith(theHouse, npc, runner, STREET, undefined);
  });

  it("an agent the Authority holds no agency for is an authoring error", async () => {
    const authority = authorityHolding(null);
    const paths: Record<string, unknown> = { [BAR]: house(), [TpaPaths.authority]: authority };
    vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) => paths[p]) as never);
    vi.spyOn(MixinApi, "isBusiness").mockReturnValue(true);
    const npc = { getTemplatePath: () => "/world/lounge/agent/dave" } as unknown as Stuff;
    await expect(TpaTerminal.TICKET_EFFECT.apply({ npc, player: runner, effect })).rejects.toThrow(/holds no agency/);
  });

  it("a refusal is told to the row's keeper, and nothing is handed", async () => {
    const gate = Object.create(TpaTerminal.prototype) as TpaTerminal;
    vi.spyOn(gate, "issueTicket").mockResolvedValue({ ok: false, reason: "/system/tpa/reasons/not-an-agent" });
    const authority = authorityHolding(GRANT);
    const paths: Record<string, unknown> = { [BAR]: house(), [GATE]: gate, [TpaPaths.authority]: authority };
    vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) => paths[p]) as never);
    vi.spyOn(MixinApi, "isBusiness").mockReturnValue(true);
    const record = vi.spyOn(DiagnosticApi, "record").mockResolvedValue();
    const npc = { getTemplatePath: () => "/world/lounge/agent/dave" } as unknown as Stuff;
    // ⭐ It THROWS, so the effects after it (the list, "On the house") never run.
    await expect(TpaTerminal.TICKET_EFFECT.apply({ npc, player: runner, effect })).rejects.toThrow(/not-an-agent/);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ path: "/world/lounge/agent/dave", channel: "content-error" }));
  });
});

describe("AgencyGrant — a malformed grant throws", () => {
  const at = `${TpaPaths.agencies}${BAR}`;
  it("needs a gate, stops, and exactly one of a list or a seat", () => {
    expect(() => new AgencyGrant(at, { stops: [STREET], to: { list: RUNNERS } })).toThrow(/from/);
    expect(() => new AgencyGrant(at, { from: GATE, stops: [], to: { list: RUNNERS } })).toThrow(/stops/);
    expect(() => new AgencyGrant(at, { from: GATE, stops: [STREET] })).toThrow(/to/);
    expect(() => new AgencyGrant(at, { from: GATE, stops: [STREET], to: { list: RUNNERS, seat: "member" } })).toThrow(/to/);
    expect(() => new AgencyGrant(at, { from: GATE, stops: [STREET], to: { seat: "" } })).toThrow(/to/);
    const g = new AgencyGrant(at, { from: GATE, stops: [STREET], to: { seat: "member" } });
    expect([g.seat, g.list, g.covers(GATE, STREET), g.covers("/x", STREET)]).toEqual(["member", null, true, false]);
  });
});
