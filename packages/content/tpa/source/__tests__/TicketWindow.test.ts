/**
 * TicketWindow (first-hour W4) — the window finds the hand and the gate; the
 * gate prices and sells. Nobody serving, or no gate running to the stop,
 * sells nothing.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, vi, afterEach } from "vitest";
import TicketWindow from "../thing/TicketWindow";
import { CraftingApi } from "@saxonberg/server/mud/api/crafting";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { AccessApi } from "@saxonberg/server/mud/api/access";
import { makeStuff } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";

afterEach(() => vi.restoreAllMocks());

const buyer = { stuffId: "b" } as unknown as Stuff;
const seller = { stuffId: "s" } as unknown as Stuff;

function windowSelling(...gates: string[]): TicketWindow {
  const w = makeStuff(() => new TicketWindow());
  w.gates = gates;
  return w;
}

describe("TicketWindow.ticketFor", () => {
  it("with nobody serving, sells nothing", async () => {
    vi.spyOn(AccessApi, "requireActor").mockImplementation(() => {});
    vi.spyOn(CraftingApi, "fulfillingHand").mockResolvedValue(null);
    const out = await windowSelling("/g/a").ticketFor(buyer, "hinkley");
    expect(out).toEqual({ ok: false, reason: "/system/tpa/reasons/nobody-selling" });
  });

  it("asks its gates in order, and the first that runs to the stop sells", async () => {
    vi.spyOn(AccessApi, "requireActor").mockImplementation(() => {});
    vi.spyOn(CraftingApi, "fulfillingHand").mockResolvedValue(seller);
    const sell = vi.fn().mockResolvedValue({ ok: true, facts: { stop: "Hinkley Hills", gate: "Gate A", pays: {}, fare: "⊙12" } });
    const gates: Record<string, unknown> = {
      "/g/a": { resolveRouteByKeyword: async () => ({}) },
      "/g/b": { resolveRouteByKeyword: async () => ({ route: { ref: "/stop/h" } }), sellTicket: sell },
    };
    vi.spyOn(StuffApi, "singleton").mockImplementation((async (p: string) => gates[p]) as never);
    const w = windowSelling("/g/a", "/g/b");
    const out = await w.ticketFor(buyer, "hinkley");
    expect(out.ok).toBe(true);
    expect(sell).toHaveBeenCalledWith(buyer, "/stop/h", w);
    if (out.ok) expect(out.facts.seller).toBe(seller);
  });

  it("a stop no gate runs to is refused by its row", async () => {
    vi.spyOn(AccessApi, "requireActor").mockImplementation(() => {});
    vi.spyOn(CraftingApi, "fulfillingHand").mockResolvedValue(seller);
    vi.spyOn(StuffApi, "singleton").mockResolvedValue({ resolveRouteByKeyword: async () => ({}) } as never);
    const out = await windowSelling("/g/a").ticketFor(buyer, "nowhere");
    expect(out).toEqual({ ok: false, reason: "/system/tpa/reasons/no-such-stop", facts: { stop: "nowhere" } });
  });

  it("affords tpa", () => {
    expect(TicketWindow.commandContributions.environment).toContain("system/tpa/cmd/tpa/tpa.yaml");
  });
});
