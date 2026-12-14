/**
 * Ticket agencies (fast-travel-slate § Ticket agencies; eternal-city W5):
 * a house the Authority's grant names hands a ticket to someone on its
 * list, through the gate's own paper — free while the hop is free.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, vi, afterEach } from "vitest";
import TpaTerminal from "../thing/TpaTerminal";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { AccessApi } from "@saxonberg/server/mud/api/access";
import { AppApi } from "@saxonberg/server/mud/api/app";
import { DocumentApi } from "@saxonberg/server/mud/api/document";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { DiagnosticApi } from "@saxonberg/server/mud/api/diagnostics";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { AppSettingKeys } from "@saxonberg/server/mud/lib/config/AppSettings";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";

afterEach(() => vi.restoreAllMocks());

const BAR = "/world/lounge/idea/business";
const STREET = "/world/eternal-city/thing/tpa-console";
const RUNNERS = "/world/lounge/idea/business/records/runners";
const GRANT = JSON.stringify([{ agent: BAR, stops: [STREET], to: RUNNERS }]);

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

function stage(opts: { grant?: string; listed?: string[]; total?: number } = {}): Stage {
  const gate = Object.create(TpaTerminal.prototype) as TpaTerminal;
  vi.spyOn(gate, "getTemplatePath").mockReturnValue("/world/lounge/thing/terminal");
  vi.spyOn(gate, "hasRoute").mockImplementation((r: string) => r === STREET);
  vi.spyOn(gate, "getBoardLabel").mockReturnValue("The Pantera's Box Lounge");
  vi.spyOn(gate, "priceRide").mockResolvedValue({ places: [{ total: opts.total ?? 0 }] } as never);
  vi.spyOn(AccessApi, "requireActor").mockImplementation(() => {});
  vi.spyOn(MixinApi, "isContainable").mockReturnValue(true);
  vi.spyOn(AppApi, "setting").mockImplementation(((k: string) => (k === AppSettingKeys.tpaAgencies ? (opts.grant ?? GRANT) : "")) as never);
  vi.spyOn(DocumentApi, "read").mockResolvedValue({ getData: () => ({ subjects: opts.listed ?? ["/platform/agent/Avatar/r"] }) } as never);
  vi.spyOn(StuffApi, "singleton").mockResolvedValue({ getDestinationLabel: async () => "Market Street" } as never);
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
    expect(out).toEqual({ ok: true, facts: { stop: "Market Street", gate: "The Pantera's Box Lounge" } });
    expect(s.ticket.setTrip).toHaveBeenCalledWith("/world/lounge/thing/terminal", STREET, "The Pantera's Box Lounge → Market Street");
    expect(s.moves).toEqual([[s.ticket, dave], [s.ticket, runner]]);
  });

  it("refuses someone not on the grant's list", async () => {
    const s = stage({ listed: ["/platform/agent/Avatar/someone-else"] });
    const out = await s.gate.issueTicket(house(), dave, runner, STREET);
    expect(out).toEqual({ ok: false, reason: "/system/tpa/reasons/no-agency", facts: { stop: "Market Street" } });
    expect(s.moves).toEqual([]);
  });

  it("refuses a house the Authority granted nothing, or a stop it was not granted", async () => {
    const s = stage({ grant: "[]" });
    expect((await s.gate.issueTicket(house(), dave, runner, STREET)).ok).toBe(false);
    const t = stage();
    const out = await t.gate.issueTicket(house([dave], "/some/other/house"), dave, runner, STREET);
    expect(out).toMatchObject({ ok: false, reason: "/system/tpa/reasons/no-agency" });
    expect(t.moves).toEqual([]);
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
  const effect = { verb: "tpa-ticket", gate: "/world/lounge/thing/terminal", stop: STREET, agent: BAR };

  it("validates its three paths and an optional list", () => {
    expect(TpaTerminal.TICKET_EFFECT.validate!({ gate: "/g" })).toHaveLength(2);
    expect(TpaTerminal.TICKET_EFFECT.validate!(effect)).toEqual([]);
    expect(TpaTerminal.TICKET_EFFECT.validate!({ ...effect, joins: RUNNERS })).toEqual([]);
    expect(TpaTerminal.TICKET_EFFECT.validate!({ ...effect, joins: "" })).toHaveLength(1);
  });

  it("has the gate issue for the agent, the NPC handing it to the player", async () => {
    const gate = Object.create(TpaTerminal.prototype) as TpaTerminal;
    const issue = vi.spyOn(gate, "issueTicket").mockResolvedValue({ ok: true, facts: { stop: "s", gate: "g" } });
    const theHouse = house();
    vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) => (p === BAR ? theHouse : gate)) as never);
    vi.spyOn(MixinApi, "isBusiness").mockReturnValue(true);
    const npc = { getTemplatePath: () => "/world/lounge/agent/dave" } as unknown as Stuff;
    await TpaTerminal.TICKET_EFFECT.apply({ npc, player: runner, effect });
    expect(issue).toHaveBeenCalledWith(theHouse, npc, runner, STREET, undefined);
  });

  it("a refusal is told to the row's keeper, and nothing is handed", async () => {
    const gate = Object.create(TpaTerminal.prototype) as TpaTerminal;
    vi.spyOn(gate, "issueTicket").mockResolvedValue({ ok: false, reason: "/system/tpa/reasons/not-an-agent" });
    vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) => (p === BAR ? house() : gate)) as never);
    vi.spyOn(MixinApi, "isBusiness").mockReturnValue(true);
    const record = vi.spyOn(DiagnosticApi, "record").mockResolvedValue();
    const npc = { getTemplatePath: () => "/world/lounge/agent/dave" } as unknown as Stuff;
    // ⭐ It THROWS, so the effects after it (the list, "On the house") never run.
    await expect(TpaTerminal.TICKET_EFFECT.apply({ npc, player: runner, effect })).rejects.toThrow(/not-an-agent/);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ path: "/world/lounge/agent/dave", channel: "content-error" }));
  });
});
