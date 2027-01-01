/**
 * The Teleport Authority issues on joining (alpha-places W11): a seat that
 * names it in `issuedBy` is asked at every hire, and when the seat's
 * organization holds an agency `to: { seat }`, the agency's gate prints the
 * new holder a ticket — no hand, straight into the holder's — once; and the
 * gate's door is the Authority's alone.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from "vitest";
import TeleportAuthority from "../idea/TeleportAuthority";
import TpaTerminal from "../thing/TpaTerminal";
import TravelTicket from "../thing/TravelTicket";
import { AgencyGrant } from "../lib/AgencyGrant";
import { TpaPaths } from "../lib/paths";
import BusinessEntity from "@saxonberg/server/mud/platform/idea/Business";
import { EmployedMixin } from "@saxonberg/server/mud/lib/employment/Employed";
import { Idea } from "@saxonberg/server/mud/lib/stuff/Idea";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { BankingApi } from "@saxonberg/server/mud/api/banking";
import { CommandApi } from "@saxonberg/server/mud/api/command";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { DiagnosticApi } from "@saxonberg/server/mud/api/diagnostics";
import { Mml } from "@saxonberg/server/mud/api/mml";
import { makeStuffAtPath } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";

const GUILD = "/test/agency/idea/guild";
const GATE = "/test/agency/thing/gate";
const STOP = "/test/agency/thing/stop";
const KEEPER = "/test/agency/agent/keeper";
const TOLLA = "/test/agency/agent/tolla";

class Worker extends EmployedMixin(Idea) {
  static _mixinName = "AgencyWorker";
}

const seatGrant = (seat = "member"): AgencyGrant =>
  new AgencyGrant(`${TpaPaths.agencies}${GUILD}`, { from: GATE, stops: [STOP], to: { seat } });

interface World {
  guild: BusinessEntity;
  gate: TpaTerminal;
  moves: Array<[unknown, unknown]>;
  told: MockInstance<typeof CommandApi.wordReason>;
}

function world(opts: { grant?: AgencyGrant | null; total?: number; holding?: boolean } = {}): World {
  const guild = makeStuffAtPath(() => new BusinessEntity(), GUILD);
  guild.proprietorPath = KEEPER;
  guild.banksAt = BankingApi.defaultCustodianBank();
  guild.positions = [{ key: "member", label: "member", wageRate: 0, issuedBy: [TpaPaths.authority] }];
  const authority = makeStuffAtPath(() => new TeleportAuthority(), TpaPaths.authority);
  vi.spyOn(TeleportAuthority.prototype, "agencyOf").mockResolvedValue(opts.grant === undefined ? seatGrant() : opts.grant);
  const gate = makeStuffAtPath(() => new TpaTerminal(), GATE);
  gate.applyRoutes([{ to: STOP }]);
  vi.spyOn(TpaTerminal.prototype, "priceRide").mockResolvedValue({ places: [{ total: opts.total ?? 0 }] } as never);
  const held = { ridesFrom: (from: string, to: string) => from === GATE && to === STOP };
  vi.spyOn(TpaTerminal.prototype as never, "ticketsOn").mockReturnValue((opts.holding ? [held] : []) as never);
  const stop = { getDestinationLabel: async () => "Saxonberg" };
  const paths: Record<string, unknown> = { [TpaPaths.authority]: authority, [GATE]: gate, [STOP]: stop };
  vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) => paths[p]) as never);
  const ticket = Object.assign(Object.create(TravelTicket.prototype) as TravelTicket, { setTrip: vi.fn() });
  vi.spyOn(StuffApi, "clone").mockResolvedValue(ticket as never);
  const moves: Array<[unknown, unknown]> = [];
  vi.spyOn(ContainmentApi, "move").mockImplementation(((t: unknown, to: unknown) => {
    moves.push([t, to]);
  }) as never);
  const told = vi
    .spyOn(CommandApi, "wordReason")
    .mockImplementation(async (_code: string, facts: Readonly<Record<string, unknown>>) => ({
      line: Mml.text(`A TPA ticket to ${String(facts.stop)} comes with your membership.`),
      topic: "system",
    }));
  return { guild, gate, moves, told };
}

describe("the Teleport Authority issues on joining", () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it("a hire into the agency's seat hands the holder the gate's ticket, with no hand, and words the G-W11a line", async () => {
    const w = world();
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    expect((await w.guild.appoint(tolla, "member")).ok).toBe(true);
    expect(w.moves).toHaveLength(1);
    expect(w.moves[0]![1]).toBe(tolla);
    expect(w.told).toHaveBeenCalledWith("/system/tpa/reasons/agency-joined", { stop: "Saxonberg" });
  });

  it("once: a holder who already presents a ticket for the stop is handed nothing and told nothing", async () => {
    const w = world({ holding: true });
    expect((await w.guild.appoint(makeStuffAtPath(() => new Worker(), TOLLA), "member")).ok).toBe(true);
    expect(w.moves).toEqual([]);
    expect(w.told).not.toHaveBeenCalled();
  });

  it("an organization with no agency for the seat is a content error — the hire stands, nothing is handed", async () => {
    const record = vi.spyOn(DiagnosticApi, "record").mockResolvedValue(undefined);
    const w = world({ grant: seatGrant("officer") });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    expect((await w.guild.appoint(tolla, "member")).ok).toBe(true);
    expect(tolla.getEmployment(GUILD)?.status).toBe("employed");
    expect(w.moves).toEqual([]);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ path: GUILD, channel: "content-error", message: expect.stringContaining("no agency") }),
    );
  });

  it("an agency gives only a free ticket: a priced hop is refused and nothing is printed", async () => {
    const record = vi.spyOn(DiagnosticApi, "record").mockResolvedValue(undefined);
    const w = world({ total: 300 });
    expect((await w.guild.appoint(makeStuffAtPath(() => new Worker(), TOLLA), "member")).ok).toBe(true);
    expect(StuffApi.clone).not.toHaveBeenCalled();
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining("agency-priced") }));
  });

  it("all or nothing: a later stop that is priced stops the whole issue before any ticket is printed", async () => {
    const STOP2 = "/test/agency/thing/stop-2";
    const record = vi.spyOn(DiagnosticApi, "record").mockResolvedValue(undefined);
    const w = world({
      grant: new AgencyGrant(`${TpaPaths.agencies}${GUILD}`, { from: GATE, stops: [STOP, STOP2], to: { seat: "member" } }),
    });
    w.gate.applyRoutes([{ to: STOP }, { to: STOP2 }]);
    vi.spyOn(TpaTerminal.prototype, "priceRide").mockImplementation((async (_h: unknown, ref: string) => ({
      places: [{ total: ref === STOP2 ? 300 : 0 }],
    })) as never);
    expect((await w.guild.appoint(makeStuffAtPath(() => new Worker(), TOLLA), "member")).ok).toBe(true);
    expect(StuffApi.clone).not.toHaveBeenCalled();
    expect(w.moves).toEqual([]);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining("agency-priced") }));
  });

  it("the gate's door is the Authority's alone — anyone else is refused by the gate", async () => {
    const w = world();
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    await expect(Promise.resolve().then(() => w.gate.issueOnJoining(seatGrant(), tolla))).rejects.toThrow(
      /denied issueOnJoining/,
    );
  });

  it("only employment asks the Authority to issue", async () => {
    const w = world();
    const authority = StuffApi.findByTemplatePath<TeleportAuthority>(TpaPaths.authority)!;
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    await expect(
      Promise.resolve().then(() => authority.issueOnJoining(tolla as unknown as Stuff, w.guild, "member")),
    ).rejects.toThrow(/denied issueOnJoining/);
  });
});
